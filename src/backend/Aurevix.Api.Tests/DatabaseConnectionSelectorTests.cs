using Aurevix.Api.Data;
using Microsoft.Extensions.Configuration;
using Npgsql;
using Xunit;

namespace Aurevix.Api.Tests;

public sealed class DatabaseConnectionSelectorTests
{
    [Fact]
    public void DefaultsToTheExistingLocalConnection()
    {
        var configuration = Configuration(new Dictionary<string, string?>
        {
            ["ConnectionStrings:DefaultConnection"] = "Host=local;Database=aurevix",
            ["ConnectionStrings:Neon"] = "Host=neon-pooled;Database=aurevix",
            ["ConnectionStrings:NeonUnpooled"] = "Host=neon-direct;Database=aurevix",
            ["ConnectionStrings:NeonDevelopment"] = "Host=dev-pooled;Database=aurevix",
            ["ConnectionStrings:NeonDevelopmentUnpooled"] = "Host=dev-direct;Database=aurevix",
        });

        Assert.Equal("Host=local;Database=aurevix", DatabaseConnectionSelector.Select(configuration));
        Assert.Equal("Host=local;Database=aurevix", DatabaseConnectionSelector.Select(configuration, forMigrations: true));
    }

    [Fact]
    public void NeonDevelopmentRuntimeUsesPooledConnectionAndDesignTimeUsesDirectConnection()
    {
        var configuration = Configuration(new Dictionary<string, string?>
        {
            ["AUREVIX_DATABASE_TARGET"] = "neon-development",
            ["ConnectionStrings:DefaultConnection"] = "Host=local;Database=aurevix",
            ["ConnectionStrings:NeonDevelopment"] = "postgresql://test_owner:test-password@ep-example-pooler.neon.tech:5432/aurevix?sslmode=require",
            ["ConnectionStrings:NeonDevelopmentUnpooled"] = "postgresql://test_owner:direct-test-password@ep-example.neon.tech:5432/aurevix?sslmode=require",
        });

        var pooled = new NpgsqlConnectionStringBuilder(DatabaseConnectionSelector.Select(configuration));
        var direct = new NpgsqlConnectionStringBuilder(DatabaseConnectionSelector.Select(configuration, forMigrations: true));

        Assert.Contains("-pooler", pooled.Host);
        Assert.Equal("ep-example.neon.tech", direct.Host);
        Assert.Equal("test-password", pooled.Password);
        Assert.Equal("direct-test-password", direct.Password);
        Assert.Equal(SslMode.Require, pooled.SslMode);
        Assert.Equal(SslMode.Require, direct.SslMode);
    }

    [Fact]
    public void NeonRuntimeUsesPooledConnectionAndDesignTimeUsesDirectConnection()
    {
        var configuration = Configuration(new Dictionary<string, string?>
        {
            ["AUREVIX_DATABASE_TARGET"] = "NeOn",
            ["ConnectionStrings:DefaultConnection"] = "Host=local;Database=aurevix",
            ["ConnectionStrings:Neon"] = "postgresql://test_owner:test%3Bpass%22word@ep-example-pooler.neon.tech:5432/aurevix?sslmode=require&channel_binding=require",
            ["ConnectionStrings:NeonUnpooled"] = "postgresql://test_owner:direct-test-password@ep-example.neon.tech:5432/aurevix?sslmode=require",
        });

        var pooled = new NpgsqlConnectionStringBuilder(DatabaseConnectionSelector.Select(configuration));
        var direct = new NpgsqlConnectionStringBuilder(DatabaseConnectionSelector.Select(configuration, forMigrations: true));

        Assert.Contains("-pooler", pooled.Host);
        Assert.Equal("ep-example.neon.tech", direct.Host);
        Assert.Equal("test;pass\"word", pooled.Password);
        Assert.Equal(SslMode.Require, pooled.SslMode);
        Assert.Equal("require", pooled["Channel Binding"]?.ToString()?.ToLowerInvariant());
        Assert.Equal("direct-test-password", direct.Password);
    }

    [Fact]
    public void RejectsUnsupportedTargetsAndMissingNeonSettings()
    {
        var unsupported = Configuration(new Dictionary<string, string?>
        {
            ["AUREVIX_DATABASE_TARGET"] = "shared",
        });
        Assert.Throws<InvalidOperationException>(() => DatabaseConnectionSelector.Select(unsupported));

        var missingNeon = Configuration(new Dictionary<string, string?>
        {
            ["AUREVIX_DATABASE_TARGET"] = "neon",
        });
        Assert.Throws<InvalidOperationException>(() => DatabaseConnectionSelector.Select(missingNeon));
    }

    private static IConfiguration Configuration(IDictionary<string, string?> settings) =>
        new ConfigurationBuilder().AddInMemoryCollection(settings).Build();
}
