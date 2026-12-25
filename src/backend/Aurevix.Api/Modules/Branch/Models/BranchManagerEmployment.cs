using System.ComponentModel.DataAnnotations;
using Aurevix.Api.Modules.Admin.MasterData;
using Microsoft.EntityFrameworkCore;

namespace Aurevix.Api.Modules.Branch;

// HR-owned data. This entity is intentionally separate from the editable personal profile.
public sealed class BranchManagerEmployment
{
    [Key]
    public string UserId { get; set; } = null!;
    public Guid? WarehouseId { get; set; }
    public Location? Warehouse { get; set; }
    public DateOnly? JoinedDate { get; set; }
    public int? ExperienceMonths { get; set; }

    [MaxLength(80)]
    public string? EmploymentType { get; set; }

    [MaxLength(64)]
    public string? EmployeeId { get; set; }

    [Precision(16, 2)]
    public decimal? MonthlySalary { get; set; }

    [MaxLength(3)]
    public string? SalaryCurrency { get; set; }
}
