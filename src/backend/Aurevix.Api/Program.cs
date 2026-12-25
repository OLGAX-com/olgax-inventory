using Aurevix.Api.Auth;
using Aurevix.Api.Data;
using Aurevix.Api.Modules;
using Microsoft.EntityFrameworkCore;

public partial class Program
{
    public static async Task Main(string[] args)
    {
        var builder = WebApplication.CreateBuilder(args);

        // The sample data commands use the direct database connection. The API uses the pooled one.
        var connectionString = DatabaseConnectionSelector.Select(
            builder.Configuration,
            SetupCommands.UsesBranchSampleData(args)
                ? DatabaseConnectionPurpose.Direct
                : DatabaseConnectionPurpose.Runtime
        );
        builder.Services.AddDbContext<ApplicationDbContext>(options => options.UseNpgsql(connectionString));
        builder.Services.AddDataProtection();
        builder.Services.AddSingleton(TimeProvider.System);

        builder.AddAurevixAuthentication();
        builder.Services.AddAurevixRateLimits();
        builder.AddAurevixModules();

        builder.Services.AddControllers();
        builder.Services.AddProblemDetails();
        builder.Services.AddEndpointsApiExplorer();
        builder.Services.AddSwaggerGen();

        var app = builder.Build();
        app.UseExceptionHandler();

        if (await SetupCommands.TryRunFromArgumentsAsync(app, args, connectionString))
            return;
        await RoleSeeder.SeedAsync(app.Services);
        if (await SetupCommands.TryRunFromEnvironmentAsync(app))
            return;

        if (app.Environment.IsDevelopment())
        {
            app.UseSwagger();
            app.UseSwaggerUI();
        }
        app.UseHttpsRedirection();
        app.UseRouting();
        app.Use(
            async (context, next) =>
            {
                // Set before authentication, so a refused audit request is not cached either.
                if (context.Request.Path.StartsWithSegments("/api/admin/audit-events"))
                    context.Response.Headers.CacheControl = "no-store";
                await next(context);
            }
        );

        // The order matters: rate limits count per account, so the account must be known first.
        app.UseAuthentication();
        app.UseRateLimiter();
        app.UseAuthorization();
        app.MapControllers();

        app.Run();
    }
}
