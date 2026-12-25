using System.Text;

namespace Aurevix.Api.Auth;

// A class avoids a record's generated ToString exposing the signing key.
public sealed class JwtSettings(string key, string issuer, string audience)
{
    public string Key { get; } = key;
    public string Issuer { get; } = issuer;
    public string Audience { get; } = audience;

    public static JwtSettings Read(IConfiguration configuration)
    {
        var key = configuration["Jwt:Key"];
        var issuer = configuration["Jwt:Issuer"];
        var audience = configuration["Jwt:Audience"];
        if (
            string.IsNullOrWhiteSpace(key)
            || Encoding.UTF8.GetByteCount(key) < 32
            || string.IsNullOrWhiteSpace(issuer)
            || string.IsNullOrWhiteSpace(audience)
        )
            throw new InvalidOperationException("JWT key (at least 32 bytes), issuer and audience must be configured.");
        return new JwtSettings(key, issuer, audience);
    }
}
