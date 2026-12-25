using System.Globalization;
using System.Security.Cryptography;
using System.Text;
using Aurevix.Api.Data;
using Aurevix.Api.Shared.Email;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;

namespace Aurevix.Api.Auth;

internal enum CodeCheck
{
    Accepted,
    Invalid,
    Expired,
    Exhausted,
}

public enum DeliveryResult
{
    Sent,
    Limited,
    Unavailable,
    AddressUnavailable,
}

public sealed class VerificationCodeService(
    ApplicationDbContext database,
    UserManager<ApplicationUser> users,
    IAurevixEmailSender sender,
    IConfiguration configuration,
    IOptions<RecoverySettings> options,
    TimeProvider clock,
    ILogger<VerificationCodeService> logger
)
{
    private readonly string? secret = configuration["Security:OtpHmacSecret"];
    internal const int CooldownSeconds = 60;
    public const string InvalidCode = "The code is incorrect or has expired. Check your email or request a new code.";
    public const string PasswordPolicy =
        "The new password must be different and meet the account password requirements.";
    public bool Configured => !string.IsNullOrWhiteSpace(secret) && Encoding.UTF8.GetByteCount(secret) >= 32;

    private string Digest(VerificationChallenge challenge, ApplicationUser user, string code)
    {
        var input =
            $"{challenge.Id:N}|{user.Id}|{challenge.Purpose}|{challenge.NormalizedEmail}|{user.SecurityStamp}|{code}";
        return Convert.ToHexString(HMACSHA256.HashData(Encoding.UTF8.GetBytes(secret!), Encoding.UTF8.GetBytes(input)));
    }

    // Serialize issuance and consumption per account, including when the first code has no row to lock.
    // SQLite tests already hold a write transaction. Recheck the Identity snapshot after any wait.
    internal async Task<bool> LockAsync(ApplicationUser user, CancellationToken ct)
    {
        var version = user.ConcurrencyStamp;
        var expected = (user.SecurityStamp, user.AccountSetup, user.Email, user.NormalizedEmail, user.EmailConfirmed);
        if (database.Database.IsNpgsql())
            await database.Database.ExecuteSqlInterpolatedAsync(
                $"SELECT 1 FROM \"AspNetUsers\" WHERE \"Id\" = {user.Id} FOR UPDATE",
                ct
            );
        var entry = database.Entry(user);
        await entry.ReloadAsync(ct);
        return entry.State != EntityState.Detached
            && user.ConcurrencyStamp == version
            && user.IsActive
            && expected
                == (user.SecurityStamp, user.AccountSetup, user.Email, user.NormalizedEmail, user.EmailConfirmed)
            && !user.TwoFactorEnabled
            && !await users.IsLockedOutAsync(user);
    }

    public async Task<DeliveryResult> SendAsync(
        ApplicationUser user,
        VerificationPurpose purpose,
        CancellationToken ct,
        string? recipientEmail = null
    )
    {
        if (!Configured)
        {
            logger.LogError("OTP issuance blocked before SMTP. Security:OtpHmacSecret is missing or too short.");
            return DeliveryResult.Unavailable;
        }

        var targetEmail = recipientEmail ?? user.Email;
        var normalizedEmail = users.NormalizeEmail(targetEmail);
        if (string.IsNullOrWhiteSpace(targetEmail) || string.IsNullOrWhiteSpace(normalizedEmail))
        {
            logger.LogWarning("OTP issuance blocked before SMTP. Missing or invalid destination.");
            return DeliveryResult.Unavailable;
        }

        var code = RandomNumberGenerator.GetInt32(1_000_000).ToString("D6", CultureInfo.InvariantCulture);
        var id = Guid.NewGuid();
        await using (var transaction = await database.Database.BeginTransactionAsync(ct))
        {
            // Acquire the address lock before the account row lock. Admin email changes use
            // the same order, preventing two accounts from claiming one address concurrently.
            if (
                purpose == VerificationPurpose.EmailVerification
                && !await EmailAddressGuard.IsAvailableAsync(database, users, normalizedEmail, user.Id, ct)
            )
                return DeliveryResult.AddressUnavailable;

            if (!await LockAsync(user, ct))
            {
                logger.LogWarning("OTP issuance blocked before SMTP. Account state changed or account is ineligible.");
                return DeliveryResult.Unavailable;
            }

            var now = clock.GetUtcNow();
            var recent = database.VerificationChallenges.Where(c => c.UserId == user.Id && c.Purpose == purpose);
            var since = now.AddHours(-1);
            // SQLite does not translate DateTimeOffset range comparisons.
            var times = database.Database.IsNpgsql()
                ? await recent.Where(c => c.CreatedAtUtc > since).Select(c => c.CreatedAtUtc).ToListAsync(ct)
                : (await recent.Select(c => c.CreatedAtUtc).ToListAsync(ct)).Where(t => t > since).ToList();
            if (
                times.Count >= options.Value.MaxEmailSendsPerHour
                || times.Any(t => t.AddSeconds(CooldownSeconds) > now)
            )
                return DeliveryResult.Limited;

            await recent
                .Where(c => c.ConsumedAtUtc == null && c.InvalidatedAtUtc == null)
                .ExecuteUpdateAsync(set => set.SetProperty(c => c.InvalidatedAtUtc, now), ct);
            var challenge = new VerificationChallenge
            {
                Id = id,
                UserId = user.Id,
                Purpose = purpose,
                NormalizedEmail = normalizedEmail,
                CreatedAtUtc = now,
                ExpiresAtUtc = now.AddMinutes(AccountLimits.CodeLifetimeMinutes),
            };
            challenge.CodeDigest = Digest(challenge, user, code);
            database.VerificationChallenges.Add(challenge);
            await database.SaveChangesAsync(ct);
            await transaction.CommitAsync(ct);
        }

        // Never hold the transaction open during SMTP. Pending or failed codes are unusable.
        var label = purpose == VerificationPurpose.EmailVerification ? "email verification" : "password recovery";
        var sent = false;
        try
        {
            var content = AuthenticationEmailTemplateBuilder.GenerateVerificationEmailContent(
                code,
                AccountLimits.CodeLifetimeMinutes,
                user.FullName ?? user.UserName,
                label
            );
            await sender.SendMimeAsync(
                targetEmail,
                user.FullName ?? user.UserName!,
                $"AUREVIX {label} code",
                content.HtmlBody,
                content.TextBody,
                ct
            );
            sent = true;
        }
        catch (Exception error) when (!ct.IsCancellationRequested)
        {
            // The SMTP adapter logs a sanitized cause. Never propagate raw provider errors.
            logger.LogWarning(
                "OTP delivery failed for {Purpose} ({Failure}). The challenge cannot be used.",
                purpose,
                error.GetType().Name
            );
        }
        await database
            .VerificationChallenges.Where(c => c.Id == id)
            .ExecuteUpdateAsync(set => set.SetProperty(c => c.DeliveryStatus, sent ? "Sent" : "Failed"), ct);
        return sent ? DeliveryResult.Sent : DeliveryResult.Unavailable;
    }

    internal async Task<(string? NormalizedEmail, bool Pending, int Cooldown)> EmailStatusAsync(
        ApplicationUser user,
        CancellationToken ct,
        string? normalizedEmail = null
    )
    {
        var now = clock.GetUtcNow();
        var query = database
            .VerificationChallenges.AsNoTracking()
            .Where(c => c.UserId == user.Id && c.Purpose == VerificationPurpose.EmailVerification);
        if (normalizedEmail is not null)
            query = query.Where(c => c.NormalizedEmail == normalizedEmail);
        // PostgreSQL can select only the latest challenge; SQLite materializes the small
        // per-account history because its DateTimeOffset ordering is less portable.
        if (database.Database.IsNpgsql())
            query = query.OrderByDescending(c => c.CreatedAtUtc).Take(1);

        var rows = await query
            .Select(c => new
            {
                c.NormalizedEmail,
                c.CreatedAtUtc,
                c.ExpiresAtUtc,
                c.DeliveryStatus,
                c.ConsumedAtUtc,
                c.InvalidatedAtUtc,
                c.AttemptCount,
            })
            .ToListAsync(ct);
        var last = rows.MaxBy(c => c.CreatedAtUtc);
        if (last is null)
            return (null, false, 0);

        var remaining = (int)Math.Ceiling((last.CreatedAtUtc.AddSeconds(CooldownSeconds) - now).TotalSeconds);
        var pending =
            last.DeliveryStatus == "Sent"
            && last.ConsumedAtUtc == null
            && last.InvalidatedAtUtc == null
            && last.ExpiresAtUtc > now
            && last.AttemptCount < AccountLimits.CodeAttempts;
        return (last.NormalizedEmail, pending, Math.Clamp(remaining, 0, CooldownSeconds));
    }

    internal async Task<bool> ConsumeAsync(
        ApplicationUser user,
        VerificationPurpose purpose,
        string code,
        CancellationToken ct
    ) => await ConsumeWithResultAsync(user, purpose, code, ct) == CodeCheck.Accepted;

    // Caller holds the account lock. Commit incorrect attempts even when the API returns 400.
    internal async Task<CodeCheck> ConsumeWithResultAsync(
        ApplicationUser user,
        VerificationPurpose purpose,
        string code,
        CancellationToken ct,
        string? normalizedEmail = null
    )
    {
        if (!Configured)
            return CodeCheck.Invalid;
        var email = normalizedEmail ?? user.NormalizedEmail;
        if (string.IsNullOrWhiteSpace(email))
            return CodeCheck.Invalid;
        var challenge = await database.VerificationChallenges.SingleOrDefaultAsync(
            c =>
                c.UserId == user.Id
                && c.NormalizedEmail == email
                && c.Purpose == purpose
                && c.DeliveryStatus == "Sent"
                && c.ConsumedAtUtc == null
                && c.InvalidatedAtUtc == null,
            ct
        );
        var now = clock.GetUtcNow();
        if (challenge is null)
            return CodeCheck.Invalid;
        if (challenge.ExpiresAtUtc <= now)
            return CodeCheck.Expired;
        if (challenge.AttemptCount >= AccountLimits.CodeAttempts)
            return CodeCheck.Exhausted;
        if (
            !CryptographicOperations.FixedTimeEquals(
                Encoding.ASCII.GetBytes(challenge.CodeDigest),
                Encoding.ASCII.GetBytes(Digest(challenge, user, code))
            )
        )
        {
            if (++challenge.AttemptCount >= AccountLimits.CodeAttempts)
                challenge.InvalidatedAtUtc = now;
            return challenge.InvalidatedAtUtc.HasValue ? CodeCheck.Exhausted : CodeCheck.Invalid;
        }
        challenge.ConsumedAtUtc = now;
        return CodeCheck.Accepted;
    }

    internal async Task InvalidateAsync(string userId, CancellationToken ct)
    {
        var now = clock.GetUtcNow();
        await database
            .VerificationChallenges.Where(c =>
                c.UserId == userId && c.ConsumedAtUtc == null && c.InvalidatedAtUtc == null
            )
            .ExecuteUpdateAsync(set => set.SetProperty(c => c.InvalidatedAtUtc, now), ct);
        await database
            .PasswordResetTickets.Where(t => t.UserId == userId && t.ConsumedAtUtc == null)
            .ExecuteUpdateAsync(set => set.SetProperty(t => t.ConsumedAtUtc, now), ct);
    }
}
