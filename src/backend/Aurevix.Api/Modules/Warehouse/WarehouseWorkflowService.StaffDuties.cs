using System.Text.Json;
using Aurevix.Api.Modules.Warehouse.Contracts;
using Aurevix.Api.Modules.Warehouse.Domain;
using Microsoft.EntityFrameworkCore;

namespace Aurevix.Api.Modules.Warehouse;

public sealed partial class WarehouseWorkflowService
{
    private static readonly string[] CanonicalWeekDays = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
    private static readonly Dictionary<string, string> WeekDayLookup = CanonicalWeekDays
        .ToDictionary(d => d, d => d, StringComparer.OrdinalIgnoreCase);

    private Task EnsureStaffDutyScheduleSchemaAsync(CancellationToken ct) =>
        db.Database.IsNpgsql()
            ? WarehouseStaffDutyScheduleSchema.EnsureTableAsync(db, ct)
            : Task.CompletedTask;

    /// <summary>
    /// Computes live two-role headcounts for Warehouse Managers, Warehouse Staff, and combined Total Staff.
    /// </summary>
    private async Task<StaffSummaryCountsDto> BuildStaffSummaryCountsAsync(
        int staffCount,
        CancellationToken ct)
    {
        var managerCount = await db.Users
            .AsNoTracking()
            .Where(u =>
                u.IsActive &&
                u.UserName != null &&
                u.UserName.Length > 0 &&
                u.UserName.Length < 120 &&
                db.UserRoles.Any(ur =>
                    ur.UserId == u.Id &&
                    db.Roles.Any(r => r.Id == ur.RoleId && r.Name == "WarehouseManager")) &&
                (!db.UserLocationAssignments.Any(a => a.UserId == u.Id) ||
                 db.UserLocationAssignments.Any(a =>
                     a.UserId == u.Id &&
                     db.Locations.Any(l =>
                         l.Id == a.LocationId &&
                         l.Status == "Active" &&
                         (l.Type == "Warehouse" || l.Type == "Storage")))))
            .CountAsync(ct);

        return new StaffSummaryCountsDto(
            TotalStaff: managerCount + staffCount,
            WarehouseManagers: managerCount,
            WarehouseStaff: staffCount);
    }

    /// <summary>
    /// Builds per-staff work schedules and combines manager-assigned duties with live tasks
    /// assigned to each staff member across picking, storage locations, relocations, SOP, adjustments, and exceptions.
    /// </summary>
    private async Task<List<StaffDutyScheduleDto>> BuildStaffDutySchedulesAsync(
        IReadOnlyList<StaffMemberDto> staffMembers,
        WarehouseOverviewDto overview,
        IReadOnlyList<PickingTaskDto> picking,
        IReadOnlyList<RelocationTaskDto> relocations,
        IReadOnlyList<SopFindingDto> findings,
        IReadOnlyList<WarehouseStockAdjustment> adjustments,
        IReadOnlyList<WarehouseExceptionRecord> exceptions,
        CancellationToken ct)
    {
        if (staffMembers.Count == 0)
            return [];

        await EnsureStaffDutyScheduleSchemaAsync(ct);

        var savedByUsername = (await db.WarehouseStaffDutySchedules
            .AsNoTracking()
            .Where(s => s.WarehouseCode == DefaultWarehouseCode)
            .ToListAsync(ct))
            .ToDictionary(s => s.StaffUsername, StringComparer.OrdinalIgnoreCase);

        return staffMembers
            .Select(member =>
            {
                var key = NormalizeStaffKey(member.Username, member.Id);
                var liveDuties = CollectLiveDutiesForMember(
                    member, overview, picking, relocations, findings, adjustments, exceptions);

                savedByUsername.TryGetValue(key, out var saved);
                var workingHours = saved is not null && !string.IsNullOrWhiteSpace(saved.WorkingHours)
                    ? saved.WorkingHours
                    : ResolveDefaultWorkingHours(member.Shift);
                var workingDays = saved is not null
                    ? ParseWorkingDays(saved.WorkingDays)
                    : ["Mon", "Tue", "Wed", "Thu", "Fri"];
                var workDaysPerWeek = saved is not null && saved.WorkDaysPerWeek is >= 1 and <= 7
                    ? saved.WorkDaysPerWeek
                    : workingDays.Count;
                var assignedDuties = saved is not null
                    ? DeserializeDuties(saved.AssignedDutiesJson)
                    : DeriveDefaultDutiesFromLiveTasks(liveDuties);

                return new StaffDutyScheduleDto(
                    StaffId: member.Id,
                    Username: key,
                    Name: member.Name,
                    Role: member.Role,
                    WorkingHours: workingHours,
                    WorkDaysPerWeek: workDaysPerWeek,
                    WorkingDays: workingDays,
                    AssignedDuties: assignedDuties,
                    LiveDuties: liveDuties,
                    UpdatedBy: saved?.UpdatedBy ?? "System",
                    UpdatedAtUtc: saved?.UpdatedAtUtc,
                    Version: saved?.Version ?? 0);
            })
            .ToList();
    }

    /// <summary>
    /// Creates or updates a Warehouse Staff member's working hours, weekly working days, and assigned duties.
    /// </summary>
    public async Task<StaffDutyScheduleDto> UpsertStaffDutyScheduleAsync(
        string targetUsername,
        UpdateStaffDutyScheduleInput input,
        string actor,
        CancellationToken ct)
    {
        await EnsureStaffDutyScheduleSchemaAsync(ct);

        var requestedKey = NormalizeStaffKey(targetUsername, string.Empty);
        if (string.IsNullOrWhiteSpace(requestedKey))
            throw new WarehouseValidationException("username", "Select a warehouse staff member.");

        var directory = await BuildStaffDirectoryAsync([], [], ct);
        var member = directory.FirstOrDefault(s =>
            string.Equals(NormalizeStaffKey(s.Username, s.Id), requestedKey, StringComparison.OrdinalIgnoreCase) ||
            string.Equals(s.Id, targetUsername.Trim(), StringComparison.OrdinalIgnoreCase))
            ?? throw new WarehouseNotFoundException($"Warehouse staff member '{requestedKey}' was not found.");

        var workingHours = input.WorkingHours?.Trim() ?? string.Empty;
        if (string.IsNullOrWhiteSpace(workingHours) || workingHours.Length > 80)
            throw new WarehouseValidationException(nameof(input.WorkingHours), "Enter working hours (up to 80 characters).");

        var normalizedDays = NormalizeWeekDays(input.WorkingDays);
        if (normalizedDays.Count is 0 or > 7)
            throw new WarehouseValidationException(nameof(input.WorkingDays), "Select between 1 and 7 working days per week.");

        var duties = (input.AssignedDuties ?? [])
            .Select(d => d?.Trim() ?? string.Empty)
            .Where(d => !string.IsNullOrWhiteSpace(d))
            .Select(d => Limit(d, 160))
            .Distinct(StringComparer.OrdinalIgnoreCase)
            .Take(20)
            .ToList();

        var staffKey = NormalizeStaffKey(member.Username, member.Id);
        var serializedDays = string.Join(", ", normalizedDays);
        var serializedDuties = JsonSerializer.Serialize(duties);
        var now = DateTimeOffset.UtcNow;

        var entity = await db.WarehouseStaffDutySchedules
            .SingleOrDefaultAsync(s => s.WarehouseCode == DefaultWarehouseCode && s.StaffUsername == staffKey, ct);

        if (entity is null)
        {
            entity = new WarehouseStaffDutySchedule
            {
                Id = Guid.NewGuid(),
                WarehouseCode = DefaultWarehouseCode,
                StaffUsername = staffKey,
                StaffId = Limit(member.Id, 64),
                StaffName = Limit(member.Name, 160),
                WorkingHours = workingHours,
                WorkDaysPerWeek = normalizedDays.Count,
                WorkingDays = serializedDays,
                AssignedDutiesJson = serializedDuties,
                UpdatedBy = Limit(actor, 120),
                UpdatedAtUtc = now,
                Version = 1,
            };
            db.WarehouseStaffDutySchedules.Add(entity);
        }
        else
        {
            entity.StaffId = Limit(member.Id, 64);
            entity.StaffName = Limit(member.Name, 160);
            entity.WorkingHours = workingHours;
            entity.WorkDaysPerWeek = normalizedDays.Count;
            entity.WorkingDays = serializedDays;
            entity.AssignedDutiesJson = serializedDuties;
            entity.UpdatedBy = Limit(actor, 120);
            entity.UpdatedAtUtc = now;
            entity.Version++;
        }

        AddAudit(
            "Staff",
            staffKey,
            $"Updated duty schedule for {member.Name} ({workingHours}, {normalizedDays.Count} days/wk: {serializedDays}, {duties.Count} assigned duties).",
            actor,
            WarehouseDefaults.FacilityName);

        AddNotification(
            "WarehouseStaff",
            $"Work Schedule Updated ({member.Name})",
            $"Working hours set to {workingHours} ({normalizedDays.Count} days/wk) with {duties.Count} assigned duties.",
            "blue",
            "✓",
            "#2563eb",
            "home:tasks");

        await db.SaveChangesAsync(ct);

        var overview = await workspaceService.GetOverviewAsync(ct);
        var picking = await db.WarehousePickingTasks.AsNoTracking()
            .Where(t => t.WarehouseCode == DefaultWarehouseCode)
            .Select(t => new PickingTaskDto(
                t.TaskCode, t.RequestCode, t.BranchName, t.BranchCode, t.Department, t.AssignedStaff,
                t.ProductName, t.Sku, t.Barcode, t.BatchNumber, t.ExpiryDate, t.StorageLocation, t.RackShelf,
                t.ApprovedQty, t.PickedQty, t.RemainingQty, t.Status, t.Progress, t.FefoCompliant,
                t.PackingSlipId, t.DiscrepancyNote))
            .ToListAsync(ct);
        var relocations = await db.WarehouseRelocationTasks.AsNoTracking()
            .Where(t => t.WarehouseCode == DefaultWarehouseCode)
            .Select(t => new RelocationTaskDto(
                t.TaskCode, t.Sku, t.ProductName, t.Title, t.SourceLocation, t.DestLocation,
                t.Quantity, t.BatchNumber, t.Status, t.PriorityTone, t.AssignedStaff))
            .ToListAsync(ct);
        var findings = await db.WarehouseSopFindings.AsNoTracking()
            .Where(f => f.WarehouseCode == DefaultWarehouseCode)
            .Select(f => new SopFindingDto(
                f.FindingCode, f.Title, f.Criterion, f.Department, f.Zone, f.Points,
                f.ManagerStatus, f.StaffStatus, f.AssignedStaff, f.ActionLabel,
                f.ContainmentAction, f.EvidenceNote, f.EvidenceSubmittedAt))
            .ToListAsync(ct);
        var adjustments = await db.WarehouseStockAdjustments.AsNoTracking()
            .Where(a => a.WarehouseCode == DefaultWarehouseCode)
            .ToListAsync(ct);
        var exceptions = await db.WarehouseExceptionRecords.AsNoTracking()
            .Where(e => e.WarehouseCode == DefaultWarehouseCode)
            .ToListAsync(ct);

        var liveDuties = CollectLiveDutiesForMember(
            member, overview, picking, relocations, findings, adjustments, exceptions);

        return new StaffDutyScheduleDto(
            StaffId: member.Id,
            Username: staffKey,
            Name: member.Name,
            Role: member.Role,
            WorkingHours: entity.WorkingHours,
            WorkDaysPerWeek: entity.WorkDaysPerWeek,
            WorkingDays: normalizedDays,
            AssignedDuties: duties,
            LiveDuties: liveDuties,
            UpdatedBy: entity.UpdatedBy,
            UpdatedAtUtc: entity.UpdatedAtUtc,
            Version: entity.Version);
    }

    private static List<StaffLiveDutyItemDto> CollectLiveDutiesForMember(
        StaffMemberDto member,
        WarehouseOverviewDto overview,
        IReadOnlyList<PickingTaskDto> picking,
        IReadOnlyList<RelocationTaskDto> relocations,
        IReadOnlyList<SopFindingDto> findings,
        IReadOnlyList<WarehouseStockAdjustment> adjustments,
        IReadOnlyList<WarehouseExceptionRecord> exceptions)
    {
        var live = new List<StaffLiveDutyItemDto>();

        foreach (var task in picking.Where(p =>
            p.Status is not ("Completed" or "Rejected") &&
            StaffMatchesAssignee(p.AssignedStaff, member)))
        {
            live.Add(new StaffLiveDutyItemDto(
                "Requests & Picking",
                $"Pick & Pack {task.Id}: {task.ProductName} ({task.BranchName})",
                task.Status));
        }

        var shelfZoneGroups = overview.ShelfLocations
            .Where(s => StaffMatchesAssignee(s.AssignedStaff, member))
            .GroupBy(s => s.ZoneName, StringComparer.OrdinalIgnoreCase)
            .OrderBy(g => g.Key)
            .ToList();

        var coveredZoneNames = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        foreach (var group in shelfZoneGroups)
        {
            coveredZoneNames.Add(group.Key);
            var shelfCount = group.Count();
            live.Add(new StaffLiveDutyItemDto(
                "Storage Locations",
                $"{group.Key} · {shelfCount} shelf {(shelfCount == 1 ? "location" : "locations")}",
                "Active"));
        }

        foreach (var zone in overview.Zones)
        {
            if (coveredZoneNames.Contains(zone.Name)) continue;
            var parts = zone.AssignedStaff.Split([',', ';'], StringSplitOptions.TrimEntries | StringSplitOptions.RemoveEmptyEntries);
            if (parts.Any(p => StaffMatchesAssignee(p, member)))
            {
                live.Add(new StaffLiveDutyItemDto(
                    "Storage Locations",
                    $"Zone Oversight: {zone.Name}",
                    zone.Status));
            }
        }

        foreach (var move in relocations.Where(r =>
            !string.Equals(r.Status, "Completed", StringComparison.OrdinalIgnoreCase) &&
            StaffMatchesAssignee(r.AssignedStaff, member)))
        {
            live.Add(new StaffLiveDutyItemDto(
                "Relocations",
                $"Relocate {move.Id}: {move.Product} -> {move.DestLocation}",
                move.Status));
        }

        foreach (var finding in findings.Where(f =>
            !string.Equals(f.ManagerStatus, "Verified & Restored", StringComparison.OrdinalIgnoreCase) &&
            StaffMatchesAssignee(f.AssignedStaff, member)))
        {
            live.Add(new StaffLiveDutyItemDto(
                "SOP Audit",
                $"{finding.Id}: {finding.Title} ({finding.Zone})",
                finding.StaffStatus));
        }

        foreach (var adj in adjustments.Where(a =>
            a.Status is "Pending Review" or "Recount Requested" &&
            StaffMatchesAssignee(a.ReportedBy, member)))
        {
            live.Add(new StaffLiveDutyItemDto(
                "Stock Adjustments",
                $"Count Review {adj.AdjustmentCode}: {adj.ProductName}",
                adj.Status));
        }

        foreach (var exc in exceptions.Where(e =>
            e.ManagerStatus is "Open" or "Investigating" &&
            StaffMatchesAssignee(e.ReportedBy, member)))
        {
            live.Add(new StaffLiveDutyItemDto(
                "Exceptions",
                $"Exception {exc.ExceptionCode}: {exc.ProductName} ({exc.ExceptionType})",
                exc.ManagerStatus));
        }

        return live;
    }

    private static List<string> DeriveDefaultDutiesFromLiveTasks(IReadOnlyList<StaffLiveDutyItemDto> liveDuties)
    {
        var derived = new List<string>();
        if (liveDuties.Any(d => d.SourcePage == "Requests & Picking"))
            derived.Add("Order Picking & Packing");
        if (liveDuties.Any(d => d.SourcePage == "Storage Locations"))
            derived.Add("Zone & Shelf Inventory Oversight");
        if (liveDuties.Any(d => d.SourcePage == "Relocations"))
            derived.Add("Stock Relocation & Putaway");
        if (liveDuties.Any(d => d.SourcePage == "SOP Audit"))
            derived.Add("SOP Compliance & Inspection");
        if (liveDuties.Any(d => d.SourcePage == "Stock Adjustments"))
            derived.Add("Cycle Count & Stock Verification");
        if (liveDuties.Any(d => d.SourcePage == "Exceptions"))
            derived.Add("Damaged & Expiry Exception Handling");

        if (derived.Count == 0)
        {
            derived.Add("Inbound Stock Receiving & Scanning");
            derived.Add("Shelf Putaway & Stock Verification");
        }

        return derived;
    }

    private static bool StaffMatchesAssignee(string? assignee, StaffMemberDto member)
    {
        if (string.IsNullOrWhiteSpace(assignee)) return false;
        var candidate = assignee.Trim().TrimStart('@');
        var username = member.Username.Trim().TrimStart('@');
        var staffId = member.Id.Trim().TrimStart('@');
        var fullName = member.Name.Trim();

        return (!string.IsNullOrEmpty(username) && string.Equals(candidate, username, StringComparison.OrdinalIgnoreCase)) ||
               (!string.IsNullOrEmpty(staffId) && string.Equals(candidate, staffId, StringComparison.OrdinalIgnoreCase)) ||
               (!string.IsNullOrEmpty(fullName) && string.Equals(candidate, fullName, StringComparison.OrdinalIgnoreCase));
    }

    private static string NormalizeStaffKey(string? username, string? fallbackId)
    {
        var candidate = !string.IsNullOrWhiteSpace(username) ? username : (fallbackId ?? string.Empty);
        return candidate.Trim().TrimStart('@');
    }

    private static string ResolveDefaultWorkingHours(string? shiftLabel)
    {
        var trimmed = shiftLabel?.Trim() ?? string.Empty;
        if (string.IsNullOrEmpty(trimmed) || string.Equals(trimmed, "Day Shift", StringComparison.OrdinalIgnoreCase))
            return "08:00 AM - 05:00 PM";
        if (string.Equals(trimmed, "Night Shift", StringComparison.OrdinalIgnoreCase))
            return "08:00 PM - 05:00 AM";
        return Limit(trimmed, 80);
    }

    private static List<string> NormalizeWeekDays(IEnumerable<string>? rawDays)
    {
        if (rawDays is null) return [];
        var selected = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        foreach (var day in rawDays)
        {
            var trimmed = day?.Trim() ?? string.Empty;
            if (WeekDayLookup.TryGetValue(trimmed, out var canonical))
                selected.Add(canonical);
        }
        return CanonicalWeekDays.Where(selected.Contains).ToList();
    }

    private static List<string> ParseWorkingDays(string? csv)
    {
        var parts = (csv ?? string.Empty)
            .Split([',', ';'], StringSplitOptions.TrimEntries | StringSplitOptions.RemoveEmptyEntries);
        var normalized = NormalizeWeekDays(parts);
        return normalized.Count > 0 ? normalized : ["Mon", "Tue", "Wed", "Thu", "Fri"];
    }

    private static List<string> DeserializeDuties(string? json)
    {
        if (string.IsNullOrWhiteSpace(json)) return [];
        try
        {
            var parsed = JsonSerializer.Deserialize<List<string>>(json);
            return parsed?
                .Select(d => d?.Trim() ?? string.Empty)
                .Where(d => !string.IsNullOrWhiteSpace(d))
                .Distinct(StringComparer.OrdinalIgnoreCase)
                .ToList() ?? [];
        }
        catch (JsonException)
        {
            return [];
        }
    }
}
