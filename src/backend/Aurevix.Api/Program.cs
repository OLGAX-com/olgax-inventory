using System.Security.Claims;
using System.Text;
using System.Threading.RateLimiting;
using Aurevix.Api.Auth;
using Aurevix.Api.Data;
using Aurevix.Api.Modules.Admin.Dashboard;
using Aurevix.Api.Modules.Purchasing.Notifications;
using Aurevix.Api.Modules.Purchasing.Opportunities;
using Aurevix.Api.Modules.Purchasing.Orders;
using Aurevix.Api.Modules.Purchasing.Preferences;
using Aurevix.Api.Modules.Purchasing.Quotations;
using Aurevix.Api.Modules.Supplier;
using Aurevix.Api.Modules.Warehouse;
using Aurevix.Api.Modules.Warehouse.Kpi;
using Aurevix.Api.Shared.Chat.Contracts;
using Aurevix.Api.Shared.Chat.Services;
using Aurevix.Api.Shared.Email;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.IdentityModel.Tokens;

public partial class Program
{
    public static async Task Main(string[] args)
    {
        var builder = WebApplication.CreateBuilder(args);

        // ========================================
        // 1. PostgreSQL Database Connection
        // ========================================

        var branchSampleCommand =
            args.Contains("--seed-branch-sample-data") || args.Contains("--reset-branch-sample-data");
        var connectionPurpose = branchSampleCommand
            ? DatabaseConnectionPurpose.Direct
            : DatabaseConnectionPurpose.Runtime;
        var connectionString = DatabaseConnectionSelector.Select(builder.Configuration, connectionPurpose);

        builder.Services.AddDbContext<ApplicationDbContext>(options => options.UseNpgsql(connectionString));

        // ========================================
        // 2. Data Protection
        // ========================================

        builder.Services.AddDataProtection();

        // ========================================
        // 3. ASP.NET Core Identity
        // ========================================

        builder
            .Services.AddIdentityCore<ApplicationUser>(options =>
            {
                // Password requirements
                options.Password.RequireDigit = true;
                options.Password.RequireLowercase = true;
                options.Password.RequireUppercase = true;
                options.Password.RequireNonAlphanumeric = true;
                options.Password.RequiredLength = 8;

                // User settings
                options.User.RequireUniqueEmail = false;

                // Account lockout
                options.Lockout.DefaultLockoutTimeSpan = TimeSpan.FromMinutes(15);

                options.Lockout.MaxFailedAccessAttempts = 5;
                options.Lockout.AllowedForNewUsers = true;
            })
            .AddRoles<IdentityRole>()
            .AddEntityFrameworkStores<ApplicationDbContext>()
            .AddDefaultTokenProviders();

        // ========================================
        // 4. JWT Configuration
        // ========================================

        var jwt = JwtSettings.Read(builder.Configuration);
        builder.Services.AddSingleton(jwt);
        builder.Services.AddSingleton(TimeProvider.System);
        builder.Services.AddSingleton<LoginFailureWork>();
        builder.Services.AddScoped<AuthenticationSessionService>();
        builder.Services.AddScoped<AuditEventWriter>();
        builder.Services.AddScoped<AuditEventQuery>();
        builder.Services.AddSingleton<AuditRejectionBudget>();
        builder.Services.AddSingleton<IAuthorizationMiddlewareResultHandler, AdminAuthorizationAuditHandler>();
        builder.Services.Configure<EmailSettings>(builder.Configuration.GetSection("Email:Smtp"));
        builder.Services.Configure<RecoverySettings>(builder.Configuration.GetSection("Email:PasswordRecovery"));
        builder.Services.AddScoped<RecoveryService>();
        builder.Services.AddScoped<VerificationCodeService>();
        builder.Services.AddScoped<EmailVerificationService>();
        if (builder.Environment.IsEnvironment("Testing"))
            builder.Services.AddSingleton<IAurevixEmailSender, TestEmailSender>();
        else
            builder.Services.AddScoped<IAurevixEmailSender, SmtpEmailSender>();

        // ========================================
        // 5. JWT Authentication
        // ========================================

        builder
            .Services.AddAuthentication(JwtBearerDefaults.AuthenticationScheme)
            .AddJwtBearer(options =>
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
                    ValidAlgorithms = new[] { SecurityAlgorithms.HmacSha256 },
                    ClockSkew = TimeSpan.FromMinutes(1),

                    RoleClaimType = ClaimTypes.Role,
                    NameClaimType = ClaimTypes.Name,
                };
                options.Events = new JwtBearerEvents
                {
                    OnMessageReceived = context =>
                    {
                        if (
                            context.Request.Path == "/api/auth/branch-session"
                            && HttpMethods.IsPost(context.Request.Method)
                            && context.Request.Headers["X-Aurevix-Restore"] == "1"
                            && !context.Request.Headers.ContainsKey("Authorization")
                            && context.Request.Cookies.TryGetValue(
                                Aurevix.Api.Controllers.AuthController.BranchCookie,
                                out var token
                            )
                        )
                            context.Token = token;
                        else if (
                            context.Request.Path == "/api/auth/warehouse-session"
                            && HttpMethods.IsPost(context.Request.Method)
                            && context.Request.Headers["X-Aurevix-Restore"] == "1"
                            && !context.Request.Headers.ContainsKey("Authorization")
                            && context.Request.Cookies.TryGetValue(
                                Aurevix.Api.Controllers.AuthController.WarehouseCookie,
                                out var whToken
                            )
                        )
                            context.Token = whToken;
                        else if (
                            context.Request.Path == "/api/auth/supplier-session"
                            && HttpMethods.IsPost(context.Request.Method)
                            && context.Request.Headers["X-Aurevix-Restore"] == "1"
                            && !context.Request.Headers.ContainsKey("Authorization")
                            && context.Request.Cookies.TryGetValue(
                                Aurevix.Api.Controllers.AuthController.SupplierCookie,
                                out var supplierToken
                            )
                        )
                            context.Token = supplierToken;
                        else if (
                            context.Request.Path == "/api/auth/purchasing-session"
                            && HttpMethods.IsPost(context.Request.Method)
                            && context.Request.Headers["X-Aurevix-Restore"] == "1"
                            && !context.Request.Headers.ContainsKey("Authorization")
                            && context.Request.Cookies.TryGetValue(
                                Aurevix.Api.Controllers.AuthController.PurchasingCookie,
                                out var purchasingToken
                            )
                        )
                            context.Token = purchasingToken;
                        else if (
                            context.Request.Path == "/api/auth/admin-session"
                            && HttpMethods.IsPost(context.Request.Method)
                            && context.Request.Headers["X-Aurevix-Restore"] == "1"
                            && !context.Request.Headers.ContainsKey("Authorization")
                            && context.Request.Cookies.TryGetValue(
                                Aurevix.Api.Controllers.AuthController.AdminCookie,
                                out var adminToken
                            )
                        )
                            context.Token = adminToken;
                        return Task.CompletedTask;
                    },
                    OnTokenValidated = async context =>
                    {
                        var sessions =
                            context.HttpContext.RequestServices.GetRequiredService<AuthenticationSessionService>();
                        var allowSetup =
                            context.HttpContext.GetEndpoint()?.Metadata.GetMetadata<AllowSetupAttribute>() != null;
                        if (
                            !await sessions.ValidateAsync(
                                context.Principal!,
                                context.HttpContext.RequestAborted,
                                allowSetup
                            )
                        )
                            context.Fail("Invalid authentication session.");
                    },
                };
            });

        // ========================================
        // 6. Role-Based Authorization
        // ========================================

        builder.Services.AddAuthorization(options =>
        {
            options.AddPolicy(AuthenticationPolicies.AdminAccess, policy =>
                policy
                    .AddAuthenticationSchemes(JwtBearerDefaults.AuthenticationScheme)
                    .RequireAuthenticatedUser()
                    .RequireRole("Admin")
            );
        });

        builder.Services.AddRateLimiter(options =>
        {
            options.RejectionStatusCode = StatusCodes.Status429TooManyRequests;
            options.AddPolicy(AuthenticationPolicies.LoginRateLimit, context =>
                RateLimitPartition.GetFixedWindowLimiter(
                    context.Connection.RemoteIpAddress?.ToString() ?? "unknown",
                    _ => new FixedWindowRateLimiterOptions
                    {
                        PermitLimit = 10,
                        Window = TimeSpan.FromMinutes(1),
                        QueueLimit = 0,
                        AutoReplenishment = true,
                    }
                )
            );
            options.AddPolicy(AuthenticationPolicies.VerificationRateLimit, context =>
                RateLimitPartition.GetFixedWindowLimiter(
                    context.Connection.RemoteIpAddress?.ToString() ?? "unknown",
                    _ => new FixedWindowRateLimiterOptions
                    {
                        PermitLimit = 30,
                        Window = TimeSpan.FromMinutes(5),
                        QueueLimit = 0,
                    }
                )
            );
            options.AddPolicy(AuthenticationPolicies.PasswordChangeRateLimit, context =>
                RateLimitPartition.GetFixedWindowLimiter(
                    context.User.FindFirstValue(ClaimTypes.NameIdentifier)
                        ?? context.Connection.RemoteIpAddress?.ToString()
                        ?? "unknown",
                    _ => new FixedWindowRateLimiterOptions
                    {
                        PermitLimit = 5,
                        Window = TimeSpan.FromMinutes(15),
                        QueueLimit = 0,
                        AutoReplenishment = true,
                    }
                )
            );
            options.AddPolicy(AuthenticationPolicies.AuditReadRateLimit, context => AccountLimit(context, 120));
            options.AddPolicy(AuthenticationPolicies.ProfileUpdateRateLimit, context => AccountLimit(context, 30));
            options.AddPolicy(AuthenticationPolicies.AdminMasterDataWriteRateLimit, context =>
                AccountLimit(context, 60)
            );
            options.AddPolicy(ChatRateLimitPolicy.Api, context => AccountLimit(context, 120));
            options.AddPolicy(ChatRateLimitPolicy.ContactSearch, context => AccountLimit(context, 30));
            static RateLimitPartition<string> AccountLimit(HttpContext context, int permits) =>
                RateLimitPartition.GetFixedWindowLimiter(
                    context.User.FindFirstValue(ClaimTypes.NameIdentifier) ?? "anonymous",
                    _ => new FixedWindowRateLimiterOptions
                    {
                        PermitLimit = permits,
                        Window = TimeSpan.FromMinutes(1),
                        QueueLimit = 0,
                        AutoReplenishment = true,
                    }
                );
            options.OnRejected = async (context, cancellationToken) =>
            {
                if (context.Lease.TryGetMetadata(MetadataName.RetryAfter, out var retryAfter))
                    context.HttpContext.Response.Headers.RetryAfter = Math.Ceiling(retryAfter.TotalSeconds)
                        .ToString(System.Globalization.CultureInfo.InvariantCulture);
                await context.HttpContext.Response.WriteAsJsonAsync(
                    new { message = "Too many requests. Please wait and try again." },
                    cancellationToken
                );
            };
        });

        // ========================================
        // 7. API Services
        // ========================================

        builder.Services.AddSingleton<WarehouseKpiCalculationService>();
        builder.Services.AddScoped<WarehouseWorkspaceService>();
        builder.Services.AddScoped<WarehouseWorkflowService>();
        builder.Services.AddScoped<WarehouseLiveKpiService>();
        builder.Services.AddScoped<SupplierDirectory>();
        builder.Services.AddScoped<PurchasingEmailOutboxService>();
        builder.Services.AddScoped<EmailOutboxDeliveryService>();
        builder.Services.AddScoped<SupplierPortalService>();
        builder.Services.AddScoped<SupplierOfferService>();
        builder.Services.AddScoped<PurchaseOrderService>();
        builder.Services.AddScoped<PurchasingWarehouseReceiptService>();
        builder.Services.AddScoped<PurchasingQuotationService>();
        builder.Services.AddScoped<PurchasingPreferenceService>();
        builder.Services.AddScoped<AdminDashboardService>();
        builder.Services.AddScoped<ChatService>();
        if (!builder.Environment.IsEnvironment("Testing"))
            builder.Services.AddHostedService<EmailOutboxDeliveryWorker>();
        builder.Services.AddScoped<IPurchasingReferenceCatalog, SupplierPurchasingCatalog>();
        builder.Services.AddScoped<PurchasingDemandService>();
        builder.Services.AddScoped<PurchasingLowStockOpportunityService>();
        builder.Services.AddControllers();
        builder.Services.AddProblemDetails();
        builder.Services.AddEndpointsApiExplorer();
        builder.Services.AddSwaggerGen();

        // ========================================
        // 8. Build Application
        // ========================================

        var app = builder.Build();
        app.UseExceptionHandler();

        if (args.Contains("--provision-supplier"))
        {
            await SupplierBootstrap.RunAsync(app, connectionString);
            return;
        }

        if (args.Contains("--branch-locations") || args.Contains("--provision-branch-tests"))
        {
            await Aurevix.Api.Modules.Branch.BranchDevAccounts.Run(app, args.Contains("--branch-locations"));
            return;
        }
        if (args.Contains("--seed-branch-sample-data") || args.Contains("--reset-branch-sample-data"))
        {
            if (args.Contains("--seed-branch-sample-data") && args.Contains("--reset-branch-sample-data"))
                throw new InvalidOperationException("Choose either seed or reset, not both.");
            var selectors = args.Select((value, index) => (value, index))
                .Where(x => x.value == "--branch-code")
                .ToArray();
            if (
                selectors.Length != 1
                || selectors[0].index + 1 >= args.Length
                || args[selectors[0].index + 1].StartsWith("--", StringComparison.Ordinal)
            )
                throw new InvalidOperationException(
                    "Provide exactly one --branch-code BR-TEST-01|BR-TEST-02 selector."
                );
            var branchCode = args[selectors[0].index + 1];
            var dryRun = args.Contains("--dry-run");
            var reset = args.Contains("--reset-branch-sample-data");
            if (!reset && dryRun)
                throw new InvalidOperationException("--dry-run is supported only with --reset-branch-sample-data.");
            if (reset && dryRun == args.Contains("--confirm-reset"))
                throw new InvalidOperationException("Run reset with exactly one of --dry-run or --confirm-reset.");
            await Aurevix.Api.Modules.Branch.BranchSampleData.Run(app, reset, branchCode, dryRun, connectionString);
            return;
        }

        // Seed the seven system roles
        await RoleSeeder.SeedAsync(app.Services);

        // One-time Admin bootstrap - Development only
        if (Environment.GetEnvironmentVariable("AUREVIX_SEED_ADMIN") == "1")
        {
            if (!app.Environment.IsDevelopment())
            {
                throw new InvalidOperationException("Admin bootstrap is allowed only in Development.");
            }

            await AdminSeeder.SeedAsync(app.Services);
            return;
        }

        // One-time development user creation
        if (Environment.GetEnvironmentVariable("AUREVIX_SEED_USER") == "1")
        {
            if (!app.Environment.IsDevelopment())
            {
                throw new InvalidOperationException("User bootstrap is allowed only in Development.");
            }

            await DevUserSeeder.SeedAsync(app.Services);
            return;
        }

        // Development-only password reset
        if (Environment.GetEnvironmentVariable("AUREVIX_RESET_PASSWORD") == "1")
        {
            if (!app.Environment.IsDevelopment())
            {
                throw new InvalidOperationException("Password reset bootstrap is Development only.");
            }

            await DevPasswordReset.ResetAsync(app.Services);
            return;
        }

        // Development-only Admin password reset
        if (Environment.GetEnvironmentVariable("AUREVIX_RESET_ADMIN_PASSWORD") == "1")
        {
            if (!app.Environment.IsDevelopment())
            {
                throw new InvalidOperationException("Admin password reset bootstrap is allowed only in Development.");
            }

            await DevAdminPasswordReset.ResetAsync(app.Services);
            return;
        }

        // Development-only existing non-Admin user password reset
        if (Environment.GetEnvironmentVariable("AUREVIX_RESET_EXISTING_USER") == "1")
        {
            if (!app.Environment.IsDevelopment())
            {
                throw new InvalidOperationException(
                    "Existing-user password reset bootstrap is allowed only in Development."
                );
            }

            await DevExistingUserPasswordReset.ResetAsync(app.Services);
            return;
        }

        // ========================================
        // 9. HTTP Pipeline
        // ========================================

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
                if (context.Request.Path.StartsWithSegments("/api/admin/audit-events"))
                    context.Response.Headers.CacheControl = "no-store";
                await next(context);
            }
        );

        // JWT Authentication must run first
        app.UseAuthentication();

        // Endpoint rate limits can now key authenticated actions by the current user.
        app.UseRateLimiter();

        // Authorization checks the user roles
        app.UseAuthorization();

        app.MapControllers();

        // ========================================
        // 10. Run Application
        // ========================================

        app.Run();
    }
}
