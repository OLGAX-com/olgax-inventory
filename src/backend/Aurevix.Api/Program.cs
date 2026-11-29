
using Aurevix.Api.Auth;
using Aurevix.Api.Data;
using Aurevix.Api.Modules.Warehouse.Kpi;

using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.IdentityModel.Tokens;

using System.Security.Claims;
using System.Text;

var builder = WebApplication.CreateBuilder(args);

// ========================================
// 1. PostgreSQL Database Connection
// ========================================

var connectionString = builder.Configuration
    .GetConnectionString("DefaultConnection")
    ?? throw new InvalidOperationException(
        "Database connection string not found."
    );

builder.Services.AddDbContext<ApplicationDbContext>(
    options => options.UseNpgsql(connectionString)
);

// ========================================
// 2. Data Protection
// ========================================

builder.Services.AddDataProtection();

// ========================================
// 3. ASP.NET Core Identity
// ========================================

builder.Services
    .AddIdentityCore<ApplicationUser>(options =>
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
        options.Lockout.DefaultLockoutTimeSpan =
            TimeSpan.FromMinutes(15);

        options.Lockout.MaxFailedAccessAttempts = 5;
        options.Lockout.AllowedForNewUsers = true;
    })
    .AddRoles<IdentityRole>()
    .AddEntityFrameworkStores<ApplicationDbContext>()
    .AddDefaultTokenProviders();

// ========================================
// 4. JWT Configuration
// ========================================

var jwtKey = builder.Configuration["Jwt:Key"]
    ?? throw new InvalidOperationException(
        "JWT secret key not configured."
    );

var jwtIssuer = builder.Configuration["Jwt:Issuer"]
    ?? throw new InvalidOperationException(
        "JWT issuer not configured."
    );

var jwtAudience = builder.Configuration["Jwt:Audience"]
    ?? throw new InvalidOperationException(
        "JWT audience not configured."
    );

if (Encoding.UTF8.GetByteCount(jwtKey) < 32)
{
    throw new InvalidOperationException(
        "JWT key must be at least 32 bytes."
    );
}

// ========================================
// 5. JWT Authentication
// ========================================

builder.Services
    .AddAuthentication(
        JwtBearerDefaults.AuthenticationScheme
    )
    .AddJwtBearer(options =>
    {
        options.TokenValidationParameters =
            new TokenValidationParameters
            {
                ValidateIssuer = true,
                ValidIssuer = jwtIssuer,

                ValidateAudience = true,
                ValidAudience = jwtAudience,

                ValidateIssuerSigningKey = true,
                IssuerSigningKey =
                    new SymmetricSecurityKey(
                        Encoding.UTF8.GetBytes(jwtKey)
                    ),

                ValidateLifetime = true,
                ClockSkew = TimeSpan.FromMinutes(1),

                RoleClaimType = ClaimTypes.Role,
                NameClaimType = ClaimTypes.Name
            };
    });

// ========================================
// 6. Role-Based Authorization
// ========================================

builder.Services.AddAuthorization();

// ========================================
// 7. API Services
// ========================================

builder.Services.AddSingleton<WarehouseKpiCalculationService>();
builder.Services.AddControllers();
builder.Services.AddEndpointsApiExplorer();
builder.Services.AddSwaggerGen();

// ========================================
// 8. Build Application
// ========================================

var app = builder.Build();

// Seed the seven system roles
await RoleSeeder.SeedAsync(app.Services);

// One-time Admin bootstrap - Development only
if (Environment.GetEnvironmentVariable(
        "AUREVIX_SEED_ADMIN") == "1")
{
    if (!app.Environment.IsDevelopment())
    {
        throw new InvalidOperationException(
            "Admin bootstrap is allowed only in Development.");
    }

    await AdminSeeder.SeedAsync(app.Services);
    return;
}

// One-time development user creation
if (Environment.GetEnvironmentVariable(
        "AUREVIX_SEED_USER") == "1")
{
    if (!app.Environment.IsDevelopment())
    {
        throw new InvalidOperationException(
            "User bootstrap is allowed only in Development.");
    }

    await DevUserSeeder.SeedAsync(app.Services);
    return;
}

// Development-only password reset
if (Environment.GetEnvironmentVariable(
        "AUREVIX_RESET_PASSWORD") == "1")
{
    if (!app.Environment.IsDevelopment())
    {
        throw new InvalidOperationException(
            "Password reset bootstrap is Development only.");
    }

    await DevPasswordReset.ResetAsync(app.Services);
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

// JWT Authentication must run first
app.UseAuthentication();

// Authorization checks the user roles
app.UseAuthorization();

app.MapControllers();

// ========================================
// 10. Run Application
// ========================================

app.Run();

