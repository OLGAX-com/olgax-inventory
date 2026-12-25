using Aurevix.Api.Auth;
using Aurevix.Api.Data;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc;

namespace Aurevix.Api.Modules.Admin.Users;

[ApiController]
[Route("api/admin/users")]
[Authorize(Policy = AuthenticationPolicies.AdminAccess)]
[ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
public sealed class AdminUsersController(
    UserManager<ApplicationUser> users,
    ApplicationDbContext database,
    AdminUserDirectory directory,
    UserLocationService locations,
    AuthenticationSessionService sessions,
    VerificationCodeService codes,
    AuditEventWriter audit
) : ControllerBase
{
    private const string EmailInUseMessage = "This work email is already registered.";
    private const string ChangedMessage = "This account changed in another request. Reload and try again.";

    [HttpGet]
    public async Task<IActionResult> List(CancellationToken ct) => Ok(await directory.GetAllAsync(ct));

    [HttpGet("{id}")]
    public async Task<IActionResult> Get(string id, CancellationToken ct) =>
        await directory.FindAsync(id, ct) is { } user ? Ok(user) : NotFound();

    [HttpPost]
    public async Task<IActionResult> Create([FromBody] CreateAdminUserRequest request, CancellationToken ct)
    {
        var error = AdminUserValidator.FindError(request)
            ?? await locations.FindErrorAsync(request.Role, request.LocationId, ct);
        if (error is not null)
            return BadRequest(new { message = error });

        var username = request.Username.Trim();
        var email = request.WorkEmail.Trim();
        var normalizedEmail = users.NormalizeEmail(email)!;
        if (await users.FindByNameAsync(username) is not null)
            return Conflict(new { message = "This username is already in use." });

        await using var transaction = await database.Database.BeginTransactionAsync(ct);
        if (!await EmailAddressGuard.IsAvailableAsync(database, users, normalizedEmail, null, ct))
            return Conflict(new { message = EmailInUseMessage });

        var user = new ApplicationUser
        {
            UserName = username,
            NormalizedUserName = users.NormalizeName(username),
            FullName = request.FullName.Trim(),
            Email = email,
            NormalizedEmail = normalizedEmail,
            PhoneNumber = AdminUserValidator.CleanPhone(request.PhoneNumber),
            // The person must replace the temporary password at the first sign-in.
            AccountSetup = AccountSetupState.PasswordRequired,
            EmailConfirmed = false,
            IsActive = request.AccountStatus == AccountStatus.Active,
            LockoutEnabled = true,
        };
        if (!(await users.CreateAsync(user, request.TemporaryPassword)).Succeeded)
            return BadRequest(
                new { message = "The account could not be created under the configured Identity password policy." }
            );
        if (!(await users.AddToRoleAsync(user, request.Role)).Succeeded)
            return BadRequest(new { message = "The account role could not be assigned." });
        await locations.SetAsync(user.Id, request.Role, request.LocationId, ct);

        var auditEvent = audit.Create(
            AuditCode.AdminAccountCreated,
            sessions.CurrentUser,
            affectedUserId: user.Id,
            changedFields: "fullName,username,email,phoneNumber,role,location,status"
        );
        return await audit.CommitAsync(transaction, auditEvent, ct)
            ? StatusCode(201, await directory.FindAsync(user.Id, ct))
            : AuditFailed();
    }

    [HttpPut("{id}")]
    public async Task<IActionResult> Update(string id, [FromBody] UpdateAdminUserRequest request, CancellationToken ct)
    {
        var user = await users.FindByIdAsync(id);
        if (user is null)
            return NotFound();
        if (AdminUserValidator.FindError(request, user.UserName ?? "") is { } fieldError)
            return BadRequest(new { message = fieldError });
        var currentRoles = await users.GetRolesAsync(user);
        if (currentRoles.Count != 1 || currentRoles.Contains(SystemRoles.Admin))
            return Forbid();
        if (AdminUserValidator.FindAssignmentError(request) is { } assignmentError)
            return BadRequest(new { message = assignmentError });
        if (
            !string.IsNullOrWhiteSpace(request.ExpectedConcurrencyStamp)
            && user.ConcurrencyStamp != request.ExpectedConcurrencyStamp
        )
            return Conflict(new { message = ChangedMessage });
        if (await locations.FindErrorAsync(request.Role, request.LocationId, ct) is { } locationError)
            return BadRequest(new { message = locationError });

        var email = request.WorkEmail.Trim();
        var normalizedEmail = users.NormalizeEmail(email)!;
        var changes = AccountChanges.Compare((await directory.FindAsync(id, ct))!, request);
        // Repairing an old account whose lookup value is wrong also needs a new email check.
        if (user.NormalizedEmail != normalizedEmail)
            changes = changes with { Email = true };

        await using var transaction = await database.Database.BeginTransactionAsync(ct);
        if (!await EmailAddressGuard.IsAvailableAsync(database, users, normalizedEmail, id, ct))
            return Conflict(new { message = EmailInUseMessage });
        if (
            request.LocationId is null
            && SystemRoles.IsBranchRole(request.Role)
            && await locations.MustKeepBranchAsync(id, ct)
        )
            return BadRequest(new { message = UserLocationService.EmploymentNeedsBranchMessage });

        user.FullName = request.FullName.Trim();
        user.Email = email;
        user.NormalizedEmail = normalizedEmail;
        user.PhoneNumber = AdminUserValidator.CleanPhone(request.PhoneNumber);
        user.IsActive = request.AccountStatus == AccountStatus.Active;
        if (changes.Email)
        {
            user.EmailConfirmed = false;
            if (user.AccountSetup != AccountSetupState.PasswordRequired)
                user.AccountSetup = AccountSetupState.EmailRequired;
        }
        var result = await users.UpdateAsync(user);
        if (result.Errors.Any(error => error.Code == nameof(IdentityErrorDescriber.ConcurrencyFailure)))
            return Conflict(new { message = ChangedMessage });
        if (!result.Succeeded)
            return BadRequest(new { message = "The account could not be updated." });
        if (changes.Role && !await ReplaceRoleAsync(user, currentRoles, request.Role))
            return BadRequest(new { message = "The account role could not be updated." });
        await locations.SetAsync(id, request.Role, request.LocationId, ct);
        if (changes.InvalidateCodes)
            await codes.InvalidateAsync(id, ct);

        var auditEvent = audit.Create(
            changes.AuditCode,
            sessions.CurrentUser,
            affectedUserId: id,
            changedFields: changes.ChangedFields
        );
        return await audit.CommitAsync(transaction, auditEvent, ct)
            ? Ok(await directory.FindAsync(id, ct))
            : AuditFailed();
    }

    private async Task<bool> ReplaceRoleAsync(ApplicationUser user, IList<string> currentRoles, string role) =>
        (await users.RemoveFromRolesAsync(user, currentRoles)).Succeeded
        && (await users.AddToRoleAsync(user, role)).Succeeded;

    private ObjectResult AuditFailed() =>
        StatusCode(503, new { message = "The account and audit event could not be saved." });
}
