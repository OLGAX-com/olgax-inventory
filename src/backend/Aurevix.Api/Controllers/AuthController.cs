
using Aurevix.Api.Auth;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc;
using Microsoft.IdentityModel.Tokens;
using System.ComponentModel.DataAnnotations;
using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using System.Text;

namespace Aurevix.Api.Controllers;

[ApiController]
[Route("api/auth")]
public class AuthController : ControllerBase
{
    private readonly UserManager<ApplicationUser> _userManager;
    private readonly IConfiguration _configuration;

    public AuthController(
        UserManager<ApplicationUser> userManager,
        IConfiguration configuration)
    {
        _userManager = userManager;
        _configuration = configuration;
    }

    // POST /api/auth/login
    [HttpPost("login")]
    [AllowAnonymous]
    public async Task<IActionResult> Login(
        [FromBody] LoginRequest request)
    {
        var user = await _userManager.FindByNameAsync(
            request.Username.Trim());

        if (user == null ||
            await _userManager.IsLockedOutAsync(user))
        {
            return Unauthorized(new
            {
                message = "Invalid username or password."
            });
        }

        // Verify password
        var validPassword =
            await _userManager.CheckPasswordAsync(
                user, request.Password);

        if (!validPassword)
        {
            await _userManager.AccessFailedAsync(user);

            return Unauthorized(new
            {
                message = "Invalid username or password."
            });
        }

        // Reset failed attempts
        var reset = await _userManager
            .ResetAccessFailedCountAsync(user);

        if (!reset.Succeeded)
        {
            return StatusCode(500, new
            {
                message = "Unable to complete login."
            });
        }

        // Get user roles
        var roles = await _userManager.GetRolesAsync(user);

        if (roles.Count == 0)
        {
            return StatusCode(403, new
            {
                message = "No role assigned."
            });
        }

        // Create JWT claims
        var claims = new List<Claim>
        {
            new Claim(
                ClaimTypes.NameIdentifier,
                user.Id),

            new Claim(
                ClaimTypes.Name,
                user.UserName!),

            new Claim(
                JwtRegisteredClaimNames.Jti,
                Guid.NewGuid().ToString())
        };

        foreach (var role in roles)
        {
            claims.Add(new Claim(ClaimTypes.Role, role));
        }

        // JWT configuration
        var key = _configuration["Jwt:Key"]!;
        var issuer = _configuration["Jwt:Issuer"]!;
        var audience = _configuration["Jwt:Audience"]!;

        var securityKey = new SymmetricSecurityKey(
            Encoding.UTF8.GetBytes(key));

        var credentials = new SigningCredentials(
            securityKey,
            SecurityAlgorithms.HmacSha256);

        var expiresAt = DateTime.UtcNow.AddMinutes(30);

        // Generate JWT
        var token = new JwtSecurityToken(
            issuer: issuer,
            audience: audience,
            claims: claims,
            expires: expiresAt,
            signingCredentials: credentials);

        var accessToken =
            new JwtSecurityTokenHandler().WriteToken(token);

        return Ok(new
        {
            message = "Login successful",
            accessToken,
            expiresAtUtc = expiresAt,
            user = new
            {
                id = user.Id,
                username = user.UserName,
                roles
            }
        });
    }

    // GET /api/auth/me
    [HttpGet("me")]
    [Authorize]
    public IActionResult GetCurrentUser()
    {
        return Ok(new
        {
            id = User.FindFirstValue(
                ClaimTypes.NameIdentifier),

            username = User.Identity?.Name,

            roles = User.FindAll(ClaimTypes.Role)
                .Select(c => c.Value)
                .ToArray()
        });
    }
}

public class LoginRequest
{
    [Required]
    public string Username { get; set; } = string.Empty;

    [Required]
    public string Password { get; set; } = string.Empty;
}
