using System.Globalization;
using System.Text.RegularExpressions;
using Aurevix.Api.Modules.Warehouse.Contracts;
using Aurevix.Api.Modules.Warehouse.Domain;
using Microsoft.EntityFrameworkCore;

namespace Aurevix.Api.Modules.Warehouse;

public sealed partial class WarehouseWorkflowService
{
    /// <summary>
    /// Truncates a string to a maximum character length without splitting Unicode surrogate pairs.
    /// </summary>
    private static string Limit(string value, int length) =>
        value.Length <= length ? value : value[..(char.IsHighSurrogate(value[length - 1]) ? length - 1 : length)];

    /// <summary>
    /// Appends an immutable warehouse audit log entry for inventory, adjustment, or dispatch actions.
    /// </summary>
    private void AddAudit(string type, string reference, string detail, string actor, string location)
    {
        db.WarehouseAuditLogs.Add(new WarehouseAuditLog
        {
            Id = Guid.NewGuid(),
            WarehouseCode = DefaultWarehouseCode,
            Type = type,
            Reference = Limit(reference, 64),
            Detail = Limit(detail, WarehouseDefaults.MaxAuditDetailLength),
            Actor = actor,
            Location = location,
            CreatedAtUtc = DateTimeOffset.UtcNow,
        });
    }

    /// <summary>
    /// Queues a persistent role-targeted notification with its deep-link page and section anchor.
    /// </summary>
    private void AddNotification(string role, string title, string detail, string tone, string symbol, string accent, string page)
    {
        db.WarehouseNotifications.Add(new WarehouseNotificationRecord
        {
            Id = Guid.NewGuid(),
            WarehouseCode = DefaultWarehouseCode,
            TargetRole = role,
            Title = title,
            Detail = Limit(detail, WarehouseDefaults.MaxNoteLength),
            TimeLabel = "Just now",
            Tone = tone,
            Symbol = symbol,
            CategoryAccent = accent,
            TargetPage = Limit(page, WarehouseDefaults.MaxTargetPageLength),
            CreatedAtUtc = DateTimeOffset.UtcNow,
        });
    }

    /// <summary>
    /// Resolves the canonical page and table section anchor for both new and legacy stored notifications
    /// based on the signed-in user role and live exception status.
    /// </summary>
    private static string ResolveNotificationTargetPage(
        WarehouseNotificationRecord n,
        bool isManager,
        IReadOnlyDictionary<string, WarehouseExceptionRecord> excByCode)
    {
        var title = n.Title ?? string.Empty;
        var detail = n.Detail ?? string.Empty;
        var stored = (n.TargetPage ?? string.Empty).Trim();

        if (!isManager)
        {
            if (title.Contains("Instruction", StringComparison.OrdinalIgnoreCase)) return "exceptions:instructions";
            if (title.Contains("Exception", StringComparison.OrdinalIgnoreCase) ||
                title.Contains("Return Sent", StringComparison.OrdinalIgnoreCase) ||
                title.Contains("Disposed", StringComparison.OrdinalIgnoreCase))
            {
                return "exceptions:reports";
            }
            if (title.Contains("Relocation", StringComparison.OrdinalIgnoreCase)) return "locations:relocations";
            if (title.Contains("Shift Task", StringComparison.OrdinalIgnoreCase)) return "home:tasks";
            if (title.Contains("Branch Request", StringComparison.OrdinalIgnoreCase) ||
                title.Contains("Dispatch", StringComparison.OrdinalIgnoreCase))
            {
                return "requests";
            }
            if (title.Contains("SOP", StringComparison.OrdinalIgnoreCase)) return "sop:findings";
            if (title.Contains("Correction", StringComparison.OrdinalIgnoreCase)) return "scan:rejected";
            if (title.Contains("KPI", StringComparison.OrdinalIgnoreCase)) return "kpi";
            return stored.Contains(':') ? stored : "home:tasks";
        }

        var excMatch = Regex.Match(title, @"EXC-\d+", RegexOptions.IgnoreCase);
        if (excMatch.Success)
        {
            excByCode.TryGetValue(excMatch.Value, out var matchedExc);
            var isExpired = matchedExc is not null
                ? matchedExc.ExceptionType.Contains("Expir", StringComparison.OrdinalIgnoreCase)
                : title.Contains("Expir", StringComparison.OrdinalIgnoreCase) || detail.Contains("Expir", StringComparison.OrdinalIgnoreCase);

            if (title.Contains("New Exception", StringComparison.OrdinalIgnoreCase))
                return isExpired ? "adjustments:expired" : "adjustments:damaged";
            if (title.Contains("Rejected", StringComparison.OrdinalIgnoreCase))
                return isExpired ? "history:expired" : "history:damaged";
            if (title.Contains("Resolved", StringComparison.OrdinalIgnoreCase))
                return isExpired ? "history:expired" : "history:damaged";
            if (title.Contains("Approved", StringComparison.OrdinalIgnoreCase))
            {
                if (isExpired) return "exceptions:register";
                return matchedExc?.ManagerStatus == "Resolved" ? "history:damaged" : "adjustments:damaged";
            }
        }

        if (stored.Contains(':')) return stored;
        if (title.Contains("Quick Deal", StringComparison.OrdinalIgnoreCase)) return "exceptions:quick-deals";
        if (title.Contains("Return Sent", StringComparison.OrdinalIgnoreCase)) return "exceptions:returns";
        if (title.Contains("Charity", StringComparison.OrdinalIgnoreCase)) return "exceptions:charity";
        if (title.Contains("Disposed", StringComparison.OrdinalIgnoreCase)) return "exceptions:disposals";
        if (title.Contains("Correction", StringComparison.OrdinalIgnoreCase)) return "adjustments:corrections";
        if (title.Contains("Ready for Dispatch", StringComparison.OrdinalIgnoreCase) ||
            title.Contains("Dispatch Rejected", StringComparison.OrdinalIgnoreCase) ||
            (title.Contains("Branch Request", StringComparison.OrdinalIgnoreCase) && title.Contains("Approved", StringComparison.OrdinalIgnoreCase)))
        {
            return "requests:dispatch";
        }
        if (title.Contains("Branch Request", StringComparison.OrdinalIgnoreCase)) return "requests:incoming";
        if (title.Contains("Goods Received", StringComparison.OrdinalIgnoreCase)) return "requests:inbound";
        if (title.Contains("Replenishment", StringComparison.OrdinalIgnoreCase)) return "requests:replenishment";
        if (title.Contains("Regular Purchase", StringComparison.OrdinalIgnoreCase) ||
            title.Contains("Supply Adjustment", StringComparison.OrdinalIgnoreCase))
        {
            return "requests:regular";
        }
        if (title.Contains("SOP", StringComparison.OrdinalIgnoreCase)) return "sop:findings";
        if (title.Contains("KPI", StringComparison.OrdinalIgnoreCase)) return "kpi:revisions";
        return string.IsNullOrWhiteSpace(stored) ? "home" : stored;
    }

    /// <summary>
    /// Computes two-letter display initials from a user display name.
    /// </summary>
    private static string ComputeInitials(string name)
    {
        var chars = name.Split(' ', StringSplitOptions.RemoveEmptyEntries)
            .Select(w => char.ToUpperInvariant(w[0]))
            .Take(2)
            .ToArray();
        return chars.Length > 0 ? new string(chars) : "WH";
    }

    /// <summary>
    /// Maps a persisted exception entity into its API DTO, extracting structured reason, unit, and department tags.
    /// </summary>
    private static ExceptionRecordDto ToExceptionDto(
        WarehouseExceptionRecord e,
        IReadOnlyDictionary<string, string> displayNames)
    {
        string? reason = null;
        string? unit = null;
        string? dept = null;
        if (!string.IsNullOrWhiteSpace(e.Notes) && e.Notes.StartsWith('[') && e.Notes.IndexOf(']') is var closeIdx && closeIdx > 1)
        {
            var meta = e.Notes[1..closeIdx];
            foreach (var part in meta.Split('|', StringSplitOptions.RemoveEmptyEntries))
            {
                var colon = part.IndexOf(':');
                if (colon <= 0) continue;
                var key = part[..colon].Trim();
                var val = part[(colon + 1)..].Trim();
                if (string.Equals(key, "Reason", StringComparison.OrdinalIgnoreCase)) reason = val;
                else if (string.Equals(key, "Scale", StringComparison.OrdinalIgnoreCase) || string.Equals(key, "Unit", StringComparison.OrdinalIgnoreCase)) unit = val;
                else if (string.Equals(key, "Dept", StringComparison.OrdinalIgnoreCase) || string.Equals(key, "Department", StringComparison.OrdinalIgnoreCase)) dept = val;
            }
        }
        var reportedByName = displayNames.GetValueOrDefault(e.ReportedBy, e.ReportedBy);
        return new ExceptionRecordDto(
            e.ExceptionCode, e.Sku, e.ProductName, e.Zone, e.ExceptionType, e.Severity,
            e.Source, e.BatchNumber, e.Supplier, e.ExpiryDate, e.Quantity,
            e.ReportedDateLabel, e.ReportedBy, e.ManagerStatus, e.StaffStatus,
            e.Notes, e.ActionRequired, e.CreatedAtUtc, reportedByName, unit, dept, reason);
    }

    /// <summary>
    /// Formats a UTC instant into local Sri Lanka (UTC+5:30) display format.
    /// </summary>
    private static string FormatSriLankaDateTime(DateTimeOffset utc)
    {
        var sl = utc.ToOffset(TimeSpan.FromHours(WarehouseDefaults.SriLankaUtcOffsetHours));
        return sl.ToString("yyyy-MM-dd · hh:mm:ss tt", CultureInfo.InvariantCulture);
    }

    /// <summary>
    /// Batch-resolves human-readable full names for warehouse usernames using profiles, Identity users, and staff directory records.
    /// </summary>
    private async Task<Dictionary<string, string>> ResolveDisplayNamesAsync(
        IEnumerable<string> usernames, CancellationToken ct)
    {
        var distinct = usernames
            .Where(u => !string.IsNullOrWhiteSpace(u))
            .Select(u => u.Trim())
            .Distinct(StringComparer.OrdinalIgnoreCase)
            .ToList();
        var map = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
        if (distinct.Count == 0) return map;
        var distinctLower = distinct.Select(u => u.ToLowerInvariant()).ToList();

        var profiles = await db.WarehouseUserProfiles
            .AsNoTracking()
            .Where(p => distinctLower.Contains(p.Username.ToLower()))
            .Select(p => new { p.Username, p.DisplayName, p.FirstName, p.LastName })
            .ToListAsync(ct);
        foreach (var p in profiles)
        {
            var full = !string.IsNullOrWhiteSpace(p.DisplayName)
                ? p.DisplayName.Trim()
                : $"{p.FirstName} {p.LastName}".Trim();
            if (!string.IsNullOrWhiteSpace(full)) map[p.Username] = full;
        }

        var users = await db.Users
            .AsNoTracking()
            .Where(u => u.UserName != null && distinctLower.Contains(u.UserName.ToLower()))
            .Select(u => new { u.UserName, u.FullName })
            .ToListAsync(ct);
        foreach (var u in users)
        {
            if (u.UserName is not null && !map.ContainsKey(u.UserName) && !string.IsNullOrWhiteSpace(u.FullName))
                map[u.UserName] = u.FullName.Trim();
        }

        var staffRows = await db.WarehouseStaffMembers
            .AsNoTracking()
            .Where(s => s.Username != "" && distinctLower.Contains(s.Username.ToLower()))
            .Select(s => new { s.Username, s.Name })
            .ToListAsync(ct);
        foreach (var s in staffRows)
        {
            if (!string.IsNullOrWhiteSpace(s.Username) && !map.ContainsKey(s.Username) && !string.IsNullOrWhiteSpace(s.Name))
                map[s.Username] = s.Name.Trim();
        }
        return map;
    }
}
