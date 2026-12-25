using Aurevix.Api.Auth;

namespace Aurevix.Api.Modules.Admin.Users;

/// <summary>Which parts of an account an edit changes. The audit log and the code reset depend on it.</summary>
internal sealed record AccountChanges(
    bool FullName,
    bool Email,
    bool PhoneNumber,
    bool Role,
    bool Status,
    bool Location
)
{
    public static AccountChanges Compare(AdminUserResponse saved, UpdateAdminUserRequest request) =>
        new(
            saved.FullName != request.FullName.Trim(),
            saved.WorkEmail != request.WorkEmail.Trim(),
            saved.PhoneNumber != (AdminUserValidator.CleanPhone(request.PhoneNumber) ?? ""),
            saved.Role != request.Role,
            saved.AccountStatus != request.AccountStatus,
            saved.LocationId != request.LocationId
                || !UserLocationService
                    .AllowedLocationTypes(saved.Role)
                    .SequenceEqual(UserLocationService.AllowedLocationTypes(request.Role))
        );

    /// <summary>A code sent before one of these changes must not work afterwards.</summary>
    public bool InvalidateCodes => Email || Status || Role || Location;

    /// <summary>One edit writes one audit event. The most important change gives it its name.</summary>
    public AuditCode AuditCode =>
        Status ? AuditCode.AdminAccountStatusChanged
        : Role ? AuditCode.AdminAccountRoleChanged
        : Location ? AuditCode.AdminAccountLocationChanged
        : AuditCode.AdminAccountUpdated;

    public string ChangedFields
    {
        get
        {
            var fields = new List<string>();
            AddIf(FullName, "fullName");
            AddIf(Email, "email");
            AddIf(PhoneNumber, "phoneNumber");
            AddIf(Role, "role");
            AddIf(Status, "status");
            AddIf(Location, "location");
            return string.Join(',', fields);

            void AddIf(bool changed, string name)
            {
                if (changed)
                    fields.Add(name);
            }
        }
    }
}
