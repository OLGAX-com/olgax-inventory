using System.Security.Cryptography;
using System.Text;
using Aurevix.Api.Data;
using Microsoft.EntityFrameworkCore;

namespace Aurevix.Api.Auth;

public sealed class EmailVerificationService(ApplicationDbContext database, Microsoft.AspNetCore.Identity.UserManager<ApplicationUser> users,
    IAurevixEmailSender emailSender, TimeProvider clock)
{
    private static string Digest(string secret, Guid id, string userId, VerificationPurpose purpose, string email, string code)
    {
        using var hmac = new HMACSHA256(Encoding.UTF8.GetBytes(secret));
        return Convert.ToHexString(hmac.ComputeHash(Encoding.UTF8.GetBytes($"{id:N}|{userId}|{purpose}|{email}|{code}")));
    }

    public async Task<string?> SendAsync(ApplicationUser user, string secret, CancellationToken cancellationToken)
    {
        if (string.IsNullOrWhiteSpace(user.Email) || string.IsNullOrWhiteSpace(user.NormalizedEmail)) return null;
        await database.VerificationChallenges.Where(challenge => challenge.UserId == user.Id
            && challenge.Purpose == VerificationPurpose.EmailVerification && challenge.ConsumedAtUtc == null
            && challenge.InvalidatedAtUtc == null).ExecuteUpdateAsync(set => set.SetProperty(challenge => challenge.InvalidatedAtUtc, clock.GetUtcNow()), cancellationToken);
        var code = RandomNumberGenerator.GetInt32(100000, 1000000).ToString("D6");
        var id = Guid.NewGuid(); var now = clock.GetUtcNow();
        var challenge = new VerificationChallenge
        {
            Id = id, UserId = user.Id, Purpose = VerificationPurpose.EmailVerification,
            NormalizedEmail = user.NormalizedEmail, CodeDigest = Digest(secret, id, user.Id, VerificationPurpose.EmailVerification, user.NormalizedEmail, code),
            CreatedAtUtc = now, ExpiresAtUtc = now.AddMinutes(5), DeliveryStatus = "Pending"
        };
        database.VerificationChallenges.Add(challenge);
        await database.SaveChangesAsync(cancellationToken);
        await emailSender.SendAsync(user.Email, user.FullName ?? user.UserName ?? "AUREVIX user",
            "Verify your AUREVIX work email", $"AUREVIX IMS email verification code: {code}\nThis code expires in 5 minutes. Never share this code. If you did not request this, ignore this email.", cancellationToken);
        challenge.DeliveryStatus = "Sent";
        await database.SaveChangesAsync(cancellationToken);
        return challenge.Id.ToString("N");
    }
}
