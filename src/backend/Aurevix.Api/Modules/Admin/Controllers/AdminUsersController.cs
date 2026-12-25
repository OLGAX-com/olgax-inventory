using System.ComponentModel.DataAnnotations;
using System.Data;
using System.Text.RegularExpressions;
using Aurevix.Api.Auth;
using Aurevix.Api.Data;
using Aurevix.Api.Modules.Admin.Access;
using Aurevix.Api.Modules.Admin.MasterData;
using Aurevix.Api.Modules.Branch;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace Aurevix.Api.Controllers;

[ApiController]
[Route("api/admin/users")]
[Authorize(Policy = AuthenticationPolicies.AdminAccess)]
[ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
public sealed class AdminUsersController(
    UserManager<ApplicationUser> users,
    RoleManager<IdentityRole> roles,
    ApplicationDbContext database,
    AuthenticationSessionService sessions,
    VerificationCodeService codes,
    AuditEventWriter audit
) : ControllerBase
{
    private static readonly string[] SystemRoles =
    [
        "Admin",
        "BranchManager",
        "BranchStaff",
        "PurchasingManager",
        "WarehouseManager",
        "WarehouseStaff",
        "Supplier",
    ];
    private static readonly string[] AssignableRoles = SystemRoles.Where(role => role != "Admin").ToArray();
    private static readonly string[] PermissionKeys =
    [
        "userAccounts",
        "productCatalog",
        "purchaseOrders",
        "branchInventory",
        "stockRequests",
        "stockAdjustments",
        "warehouseTransfers",
        "reportsAudit",
    ];
    private static readonly string[] PermissionLevels = ["No Access", "View Only", "Create & View", "Request Only"];

    [HttpGet]
    public async Task<IActionResult> List(CancellationToken cancellationToken)
    {
        var result = new List<AdminUserResponse>();
        foreach (
            var user in await users.Users.AsNoTracking().OrderBy(user => user.UserName).ToListAsync(cancellationToken)
        )
            result.Add(await ResponseAsync(user, cancellationToken));
        return Ok(result);
    }

    [HttpGet("{id}")]
    public async Task<IActionResult> Get(string id, CancellationToken cancellationToken)
    {
        var user = await users.FindByIdAsync(id);
        return user is null ? NotFound() : Ok(await ResponseAsync(user, cancellationToken));
    }

    [HttpGet("roles")]
    public async Task<IActionResult> Roles(CancellationToken cancellationToken)
    {
        var identityRoles = await roles.Roles.AsNoTracking().ToDictionaryAsync(role => role.Name!, cancellationToken);
        var settings = await database.RolePermissionSettings.AsNoTracking().ToListAsync(cancellationToken);
        var result = new List<RoleAccessResponse>();
        foreach (var name in SystemRoles)
        {
            if (!identityRoles.TryGetValue(name, out var identityRole))
                continue;
            var byKey = settings.Where(item => item.RoleId == identityRole.Id).ToDictionary(item => item.PermissionKey);
            result.Add(
                new RoleAccessResponse(
                    identityRole.Name!,
                    identityRole.Name!,
                    DisplayRole(identityRole.Name!),
                    name != "Admin",
                    PermissionKeys
                        .Select(key =>
                            byKey.TryGetValue(key, out var value)
                                ? new RolePermissionResponse(key, value.Level, value.Revision)
                                : new RolePermissionResponse(key, null, 0)
                        )
                        .ToArray()
                )
            );
        }
        return Ok(result);
    }

    [HttpPut("roles/{roleName}/permissions")]
    public async Task<IActionResult> SaveRolePermissions(
        string roleName,
        SaveRolePermissionsRequest request,
        CancellationToken cancellationToken
    )
    {
        var role = await roles.FindByNameAsync(roleName);
        if (role is null || !SystemRoles.Contains(roleName, StringComparer.Ordinal))
            return NotFound();
        if (
            request.Permissions.Count != PermissionKeys.Length
            || request.Permissions.Select(item => item.Key).Distinct(StringComparer.Ordinal).Count()
                != PermissionKeys.Length
            || request.Permissions.Any(item =>
                !PermissionKeys.Contains(item.Key, StringComparer.Ordinal)
                || item.Revision < 0
                || item.Level is not null && !PermissionLevels.Contains(item.Level, StringComparer.Ordinal)
            )
        )
            return BadRequest(new { message = "Provide one valid setting for each supported permission." });

        await using var transaction = await database.Database.BeginTransactionAsync(
            IsolationLevel.ReadCommitted,
            cancellationToken
        );
        var existing = await database
            .RolePermissionSettings.Where(item => item.RoleId == role.Id)
            .ToDictionaryAsync(item => item.PermissionKey, cancellationToken);
        if (
            request.Permissions.Any(input =>
                existing.TryGetValue(input.Key, out var current)
                    ? current.Revision != input.Revision
                    : input.Revision != 0
            )
        )
            return Conflict(new { message = "Role settings changed in another request. Reload and try again." });

        foreach (var input in request.Permissions)
        {
            if (existing.TryGetValue(input.Key, out var current))
            {
                current.Level = input.Level;
                current.Revision++;
            }
            else
                database.RolePermissionSettings.Add(
                    new RolePermissionSetting
                    {
                        RoleId = role.Id,
                        PermissionKey = input.Key,
                        Level = input.Level,
                        Revision = 1,
                    }
                );
        }

        try
        {
            if (
                !await audit.CommitAsync(
                    transaction,
                    audit.Create(
                        AuditCode.AdminRolePermissionsChanged,
                        sessions.CurrentUser,
                        affectedUserId: role.Id,
                        changedFields: "permissions"
                    ),
                    cancellationToken
                )
            )
                return StatusCode(503, new { message = "Role settings and audit event could not be saved." });
        }
        catch (DbUpdateConcurrencyException)
        {
            return Conflict(new { message = "Role settings changed in another request. Reload and try again." });
        }
        return NoContent();
    }

    [HttpPost]
    public async Task<IActionResult> Create(
        [FromBody] CreateAdminUserRequest request,
        CancellationToken cancellationToken
    )
    {
        var validation = Validate(
            request.FullName,
            request.Username,
            request.WorkEmail,
            request.PhoneNumber,
            request.Role,
            request.TemporaryPassword,
            request.ConfirmTemporaryPassword
        );
        if (validation is not null)
            return BadRequest(new { message = validation });
        if (request.AccountStatus is not ("Active" or "Inactive"))
            return BadRequest(new { message = "Choose a valid account status." });
        if (!AssignableRoles.Contains(request.Role, StringComparer.Ordinal))
            return BadRequest(new { message = "The assigned role is not permitted for user provisioning." });
        var locationError = await ValidateLocationAsync(request.Role, request.LocationId, cancellationToken);
        if (locationError is not null)
            return BadRequest(new { message = locationError });
        var username = request.Username.Trim();
        var email = request.WorkEmail.Trim();
        if (await users.FindByNameAsync(username) is not null)
            return Conflict(new { message = "This username is already in use." });
        var normalizedEmail = users.NormalizeEmail(email)!;

        await using var transaction = await database.Database.BeginTransactionAsync(cancellationToken);
        if (!await EmailAddressGuard.IsAvailableAsync(database, users, normalizedEmail, null, cancellationToken))
            return Conflict(new { message = "This work email is already registered." });

        var user = new ApplicationUser
        {
            UserName = username,
            NormalizedUserName = users.NormalizeName(username),
            FullName = request.FullName.Trim(),
            Email = email,
            NormalizedEmail = normalizedEmail,
            PhoneNumber = CleanPhone(request.PhoneNumber),
            AccountSetup = AccountSetupState.PasswordRequired,
            EmailConfirmed = false,
            IsActive = request.AccountStatus == "Active",
            LockoutEnabled = true,
        };
        var created = await users.CreateAsync(user, request.TemporaryPassword);
        if (!created.Succeeded)
            return BadRequest(
                new { message = "The account could not be created under the configured Identity password policy." }
            );
        var roleResult = await users.AddToRoleAsync(user, request.Role);
        if (!roleResult.Succeeded)
            return BadRequest(new { message = "The account role could not be assigned." });
        await SetLocationAsync(user.Id, request.Role, request.LocationId, cancellationToken);
        if (
            !await audit.CommitAsync(
                transaction,
                audit.Create(
                    AuditCode.AdminAccountCreated,
                    sessions.CurrentUser,
                    affectedUserId: user.Id,
                    changedFields: "fullName,username,email,phoneNumber,role,location,status"
                ),
                cancellationToken
            )
        )
            return StatusCode(503, new { message = "The account and audit event could not be saved." });
        return StatusCode(201, await ResponseAsync(user, cancellationToken));
    }

    [HttpPut("{id}")]
    public async Task<IActionResult> Update(
        string id,
        [FromBody] UpdateAdminUserRequest request,
        CancellationToken cancellationToken
    )
    {
        var user = await users.FindByIdAsync(id);
        if (user is null)
            return NotFound();
        var validation = Validate(
            request.FullName,
            user.UserName ?? "",
            request.WorkEmail,
            request.PhoneNumber,
            request.Role,
            allowPasswordFields: true
        );
        if (validation is not null)
            return BadRequest(new { message = validation });
        var currentRoles = await users.GetRolesAsync(user);
        if (currentRoles.Count != 1 || currentRoles.Contains("Admin", StringComparer.Ordinal))
            return Forbid();
        if (request.AccountStatus is not ("Active" or "Inactive"))
            return BadRequest(new { message = "Choose a valid account status." });
        if (!AssignableRoles.Contains(request.Role, StringComparer.Ordinal))
            return BadRequest(new { message = "The assigned role is not permitted." });
        if (
            !string.IsNullOrWhiteSpace(request.ExpectedConcurrencyStamp)
            && user.ConcurrencyStamp != request.ExpectedConcurrencyStamp
        )
            return Conflict(new { message = "This account changed in another request. Reload and try again." });
        var locationError = await ValidateLocationAsync(request.Role, request.LocationId, cancellationToken);
        if (locationError is not null)
            return BadRequest(new { message = locationError });
        var previous = await ResponseAsync(user, cancellationToken);
        var email = request.WorkEmail.Trim();
        var normalizedEmail = users.NormalizeEmail(email)!;
        var currentRole = currentRoles[0];
        var fullName = request.FullName.Trim();
        var fullNameChanged = user.FullName != fullName;
        var emailChanged = user.NormalizedEmail != normalizedEmail || user.Email != email;
        var phone = CleanPhone(request.PhoneNumber);
        var phoneChanged = user.PhoneNumber != phone;
        var roleChanged = currentRole != request.Role;
        var statusChanged = user.IsActive != (request.AccountStatus == "Active");
        var locationChanged =
            previous.LocationId != request.LocationId
            || roleChanged && LocationTypeForRole(currentRole) != LocationTypeForRole(request.Role);

        await using var transaction = await database.Database.BeginTransactionAsync(
            IsolationLevel.ReadCommitted,
            cancellationToken
        );
        user = await users.FindByIdAsync(id);
        if (user is null)
            return NotFound();
        if (
            !string.IsNullOrWhiteSpace(request.ExpectedConcurrencyStamp)
            && user.ConcurrencyStamp != request.ExpectedConcurrencyStamp
        )
            return Conflict(new { message = "This account changed in another request. Reload and try again." });
        if (!await EmailAddressGuard.IsAvailableAsync(database, users, normalizedEmail, id, cancellationToken))
            return Conflict(new { message = "This work email is already registered." });
        if (
            request.LocationId is null
            && (request.Role is "BranchManager" or "BranchStaff")
            && await database.BranchMembers.AnyAsync(item => item.UserId == id, cancellationToken)
            && await database.Set<BranchManagerEmployment>().AnyAsync(item => item.UserId == id, cancellationToken)
        )
            return BadRequest(
                new
                {
                    message = "This user has Branch Manager employment details and must remain assigned to a branch.",
                }
            );

        user.FullName = fullName;
        user.Email = email;
        user.NormalizedEmail = normalizedEmail;
        user.PhoneNumber = phone;
        user.IsActive = request.AccountStatus == "Active";
        if (emailChanged)
        {
            user.EmailConfirmed = false;
            if (user.AccountSetup != AccountSetupState.PasswordRequired)
                user.AccountSetup = AccountSetupState.EmailRequired;
        }
        var updateResult = await users.UpdateAsync(user);
        if (!updateResult.Succeeded)
            return BadRequest(new { message = "The account could not be updated." });
        if (roleChanged)
        {
            if (
                !(await users.RemoveFromRolesAsync(user, currentRoles)).Succeeded
                || !(await users.AddToRoleAsync(user, request.Role)).Succeeded
            )
                return BadRequest(new { message = "The account role could not be updated." });
        }
        await SetLocationAsync(user.Id, request.Role, request.LocationId, cancellationToken);
        if (emailChanged || statusChanged || roleChanged || locationChanged)
            await codes.InvalidateAsync(user.Id, cancellationToken);

        var changed = string.Join(
            ',',
            new[]
            {
                fullNameChanged ? "fullName" : null,
                emailChanged ? "email" : null,
                phoneChanged ? "phoneNumber" : null,
                roleChanged ? "role" : null,
                statusChanged ? "status" : null,
                locationChanged ? "location" : null,
            }.Where(field => field is not null)
        );
        var code =
            statusChanged ? AuditCode.AdminAccountStatusChanged
            : roleChanged ? AuditCode.AdminAccountRoleChanged
            : locationChanged ? AuditCode.AdminAccountLocationChanged
            : AuditCode.AdminAccountUpdated;
        if (
            !await audit.CommitAsync(
                transaction,
                audit.Create(code, sessions.CurrentUser, affectedUserId: user.Id, changedFields: changed),
                cancellationToken
            )
        )
            return StatusCode(503, new { message = "The account and audit event could not be saved." });
        return Ok(await ResponseAsync(user, cancellationToken));
    }

    private async Task<AdminUserResponse> ResponseAsync(ApplicationUser user, CancellationToken cancellationToken)
    {
        var role = (await users.GetRolesAsync(user)).FirstOrDefault(name =>
            SystemRoles.Contains(name, StringComparer.Ordinal)
        ) ?? "";
        Location? location = null;
        if (role is "BranchManager" or "BranchStaff")
            location = await database
                .BranchMembers.Where(member => member.UserId == user.Id)
                .Select(member => member.Location)
                .SingleOrDefaultAsync(cancellationToken);
        else if (role is "WarehouseManager" or "WarehouseStaff")
            location = await database
                .UserLocationAssignments.Where(item => item.UserId == user.Id)
                .Join(database.Locations, assignment => assignment.LocationId, item => item.Id, (_, item) => item)
                .SingleOrDefaultAsync(cancellationToken);
        return new AdminUserResponse(
            user.Id,
            user.FullName ?? "",
            user.UserName ?? "",
            user.Email ?? "",
            user.PhoneNumber ?? "",
            role,
            user.IsActive ? "Active" : "Inactive",
            user.EmailConfirmed,
            location?.Id,
            location?.Name,
            location?.Type,
            user.ConcurrencyStamp ?? "",
            user.AccountSetup != AccountSetupState.Complete
        );
    }

    private async Task<string?> ValidateLocationAsync(
        string role,
        Guid? locationId,
        CancellationToken cancellationToken
    )
    {
        if (locationId is null)
            return null;
        var allowedTypes =
            role is "BranchManager" or "BranchStaff" ? new[] { "Branch" }
            : role is "WarehouseManager" or "WarehouseStaff" ? ["Warehouse", "Storage"]
            : [];
        if (
            allowedTypes.Length == 0
            || !await database.Locations.AnyAsync(
                location =>
                    location.Id == locationId && location.Status == "Active" && allowedTypes.Contains(location.Type),
                cancellationToken
            )
        )
            return role is "BranchManager" or "BranchStaff" ? "Select an active branch."
                : role is "WarehouseManager" or "WarehouseStaff" ? "Select an active warehouse or storage location."
                : "This role cannot have a location assignment.";
        return null;
    }

    private async Task SetLocationAsync(
        string userId,
        string role,
        Guid? locationId,
        CancellationToken cancellationToken
    )
    {
        var isBranchRole = role is "BranchManager" or "BranchStaff";
        var isWarehouseRole = role is "WarehouseManager" or "WarehouseStaff";
        var branchMember = await database.BranchMembers.SingleOrDefaultAsync(
            item => item.UserId == userId,
            cancellationToken
        );
        var warehouseAssignment = await database.UserLocationAssignments.FindAsync([userId], cancellationToken);

        if (isBranchRole)
        {
            if (warehouseAssignment is not null)
                database.UserLocationAssignments.Remove(warehouseAssignment);
            if (locationId is Guid branchId)
            {
                if (branchMember is null)
                    database.BranchMembers.Add(new BranchMember { UserId = userId, LocationId = branchId });
                else
                    branchMember.LocationId = branchId;
            }
            else if (branchMember is not null)
            {
                if (
                    await database
                        .Set<BranchManagerEmployment>()
                        .AnyAsync(item => item.UserId == userId, cancellationToken)
                )
                    throw new InvalidOperationException(
                        "This user has Branch Manager employment details and must remain assigned to a branch."
                    );
                database.BranchMembers.Remove(branchMember);
            }
        }
        else if (isWarehouseRole)
        {
            if (locationId is Guid warehouseId)
            {
                if (warehouseAssignment is null)
                    database.UserLocationAssignments.Add(
                        new UserLocationAssignment
                        {
                            UserId = userId,
                            LocationId = warehouseId,
                            AssignedAtUtc = DateTimeOffset.UtcNow,
                        }
                    );
                else
                {
                    warehouseAssignment.LocationId = warehouseId;
                    warehouseAssignment.AssignedAtUtc = DateTimeOffset.UtcNow;
                }
            }
            else if (warehouseAssignment is not null)
                database.UserLocationAssignments.Remove(warehouseAssignment);
            // A prior BranchMember may anchor Branch workspace profile and HR data. Keep it, but do not return it as the current assignment.
        }
        else if (warehouseAssignment is not null)
            database.UserLocationAssignments.Remove(warehouseAssignment);
    }

    private static string? LocationTypeForRole(string role) =>
        role switch
        {
            "BranchManager" or "BranchStaff" => "Branch",
            "WarehouseManager" or "WarehouseStaff" => "Warehouse",
            _ => null,
        };

    private static string DisplayRole(string role) =>
        role switch
        {
            "BranchManager" => "Branch Manager",
            "BranchStaff" => "Branch Staff",
            "PurchasingManager" => "Purchasing Manager",
            "WarehouseManager" => "Warehouse Manager",
            "WarehouseStaff" => "Warehouse Staff",
            _ => role,
        };

    private static string? Validate(
        string fullName,
        string username,
        string email,
        string? phoneNumber,
        string role,
        string? password = null,
        string? confirm = null,
        bool allowPasswordFields = false
    )
    {
        if (fullName.Trim().Length is < 1 or > 120)
            return "A valid full name is required.";
        if (username.Trim().Length is < 3 or > 256)
            return "Username must be 3 to 256 characters.";
        if (!new EmailAddressAttribute().IsValid(email.Trim()) || email.Trim().Length > 254)
            return "A valid work email is required.";
        if (!ValidPhone(phoneNumber))
            return "Enter a valid phone number.";
        if (string.IsNullOrWhiteSpace(role))
            return "A role is required.";
        if (
            !allowPasswordFields
            && (
                string.IsNullOrWhiteSpace(password)
                || password.Length > 1024
                || password.Length < 8
                || password != confirm
            )
        )
            return "The temporary passwords must match and meet the account password policy.";
        return null;
    }

    private static bool ValidPhone(string? phone) =>
        string.IsNullOrWhiteSpace(phone)
        || phone.Length <= 32 && Regex.IsMatch(phone, @"^\+?[0-9 ()-]{7,24}$", RegexOptions.CultureInvariant);

    private static string? CleanPhone(string? phone) => string.IsNullOrWhiteSpace(phone) ? null : phone.Trim();
}

public sealed record AdminUserResponse(
    string Id,
    string FullName,
    string Username,
    string WorkEmail,
    string PhoneNumber,
    string Role,
    string AccountStatus,
    bool EmailVerified,
    Guid? LocationId,
    string? LocationName,
    string? LocationType,
    string ConcurrencyStamp,
    bool SetupRequired
);

public sealed record RoleAccessResponse(
    string Id,
    string Name,
    string DisplayName,
    bool Assignable,
    IReadOnlyList<RolePermissionResponse> Permissions
);

public sealed record RolePermissionResponse(string Key, string? Level, int Revision);

public sealed class SaveRolePermissionsRequest
{
    public List<SaveRolePermissionRequest> Permissions { get; set; } = [];
}

public sealed class SaveRolePermissionRequest
{
    public string Key { get; set; } = "";
    public string? Level { get; set; }
    public int Revision { get; set; }
}

public sealed class CreateAdminUserRequest
{
    [Required]
    public string FullName { get; set; } = "";

    [Required]
    public string Username { get; set; } = "";

    [Required, EmailAddress, StringLength(254)]
    public string WorkEmail { get; set; } = "";
    public string? PhoneNumber { get; set; }

    [Required]
    public string Role { get; set; } = "";
    public Guid? LocationId { get; set; }

    [Required, StringLength(1024)]
    public string TemporaryPassword { get; set; } = "";

    [Required]
    public string ConfirmTemporaryPassword { get; set; } = "";

    [Required]
    public string AccountStatus { get; set; } = "Active";
}

public sealed class UpdateAdminUserRequest
{
    [Required]
    public string FullName { get; set; } = "";

    [Required, EmailAddress, StringLength(254)]
    public string WorkEmail { get; set; } = "";
    public string? PhoneNumber { get; set; }

    [Required]
    public string Role { get; set; } = "";

    [Required]
    public string AccountStatus { get; set; } = "Active";
    public string? ExpectedConcurrencyStamp { get; set; }
    public Guid? LocationId { get; set; }
}
