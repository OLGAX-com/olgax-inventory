using System.Security.Claims;
using System.Text;
using Aurevix.Api.Data;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Identity;
using Microsoft.IdentityModel.Tokens;

namespace Aurevix.Api.Auth;

/// <summary>Registers accounts, password rules, tokens and roles. Program.cs calls this once.</summary>
public static class AuthenticationSetup
{
    public static void AddAurevixAuthentication(this WebApplicationBuilder builder)
    {
        var services = builder.Services;
        var jwt = JwtSettings.Read(builder.Configuration);

        AddAccounts(services);
        AddAccountServices(builder);
        services.AddSingleton(jwt);
        services
            .AddAuthentication(JwtBearerDefaults.AuthenticationScheme)
            .AddJwtBearer(options => ConfigureTokens(options, jwt));
        services
            .AddAuthorizationBuilder()
            .AddPolicy(AuthenticationPolicies.AdminAccess, policy =>
                policy
                    .AddAuthenticationSchemes(JwtBearerDefaults.AuthenticationScheme)
                    .RequireAuthenticatedUser()
                    .RequireRole(SystemRoles.Admin)
            );
    }

    private static void AddAccounts(IServiceCollection services) =>
        services
            .AddIdentityCore<ApplicationUser>(options =>
            {
                options.Password.RequireDigit = true;
                options.Password.RequireLowercase = true;
                options.Password.RequireUppercase = true;
                options.Password.RequireNonAlphanumeric = true;
                options.Password.RequiredLength = AccountLimits.MinimumPasswordLength;

                // Old accounts may share an address. EmailAddressGuard checks new addresses instead.
                options.User.RequireUniqueEmail = false;

                options.Lockout.DefaultLockoutTimeSpan = AccountLimits.LockoutTime;
                options.Lockout.MaxFailedAccessAttempts = AccountLimits.FailedSignIns;
                options.Lockout.AllowedForNewUsers = true;
            })
            .AddRoles<IdentityRole>()
            .AddEntityFrameworkStores<ApplicationDbContext>()
            .AddDefaultTokenProviders();

    private static void AddAccountServices(WebApplicationBuilder builder)
    {
        var services = builder.Services;
        services.AddSingleton<LoginFailureWork>();
        services.AddScoped<AuthenticationSessionService>();
        services.AddScoped<AuditEventWriter>();
        services.AddScoped<AuditEventQuery>();
        services.AddSingleton<AuditRejectionBudget>();
        services.AddSingleton<IAuthorizationMiddlewareResultHandler, AdminAuthorizationAuditHandler>();
        services.Configure<EmailSettings>(builder.Configuration.GetSection("Email:Smtp"));
        services.Configure<RecoverySettings>(builder.Configuration.GetSection("Email:PasswordRecovery"));
        services.AddScoped<RecoveryService>();
        services.AddScoped<VerificationCodeService>();
        services.AddScoped<EmailVerificationService>();
        if (builder.Environment.IsEnvironment("Testing"))
            services.AddSingleton<IAurevixEmailSender, TestEmailSender>();
        else
            services.AddScoped<IAurevixEmailSender, SmtpEmailSender>();
    }

    private static void ConfigureTokens(JwtBearerOptions options, JwtSettings jwt)
    {
        options.SaveToken = false;
        options.IncludeErrorDetails = false;
        options.TokenValidationParameters = new TokenValidationParameters
        {
            ValidateIssuer = true,
            ValidIssuer = jwt.Issuer,
            ValidateAudience = true,
            ValidAudience = jwt.Audience,
            ValidateIssuerSigningKey = true,
            IssuerSigningKey = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(jwt.Key)),
            ValidateLifetime = true,
            RequireExpirationTime = true,
            RequireSignedTokens = true,
            ValidAlgorithms = [SecurityAlgorithms.HmacSha256],
            ClockSkew = TimeSpan.FromMinutes(1),
            RoleClaimType = ClaimTypes.Role,
            NameClaimType = ClaimTypes.Name,
        };
        options.Events = new JwtBearerEvents
        {
            OnMessageReceived = context =>
            {
                // Only a restore request may use a cookie. Every other request needs the bearer header.
                if (SessionCookies.ReadRestoreToken(context.Request) is { } token)
                    context.Token = token;
                return Task.CompletedTask;
            },
            OnTokenValidated = async context =>
            {
                // A valid signature is not enough: the session may be signed out or the account changed.
                var sessions = context.HttpContext.RequestServices.GetRequiredService<AuthenticationSessionService>();
                var allowSetup = context.HttpContext.GetEndpoint()?.Metadata.GetMetadata<AllowSetupAttribute>() != null;
                if (!await sessions.ValidateAsync(context.Principal!, context.HttpContext.RequestAborted, allowSetup))
                    context.Fail("Invalid authentication session.");
            },
        };
    }
}
