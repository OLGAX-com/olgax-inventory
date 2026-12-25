using Aurevix.Api.Auth;
using Aurevix.Api.Modules.Warehouse.Contracts;
using Aurevix.Api.Modules.Warehouse.Domain;
using Microsoft.EntityFrameworkCore;

namespace Aurevix.Api.Modules.Warehouse;

public sealed partial class WarehouseWorkflowService
{
    // Reads never provision a profile. Identity owns the name, security email and status.
    private async Task<(ApplicationUser User, WarehouseUserProfile Profile)> AccountAsync(
        string username,
        string role,
        bool forUpdate,
        CancellationToken ct
    )
    {
        var user = await db.Users.SingleOrDefaultAsync(u => u.UserName == username && u.IsActive, ct)
            ?? throw new WarehouseNotFoundException("Account unavailable.");
        var profile = await db.WarehouseUserProfiles.SingleOrDefaultAsync(p => p.Username == username, ct);
        if (profile is null)
        {
            profile = new WarehouseUserProfile
            {
                Id = Guid.NewGuid(),
                Username = username,
                Role = role,
                Facility = "",
                FacilityCode = "",
                City = "",
                Province = "",
                ShiftHours = "",
                AssignedZones = "",
                Phone = user.PhoneNumber ?? "",
            };
            if (forUpdate)
                db.WarehouseUserProfiles.Add(profile);
        }
        return (user, profile);
    }

    public async Task<UserProfileDto> GetOrCreateProfileAsync(string username, string role, CancellationToken ct)
    {
        var (user, profile) = await AccountAsync(username, role, false, ct);
        return await ProfileViewAsync(user, profile, role, ct);
    }

    public async Task<UserProfileDto> UpdateProfileAsync(
        string username,
        string role,
        UpdateUserProfileInput input,
        CancellationToken ct
    )
    {
        if (!ValidPhoto(input.Photo))
            throw new WarehouseValidationException(
                nameof(input.Photo),
                "Profile photo must be a PNG or JPEG image up to 5 MB."
            );
        var (user, entity) = await AccountAsync(username, role, true, ct);
        if (
            !string.IsNullOrEmpty(input.Email)
            && !string.Equals(input.Email.Trim(), user.Email, StringComparison.OrdinalIgnoreCase)
        )
            throw new WarehouseValidationException(
                nameof(input.Email),
                "Manage your registered email in Email & Security."
            );

        var name = input.DisplayName.Trim();
        if (role == SystemRoles.WarehouseStaff)
        {
            entity.FirstName = input.FirstName.Trim();
            entity.MiddleName = input.MiddleName.Trim();
            entity.LastName = input.LastName.Trim();
            if (name.Length == 0)
                name = $"{entity.FirstName} {entity.LastName}".Trim();
            entity.City = input.City.Trim();
            entity.Province = input.Province.Trim();
            entity.BirthDate = input.Birth.Trim();
            entity.Nic = input.Nic.Trim();
            entity.Gender = input.Gender.Trim();
            entity.HomeTown = input.HomeTown.Trim();
            entity.Age = input.Age.Trim();
        }
        if (name.Length is 0 or > 120)
            throw new WarehouseValidationException(
                nameof(input.DisplayName),
                "Enter a full name of up to 120 characters."
            );
        user.FullName = entity.DisplayName = name;
        entity.Phone = input.Phone.Trim();
        entity.Address = input.Address.Trim();
        entity.PhotoDataUrl = input.Photo;
        entity.UpdatedAtUtc = DateTimeOffset.UtcNow;
        AddAudit("Profile", username, "Updated warehouse profile.", username, DefaultWarehouseCode);
        await db.SaveChangesAsync(ct);
        return await ProfileViewAsync(user, entity, role, ct);
    }

    public async Task<UserProfileDto> UpdatePreferencesAsync(
        string username,
        string role,
        UpdateWarehousePreferencesInput input,
        CancellationToken ct
    )
    {
        var (user, entity) = await AccountAsync(username, role, true, ct);
        if (input.ThemePreference is not null)
        {
            var theme = input.ThemePreference.Trim().ToLowerInvariant();
            if (theme is not ("light" or "dark"))
                throw new WarehouseValidationException(nameof(input.ThemePreference), "Theme must be light or dark.");
            entity.ThemePreference = theme;
        }
        else if (!input.NotificationsEnabled.HasValue)
            throw new WarehouseValidationException("preferences", "Choose a preference to update.");
        if (input.NotificationsEnabled.HasValue)
            entity.NotificationsEnabled = input.NotificationsEnabled.Value;
        entity.UpdatedAtUtc = DateTimeOffset.UtcNow;
        await db.SaveChangesAsync(ct);
        return await ProfileViewAsync(user, entity, role, ct);
    }

    private async Task<UserProfileDto> ProfileViewAsync(
        ApplicationUser user,
        WarehouseUserProfile entity,
        string role,
        CancellationToken ct
    )
    {
        var site = await (
            from assignment in db.UserLocationAssignments.AsNoTracking()
            join location in db.Locations on assignment.LocationId equals location.Id
            where
                assignment.UserId == user.Id
                && (location.Type == "Warehouse" || location.Type == "Storage")
                && location.Status == "Active"
            select new { location.Name, location.Code }
        ).SingleOrDefaultAsync(ct);
        var records =
            role == SystemRoles.WarehouseStaff
                ? await db
                    .WarehouseStaffMembers.AsNoTracking()
                    .Where(m =>
                        m.WarehouseCode == DefaultWarehouseCode
                        && (m.Username == user.UserName || m.Username == "@" + user.UserName)
                    )
                    .Take(2)
                    .ToListAsync(ct)
                : [];
        var staff = records.Count == 1 ? records[0] : null;
        // Suppress the exact legacy seed signature without deleting stored data.
        var placeholder =
            (entity.EmployeeId is "EMP-WHM-002" or "EMP-WHS-011") && entity.JoinedDate == "15 August 2021";
        var display = string.IsNullOrWhiteSpace(user.FullName) ? user.UserName! : user.FullName;
        return new UserProfileDto(
            user.UserName!,
            role,
            entity.FirstName,
            entity.MiddleName,
            entity.LastName,
            display,
            staff?.EmployeeCode ?? (placeholder ? "" : entity.EmployeeId),
            site?.Name ?? (placeholder ? "" : entity.Facility),
            site?.Code ?? (placeholder ? "" : entity.FacilityCode),
            user.Email ?? "",
            placeholder && entity.Phone == "011 555 0198" ? user.PhoneNumber ?? "" : entity.Phone,
            placeholder && entity.Address == "Central Warehouse, Colombo" ? "" : entity.Address,
            placeholder ? "" : entity.City,
            placeholder ? "" : entity.Province,
            entity.BirthDate,
            entity.Nic,
            entity.Gender,
            entity.HomeTown,
            entity.Age,
            staff?.Shift ?? (placeholder ? "" : entity.ShiftHours),
            staff?.Zone ?? (placeholder ? "" : entity.AssignedZones),
            placeholder ? "" : entity.JoinedDate,
            entity.PhotoDataUrl,
            entity.ThemePreference,
            entity.NotificationsEnabled
        )
        {
            IsActive = user.IsActive,
        };
    }

    private static bool ValidPhoto(string photo)
    {
        if (string.IsNullOrEmpty(photo))
            return true;
        var png = photo.StartsWith("data:image/png;base64,", StringComparison.Ordinal);
        if (!png && !photo.StartsWith("data:image/jpeg;base64,", StringComparison.Ordinal))
            return false;
        try
        {
            var bytes = Convert.FromBase64String(photo[(photo.IndexOf(',') + 1)..]);
            return bytes.Length <= 5 * 1024 * 1024
                && (
                    png
                        ? bytes.AsSpan().StartsWith(new byte[] { 137, 80, 78, 71, 13, 10, 26, 10 })
                        : bytes.AsSpan().StartsWith(new byte[] { 255, 216, 255 })
                );
        }
        catch (FormatException)
        {
            return false;
        }
    }
}
