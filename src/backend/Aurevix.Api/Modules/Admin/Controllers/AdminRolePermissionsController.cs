using Aurevix.Api.Auth;
using Aurevix.Api.Data;
using Aurevix.Api.Modules.Admin.Access;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace Aurevix.Api.Modules.Admin.Users;

[ApiController]
[Route("api/admin/users/roles")]
[Authorize(Policy = AuthenticationPolicies.AdminAccess)]
[ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
public sealed class AdminRolePermissionsController(
    RoleManager<IdentityRole> roles,
    ApplicationDbContext database,
    AuthenticationSessionService sessions,
    AuditEventWriter audit
) : ControllerBase
{
    private const string ChangedMessage = "Role settings changed in another request. Reload and try again.";

    [HttpGet]
    public async Task<IActionResult> GetAll(CancellationToken ct)
    {
        var roleIds = await roles.Roles.AsNoTracking().ToDictionaryAsync(role => role.Name!, role => role.Id, ct);
        var settings = (await database.RolePermissionSettings.AsNoTracking().ToListAsync(ct)).ToDictionary(item =>
            (item.RoleId, item.PermissionKey)
        );
        return Ok(
            SystemRoles
                .All.Where(roleIds.ContainsKey)
                .Select(name => new RoleAccessResponse(
                    name,
                    name,
                    SystemRoles.DisplayName(name),
                    SystemRoles.Assignable.Contains(name),
                    RolePermissionRules
                        .Keys.Select(key =>
                            settings.TryGetValue((roleIds[name], key), out var saved)
                                ? new RolePermissionResponse(key, saved.Level, saved.Revision)
                                : new RolePermissionResponse(key, null, 0)
                        )
                        .ToArray()
                ))
        );
    }

    [HttpPut("{roleName}/permissions")]
    public async Task<IActionResult> Save(string roleName, SaveRolePermissionsRequest request, CancellationToken ct)
    {
        var role = await roles.FindByNameAsync(roleName);
        if (role is null || !SystemRoles.All.Contains(roleName))
            return NotFound();
        if (!RolePermissionRules.IsComplete(request.Permissions))
            return BadRequest(new { message = "Provide one valid setting for each supported permission." });

        await using var transaction = await database.Database.BeginTransactionAsync(ct);
        var saved = await database
            .RolePermissionSettings.Where(item => item.RoleId == role.Id)
            .ToDictionaryAsync(item => item.PermissionKey, ct);
        foreach (var input in request.Permissions)
        {
            if (!saved.TryGetValue(input!.Key, out var setting))
            {
                setting = new RolePermissionSetting
                {
                    RoleId = role.Id,
                    PermissionKey = input.Key,
                    Revision = 0,
                };
                database.RolePermissionSettings.Add(setting);
            }
            if (setting.Revision != input.Revision)
                return Conflict(new { message = ChangedMessage });
            setting.Level = input.Level;
            setting.Revision++;
        }

        try
        {
            await database.SaveChangesAsync(ct);
        }
        catch (DbUpdateException error)
            when (error is DbUpdateConcurrencyException || DatabaseErrors.IsUniqueViolation(error))
        {
            return Conflict(new { message = ChangedMessage });
        }
        var auditEvent = audit.Create(
            AuditCode.AdminRolePermissionsChanged,
            sessions.CurrentUser,
            affectedUserId: role.Id,
            changedFields: "permissions"
        );
        return await audit.CommitAsync(transaction, auditEvent, ct)
            ? NoContent()
            : StatusCode(503, new { message = "Role settings and audit event could not be saved." });
    }
}
