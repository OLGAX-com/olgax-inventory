using Aurevix.Api.Data;
using Microsoft.EntityFrameworkCore;

namespace Aurevix.Api.Modules.Warehouse.Domain;

/// <summary>
/// Generates ordered short alphanumeric operational codes (e.g. RPL-2043, REG-121, BREQ-1049)
/// and upgrades legacy long hex-string IDs in PostgreSQL while keeping linked references in sync.
/// </summary>
internal static class WarehouseShortCodeUtility
{
    public static string NextSequentialCode(
        string prefix,
        IEnumerable<string?> existingCodes,
        int startNumber,
        int padDigits)
    {
        var existingSet = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        var maxNumber = startNumber - 1;

        foreach (var raw in existingCodes)
        {
            if (string.IsNullOrWhiteSpace(raw)) continue;
            var trimmed = raw.Trim();
            existingSet.Add(trimmed);

            if (!trimmed.StartsWith(prefix, StringComparison.OrdinalIgnoreCase)) continue;
            var suffix = trimmed[prefix.Length..];
            if (suffix.Length == 0 || !suffix.All(char.IsAsciiDigit)) continue;
            if (int.TryParse(suffix, out var parsed) && parsed > maxNumber)
                maxNumber = parsed;
        }

        var candidateNum = maxNumber + 1;
        string candidate;
        do
        {
            candidate = $"{prefix}{candidateNum.ToString($"D{padDigits}")}";
            candidateNum++;
        } while (existingSet.Contains(candidate));

        return candidate;
    }

    public static bool IsLegacyHexCode(string prefix, string? code)
    {
        if (string.IsNullOrWhiteSpace(code)) return false;
        var trimmed = code.Trim();
        if (!trimmed.StartsWith(prefix, StringComparison.OrdinalIgnoreCase)) return false;

        var suffix = trimmed[prefix.Length..];
        if (suffix.Length < 6 || !suffix.All(char.IsAsciiHexDigit)) return false;

        // Treat hex strings containing A-F letters or long (>= 8) hex strings as legacy GUID fragments.
        return !suffix.All(char.IsAsciiDigit) || suffix.Length >= 8;
    }

    public static async Task NormalizeLegacyCodesAsync(
        ApplicationDbContext db,
        string warehouseCode,
        CancellationToken ct)
    {
        var replacements = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
        var branchRequestCodeMap = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);

        var replenishments = (await db.WarehouseReplenishmentRequests
            .Where(r => r.WarehouseCode == warehouseCode)
            .ToListAsync(ct))
            .OrderBy(r => r.CreatedAtUtc)
            .ToList();
        RewriteCodes(
            replenishments.Select(r => r.ReplenishmentCode),
            replenishments,
            "RPL-",
            2043,
            4,
            r => r.ReplenishmentCode,
            (r, next) => r.ReplenishmentCode = next,
            replacements);

        if (db.Database.IsNpgsql())
            await WarehouseRegularPurchaseSchema.EnsureTableAsync(db, ct);

        var regularSchedules = (await db.WarehouseRegularPurchaseSchedules
            .Where(r => r.WarehouseCode == warehouseCode)
            .ToListAsync(ct))
            .OrderBy(r => r.CreatedAtUtc)
            .ToList();
        RewriteCodes(
            regularSchedules.Select(r => r.ScheduleCode),
            regularSchedules,
            "REG-",
            101,
            3,
            r => r.ScheduleCode,
            (r, next) => r.ScheduleCode = next,
            replacements);

        var branchRequests = (await db.WarehouseBranchRequests
            .Where(r => r.WarehouseCode == warehouseCode)
            .ToListAsync(ct))
            .OrderBy(r => r.CreatedAtUtc)
            .ToList();
        RewriteCodes(
            branchRequests.Select(r => r.RequestCode),
            branchRequests,
            "BREQ-",
            1049,
            4,
            r => r.RequestCode,
            (r, next) =>
            {
                branchRequestCodeMap[r.RequestCode] = next;
                r.RequestCode = next;
            },
            replacements);

        var pickingTasks = (await db.WarehousePickingTasks
            .Where(t => t.WarehouseCode == warehouseCode)
            .ToListAsync(ct))
            .OrderBy(t => t.UpdatedAtUtc)
            .ToList();

        var pickingByNewReq = new Dictionary<string, int>(StringComparer.OrdinalIgnoreCase);
        foreach (var task in pickingTasks)
        {
            if (branchRequestCodeMap.TryGetValue(task.RequestCode, out var nextReqCode))
            {
                task.RequestCode = nextReqCode;
                var idx = pickingByNewReq.GetValueOrDefault(nextReqCode) + 1;
                pickingByNewReq[nextReqCode] = idx;
                var shortReq = nextReqCode.Replace("BREQ-", string.Empty, StringComparison.OrdinalIgnoreCase);
                var nextTaskCode = $"PKL-{shortReq}-{idx:00}";
                if (!string.Equals(task.TaskCode, nextTaskCode, StringComparison.OrdinalIgnoreCase))
                {
                    replacements[task.TaskCode] = nextTaskCode;
                    task.TaskCode = nextTaskCode;
                }
            }
        }

        RewriteCodes(
            pickingTasks.Select(t => t.PackingSlipId),
            pickingTasks.Where(t => !string.IsNullOrWhiteSpace(t.PackingSlipId)).ToList(),
            "PSL-",
            1001,
            4,
            t => t.PackingSlipId,
            (t, next) => t.PackingSlipId = next,
            replacements);

        var receipts = (await db.WarehouseGoodsReceipts
            .Where(r => r.WarehouseCode == warehouseCode)
            .ToListAsync(ct))
            .OrderBy(r => r.ReceivedAtUtc)
            .ToList();
        RewriteCodes(
            receipts.Select(r => r.ReceiptCode),
            receipts,
            "RCV-",
            2043,
            4,
            r => r.ReceiptCode,
            (r, next) => r.ReceiptCode = next,
            replacements);

        foreach (var receipt in receipts)
        {
            if (!string.IsNullOrWhiteSpace(receipt.LinkedReference) &&
                replacements.TryGetValue(receipt.LinkedReference, out var mappedRef))
            {
                receipt.LinkedReference = mappedRef;
            }
        }

        var adjustments = (await db.WarehouseStockAdjustments
            .Where(a => a.WarehouseCode == warehouseCode)
            .ToListAsync(ct))
            .OrderBy(a => a.CreatedAtUtc)
            .ToList();
        RewriteCodes(
            adjustments.Select(a => a.AdjustmentCode),
            adjustments,
            "ADJ-WH-",
            82,
            3,
            a => a.AdjustmentCode,
            (a, next) => a.AdjustmentCode = next,
            replacements);

        var exceptions = (await db.WarehouseExceptionRecords
            .Where(e => e.WarehouseCode == warehouseCode)
            .ToListAsync(ct))
            .OrderBy(e => e.CreatedAtUtc)
            .ToList();
        RewriteCodes(
            exceptions.Select(e => e.ExceptionCode),
            exceptions,
            "EXC-",
            913,
            4,
            e => e.ExceptionCode,
            (e, next) => e.ExceptionCode = next,
            replacements);

        var supplyAdjustments = (await db.WarehouseSupplyAdjustmentRequests
            .Where(s => s.WarehouseCode == warehouseCode)
            .ToListAsync(ct))
            .OrderBy(s => s.CreatedAtUtc)
            .ToList();
        RewriteCodes(
            supplyAdjustments.Select(s => s.RequestCode),
            supplyAdjustments,
            "SUP-",
            101,
            3,
            s => s.RequestCode,
            (s, next) => s.RequestCode = next,
            replacements);

        var staffTasks = (await db.WarehouseStaffTasks
            .Where(t => t.WarehouseCode == warehouseCode)
            .ToListAsync(ct))
            .OrderBy(t => t.UpdatedAtUtc)
            .ToList();
        RewriteCodes(
            staffTasks.Select(t => t.TaskCode),
            staffTasks,
            "TSK-",
            105,
            3,
            t => t.TaskCode,
            (t, next) => t.TaskCode = next,
            replacements);

        var relocations = (await db.WarehouseRelocationTasks
            .Where(t => t.WarehouseCode == warehouseCode)
            .ToListAsync(ct))
            .OrderBy(t => t.CreatedAtUtc)
            .ToList();
        RewriteCodes(
            relocations.Select(t => t.TaskCode),
            relocations,
            "REL-",
            203,
            3,
            t => t.TaskCode,
            (t, next) => t.TaskCode = next,
            replacements);

        var instructions = (await db.WarehouseManagerInstructions
            .Where(i => i.WarehouseCode == warehouseCode)
            .ToListAsync(ct))
            .OrderBy(i => i.CreatedAtUtc)
            .ToList();
        RewriteCodes(
            instructions.Select(i => i.InstructionCode),
            instructions,
            "INS-",
            101,
            3,
            i => i.InstructionCode,
            (i, next) => i.InstructionCode = next,
            replacements);

        if (replacements.Count == 0)
            return;

        var logs = await db.WarehouseAuditLogs
            .Where(l => l.WarehouseCode == warehouseCode)
            .ToListAsync(ct);
        foreach (var log in logs)
        {
            if (replacements.TryGetValue(log.Reference, out var mappedRef))
                log.Reference = mappedRef;
            foreach (var pair in replacements)
            {
                if (log.Detail.Contains(pair.Key, StringComparison.OrdinalIgnoreCase))
                    log.Detail = log.Detail.Replace(pair.Key, pair.Value, StringComparison.OrdinalIgnoreCase);
            }
        }

        var notifications = await db.WarehouseNotifications
            .Where(n => n.WarehouseCode == warehouseCode)
            .ToListAsync(ct);
        foreach (var notif in notifications)
        {
            foreach (var pair in replacements)
            {
                if (notif.Title.Contains(pair.Key, StringComparison.OrdinalIgnoreCase))
                    notif.Title = notif.Title.Replace(pair.Key, pair.Value, StringComparison.OrdinalIgnoreCase);
                if (notif.Detail.Contains(pair.Key, StringComparison.OrdinalIgnoreCase))
                    notif.Detail = notif.Detail.Replace(pair.Key, pair.Value, StringComparison.OrdinalIgnoreCase);
            }
        }

        await db.SaveChangesAsync(ct);
    }

    private static void RewriteCodes<T>(
        IEnumerable<string?> allExisting,
        IReadOnlyList<T> items,
        string prefix,
        int startNumber,
        int padDigits,
        Func<T, string?> getter,
        Action<T, string> setter,
        IDictionary<string, string> replacements)
    {
        var pool = allExisting
            .Where(c => !string.IsNullOrWhiteSpace(c))
            .Select(c => c!.Trim())
            .ToList();

        foreach (var item in items)
        {
            var current = getter(item);
            if (!IsLegacyHexCode(prefix, current)) continue;

            var next = NextSequentialCode(prefix, pool, startNumber, padDigits);
            pool.Add(next);
            replacements[current!] = next;
            setter(item, next);
        }
    }
}
