using Npgsql;

namespace Aurevix.Api.Data;

public enum DatabaseConnectionPurpose
{
    Runtime,
    Direct,
}

public static class DatabaseConnectionSelector
{
    public static string Select(
        IConfiguration configuration,
        DatabaseConnectionPurpose purpose = DatabaseConnectionPurpose.Runtime
    )
    {
        var direct = purpose == DatabaseConnectionPurpose.Direct;
        var target = configuration["AUREVIX_DATABASE_TARGET"]?.Trim().ToLowerInvariant();
        var connectionName = target switch
        {
            null or "" or "local" => "DefaultConnection",
            "neon" => direct ? "NeonUnpooled" : "Neon",
            "neon-development" => direct ? "NeonDevelopmentUnpooled" : "NeonDevelopment",
            _ => throw new InvalidOperationException(
                "AUREVIX_DATABASE_TARGET must be 'local', 'neon', or 'neon-development'."
            ),
        };

        var connectionString = configuration.GetConnectionString(connectionName)
            ?? throw new InvalidOperationException($"ConnectionStrings:{connectionName} is not configured.");

        return target is "neon" or "neon-development" ? ConvertNeonUrl(connectionString) : connectionString;
    }

    private static string ConvertNeonUrl(string value)
    {
        if (!Uri.TryCreate(value, UriKind.Absolute, out var uri) || uri.Scheme is not ("postgres" or "postgresql"))
            throw new InvalidOperationException("Neon connection settings must use a PostgreSQL URL.");

        var userInfo = Uri.UnescapeDataString(uri.UserInfo);
        var separator = userInfo.IndexOf(':');
        var database = Uri.UnescapeDataString(uri.AbsolutePath.TrimStart('/'));
        if (separator < 1 || separator == userInfo.Length - 1 || string.IsNullOrWhiteSpace(database))
            throw new InvalidOperationException(
                "Neon connection settings must include a database, username, and password."
            );

        var builder = new NpgsqlConnectionStringBuilder
        {
            Host = uri.DnsSafeHost,
            Port = uri.IsDefaultPort ? 5432 : uri.Port,
            Database = database,
            Username = userInfo[..separator],
            Password = userInfo[(separator + 1)..],
            SslMode = SslMode.Require,
        };

        foreach (var part in uri.Query.TrimStart('?').Split('&', StringSplitOptions.RemoveEmptyEntries))
        {
            var equalsAt = part.IndexOf('=');
            if (equalsAt <= 0)
                throw new InvalidOperationException("Neon connection settings contain an invalid URL option.");

            var key = DecodeQueryPart(part[..equalsAt]).ToLowerInvariant();
            var option = DecodeQueryPart(part[(equalsAt + 1)..]);
            switch (key)
            {
                case "sslmode":
                    builder.SslMode = option.ToLowerInvariant() switch
                    {
                        "disable" => SslMode.Disable,
                        "allow" => SslMode.Allow,
                        "prefer" => SslMode.Prefer,
                        "require" => SslMode.Require,
                        "verify-ca" => SslMode.VerifyCA,
                        "verify-full" => SslMode.VerifyFull,
                        _ => throw new InvalidOperationException(
                            "Neon connection settings specify an unsupported TLS mode."
                        ),
                    };
                    break;
                case "channel_binding":
                    builder["Channel Binding"] = option;
                    break;
                case "application_name":
                    builder.ApplicationName = option;
                    break;
                case "connect_timeout":
                    builder.Timeout = int.Parse(option, System.Globalization.CultureInfo.InvariantCulture);
                    break;
                case "target_session_attrs":
                    builder["Target Session Attributes"] = option;
                    break;
                default:
                    throw new InvalidOperationException(
                        $"Neon connection settings include an unsupported URL option: {key}."
                    );
            }
        }

        return builder.ConnectionString;
    }

    private static string DecodeQueryPart(string value) => Uri.UnescapeDataString(value.Replace('+', ' '));
}
