using System.Security.Cryptography;
using System.Text;
using Aurevix.Api.Data;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;

namespace Aurevix.Api.Auth;

public sealed class RecoveryService(ApplicationDbContext database, UserManager<ApplicationUser> users,
    IAurevixEmailSender emailSender, IOptions<RecoverySettings> options, TimeProvider clock,
    AuditEventWriter audit, AuthenticationSessionService sessions)
{
    private readonly RecoverySettings settings = options.Value;

    public string GenericMessage => "If an eligible account exists for this email address, verification instructions will be sent.";

    private static string RandomToken(int bytes = 32) => Convert.ToHexString(RandomNumberGenerator.GetBytes(bytes));

    private static string Hmac(string secret, string challengeId, string userId, VerificationPurpose purpose, string email, string code)
    {
        using var hmac = new HMACSHA256(Encoding.UTF8.GetBytes(secret));
        return Convert.ToHexString(hmac.ComputeHash(Encoding.UTF8.GetBytes($"{challengeId}|{userId}|{purpose}|{email}|{code}")));
    }

    private static bool FixedEqual(string left, string right)
    {
        var a = Convert.FromHexString(left); var b = Convert.FromHexString(right);
        return CryptographicOperations.FixedTimeEquals(a, b);
    }

    private string OtpSecret(IConfiguration configuration) => configuration["Security:OtpHmacSecret"]
        ?? throw new InvalidOperationException("Security:OtpHmacSecret is not configured.");

    public async Task<RecoveryRequestResult> RequestAsync(string email, IConfiguration configuration,
        CancellationToken cancellationToken)
    {
        var normalized = users.NormalizeEmail(email.Trim()) ?? "";
        var now = clock.GetUtcNow();
        var generic = new RecoveryRequestResult(GenericMessage, null, 60);

        var user = await users.FindByEmailAsync(normalized);
        if (user is null || !user.IsActive || !user.EmailConfirmed || user.Email is null)
            return generic;

        var sentCount = await database.VerificationChallenges.CountAsync(challenge => challenge.UserId == user.Id
            && challenge.Purpose == VerificationPurpose.PasswordRecovery && challenge.CreatedAtUtc > now.AddHours(-1), cancellationToken);
        if (sentCount >= settings.MaxEmailSendsPerHour) return generic;

        var existing = await database.VerificationChallenges.Where(challenge => challenge.UserId == user.Id
            && challenge.Purpose == VerificationPurpose.PasswordRecovery && challenge.ConsumedAtUtc == null
            && challenge.InvalidatedAtUtc == null).OrderByDescending(challenge => challenge.CreatedAtUtc).FirstOrDefaultAsync(cancellationToken);
        if (existing is not null && existing.CreatedAtUtc.AddSeconds(settings.ResendCooldownSeconds) > now)
        {
            var retry = Math.Max(1, (int)Math.Ceiling(existing.CreatedAtUtc.AddSeconds(settings.ResendCooldownSeconds).Subtract(now).TotalSeconds));
            return new RecoveryRequestResult(GenericMessage, null, retry);
        }

        if (existing is not null) existing.InvalidatedAtUtc = now;
        var code = RandomNumberGenerator.GetInt32(100000, 1000000).ToString("D6");
        var challengeId = Guid.NewGuid();
        var challenge = new VerificationChallenge
        {
            Id = challengeId, UserId = user.Id, Purpose = VerificationPurpose.PasswordRecovery,
            NormalizedEmail = normalized, CodeDigest = Hmac(OtpSecret(configuration), challengeId.ToString("N"), user.Id,
                VerificationPurpose.PasswordRecovery, normalized, code),
            CreatedAtUtc = now, ExpiresAtUtc = now.AddMinutes(settings.CodeLifetimeMinutes), DeliveryStatus = "Pending"
        };
        database.VerificationChallenges.Add(challenge);
        await database.SaveChangesAsync(cancellationToken);

        try
        {
            await emailSender.SendAsync(user.Email!, user.FullName ?? user.UserName ?? "AUREVIX user",
                "AUREVIX password recovery code", $"AUREVIX IMS password recovery code: {code}\nThis code expires in 5 minutes. Never share this code. If you did not request recovery, ignore this email.", cancellationToken);
            challenge.DeliveryStatus = "Sent";
            await database.SaveChangesAsync(cancellationToken);
        }
        catch
        {
            challenge.DeliveryStatus = "Failed";
            await database.SaveChangesAsync(cancellationToken);
            throw;
        }
        await audit.RecordAsync(audit.Create(AuditCode.PasswordRecoveryRequested, affectedUserId: user.Id), cancellationToken);
        return new RecoveryRequestResult(GenericMessage, challenge.Id.ToString("N"), settings.ResendCooldownSeconds);
    }

    public async Task<RecoveryVerifyResult> VerifyAsync(string challengeId, string code, IConfiguration configuration,
        CancellationToken cancellationToken)
    {
        if (!Guid.TryParseExact(challengeId, "N", out var id) || !System.Text.RegularExpressions.Regex.IsMatch(code, @"^\d{6}$"))
            return RecoveryVerifyResult.Failed("The verification code is invalid or expired.");
        var now = clock.GetUtcNow();
        await using var transaction = await database.Database.BeginTransactionAsync(cancellationToken);
        var challenge = await database.VerificationChallenges.Include(item => item.User).SingleOrDefaultAsync(item => item.Id == id, cancellationToken);
        if (challenge is null || challenge.Purpose != VerificationPurpose.PasswordRecovery || challenge.ConsumedAtUtc != null
            || challenge.InvalidatedAtUtc != null || challenge.ExpiresAtUtc <= now)
            return RecoveryVerifyResult.Failed("The verification code is invalid or expired.");
        if (!challenge.User.IsActive || challenge.User.EmailConfirmed != true || challenge.User.NormalizedEmail != challenge.NormalizedEmail)
            return RecoveryVerifyResult.Failed("The verification code is invalid or expired.");
        if (challenge.AttemptCount >= settings.MaxAttempts)
            return RecoveryVerifyResult.Failed("Too many attempts. Request a new code.");
        var digest = Hmac(OtpSecret(configuration), challenge.Id.ToString("N"), challenge.UserId,
            challenge.Purpose, challenge.NormalizedEmail, code);
        if (!FixedEqual(digest, challenge.CodeDigest))
        {
            challenge.AttemptCount++;
            await database.SaveChangesAsync(cancellationToken);
            await transaction.CommitAsync(cancellationToken);
            return RecoveryVerifyResult.Failed("The verification code is invalid or expired.");
        }

        challenge.AttemptCount++;
        challenge.ConsumedAtUtc = now;
        var ticketValue = RandomToken(32);
        var ticketId = Guid.NewGuid();
        var ticket = new PasswordResetTicket
        {
            Id = ticketId, UserId = challenge.UserId, TicketDigest = HashTicket(ticketValue),
            NormalizedEmail = challenge.NormalizedEmail, CreatedAtUtc = now, ExpiresAtUtc = now.AddMinutes(settings.TicketLifetimeMinutes)
        };
        database.PasswordResetTickets.Add(ticket);
        await database.SaveChangesAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);
        await audit.RecordAsync(audit.Create(AuditCode.PasswordRecoveryVerified, affectedUserId: challenge.UserId), cancellationToken);
        return RecoveryVerifyResult.Success(ticketValue, settings.TicketLifetimeMinutes * 60);
    }

    private static string HashTicket(string ticket) => Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(ticket)));

    public async Task<(bool Succeeded, string Error)> ResetAsync(string ticket, string newPassword,
        CancellationToken cancellationToken)
    {
        if (string.IsNullOrWhiteSpace(ticket) || !System.Text.RegularExpressions.Regex.IsMatch(newPassword, @".{1,1024}"))
            return (false, "The reset authorization is invalid or expired.");
        var digest = HashTicket(ticket); var now = clock.GetUtcNow();
        await using var transaction = await database.Database.BeginTransactionAsync(cancellationToken);
        var reset = await database.PasswordResetTickets.Include(item => item.User).SingleOrDefaultAsync(item => item.TicketDigest == digest, cancellationToken);
        if (reset is null || reset.ConsumedAtUtc != null || reset.ExpiresAtUtc <= now)
            return (false, "The reset authorization is invalid or expired.");
        var user = reset.User;
        if (!user.IsActive || user.TwoFactorEnabled || user.EmailConfirmed != true || user.NormalizedEmail != reset.NormalizedEmail)
            return (false, "Password reset is not currently available for this account.");

        var identityToken = await users.GeneratePasswordResetTokenAsync(user);
        var result = await users.ResetPasswordAsync(user, identityToken, newPassword);
        if (!result.Succeeded)
            return (false, "The new password does not meet the account password requirements.");
        reset.ConsumedAtUtc = now;
        await database.SaveChangesAsync(cancellationToken);
        await users.ResetAccessFailedCountAsync(user);
        await sessions.RevokeAllAsync(user.Id, cancellationToken);
        await transaction.CommitAsync(cancellationToken);
        await audit.RecordAsync(audit.Create(AuditCode.PasswordRecovered, affectedUserId: user.Id), cancellationToken);
        return (true, "Password updated successfully.");
    }
}

public sealed record RecoveryRequestResult(string Message, string? ChallengeId, int RetryAfterSeconds);
public sealed record RecoveryVerifyResult(bool Succeeded, string? ResetTicket, int? ExpiresInSeconds, string Message)
{
    public static RecoveryVerifyResult Success(string ticket, int seconds) => new(true, ticket, seconds, "Code verified.");
    public static RecoveryVerifyResult Failed(string message) => new(false, null, null, message);
}
