using Aurevix.Api.Auth;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Npgsql;

namespace Aurevix.Api.Data;

public static class SupplierBootstrap
{
    public static async Task RunAsync(WebApplication app, string connection)
    {
        var target = app.Configuration["AUREVIX_DATABASE_TARGET"];
        var local =
            target == "local"
            && new NpgsqlConnectionStringBuilder(connection).Host is "localhost" or "127.0.0.1" or "::1";
        if (!app.Environment.IsDevelopment() || (target != "neon-development" && !local))
            throw new InvalidOperationException(
                "Supplier provisioning requires the development database or explicit local testing."
            );

        var username = Environment.GetEnvironmentVariable("AUREVIX_NEW_USERNAME")?.Trim();
        if (string.IsNullOrWhiteSpace(username) || username.Length > 256)
            throw new InvalidOperationException("Set AUREVIX_NEW_USERNAME to the development username.");

        using var scope = app.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
        if ((await db.Database.GetPendingMigrationsAsync()).Any())
            throw new InvalidOperationException("Apply the reviewed development migrations before provisioning.");

        var users = scope.ServiceProvider.GetRequiredService<UserManager<ApplicationUser>>();
        var existing = await users.FindByNameAsync(username);
        if (existing != null)
        {
            if (
                !existing.IsActive
                || existing.AccountSetup != AccountSetupState.Complete
                || await users.IsLockedOutAsync(existing)
                || await users.GetRolesAsync(existing) is not [SystemRoles.Supplier]
            )
                throw new InvalidOperationException("Existing account is not an available Supplier. Nothing changed.");
            Console.WriteLine("Active Supplier already exists. Credentials and account data unchanged.");
            return;
        }

        Console.Write("Initial development password (hidden): ");
        var password = ReadPassword();
        await RoleSeeder.SeedAsync(app.Services);
        await using var transaction = await db.Database.BeginTransactionAsync();
        var account = new ApplicationUser
        {
            UserName = username,
            LockoutEnabled = true,
            IsActive = true,
        };
        var created = await users.CreateAsync(account, password);
        if (!created.Succeeded || !(await users.AddToRoleAsync(account, SystemRoles.Supplier)).Succeeded)
            throw new InvalidOperationException(
                "Creation failed. Check username availability and Identity password requirements."
            );
        await transaction.CommitAsync();
        Console.WriteLine("Development Supplier created.");
    }

    private static string ReadPassword()
    {
        if (Console.IsInputRedirected)
            return Console.ReadLine() ?? "";
        var value = new System.Text.StringBuilder();
        while (true)
        {
            var key = Console.ReadKey(intercept: true);
            if (key.Key == ConsoleKey.Enter)
            {
                Console.WriteLine();
                return value.ToString();
            }
            if (key.Key == ConsoleKey.Backspace && value.Length > 0)
                value.Length--;
            else if (!char.IsControl(key.KeyChar))
                value.Append(key.KeyChar);
        }
    }
}
