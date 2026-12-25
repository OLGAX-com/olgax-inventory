using Aurevix.Api.Data;
using Microsoft.AspNetCore.Identity;

namespace Aurevix.Api.Auth;

public sealed class RecoveryService(
    ApplicationDbContext database,
    UserManager<ApplicationUser> users,
    VerificationCodeService codes,
    AuditEventWriter audit
)
{
    public const string Generic =
        "If this email is registered, verified and eligible, a code will be sent. If you cannot receive a code, please contact your administrator.";
    public const string Success =
        "Your password has been changed successfully. You can now log in using your new password.";

    private async Task<ApplicationUser?> AccountAsync(string email)
    {
        var user = await users.FindByEmailAsync(email.Trim());
        return
            user is { IsActive: true, TwoFactorEnabled: false, Email: not null }
            && user.NormalizedEmail == users.NormalizeEmail(user.Email)
            && !await users.IsLockedOutAsync(user)
            ? user
            : null;
    }

    public async Task<string> RequestAsync(string email, CancellationToken ct)
    {
        var user = await AccountAsync(email);
        if (
            user is { EmailConfirmed: true, AccountSetup: AccountSetupState.Complete }
            && await codes.SendAsync(user, VerificationPurpose.PasswordRecovery, ct) == DeliveryResult.Sent
        )
            await audit.RecordAsync(audit.Create(AuditCode.PasswordRecoveryRequested, affectedUserId: user.Id), ct);
        return Generic;
    }

    public async Task<string?> ResetAsync(ResetPasswordRequest request, CancellationToken ct)
    {
        var user = await AccountAsync(request.Email);
        await using var transaction = await database.Database.BeginTransactionAsync(ct);
        if (
            user is not { EmailConfirmed: true, AccountSetup: AccountSetupState.Complete }
            || !await codes.LockAsync(user, ct)
        )
            return VerificationCodeService.InvalidCode;
        if (!await codes.ConsumeAsync(user, VerificationPurpose.PasswordRecovery, request.Code, ct))
        {
            await database.SaveChangesAsync(ct);
            await transaction.CommitAsync(ct);
            return VerificationCodeService.InvalidCode;
        }
        if (await users.CheckPasswordAsync(user, request.NewPassword))
            return VerificationCodeService.PasswordPolicy;
        var token = await users.GeneratePasswordResetTokenAsync(user);
        if (!(await users.ResetPasswordAsync(user, token, request.NewPassword)).Succeeded)
            return VerificationCodeService.PasswordPolicy;
        // Identity rotates the stamp. ApplicationDbContext revokes sessions in this transaction.
        await codes.InvalidateAsync(user.Id, ct);
        return await audit.CommitAsync(
            transaction,
            audit.Create(AuditCode.PasswordRecovered, affectedUserId: user.Id),
            ct
        )
            ? null
            : "Password recovery is temporarily unavailable.";
    }
}
