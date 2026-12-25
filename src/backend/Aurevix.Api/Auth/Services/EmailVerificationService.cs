using System.ComponentModel.DataAnnotations;
using System.Net.Mail;
using Aurevix.Api.Data;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore.Storage;

namespace Aurevix.Api.Auth;

public sealed class EmailVerificationService(
    ApplicationDbContext database,
    UserManager<ApplicationUser> users,
    AuthenticationSessionService sessions,
    VerificationCodeService codes,
    AuditEventWriter audit
)
{
    public const string UnavailableEmail =
        "Your registered email address cannot be verified. Please contact your administrator.";
    public const string EmailAddressUnavailable =
        "This email address cannot be used. Please check it or contact your administrator.";

    public const string EmailMismatch =
        "This address does not match your registered email. Check the address and try again.";

    private bool HasRegisteredEmail(ApplicationUser user) =>
        !string.IsNullOrWhiteSpace(user.Email)
        && new EmailAddressAttribute().IsValid(user.Email)
        && users.NormalizeEmail(user.Email) == user.NormalizedEmail;

    private static string? Mask(string? email)
    {
        if (string.IsNullOrWhiteSpace(email))
            return null;
        // A restored pending challenge only has Identity's uppercase lookup value.
        // Keep mixed-case Identity and newly entered addresses intact.
        if (email == email.ToUpperInvariant())
            email = email.ToLowerInvariant();
        var at = email.IndexOf('@');
        if (at < 0)
            return null;
        return (at > 1 ? email[..1] : "") + "***" + email[at..];
    }

    private async Task<ApplicationUser?> CurrentAsync() =>
        sessions.CurrentUser is { } actor ? await users.FindByIdAsync(actor.Id) : null;

    public async Task<EmailVerificationStatus?> StatusAsync(CancellationToken ct)
    {
        var user = await CurrentAsync();
        if (user is not { AccountSetup: AccountSetupState.Complete })
            return null;

        if (HasRegisteredEmail(user))
        {
            var masked = Mask(user.Email);
            if (user.EmailConfirmed)
                return new(masked, true, false, 0, true, user.Email);
            var (_, pending, cooldown) = await codes.EmailStatusAsync(user, ct, user.NormalizedEmail);
            return new(masked, false, pending, cooldown, true);
        }

        // For an account with no registered address, the latest OTP challenge is the
        // short-lived pending registration record. It never changes AspNetUsers.Email.
        var (pendingEmail, pendingCode, resendCooldown) = await codes.EmailStatusAsync(user, ct);
        return new(pendingCode ? Mask(pendingEmail) : null, false, pendingCode, resendCooldown, false);
    }

    // Re-entry is optional for a registered address and can never redirect the message.
    // Only a missing address can be assigned, and only after the OTP is consumed.
    private (string? Address, string? Error) ResolveAddress(ApplicationUser user, string? input)
    {
        var entered = input?.Trim();
        if (HasRegisteredEmail(user))
            return entered is null || users.NormalizeEmail(entered) == user.NormalizedEmail
                ? (user.Email, null)
                : (null, EmailMismatch);
        if (!string.IsNullOrWhiteSpace(user.Email) && new EmailAddressAttribute().IsValid(user.Email))
            return (null, UnavailableEmail); // Inconsistent Identity lookup. Never replace this address.
        if (
            string.IsNullOrWhiteSpace(entered)
            || entered.Length > 254
            || !MailAddress.TryCreate(entered, out var mailbox)
            || mailbox.Address != entered
            || !new EmailAddressAttribute().IsValid(entered)
        )
            return (null, EmailAddressUnavailable);
        return (entered, null);
    }

    public async Task<(DeliveryResult? Delivery, string? MaskedEmail, string? Error)> SendMineAsync(
        string? requestedEmail,
        CancellationToken ct
    )
    {
        var user = await CurrentAsync();
        if (user is not { AccountSetup: AccountSetupState.Complete, EmailConfirmed: false })
            return (null, null, UnavailableEmail);

        var (address, error) = ResolveAddress(user, requestedEmail);
        if (address is null)
            return (null, null, error);
        var delivery = await codes.SendAsync(user, VerificationPurpose.EmailVerification, ct, address);
        return (delivery, delivery == DeliveryResult.Sent ? Mask(address) : null, null);
    }

    // Setup still verifies only the email address assigned by the authorized Admin.
    private async Task<ApplicationUser?> RegisteredAsync(string confirmation)
    {
        var user = await CurrentAsync();
        if (user is not { EmailConfirmed: false } || !HasRegisteredEmail(user))
            return null;
        return
            user.AccountSetup != AccountSetupState.PasswordRequired
            && user.NormalizedEmail == users.NormalizeEmail(confirmation.Trim())
            ? user
            : null;
    }

    public async Task<SetupResult> ChangeTemporaryAsync(SetupPasswordRequest request, CancellationToken ct)
    {
        var user = await users.FindByIdAsync(sessions.CurrentUser!.Id);
        await using var transaction = await database.Database.BeginTransactionAsync(ct);
        if (user is null || !await codes.LockAsync(user, ct) || user.AccountSetup != AccountSetupState.PasswordRequired)
            return new(Error: "Temporary password setup is unavailable.");
        if (request.NewPassword == request.CurrentPassword)
            return new(Error: VerificationCodeService.PasswordPolicy);
        user.AccountSetup = AccountSetupState.EmailRequired;
        user.EmailConfirmed = false;
        var result = await users.ChangePasswordAsync(user, request.CurrentPassword, request.NewPassword);
        if (!result.Succeeded)
            return new(
                Error: result.Errors.Any(e => e.Code == "PasswordMismatch")
                    ? "Current password is incorrect."
                    : VerificationCodeService.PasswordPolicy
            );
        await codes.InvalidateAsync(user.Id, ct);
        return await FinishAsync(user, transaction, AuditCode.PasswordChanged, ct);
    }

    public async Task<DeliveryResult?> SendAsync(string email, CancellationToken ct)
    {
        var user = await RegisteredAsync(email);
        return user is null ? null : await codes.SendAsync(user, VerificationPurpose.EmailVerification, ct);
    }

    public async Task<SetupResult> VerifyAsync(string code, string confirmation, CancellationToken ct)
    {
        var user = await RegisteredAsync(confirmation);
        await using var transaction = await database.Database.BeginTransactionAsync(ct);
        if (user is null || !await codes.LockAsync(user, ct))
            return new(Error: UnavailableEmail);
        return await ConfirmAsync(user, transaction, code, user.NormalizedEmail!, null, true, ct);
    }

    // Full-session self-service registration for legacy accounts whose Identity email is empty.
    // The supplied address must match the latest challenge and is committed only after OTP success.
    public async Task<SetupResult> VerifyMineAsync(string code, string? confirmation, CancellationToken ct)
    {
        var user = await CurrentAsync();
        if (user is not { AccountSetup: AccountSetupState.Complete, EmailConfirmed: false })
            return new(Error: UnavailableEmail);

        var hadRegisteredEmail = HasRegisteredEmail(user);
        var (address, error) = ResolveAddress(user, confirmation);
        if (address is null)
            return new(Error: error);
        var normalizedEmail = users.NormalizeEmail(address);
        if (string.IsNullOrWhiteSpace(normalizedEmail))
            return new(Error: EmailAddressUnavailable);

        await using var transaction = await database.Database.BeginTransactionAsync(ct);

        // Do not use email-availability checks as an address-enumeration oracle. A caller
        // must first have an OTP challenge for this exact address and account.
        var issued = await codes.EmailStatusAsync(user, ct, normalizedEmail);
        if (issued.NormalizedEmail is null)
            return new(Error: VerificationCodeService.InvalidCode);

        if (!await EmailAddressGuard.IsAvailableAsync(database, users, normalizedEmail, user.Id, ct))
            return new(Error: EmailAddressUnavailable);
        if (!await codes.LockAsync(user, ct))
            return new(Error: UnavailableEmail);

        // Recheck the account snapshot and challenge after waiting for the email/account locks.
        if (
            user.EmailConfirmed
            || hadRegisteredEmail != HasRegisteredEmail(user)
            || (hadRegisteredEmail && user.NormalizedEmail != normalizedEmail)
        )
            return new(Error: UnavailableEmail);
        // Consumption rechecks the active challenge under the lock.
        return await ConfirmAsync(
            user,
            transaction,
            code,
            normalizedEmail,
            hadRegisteredEmail ? null : address,
            false,
            ct
        );
    }

    private async Task<SetupResult> ConfirmAsync(
        ApplicationUser user,
        IDbContextTransaction transaction,
        string code,
        string normalizedEmail,
        string? newAddress,
        bool setup,
        CancellationToken ct
    )
    {
        var check = await codes.ConsumeWithResultAsync(
            user,
            VerificationPurpose.EmailVerification,
            code,
            ct,
            normalizedEmail
        );
        if (check != CodeCheck.Accepted)
        {
            await database.SaveChangesAsync(ct);
            await transaction.CommitAsync(ct);
            return new(
                Error: setup
                    ? VerificationCodeService.InvalidCode
                    : check switch
                    {
                        CodeCheck.Expired => "This code has expired. Request a new code.",
                        CodeCheck.Exhausted => "Too many incorrect codes. Request a new code.",
                        _ => VerificationCodeService.InvalidCode,
                    }
            );
        }

        if (newAddress is not null)
        {
            var assigned = await users.SetEmailAsync(user, newAddress);
            if (!assigned.Succeeded)
                return new(Error: EmailAddressUnavailable);
        }

        if (setup && user.AccountSetup == AccountSetupState.EmailRequired)
            user.AccountSetup = AccountSetupState.Complete;
        var confirmed = await users.ConfirmEmailAsync(user, await users.GenerateEmailConfirmationTokenAsync(user));
        if (!confirmed.Succeeded)
            return new(Error: setup ? UnavailableEmail : EmailAddressUnavailable);

        await codes.InvalidateAsync(user.Id, ct);
        return await FinishAsync(user, transaction, AuditCode.EmailVerified, ct);
    }

    private async Task<SetupResult> FinishAsync(
        ApplicationUser user,
        IDbContextTransaction transaction,
        AuditCode code,
        CancellationToken ct
    )
    {
        var roles = await users.GetRolesAsync(user);
        if (roles.Count == 0 || !await audit.CommitAsync(transaction, audit.Create(code, sessions.CurrentUser), ct))
            return new();
        return new(await sessions.CreateAsync(user, roles, ct));
    }
}
