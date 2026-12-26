using System.ComponentModel.DataAnnotations;
using System.Text.Json.Serialization;

namespace Aurevix.Api.Modules.Branch;

[JsonUnmappedMemberHandling(JsonUnmappedMemberHandling.Disallow)]
public sealed record BranchDisplayName([Required, MaxLength(120)] string DisplayName);

public record PersonalDetails(
    [MaxLength(120)] string FirstName,
    [MaxLength(120)] string MiddleName,
    [MaxLength(120)] string LastName,
    [Required, MaxLength(120)] string DisplayName,
    DateOnly? Dob,
    [MaxLength(40)] string Nic,
    [MaxLength(60)] string Gender,
    [MaxLength(120)] string Hometown,
    [MaxLength(3)] string Age,
    [EmailAddress, MaxLength(200)] string? Email,
    [MaxLength(40)] string Phone,
    [MaxLength(300)] string Address,
    [MaxLength(120)] string City,
    [MaxLength(120)] string Province,
    [MaxLength(BranchLimits.PhotoTextLength)] string Photo
);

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
