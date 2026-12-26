using System.Globalization;
using Aurevix.Api.Modules.Warehouse.Contracts;
using Aurevix.Api.Modules.Warehouse.Domain;
using Microsoft.EntityFrameworkCore;

namespace Aurevix.Api.Modules.Warehouse;

public sealed partial class WarehouseWorkflowService
{
    /// <summary>
    /// Creates a damaged or expired exception report from warehouse staff and notifies warehouse managers.
    /// </summary>
    public async Task<ExceptionRecordDto> CreateExceptionAsync(CreateWarehouseExceptionInput input, string actor, CancellationToken ct)
    {
        var sourceNormalized = string.IsNullOrWhiteSpace(input.Source) ? "Within the Warehouse" : input.Source.Trim();
        var isStoredSource =
            string.Equals(sourceNormalized, "Stored stock", StringComparison.OrdinalIgnoreCase) ||
            string.Equals(sourceNormalized, "Within the Warehouse", StringComparison.OrdinalIgnoreCase);

        if (isStoredSource)
        {
            var sku = input.Sku.Trim().ToUpperInvariant();
            var stock = await db.WarehouseStockItems.AsNoTracking()
                .SingleOrDefaultAsync(i => i.WarehouseCode == DefaultWarehouseCode && i.NormalizedSku == sku, ct)
                ?? throw new WarehouseValidationException("sku", "Select an existing stock item.");
            input.Product = stock.Name;
            input.Sku = stock.Sku;
        }
        var nowUtc = DateTimeOffset.UtcNow;
        var code = await NextCodeAsync(
            "EXC-",
            db.WarehouseExceptionRecords.Where(e => e.WarehouseCode == DefaultWarehouseCode).Select(e => e.ExceptionCode),
            913, 4, ct);

        var rawNote = input.Note.Trim();
        if (!rawNote.StartsWith("[", StringComparison.Ordinal) &&
            (!string.IsNullOrWhiteSpace(input.Reason) || !string.IsNullOrWhiteSpace(input.Unit) || !string.IsNullOrWhiteSpace(input.Department)))
        {
            var metaParts = new List<string>();
            if (!string.IsNullOrWhiteSpace(input.Reason)) metaParts.Add($"Reason: {input.Reason.Trim()}");
            if (!string.IsNullOrWhiteSpace(input.Unit)) metaParts.Add($"Scale: {input.Unit.Trim()}");
            if (!string.IsNullOrWhiteSpace(input.Department)) metaParts.Add($"Dept: {input.Department.Trim()}");
            rawNote = $"[{string.Join(" | ", metaParts)}] {rawNote}".Trim();
        }

        var unitLabel = string.IsNullOrWhiteSpace(input.Unit) ? "units" : input.Unit.Trim();
        var entity = new WarehouseExceptionRecord
        {
            Id = Guid.NewGuid(),
            WarehouseCode = DefaultWarehouseCode,
            ExceptionCode = code,
            Sku = input.Sku.Trim(),
            ProductName = input.Product.Trim(),
            Zone = string.IsNullOrWhiteSpace(input.Location) ? WarehouseDefaults.FacilityName : Limit(input.Location.Trim(), 160),
            ExceptionType = input.Type.Trim(),
            Severity = string.IsNullOrWhiteSpace(input.Severity) ? "High" : input.Severity.Trim(),
            Source = sourceNormalized,
            BatchNumber = input.Batch.Trim(),
            Supplier = input.Supplier?.Trim(),
            ExpiryDate = input.ExpiryDate?.Trim(),
            Quantity = input.Qty,
            ReportedDateLabel = FormatSriLankaDateTime(nowUtc),
            ReportedBy = actor,
            ManagerStatus = "Open",
            StaffStatus = "Pending Review",
            Notes = Limit(rawNote, 1000),
            ActionRequired = "Pending Warehouse Manager approval or rejection.",
            CreatedAtUtc = nowUtc,
        };
        db.WarehouseExceptionRecords.Add(entity);
        var names = await ResolveDisplayNamesAsync([actor], ct);
        var actorName = names.GetValueOrDefault(actor, actor);
        AddAudit("Exception", code, $"{entity.ExceptionType} reported on {entity.ProductName} ({entity.Quantity} {unitLabel}).", actorName, entity.Zone);
        var isExpiredNew = entity.ExceptionType.Contains("Expir", StringComparison.OrdinalIgnoreCase);
        AddNotification("All", $"New Exception {code}", $"{actorName} reported {entity.ExceptionType} ({entity.Source}) on {entity.ProductName}.", "amber", "⚠", WarehouseDefaults.AccentWarning, isExpiredNew ? "adjustments:expired" : "adjustments:damaged");
        await db.SaveChangesAsync(ct);

        return ToExceptionDto(entity, names);
    }

    /// <summary>
    /// Approves an open exception report, deducting stored damaged stock where applicable and recording decision history.
    /// </summary>
    public async Task ApproveExceptionAsync(string code, string actor, string? decisionNote, CancellationToken ct)
    {
        var exc = await db.WarehouseExceptionRecords
            .SingleOrDefaultAsync(e => e.WarehouseCode == DefaultWarehouseCode && e.ExceptionCode == code, ct)
            ?? throw new WarehouseNotFoundException($"Exception '{code}' was not found.");

        RequireState(exc.ManagerStatus is "Open" or "Investigating", "This exception was already reviewed.");
        var names = await ResolveDisplayNamesAsync([exc.ReportedBy, actor], ct);
        var reporterName = names.GetValueOrDefault(exc.ReportedBy, exc.ReportedBy);
        var managerName = names.GetValueOrDefault(actor, actor);
        var nowUtc = DateTimeOffset.UtcNow;

        var isExpired = exc.ExceptionType.Contains("Expir", StringComparison.OrdinalIgnoreCase);

        exc.ManagerStatus = "Approved";
        exc.StaffStatus = "Approved";
        if (isExpired)
        {
            exc.ActionRequired = string.IsNullOrWhiteSpace(decisionNote)
                ? Limit($"Approved by {managerName} — moved to Exception Register for Disposal / Return / Charity.", 300)
                : Limit($"Approved by {managerName}: {decisionNote.Trim()}", 300);
        }
        else
        {
            exc.ActionRequired = string.IsNullOrWhiteSpace(decisionNote)
                ? Limit($"Approved by {managerName}.", 300)
                : Limit($"Approved by {managerName}: {decisionNote.Trim()}", 300);
        }
        exc.Version++;

        var isStored =
            string.Equals(exc.Source, "Within the Warehouse", StringComparison.OrdinalIgnoreCase) ||
            string.Equals(exc.Source, "Stored stock", StringComparison.OrdinalIgnoreCase);

        if (isStored && !isExpired)
        {
            var normalizedSku = exc.Sku.Trim().ToUpperInvariant();
            var stock = await db.WarehouseStockItems
                .Include(s => s.Zone)
                .Include(s => s.ShelfLocation)
                .SingleOrDefaultAsync(s => s.WarehouseCode == DefaultWarehouseCode && s.NormalizedSku == normalizedSku, ct);
            if (stock is not null)
            {
                if (db.Database.IsNpgsql())
                    await WarehouseStockEntrySchema.EnsureTableAsync(db, ct);

                var prevQty = stock.StockQty;
                var deducted = Math.Min(prevQty, Math.Max(0, exc.Quantity));
                stock.StockQty = Math.Max(0, prevQty - deducted);
                stock.UpdatedAtUtc = nowUtc;
                stock.Version++;
                if (stock.ShelfLocation is not null)
                {
                    stock.ShelfLocation.Status = stock.StockQty > 0 ? "Occupied" : "Available";
                    stock.ShelfLocation.Version++;
                }

                var excMeta = ToExceptionDto(exc, names);
                var unitLabel = string.IsNullOrWhiteSpace(excMeta.Unit) ? "units" : excMeta.Unit!;
                var slTime = FormatSriLankaDateTime(nowUtc);
                var historyNote = $"{code}: Removed {deducted} {unitLabel} due to Damaged ({excMeta.Reason ?? exc.ExceptionType}) — Approved by {managerName} on {slTime}.";

                db.WarehouseStockEntries.Add(new WarehouseStockEntryRecord
                {
                    Id = Guid.NewGuid(),
                    WarehouseCode = DefaultWarehouseCode,
                    Sku = stock.Sku,
                    Barcode = stock.Barcode,
                    ProductName = stock.Name,
                    EntryType = "Damaged Write-off (-)",
                    AddedQty = -deducted,
                    StockBefore = prevQty,
                    StockAfter = stock.StockQty,
                    UnitPriceLkr = stock.UnitPriceLkr,
                    TotalPriceLkr = deducted * stock.UnitPriceLkr,
                    ExpiryDate = stock.ExpiryDate?.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture) ?? "N/A",
                    ZoneCode = stock.Zone.Code,
                    LocationSummary = $"{stock.Zone.Code} · {stock.Bin}",
                    Actor = Limit($"Checked by {reporterName} · Approved by {managerName}", 120),
                    Notes = Limit(historyNote, WarehouseDefaults.MaxNoteLength),
                    RecordedAtUtc = nowUtc,
                });
            }
        }

        await EnsureExceptionDecisionHistorySchemaAsync(ct);
        RecordExceptionDecisionHistory(exc, "Approved", actor, decisionNote, nowUtc);
        AddAudit("Exception", code, $"Approved {exc.ExceptionType} report {code} ({exc.Quantity} units, {exc.Source}).", managerName, exc.Zone);
        AddNotification("All", $"Exception {code} Approved", $"{managerName} approved {exc.ExceptionType} report on {exc.ProductName}.", "green", "✓", WarehouseDefaults.AccentSuccess, isExpired ? "exceptions:register" : "adjustments:damaged");
        await db.SaveChangesAsync(ct);
    }

    /// <summary>
    /// Rejects a pending damaged or expired exception report without altering shelf stock and archives the decision.
    /// </summary>
    public async Task RejectExceptionAsync(string code, string actor, string? decisionNote, CancellationToken ct)
    {
        var exc = await db.WarehouseExceptionRecords
            .SingleOrDefaultAsync(e => e.WarehouseCode == DefaultWarehouseCode && e.ExceptionCode == code, ct)
            ?? throw new WarehouseNotFoundException($"Exception '{code}' was not found.");

        RequireState(exc.ManagerStatus is "Open" or "Investigating", "This exception was already reviewed.");
        var names = await ResolveDisplayNamesAsync([actor], ct);
        var managerName = names.GetValueOrDefault(actor, actor);

        exc.ManagerStatus = "Rejected";
        exc.StaffStatus = "Rejected";
        exc.ActionRequired = string.IsNullOrWhiteSpace(decisionNote)
            ? Limit($"Rejected by {managerName}.", 300)
            : Limit($"Rejected by {managerName}: {decisionNote.Trim()}", 300);
        exc.Version++;

        await EnsureExceptionDecisionHistorySchemaAsync(ct);
        RecordExceptionDecisionHistory(exc, "Rejected", actor, decisionNote, DateTimeOffset.UtcNow);
        AddAudit("Exception", code, $"Rejected {exc.ExceptionType} report {code}.", managerName, exc.Zone);
        var isExpiredRej = exc.ExceptionType.Contains("Expir", StringComparison.OrdinalIgnoreCase);
        AddNotification("All", $"Exception {code} Rejected", $"{managerName} rejected {exc.ExceptionType} report on {exc.ProductName}.", "red", "✕", WarehouseDefaults.AccentDanger, isExpiredRej ? "history:expired" : "history:damaged");
        await db.SaveChangesAsync(ct);
    }

    /// <summary>
    /// Approves or rejects an automated expiry-monitor entry, either routing it to the Exception Register or writing it off directly.
    /// </summary>
    public async Task<ExceptionRecordDto> WriteOffOrRejectMonitorExpiredAsync(
        WriteOffExpiredExceptionInput input, string actor, CancellationToken ct)
    {
        var normalizedSku = input.Sku.Trim().ToUpperInvariant();
        var stock = await db.WarehouseStockItems
            .Include(s => s.Zone)
            .Include(s => s.ShelfLocation)
            .SingleOrDefaultAsync(s => s.WarehouseCode == DefaultWarehouseCode && s.NormalizedSku == normalizedSku, ct)
            ?? throw new WarehouseNotFoundException($"Warehouse SKU '{input.Sku}' was not found.");

        var names = await ResolveDisplayNamesAsync([actor], ct);
        var managerName = names.GetValueOrDefault(actor, actor);
        var nowUtc = DateTimeOffset.UtcNow;
        var slTime = FormatSriLankaDateTime(nowUtc);
        var code = await NextCodeAsync(
            "EXC-",
            db.WarehouseExceptionRecords.Where(e => e.WarehouseCode == DefaultWarehouseCode).Select(e => e.ExceptionCode),
            913, 4, ct);

        var expiryStr = !string.IsNullOrWhiteSpace(input.ExpiryDate)
            ? input.ExpiryDate.Trim()
            : stock.ExpiryDate?.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture) ?? "N/A";
        var sourceLabel = string.IsNullOrWhiteSpace(input.Source) ? "Within the Warehouse" : input.Source.Trim();

        var prevQty = stock.StockQty;
        var deducted = (input.Reject || input.DeferRemovalToExceptionsRegister) ? 0 : Math.Min(prevQty, Math.Max(0, input.Qty));

        if (!input.Reject && !input.DeferRemovalToExceptionsRegister && deducted > 0)
        {
            if (db.Database.IsNpgsql())
                await WarehouseStockEntrySchema.EnsureTableAsync(db, ct);

            stock.StockQty = Math.Max(0, prevQty - deducted);
            stock.UpdatedAtUtc = nowUtc;
            stock.Version++;
            if (stock.ShelfLocation is not null)
            {
                stock.ShelfLocation.Status = stock.StockQty > 0 ? "Occupied" : "Available";
                stock.ShelfLocation.Version++;
            }

            db.WarehouseStockEntries.Add(new WarehouseStockEntryRecord
            {
                Id = Guid.NewGuid(),
                WarehouseCode = DefaultWarehouseCode,
                Sku = stock.Sku,
                Barcode = stock.Barcode,
                ProductName = stock.Name,
                EntryType = "Expired Write-off (-)",
                AddedQty = -deducted,
                StockBefore = prevQty,
                StockAfter = stock.StockQty,
                UnitPriceLkr = stock.UnitPriceLkr,
                TotalPriceLkr = deducted * stock.UnitPriceLkr,
                ExpiryDate = expiryStr,
                ZoneCode = stock.Zone.Code,
                LocationSummary = $"{stock.Zone.Code} · {stock.Bin}",
                Actor = Limit($"Flagged by Expiry Monitor · Approved by {managerName}", 120),
                Notes = Limit($"{code}: Removed {deducted} units due to Expired Stock (Exp: {expiryStr}) — Approved by {managerName} on {slTime}.", WarehouseDefaults.MaxNoteLength),
                RecordedAtUtc = nowUtc,
            });
        }

        var noteText = !string.IsNullOrWhiteSpace(input.Note)
            ? input.Note.Trim()
            : input.Reject
                ? $"[Reason: Expired Stock | Scale: units] Auto-flagged expired stock rejected by {managerName} on {slTime}."
                : input.DeferRemovalToExceptionsRegister
                    ? $"[Reason: Expired Stock | Scale: units] Approved in Stock Adjustments & kept in Exception Register by {managerName} on {slTime}."
                    : $"[Reason: Expired Stock | Scale: units] Removed {deducted} expired units (Exp: {expiryStr}) — Approved by {managerName} on {slTime}.";

        var entity = new WarehouseExceptionRecord
        {
            Id = Guid.NewGuid(),
            WarehouseCode = DefaultWarehouseCode,
            ExceptionCode = code,
            Sku = stock.Sku,
            ProductName = stock.Name,
            Zone = Limit($"{stock.Zone.Code} · {stock.Zone.Name} · {stock.Bin}", 160),
            ExceptionType = "Expired",
            Severity = "High",
            Source = sourceLabel,
            BatchNumber = stock.BatchNumber,
            Supplier = stock.Supplier,
            ExpiryDate = expiryStr,
            Quantity = (input.Reject || input.DeferRemovalToExceptionsRegister) ? input.Qty : (deducted > 0 ? deducted : input.Qty),
            ReportedDateLabel = slTime,
            ReportedBy = actor,
            ManagerStatus = input.Reject ? "Rejected" : "Approved",
            StaffStatus = input.Reject ? "Rejected" : "Approved",
            Notes = Limit(noteText, 1000),
            ActionRequired = input.Reject
                ? Limit($"Rejected expired write-off by {managerName}.", 300)
                : input.DeferRemovalToExceptionsRegister
                    ? Limit($"Approved for Exception Register handling by {managerName}.", 300)
                    : Limit($"Approved expired write-off ({deducted} units removed) — Direct write-off completed by {managerName}.", 300),
            CreatedAtUtc = nowUtc,
        };
        await EnsureExceptionDecisionHistorySchemaAsync(ct);
        db.WarehouseExceptionRecords.Add(entity);
        RecordExceptionDecisionHistory(entity, input.Reject ? "Rejected" : "Approved", actor, input.Note, nowUtc);
        AddAudit(
            "Exception",
            code,
            input.Reject
                ? $"Rejected expired write-off for {stock.Name} ({input.Sku})."
                : $"Approved expired write-off {code}: removed {deducted} units of {stock.Sku}.",
            managerName,
            entity.Zone);
        await db.SaveChangesAsync(ct);

        var dtoNames = new Dictionary<string, string>(names, StringComparer.OrdinalIgnoreCase)
        {
            [actor] = managerName,
        };
        return ToExceptionDto(entity, dtoNames);
    }

    /// <summary>
    /// Appends manager investigation notes or updates investigation status on an open exception record.
    /// </summary>
    public async Task AddExceptionNoteAsync(
        string code, string text, string actor, CancellationToken ct, string? status = null, string? actionRequired = null)
    {
        var exc = await db.WarehouseExceptionRecords
            .SingleOrDefaultAsync(e => e.WarehouseCode == DefaultWarehouseCode && e.ExceptionCode == code, ct)
            ?? throw new WarehouseNotFoundException($"Exception '{code}' was not found.");

        exc.Notes = string.IsNullOrWhiteSpace(exc.Notes) ? text.Trim() : $"{exc.Notes} | {text.Trim()}";
        if (!string.IsNullOrWhiteSpace(actionRequired))
            exc.ActionRequired = Limit(actionRequired.Trim(), 300);

        if (exc.ManagerStatus != "Resolved")
        {
            var nextManagerStatus = status?.Trim() switch
            {
                "Open" => "Open",
                "Investigating" => "Investigating",
                _ => "Investigating",
            };
            exc.ManagerStatus = nextManagerStatus;
            if (exc.StaffStatus != "Resolved")
                exc.StaffStatus = nextManagerStatus == "Investigating" ? "Task Issued" : "Pending Review";
        }

        exc.Version++;
        AddAudit("Exception", code, $"Updated investigation on {code} ({exc.ManagerStatus}).", actor, exc.Zone);
        await db.SaveChangesAsync(ct);
    }

    /// <summary>
    /// Marks an open exception record as resolved and notifies relevant workspace stakeholders.
    /// </summary>
    public async Task ResolveExceptionAsync(string code, string resolutionNotes, string actor, CancellationToken ct)
    {
        var exc = await db.WarehouseExceptionRecords
            .SingleOrDefaultAsync(e => e.WarehouseCode == DefaultWarehouseCode && e.ExceptionCode == code, ct)
            ?? throw new WarehouseNotFoundException($"Exception '{code}' was not found.");

        RequireState(exc.ManagerStatus != "Resolved", "This exception was already resolved.");
        exc.ManagerStatus = "Resolved";
        exc.StaffStatus = "Resolved";
        exc.Notes = $"{exc.Notes} · Resolved: {resolutionNotes.Trim()}";
        exc.Version++;
        AddAudit("Exception", code, $"Resolved exception {code}: {resolutionNotes.Trim()}", actor, exc.Zone);
        AddNotification("All", $"Exception {code} Resolved", $"{actor} resolved {exc.Sku} exception.", "green", "✓", WarehouseDefaults.AccentSuccess, "exceptions:register");
        await db.SaveChangesAsync(ct);
    }

    /// <summary>
    /// Saves or updates the per-SKU near-expiry alert threshold window used by exception monitoring.
    /// </summary>
    public async Task<ProductExpiryRuleDto> UpsertProductExpiryRuleAsync(
        string sku, UpsertProductExpiryRuleInput input, string actor, CancellationToken ct)
    {
        var normalizedSku = sku.Trim().ToUpperInvariant();
        if (string.IsNullOrWhiteSpace(normalizedSku))
            throw new WarehouseValidationException(nameof(sku), "Product SKU is required.");
        if (input.ThresholdDays < 1 || input.ThresholdDays > 3650)
            throw new WarehouseValidationException(nameof(input.ThresholdDays), "Threshold days must be between 1 and 3650.");

        var item = await db.WarehouseStockItems
            .AsNoTracking()
            .FirstOrDefaultAsync(i => i.WarehouseCode == DefaultWarehouseCode && i.NormalizedSku == normalizedSku, ct)
            ?? throw new WarehouseNotFoundException($"Inventory product '{normalizedSku}' was not found.");

        await WarehouseExpiryMonitoringSchema.EnsureTablesAsync(db, ct);
        var existing = await db.WarehouseProductExpiryRules
            .SingleOrDefaultAsync(r => r.WarehouseCode == DefaultWarehouseCode && r.Sku == item.Sku, ct);

        var now = DateTimeOffset.UtcNow;
        if (existing is null)
        {
            existing = new WarehouseProductExpiryRule
            {
                Id = Guid.NewGuid(),
                WarehouseCode = DefaultWarehouseCode,
                Sku = item.Sku,
                ThresholdDays = input.ThresholdDays,
                UpdatedBy = actor,
                UpdatedAtUtc = now,
            };
            db.WarehouseProductExpiryRules.Add(existing);
        }
        else
        {
            existing.ThresholdDays = input.ThresholdDays;
            existing.UpdatedBy = actor;
            existing.UpdatedAtUtc = now;
        }

        AddAudit("Exception", item.Sku, $"Updated near-expiry alert threshold for {item.Name} ({item.Sku}) to {input.ThresholdDays} day(s) before expiry.", actor, "Exceptions");
        await db.SaveChangesAsync(ct);

        return new ProductExpiryRuleDto(existing.Sku, existing.ThresholdDays, existing.UpdatedBy, existing.UpdatedAtUtc);
    }

    /// <summary>
    /// Records an approved or rejected exception disposition (Quick Deal, Disposal, Return, or Charity),
    /// conditionally deducts warehouse shelf stock, and archives resolved source exception records.
    /// </summary>
    public async Task<ExceptionDispositionDto> CreateExceptionDispositionAsync(
        CreateExceptionDispositionInput input, string actor, CancellationToken ct)
    {
        var rawType = input.DispositionType.Trim();
        var canonicalType = rawType.ToLowerInvariant() switch
        {
            "quickdeal" or "quick_deal" => "QuickDeal",
            "disposal" or "dispose" => "Disposal",
            "return" => "Return",
            "charity" => "Charity",
            _ => throw new WarehouseValidationException(nameof(input.DispositionType), "Choose QuickDeal, Disposal, Return, or Charity."),
        };
        if (input.Qty < 1)
            throw new WarehouseValidationException(nameof(input.Qty), "Quantity must be at least 1.");

        await WarehouseExpiryMonitoringSchema.EnsureTablesAsync(db, ct);
        await workspaceService.EnsureStockEntrySchemaAsync(ct);

        var normalizedSku = input.Sku.Trim().ToUpperInvariant();
        var trimmedRefId = input.ExceptionId.Trim();
        WarehouseExceptionRecord? excRecord = null;
        WarehouseStockAdjustment? adjRecord = null;
        if (!string.IsNullOrWhiteSpace(trimmedRefId) &&
            !trimmedRefId.StartsWith("AUTO-EXP-", StringComparison.OrdinalIgnoreCase))
        {
            if (trimmedRefId.StartsWith("ADJ-", StringComparison.OrdinalIgnoreCase))
            {
                adjRecord = await db.WarehouseStockAdjustments
                    .SingleOrDefaultAsync(a => a.WarehouseCode == DefaultWarehouseCode && a.AdjustmentCode == trimmedRefId, ct);
            }
            else
            {
                excRecord = await db.WarehouseExceptionRecords
                    .SingleOrDefaultAsync(e => e.WarehouseCode == DefaultWarehouseCode && e.ExceptionCode == trimmedRefId, ct);
            }
        }

        var isSupplierNonExpiry = excRecord is not null
            && excRecord.Source.Contains("Supplier", StringComparison.OrdinalIgnoreCase)
            && !excRecord.ExceptionType.Contains("Expir", StringComparison.OrdinalIgnoreCase);
        var alreadyDeductedOnApprove =
            (excRecord is not null && excRecord.ManagerStatus == "Approved" && !excRecord.ExceptionType.Contains("Expir", StringComparison.OrdinalIgnoreCase)) ||
            (adjRecord is not null && adjRecord.Status == "Approved");
        var shouldDeductStock = !alreadyDeductedOnApprove && (input.DeductWarehouseStock ?? !isSupplierNonExpiry);

        var stock = await db.WarehouseStockItems
            .Include(s => s.Zone)
            .Include(s => s.ShelfLocation)
            .SingleOrDefaultAsync(s => s.WarehouseCode == DefaultWarehouseCode && s.NormalizedSku == normalizedSku, ct);
        if (shouldDeductStock && stock is not null && stock.StockQty > 0 && input.Qty > stock.StockQty)
        {
            throw new WarehouseValidationException(
                nameof(input.Qty),
                $"Quantity exceeds available stock ({stock.StockQty} units).");
        }

        var prefix = canonicalType switch
        {
            "QuickDeal" => "QD-",
            "Disposal" => "DSP-",
            "Return" => "RET-",
            _ => "CHR-",
        };
        var code = canonicalType == "Disposal"
            ? await NextCodeAsync(
                prefix,
                db.WarehouseExceptionDisposals
                    .Where(d => d.WarehouseCode == DefaultWarehouseCode)
                    .Select(d => d.DisposalCode),
                101, 3, ct)
            : await NextCodeAsync(
                prefix,
                db.WarehouseExceptionDispositions
                    .Where(d => d.WarehouseCode == DefaultWarehouseCode && d.DispositionType == canonicalType)
                    .Select(d => d.DispositionCode),
                101, 3, ct);

        var origPrice = Math.Max(0m, decimal.Round(input.OriginalUnitPriceLkr, 2));
        var discountPct = Math.Clamp(input.DiscountPercent, 0, 100);
        var dealPrice = canonicalType == "QuickDeal"
            ? decimal.Round(origPrice * (1m - discountPct / 100m), 0, MidpointRounding.AwayFromZero)
            : 0m;
        var status = canonicalType switch
        {
            "QuickDeal" => "Sent to Branches",
            "Disposal" => "Disposed",
            "Return" => "Sent to Purchasing Manager",
            _ => "Allocated to Charity",
        };
        var now = DateTimeOffset.UtcNow;
        var dateLabel = now.ToLocalTime().ToString("yyyy-MM-dd", CultureInfo.InvariantCulture);

        ExceptionDispositionDto resultDto;
        var target = Limit(input.TargetOrOrganization.Trim(), 160);
        var reasonText = Limit(input.Reason?.Trim() ?? string.Empty, 240);
        var notesText = Limit(input.Notes?.Trim() ?? string.Empty, WarehouseDefaults.MaxNoteLength);
        var expiryText = Limit(input.ExpiryDate?.Trim() ?? "—", 32);
        var measureLabel = Limit(
            string.IsNullOrWhiteSpace(input.MeasureLabel) ? $"{input.Qty} units" : input.MeasureLabel.Trim(),
            80);

        if (canonicalType == "Disposal")
        {
            var disposalEntity = new WarehouseExceptionDisposal
            {
                Id = Guid.NewGuid(),
                WarehouseCode = DefaultWarehouseCode,
                DisposalCode = code,
                ExceptionId = input.ExceptionId.Trim(),
                Sku = normalizedSku,
                ProductName = input.ProductName.Trim(),
                Quantity = input.Qty,
                DisposalMethod = target,
                Reason = reasonText,
                Notes = notesText,
                ExpiryDate = expiryText,
                DateLabel = dateLabel,
                Status = status,
                MeasureLabel = measureLabel,
                CreatedBy = actor,
                CreatedAtUtc = now,
            };
            db.WarehouseExceptionDisposals.Add(disposalEntity);
            resultDto = ToDisposalDto(disposalEntity);
        }
        else
        {
            var entity = new WarehouseExceptionDisposition
            {
                Id = Guid.NewGuid(),
                WarehouseCode = DefaultWarehouseCode,
                DispositionCode = code,
                DispositionType = canonicalType,
                ExceptionId = input.ExceptionId.Trim(),
                Sku = normalizedSku,
                ProductName = input.ProductName.Trim(),
                Quantity = input.Qty,
                OriginalUnitPriceLkr = origPrice,
                DiscountPercent = discountPct,
                DiscountedUnitPriceLkr = dealPrice,
                TargetOrOrganization = target,
                Reason = reasonText,
                Notes = notesText,
                ExpiryDate = expiryText,
                DateLabel = dateLabel,
                Status = status,
                MeasureLabel = measureLabel,
                CreatedBy = actor,
                CreatedAtUtc = now,
            };
            db.WarehouseExceptionDispositions.Add(entity);
            resultDto = ToDispositionDto(entity);
        }

        // Remove the affected quantity from warehouse inventory in the database when the stock is stored inside the warehouse.
        if (shouldDeductStock && stock is not null && stock.StockQty > 0)
        {
            var prevQty = stock.StockQty;
            var removedQty = Math.Min(prevQty, input.Qty);
            stock.StockQty = prevQty - removedQty;
            stock.UpdatedAtUtc = now;
            stock.Version++;

            if (stock.ShelfLocation is not null && stock.ShelfLocation.Status != "Unavailable / Maintenance")
            {
                var shelfStillUsed = stock.StockQty > 0 || await db.WarehouseStockItems.AnyAsync(
                    s => s.Id != stock.Id && s.ShelfLocationId == stock.ShelfLocationId && s.StockQty > 0, ct);
                stock.ShelfLocation.Status = shelfStillUsed ? "Occupied" : "Available";
                stock.ShelfLocation.Version++;
            }

            var actorNames = await ResolveDisplayNamesAsync([actor], ct);
            var actorDisplay = actorNames.GetValueOrDefault(actor, actor);
            var entryType = canonicalType switch
            {
                "QuickDeal" => "Exception Quick Deal (-)",
                "Disposal" => "Exception Disposal (-)",
                "Return" => "Exception Return (-)",
                _ => "Exception Charity (-)",
            };
            db.WarehouseStockEntries.Add(new WarehouseStockEntryRecord
            {
                Id = Guid.NewGuid(),
                WarehouseCode = DefaultWarehouseCode,
                Sku = stock.Sku,
                Barcode = stock.Barcode,
                ProductName = stock.Name,
                EntryType = entryType,
                AddedQty = -removedQty,
                StockBefore = prevQty,
                StockAfter = stock.StockQty,
                UnitPriceLkr = stock.UnitPriceLkr,
                TotalPriceLkr = removedQty * stock.UnitPriceLkr,
                ExpiryDate = stock.ExpiryDate?.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture) ?? expiryText,
                ZoneCode = stock.Zone.Code,
                LocationSummary = $"{stock.Zone.Code} · {stock.Bin}",
                Actor = actorDisplay,
                Notes = Limit($"{code}: {status} ({measureLabel}) -> {target}{(string.IsNullOrWhiteSpace(reasonText) ? "" : $" ({reasonText})")}.", WarehouseDefaults.MaxNoteLength),
                RecordedAtUtc = now,
            });
        }

        // Resolve matching stored exception or adjustment record once handled via disposition.
        if (excRecord is not null && excRecord.ManagerStatus != "Resolved")
        {
            if (excRecord.ManagerStatus is "Open" or "Investigating")
            {
                await EnsureExceptionDecisionHistorySchemaAsync(ct);
                RecordExceptionDecisionHistory(excRecord, "Approved", actor, $"{status} ({code})", now);
            }
            excRecord.ManagerStatus = "Resolved";
            excRecord.StaffStatus = "Resolved";
            excRecord.ActionRequired = Limit($"{status} ({code})", 300);
            excRecord.Version++;
        }
        if (adjRecord is not null && adjRecord.Status != "Approved")
        {
            adjRecord.Status = "Approved";
            adjRecord.Reason = Limit($"{adjRecord.Reason} — {status} ({code})", 300);
            adjRecord.Version++;
        }

        AddAudit("Exception", code, $"{canonicalType} disposition {code} for {resultDto.ProductName} ({normalizedSku}, {input.Qty} units) -> {target}.", actor, WarehouseDefaults.FacilityName);
        if (canonicalType == "Return")
        {
            AddNotification("All", $"Exception Return Sent ({code})", $"{resultDto.ProductName} ({input.Qty} units) routed to {target}.", "amber", "↩", WarehouseDefaults.AccentWarning, "exceptions:returns");
        }
        else if (canonicalType == "Disposal")
        {
            AddNotification("All", $"Expired Stock Disposed ({code})", $"{resultDto.ProductName} ({input.Qty} units) disposed via {target}.", "red", "✕", WarehouseDefaults.AccentDanger, "exceptions:disposals");
        }
        else if (canonicalType == "QuickDeal")
        {
            AddNotification("WarehouseManager", $"Quick Deal Sent ({code})", $"{resultDto.ProductName} ({measureLabel}) offered to {target} at {discountPct}% off.", "blue", "◈", WarehouseDefaults.AccentInfo, "exceptions:quick-deals");
        }
        else if (canonicalType == "Charity")
        {
            AddNotification("WarehouseManager", $"Charity Allocation ({code})", $"{resultDto.ProductName} ({measureLabel}) allocated to {target}.", "green", "✓", WarehouseDefaults.AccentSuccess, "exceptions:charity");
        }
        await db.SaveChangesAsync(ct);

        return resultDto;
    }

    private Task EnsureExceptionDecisionHistorySchemaAsync(CancellationToken ct) =>
        db.Database.IsNpgsql()
            ? WarehouseExceptionDecisionHistorySchema.EnsureTableAsync(db, ct)
            : Task.CompletedTask;

    /// <summary>
    /// Appends an immutable exception decision history record for damaged or expired approvals and rejections.
    /// </summary>
    private void RecordExceptionDecisionHistory(
        WarehouseExceptionRecord exc,
        string decisionStatus,
        string decidedBy,
        string? decisionNote,
        DateTimeOffset nowUtc) =>
        db.WarehouseExceptionDecisionHistories.Add(BuildDecisionHistoryRecord(exc, decisionStatus, decidedBy, decisionNote, nowUtc));

    private static WarehouseExceptionDecisionHistoryRecord BuildDecisionHistoryRecord(
        WarehouseExceptionRecord exc,
        string decisionStatus,
        string actor,
        string? decisionNote,
        DateTimeOffset nowUtc)
    {
        var dto = ToExceptionDto(exc, new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase));
        var isExpired = exc.ExceptionType.Contains("Expir", StringComparison.OrdinalIgnoreCase)
            || exc.Notes.Contains("Expir", StringComparison.OrdinalIgnoreCase);
        var isSupplier = exc.Source.Contains("Supplier", StringComparison.OrdinalIgnoreCase)
            || exc.Source.Contains("arrival", StringComparison.OrdinalIgnoreCase);
        var issueCategory = isExpired ? "Expired" : "Damaged";
        var categoryLabel = isExpired
            ? (isSupplier ? "Expired by Supplier" : "Expired Inside Warehouse")
            : (isSupplier ? "Damaged by Supplier" : "Damaged Inside Warehouse");
        var reasonText = !string.IsNullOrWhiteSpace(dto.Reason)
            ? dto.Reason!
            : (!string.IsNullOrWhiteSpace(decisionNote) ? decisionNote.Trim() : exc.ExceptionType);

        return new WarehouseExceptionDecisionHistoryRecord
        {
            Id = Guid.NewGuid(),
            WarehouseCode = exc.WarehouseCode,
            ExceptionCode = exc.ExceptionCode,
            IssueCategory = issueCategory,
            CategoryLabel = categoryLabel,
            Sku = exc.Sku,
            ProductName = exc.ProductName,
            AffectedQty = Math.Max(0, exc.Quantity),
            Unit = string.IsNullOrWhiteSpace(dto.Unit) ? "units" : dto.Unit!,
            Supplier = string.IsNullOrWhiteSpace(exc.Supplier) ? "Central Supplier" : exc.Supplier,
            Location = exc.Zone,
            Reason = Limit(reasonText, 300),
            ExpiryDate = string.IsNullOrWhiteSpace(exc.ExpiryDate) ? "N/A" : exc.ExpiryDate,
            ReportedBy = exc.ReportedBy,
            DecidedBy = actor,
            DecisionStatus = decisionStatus,
            Notes = Limit(string.IsNullOrWhiteSpace(decisionNote) ? exc.ActionRequired : decisionNote.Trim(), WarehouseDefaults.MaxNoteLength),
            DateLabel = FormatSriLankaDateTime(nowUtc),
            RecordedAtUtc = nowUtc,
        };
    }

    private static ExceptionDispositionDto ToDispositionDto(WarehouseExceptionDisposition d) =>
        new(
            d.DispositionCode,
            d.DispositionType,
            d.ExceptionId,
            d.Sku,
            d.ProductName,
            d.Quantity,
            d.OriginalUnitPriceLkr,
            d.DiscountPercent,
            d.DiscountedUnitPriceLkr,
            d.TargetOrOrganization,
            d.Reason,
            d.Notes,
            d.ExpiryDate,
            d.DateLabel,
            d.Status,
            d.CreatedAtUtc,
            string.IsNullOrWhiteSpace(d.MeasureLabel) ? $"{d.Quantity} units" : d.MeasureLabel);

    private static ExceptionDispositionDto ToDisposalDto(WarehouseExceptionDisposal d) =>
        new(
            d.DisposalCode,
            "Disposal",
            d.ExceptionId,
            d.Sku,
            d.ProductName,
            d.Quantity,
            0m,
            0,
            0m,
            d.DisposalMethod,
            d.Reason,
            d.Notes,
            d.ExpiryDate,
            d.DateLabel,
            d.Status,
            d.CreatedAtUtc,
            string.IsNullOrWhiteSpace(d.MeasureLabel) ? $"{d.Quantity} units" : d.MeasureLabel);
}
