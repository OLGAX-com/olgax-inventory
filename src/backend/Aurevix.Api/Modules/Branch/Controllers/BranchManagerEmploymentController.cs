using System.Security.Claims;
using System.Text.Json.Serialization;
using Aurevix.Api.Data;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace Aurevix.Api.Modules.Branch;

public sealed record ManagerEmploymentResponse(
    string JobRole,
    string? Warehouse,
    DateOnly? JoinedDate,
    int? ExperienceMonths,
    string? EmploymentType,
    string? EmployeeId,
    [property: JsonNumberHandling(JsonNumberHandling.WriteAsString)] decimal? MonthlySalary,
    string? SalaryCurrency,
    string AccountStatus
);

[ApiController, Authorize(Roles = "BranchManager"), Route("api/branch/me/employment")]
[ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
public sealed class BranchManagerEmploymentController(ApplicationDbContext db) : ControllerBase
{
    [HttpGet]
    public async Task<ActionResult<ManagerEmploymentResponse>> Get(CancellationToken ct)
    {
        var userId = User.FindFirstValue(ClaimTypes.NameIdentifier);
        var ownEmployment =
            from member in db.BranchMembers.AsNoTracking()
            join assignment in db.UserRoles on member.UserId equals assignment.UserId
            join role in db.Roles on assignment.RoleId equals role.Id
            join record in db.Set<BranchManagerEmployment>() on member.UserId equals record.UserId into records
            from hr in records.DefaultIfEmpty()
            where
                member.UserId == userId
                && role.NormalizedName == "BRANCHMANAGER"
                && member.User.IsActive
                && member.Location.Type == "Branch"
                && member.Location.Status == "Active"
            let parent = member.Location.Parent
            select new ManagerEmploymentResponse(
                role.Name!,
                hr != null && hr.WarehouseId != null
                    ? (hr.Warehouse!.Type == "Warehouse" && hr.Warehouse.Status == "Active" ? hr.Warehouse.Name : null)
                    : (parent != null && parent.Type == "Warehouse" && parent.Status == "Active" ? parent.Name : null),
                hr == null ? null : hr.JoinedDate,
                hr == null ? null : hr.ExperienceMonths,
                hr == null ? null : hr.EmploymentType,
                hr == null ? null : hr.EmployeeId,
                hr == null ? null : hr.MonthlySalary,
                hr == null ? null : hr.SalaryCurrency,
                member.User.IsActive ? "Active" : "Inactive"
            );

        var result = await ownEmployment.SingleOrDefaultAsync(ct);
        return result == null ? Forbid() : Ok(result);
    }
}
