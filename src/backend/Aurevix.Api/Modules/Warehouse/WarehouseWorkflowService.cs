using Aurevix.Api.Auth;
using Aurevix.Api.Data;
using Aurevix.Api.Modules.Warehouse.Contracts;
using Aurevix.Api.Modules.Warehouse.Domain;
using Microsoft.EntityFrameworkCore;

namespace Aurevix.Api.Modules.Warehouse;

/// <summary>
/// Core transactional workflow service for Central Warehouse operations including branch requests,
/// stock corrections, exception approvals, dispositions, history auditing, and reporting.
/// </summary>
public sealed partial class WarehouseWorkflowService(
    ApplicationDbContext db,
    WarehouseWorkspaceService workspaceService,
    Kpi.WarehouseKpiCalculationService kpis)
{
    private const string DefaultWarehouseCode = WarehouseDefaults.DefaultWarehouseCode;

    /// <summary>
    /// Builds the complete synchronized warehouse workspace snapshot scoped to the caller role.
    /// </summary>
    public async Task<WarehouseFullWorkspaceDto> GetFullWorkspaceAsync(
        string currentUsername, string currentRole, CancellationToken ct)
    {
        if (currentRole == "WarehouseManager") await SyncBranchEntriesAsync(ct);
        await WarehouseShortCodeUtility.NormalizeLegacyCodesAsync(db, DefaultWarehouseCode, ct);
        await EnsureFulfillmentSamplesAsync(currentUsername, currentRole, ct);
        await EnsureAdjustmentHistorySchemaAsync(ct);
        await EnsureFulfillmentHistorySchemaAsync(ct);
        await workspaceService.EnsureStockEntrySchemaAsync(ct);

        var manager = currentRole == "WarehouseManager";
        var assignments = manager ? Array.Empty<string>() : await AssignmentKeysAsync(currentUsername, ct);
        var overview = await workspaceService.GetOverviewAsync(ct, manager ? null : currentUsername);
        var assignees = manager ? await StaffAccounts().OrderBy(u => u.UserName)
            .Select(u => new WarehouseAssigneeDto(u.UserName!, u.FullName ?? u.UserName!)).ToListAsync(ct) : [];

        var inventoryBySku = overview.Inventory.ToDictionary(i => i.Sku, StringComparer.OrdinalIgnoreCase);
        var riceFallback = overview.Inventory.FirstOrDefault(i =>
            string.Equals(i.Sku, "SKU-R25", StringComparison.OrdinalIgnoreCase) ||
            i.Name.Contains("Keeri Samba Rice", StringComparison.OrdinalIgnoreCase));

        (string Sku, string Name) DisplayItem(WarehouseBranchRequestItem item)
        {
            if (inventoryBySku.TryGetValue(item.Sku, out var exact))
                return (exact.Sku, exact.Name);
            if (string.Equals(item.Sku, "SAMPLE-RICE-01", StringComparison.OrdinalIgnoreCase) && riceFallback is not null)
                return (riceFallback.Sku, riceFallback.Name);
            return (item.Sku, item.ProductName);
        }

        var pickingRaw = (await db.WarehousePickingTasks
            .AsNoTracking()
            .Where(t => t.WarehouseCode == DefaultWarehouseCode &&
                        (manager || t.AssignedStaff == WarehouseDefaults.OpenPoolAssignee || assignments.Contains(t.AssignedStaff)))
            .ToListAsync(ct))
            .OrderByDescending(t => t.UpdatedAtUtc)
            .ToList();

        var dispatchAuditEntries = await db.WarehouseAuditLogs
            .AsNoTracking()
            .Where(l => l.WarehouseCode == DefaultWarehouseCode && l.Type == "Dispatch")
            .Select(l => new { l.Reference, l.Detail, l.CreatedAtUtc })
            .ToListAsync(ct);

        var approvalUtcByRequestCode = manager
            ? dispatchAuditEntries
                .Where(l => !string.IsNullOrWhiteSpace(l.Reference) &&
                            l.Detail.StartsWith("Approved dispatch", StringComparison.OrdinalIgnoreCase))
                .GroupBy(l => l.Reference, StringComparer.OrdinalIgnoreCase)
                .ToDictionary(g => g.Key, g => g.Max(x => x.CreatedAtUtc), StringComparer.OrdinalIgnoreCase)
            : new Dictionary<string, DateTimeOffset>(StringComparer.OrdinalIgnoreCase);

        var pickingStartedUtcByTaskCode = dispatchAuditEntries
            .Where(l => !string.IsNullOrWhiteSpace(l.Reference) &&
                        l.Detail.Contains("(start ->", StringComparison.OrdinalIgnoreCase))
            .GroupBy(l => l.Reference, StringComparer.OrdinalIgnoreCase)
            .ToDictionary(g => g.Key, g => g.Min(x => x.CreatedAtUtc), StringComparer.OrdinalIgnoreCase);

        var pickingCompletedUtcByTaskCode = dispatchAuditEntries
            .Where(l => !string.IsNullOrWhiteSpace(l.Reference) &&
                        (l.Detail.Contains("(submit_dispatch ->", StringComparison.OrdinalIgnoreCase) ||
                         l.Detail.Contains("(ready_dispatch ->", StringComparison.OrdinalIgnoreCase) ||
                         l.Detail.Contains("(complete_packing ->", StringComparison.OrdinalIgnoreCase)))
            .GroupBy(l => l.Reference, StringComparer.OrdinalIgnoreCase)
            .ToDictionary(g => g.Key, g => g.Max(x => x.CreatedAtUtc), StringComparer.OrdinalIgnoreCase);

        var pickingCreatedUtcByRequestCode = pickingRaw
            .Where(t => !string.IsNullOrWhiteSpace(t.RequestCode))
            .GroupBy(t => t.RequestCode, StringComparer.OrdinalIgnoreCase)
            .ToDictionary(g => g.Key, g => g.Min(t => t.UpdatedAtUtc), StringComparer.OrdinalIgnoreCase);

        var requests = (await db.WarehouseBranchRequests
            .AsNoTracking()
            .Include(r => r.Items)
            .Where(r => manager && r.WarehouseCode == DefaultWarehouseCode)
            .ToListAsync(ct))
            .OrderByDescending(r => r.CreatedAtUtc)
            .Select(r =>
            {
                DateTimeOffset? approvedAtUtc = null;
                if (string.Equals(r.Status, "Approved", StringComparison.OrdinalIgnoreCase) ||
                    string.Equals(r.Status, "Dispatched", StringComparison.OrdinalIgnoreCase))
                {
                    if (approvalUtcByRequestCode.TryGetValue(r.RequestCode, out var auditApprovedUtc))
                    {
                        approvedAtUtc = auditApprovedUtc;
                    }
                    else if (pickingCreatedUtcByRequestCode.TryGetValue(r.RequestCode, out var pickingCreatedUtc))
                    {
                        approvedAtUtc = pickingCreatedUtc;
                    }
                    else
                    {
                        approvedAtUtc = r.CreatedAtUtc;
                    }
                }

                return new BranchRequestDto(
                    r.RequestCode,
                    r.BranchName,
                    r.BranchCode,
                    r.RequestedDateLabel,
                    r.Items.Select(i =>
                    {
                        var resolved = DisplayItem(i);
                        return new BranchRequestItemDto(resolved.Sku, resolved.Name, i.Quantity);
                    }).ToList(),
                    r.TotalUnits,
                    r.Priority,
                    r.Status,
                    r.DestinationBay,
                    r.Remarks,
                    approvedAtUtc.HasValue ? FormatSriLankaDateTime(approvedAtUtc.Value) : null,
                    approvedAtUtc);
            })
            .ToList();

        var pickingDispatchedUtcByTaskCode = dispatchAuditEntries
            .Where(l => !string.IsNullOrWhiteSpace(l.Reference) &&
                        l.Detail.Contains("(complete -> Completed)", StringComparison.OrdinalIgnoreCase))
            .GroupBy(l => l.Reference, StringComparer.OrdinalIgnoreCase)
            .ToDictionary(g => g.Key, g => g.Max(x => x.CreatedAtUtc), StringComparer.OrdinalIgnoreCase);

        var picking = pickingRaw
            .Select(t =>
            {
                DateTimeOffset? startedAtUtc = pickingStartedUtcByTaskCode.TryGetValue(t.TaskCode, out var sUtc)
                    ? sUtc
                    : t.Status is not "Pending"
                    ? t.UpdatedAtUtc
                    : null;

                DateTimeOffset? completedAtUtc = pickingCompletedUtcByTaskCode.TryGetValue(t.TaskCode, out var cUtc)
                    ? cUtc
                    : t.Status is "Packed" or "Ready for Dispatch" or "On Hold" or "Completed"
                    ? t.UpdatedAtUtc
                    : null;

                DateTimeOffset? dispatchedAtUtc = pickingDispatchedUtcByTaskCode.TryGetValue(t.TaskCode, out var dUtc)
                    ? dUtc
                    : t.Status == "Completed"
                    ? t.UpdatedAtUtc
                    : null;

                return new PickingTaskDto(
                    t.TaskCode,
                    t.RequestCode,
                    t.BranchName,
                    t.BranchCode,
                    t.Department,
                    t.AssignedStaff,
                    t.ProductName,
                    t.Sku,
                    t.Barcode,
                    t.BatchNumber,
                    t.ExpiryDate,
                    t.StorageLocation,
                    t.RackShelf,
                    t.ApprovedQty,
                    t.PickedQty,
                    t.RemainingQty,
                    t.Status,
                    t.Progress,
                    t.FefoCompliant,
                    t.PackingSlipId,
                    t.DiscrepancyNote,
                    startedAtUtc.HasValue ? FormatSriLankaDateTime(startedAtUtc.Value) : null,
                    startedAtUtc,
                    completedAtUtc.HasValue ? FormatSriLankaDateTime(completedAtUtc.Value) : null,
                    completedAtUtc,
                    dispatchedAtUtc.HasValue ? FormatSriLankaDateTime(dispatchedAtUtc.Value) : null,
                    dispatchedAtUtc);
            })
            .ToList();

        var relocations = (await db.WarehouseRelocationTasks
            .AsNoTracking()
            .Where(t => t.WarehouseCode == DefaultWarehouseCode && (manager || assignments.Contains(t.AssignedStaff)))
            .ToListAsync(ct))
            .OrderByDescending(t => t.CreatedAtUtc)
            .Select(t => new RelocationTaskDto(
                t.TaskCode, t.Sku, t.ProductName, t.Title, t.SourceLocation, t.DestLocation,
                t.Quantity, t.BatchNumber, t.Status, t.PriorityTone, t.AssignedStaff))
            .ToList();

        var staffTasks = (await VisibleStaffTasks(manager, assignments)
            .AsNoTracking()
            .Where(t => t.WarehouseCode == DefaultWarehouseCode)
            .ToListAsync(ct))
            .OrderBy(t => t.TaskCode)
            .Select(t => new StaffTaskDto(t.TaskCode, t.Title, t.Detail, t.Status, t.Tone, t.ReferenceCode))
            .ToList();

        var adjustmentsRaw = (await db.WarehouseStockAdjustments
            .AsNoTracking()
            .Where(a => a.WarehouseCode == DefaultWarehouseCode && (manager || a.ReportedBy == currentUsername))
            .ToListAsync(ct))
            .OrderByDescending(a => a.CreatedAtUtc)
            .ToList();
        var reporterNames = await ResolveDisplayNamesAsync(adjustmentsRaw.Select(a => a.ReportedBy), ct);
        var adjustments = adjustmentsRaw
            .Select(a => new StockAdjustmentDto(
                a.AdjustmentCode, a.Sku, a.ProductName, a.Location, a.RecordedQty, a.CountedQty,
                a.Variance, a.Reason, a.DateLabel, a.ReportedBy, a.Status, a.CreatedAtUtc,
                reporterNames.GetValueOrDefault(a.ReportedBy, a.ReportedBy)))
            .ToList();

        var exceptionsRaw = (await db.WarehouseExceptionRecords
            .AsNoTracking()
            .Where(e => e.WarehouseCode == DefaultWarehouseCode && (manager || e.ReportedBy == currentUsername))
            .ToListAsync(ct))
            .OrderByDescending(e => e.CreatedAtUtc)
            .ToList();
        var exceptionReporterNames = await ResolveDisplayNamesAsync(exceptionsRaw.Select(e => e.ReportedBy), ct);
        var exceptions = exceptionsRaw
            .Select(e => ToExceptionDto(e, exceptionReporterNames))
            .ToList();

        var instructions = (await db.WarehouseManagerInstructions
            .AsNoTracking()
            .Where(i => i.WarehouseCode == DefaultWarehouseCode)
            .ToListAsync(ct))
            .OrderBy(i => i.InstructionCode)
            .Select(i => new ManagerInstructionDto(
                i.InstructionCode, i.Title, i.ProductName, i.Detail, i.Tag,
                i.ActionLabel, i.Tone, i.Note, i.Acknowledged))
            .ToList();

        var scorecards = await db.WarehouseSopScorecards
            .AsNoTracking()
            .Where(s => s.WarehouseCode == DefaultWarehouseCode)
            .OrderBy(s => s.SortOrder)
            .Select(s => new SopScorecardDto(
                s.Department, s.Symbol, s.Score, s.MaxScore, s.Status,
                s.Deductions, s.Restored, s.Movement, s.Zones, s.KeyFocus))
            .ToListAsync(ct);

        var findings = (await db.WarehouseSopFindings
            .AsNoTracking()
            .Where(f => f.WarehouseCode == DefaultWarehouseCode && (manager || assignments.Contains(f.AssignedStaff)))
            .ToListAsync(ct))
            .OrderBy(f => f.FindingCode)
            .Select(f => new SopFindingDto(
                f.FindingCode, f.Title, f.Criterion, f.Department, f.Zone, f.Points,
                f.ManagerStatus, f.StaffStatus, f.AssignedStaff, f.ActionLabel,
                f.ContainmentAction, f.EvidenceNote, f.EvidenceSubmittedAt))
            .ToList();

        var staffMembers = manager
            ? await BuildStaffDirectoryAsync(picking, relocations, ct)
            : [];

        var excByCode = exceptionsRaw.ToDictionary(e => e.ExceptionCode, StringComparer.OrdinalIgnoreCase);
        var notifications = (await db.WarehouseNotifications
            .AsNoTracking()
            .Where(n => n.WarehouseCode == DefaultWarehouseCode && !n.IsDismissed &&
                        (n.TargetRole == "All" || n.TargetRole == currentRole))
            .ToListAsync(ct))
            .OrderByDescending(n => n.CreatedAtUtc)
            .Select(n => new NotificationDto(
                n.Id.ToString(), n.Title, n.Detail, n.CreatedAtUtc.ToUniversalTime().ToString("dd MMM yyyy HH:mm 'UTC'"),
                n.Tone, n.Symbol, n.CategoryAccent, n.IsRead, ResolveNotificationTargetPage(n, manager, excByCode)))
            .ToList();

        var convosRaw = (await db.WarehouseChatConversations
            .AsNoTracking()
            .Include(c => c.Messages)
            .Where(c => c.WarehouseCode == DefaultWarehouseCode &&
                        (c.ParticipantAUsername == currentUsername ||
                         c.ParticipantBUsername == currentUsername))
            .ToListAsync(ct))
            .OrderByDescending(c => c.UpdatedAtUtc)
            .ToList();

        var peers = convosRaw.Select(c => c.ParticipantAUsername == currentUsername
            ? c.ParticipantBUsername : c.ParticipantAUsername).Distinct().ToArray();
        var contacts = await EligibleWarehouseUsers().AsNoTracking()
            .Where(u => peers.Contains(u.UserName!))
            .Select(u => new
            {
                Username = u.UserName!, u.FullName,
                Manager = db.UserRoles.Any(ur => ur.UserId == u.Id &&
                    db.Roles.Any(r => r.Id == ur.RoleId && r.Name == "WarehouseManager")),
            }).ToDictionaryAsync(u => u.Username, ct);
        var conversations = convosRaw.Select(c =>
        {
            var isParticipantB = string.Equals(c.ParticipantBUsername, currentUsername, StringComparison.OrdinalIgnoreCase);
            var peerUsername = isParticipantB ? c.ParticipantAUsername : c.ParticipantBUsername;
            // Old records may contain names and roles supplied by an untrusted client.
            var contact = contacts.GetValueOrDefault(peerUsername);
            var peerName = string.IsNullOrWhiteSpace(contact?.FullName) ? peerUsername : contact.FullName;
            var peerRole = contact is null ? "" : contact.Manager ? "Warehouse Manager" : "Warehouse Staff";
            var initials = ComputeInitials(peerName);
            var msgs = c.Messages
                .OrderBy(m => m.SentAtUtc)
                .Select((m, idx) => new ChatMessageDto(
                    idx + 1,
                    string.Equals(m.SenderUsername, currentUsername, StringComparison.OrdinalIgnoreCase) ? "me" : "other",
                    m.SenderUsername,
                    m.Body,
                    m.SentAtUtc.ToLocalTime().ToString("HH:mm")))
                .ToList();
            return new ChatConversationDto(
                c.Slug, peerName, "@" + peerUsername, peerRole, initials, c.LastSnippet, false, msgs);
        }).ToList();

        var profile = await GetOrCreateProfileAsync(currentUsername, currentRole, ct);

        var replenishments = (await db.WarehouseReplenishmentRequests
            .AsNoTracking()
            .Where(r => r.WarehouseCode == DefaultWarehouseCode)
            .ToListAsync(ct))
            .OrderByDescending(r => r.CreatedAtUtc)
            .Select(r => new ReplenishmentRequestDto(
                r.ReplenishmentCode, r.ItemsSummary, r.QuantitiesSummary, r.DateLabel,
                r.PurchasingOfficer, r.Status, r.Notes))
            .ToList();

        var supplierSite = await (from assignment in db.UserLocationAssignments
            join user in db.Users on assignment.UserId equals user.Id
            join location in db.Locations on assignment.LocationId equals location.Id
            where user.UserName == currentUsername && location.Status == "Active" && location.Type == "Warehouse"
            select location.Code).SingleOrDefaultAsync(ct);
        var issuedHere = db.SupplierOrders.Where(s => s.WarehouseCode == supplierSite);
        var rawReceipts = (await db.WarehouseGoodsReceipts
            .AsNoTracking()
            .Include(g => g.Lines)
            .Where(g => db.SupplierOrders.Any(s => s.PurchaseOrderId == g.PurchaseOrderId)
                ? g.WarehouseCode == supplierSite && issuedHere.Any(s => s.PurchaseOrderId == g.PurchaseOrderId)
                : g.WarehouseCode == DefaultWarehouseCode)
            .ToListAsync(ct))
            .OrderByDescending(g => g.ReceivedAtUtc)
            .ToList();

        var goodsReceipts = rawReceipts
            .Select(g => new GoodsReceiptDto(
                g.ReceiptCode, g.LinkedReference, g.SupplierName, g.ItemsSummary,
                g.QuantitiesSummary, g.ReceivedDateLabel, g.ReceivedBy, g.Status))
            .ToList();

        // PurchaseOrders stay Draft by design. Only the issued revision is visible
        // to the receiving site. Never publish draft notes or change buyer revisions.
        var inboundPurchaseOrders = (await issuedHere.AsNoTracking()
            .Include(s => s.Revision).ThenInclude(r => r.Lines)
            .Where(s => s.Response == "Accepted").ToListAsync(ct))
            .OrderByDescending(s => s.IssuedAt)
            .Select(order =>
            {
                var revision = order.Revision;
                var received = rawReceipts.Where(g => g.PurchaseOrderId == order.PurchaseOrderId &&
                        g.ReceivedAtUtc >= order.IssuedAt)
                    .SelectMany(g => g.Lines).GroupBy(l => l.Sku, StringComparer.OrdinalIgnoreCase)
                    .ToDictionary(g => g.Key, g => g.Sum(l => l.ReceivedQty), StringComparer.OrdinalIgnoreCase);
                var lines = revision.Lines.OrderBy(l => l.LineNumber).Select(l => new InboundPurchaseOrderLineDto(
                    l.ProductCodeSnapshot, l.ProductNameSnapshot, l.UnitSnapshot, l.Quantity,
                    received.GetValueOrDefault(l.ProductCodeSnapshot))).ToList();
                var status = lines.Count > 0 && lines.All(l => l.ReceivedQty >= l.OrderedQty) ? "Received"
                    : lines.Any(l => l.ReceivedQty > 0) ? "Partially Received" : order.Response;
                return new InboundPurchaseOrderDto(order.PurchaseOrderId, revision.Reference, status,
                    revision.SupplierNameSnapshot, revision.WarehouseNameSnapshot,
                    revision.ExpectedDeliveryDate?.ToString("yyyy-MM-dd"), null, lines);
            }).ToList();

        var kpiRevisionRequests = (await db.WarehouseKpiRevisionRequests
            .AsNoTracking()
            .Where(k => manager && k.WarehouseCode == DefaultWarehouseCode)
            .ToListAsync(ct))
            .OrderByDescending(k => k.CreatedAtUtc)
            .Select(k => new KpiRevisionRequestDto(
                k.Id, k.KpiCode, k.KpiName, k.CurrentTarget, k.RequestedTarget,
                k.Reason, k.RequestedBy, k.Status, k.CreatedAtUtc.ToLocalTime().ToString("dd MMM, HH:mm")))
            .ToList();

        var supplyAdjustments = (await db.WarehouseSupplyAdjustmentRequests.Where(s => manager)
            .AsNoTracking()
            .Where(s => s.WarehouseCode == DefaultWarehouseCode)
            .ToListAsync(ct))
            .OrderByDescending(s => s.CreatedAtUtc)
            .Select(s => new SupplyAdjustmentRequestDto(
                s.RequestCode, s.ProductSummary, s.CurrentQtyLabel, s.RequestedQtyLabel,
                s.DeliveryFrequency, s.EffectiveDate, s.Reason, s.RequestedBy, s.Status))
            .ToList();

        var sopChecklist = (await db.WarehouseSopChecklistItems
            .AsNoTracking()
            .Where(c => c.WarehouseCode == DefaultWarehouseCode)
            .OrderBy(c => c.SortOrder)
            .ToListAsync(ct))
            .Select(c => new SopChecklistItemDto(
                c.Code, c.Title, c.Description, c.IsChecked, c.UpdatedBy,
                c.UpdatedAtUtc.ToLocalTime().ToString("dd MMM, HH:mm")))
            .ToList();

        var regularPurchases = new List<RegularPurchaseScheduleDto>();
        var expiryRules = new List<ProductExpiryRuleDto>();
        var exceptionDispositions = new List<ExceptionDispositionDto>();
        if (manager)
        {
            await WarehouseRegularPurchaseSchema.EnsureDefaultSchedulesAsync(db, DefaultWarehouseCode, "Warehouse System", ct);
            regularPurchases = (await db.WarehouseRegularPurchaseSchedules
                .AsNoTracking()
                .Where(r => r.WarehouseCode == DefaultWarehouseCode)
                .ToListAsync(ct))
                .OrderByDescending(r => r.UpdatedAtUtc)
                .Select(ToRegularPurchaseDto)
                .ToList();

            await WarehouseExpiryMonitoringSchema.EnsureTablesAsync(db, ct);
            expiryRules = (await db.WarehouseProductExpiryRules
                .AsNoTracking()
                .Where(r => r.WarehouseCode == DefaultWarehouseCode)
                .ToListAsync(ct))
                .Select(r => new ProductExpiryRuleDto(r.Sku, r.ThresholdDays, r.UpdatedBy, r.UpdatedAtUtc))
                .ToList();

            var baseDispositions = await db.WarehouseExceptionDispositions
                .AsNoTracking()
                .Where(d => d.WarehouseCode == DefaultWarehouseCode)
                .ToListAsync(ct);
            var disposalRecords = await db.WarehouseExceptionDisposals
                .AsNoTracking()
                .Where(d => d.WarehouseCode == DefaultWarehouseCode)
                .ToListAsync(ct);
            exceptionDispositions = baseDispositions
                .Select(ToDispositionDto)
                .Concat(disposalRecords.Select(ToDisposalDto))
                .OrderByDescending(d => d.CreatedAtUtc ?? DateTimeOffset.MinValue)
                .ToList();
        }

        var rawHistory = (await db.WarehouseAdjustmentHistories
            .AsNoTracking()
            .Where(h => h.WarehouseCode == DefaultWarehouseCode && (manager || h.ReportedBy == currentUsername))
            .ToListAsync(ct))
            .OrderByDescending(h => h.RecordedAtUtc)
            .ToList();
        var historyCodesPresent = rawHistory
            .Select(h => h.AdjustmentCode)
            .ToHashSet(StringComparer.OrdinalIgnoreCase);
        var backfilledHistory = adjustmentsRaw
            .Where(a => !historyCodesPresent.Contains(a.AdjustmentCode))
            .Select(a => new WarehouseAdjustmentHistoryRecord
            {
                Id = a.Id,
                WarehouseCode = a.WarehouseCode,
                AdjustmentCode = a.AdjustmentCode,
                Sku = a.Sku,
                ProductName = a.ProductName,
                Location = a.Location,
                RecordedQty = a.RecordedQty,
                CountedQty = a.CountedQty,
                Variance = a.Variance,
                Reason = a.Reason,
                DateLabel = a.DateLabel,
                ReportedBy = a.ReportedBy,
                ActionBy = a.ReportedBy,
                ActionType = a.Status == "Rejected" ? "Rejected" : a.Status == "Approved" ? "Approved" : "Submitted",
                Status = a.Status,
                RecordedAtUtc = a.CreatedAtUtc,
            })
            .ToList();
        var combinedHistory = rawHistory.Concat(backfilledHistory)
            .OrderByDescending(h => h.RecordedAtUtc)
            .ToList();
        var historyDisplayNames = await ResolveDisplayNamesAsync(
            combinedHistory.Select(h => h.ReportedBy).Concat(combinedHistory.Select(h => h.ActionBy)),
            ct);
        var adjustmentHistory = combinedHistory
            .Select(h => new StockAdjustmentHistoryDto(
                h.Id,
                h.AdjustmentCode,
                h.Sku,
                h.ProductName,
                h.Location,
                h.RecordedQty,
                h.CountedQty,
                h.Variance,
                h.Reason,
                h.DateLabel,
                h.ReportedBy,
                historyDisplayNames.GetValueOrDefault(h.ReportedBy, h.ReportedBy),
                h.ActionBy,
                historyDisplayNames.GetValueOrDefault(h.ActionBy, h.ActionBy),
                h.ActionType,
                h.Status,
                h.RecordedAtUtc))
            .ToList();

        var scanEntriesRaw = (await db.WarehouseStockEntries
            .AsNoTracking()
            .Where(e => e.WarehouseCode == DefaultWarehouseCode && (e.EntryType == "Scan Add" || e.EntryType == "Scan Restock"))
            .ToListAsync(ct))
            .OrderByDescending(e => e.RecordedAtUtc)
            .ToList();
        var scanEntryActors = await ResolveDisplayNamesAsync(
            scanEntriesRaw.Select(e => e.Actor).Where(a => !string.IsNullOrWhiteSpace(a)),
            ct);
        var scanIntakeHistory = scanEntriesRaw
            .Select(e =>
            {
                inventoryBySku.TryGetValue(e.Sku, out var stockItem);
                return new WarehouseStockEntryDto(
                    e.Id,
                    e.Sku,
                    string.IsNullOrWhiteSpace(e.Barcode) ? stockItem?.Barcode ?? string.Empty : e.Barcode,
                    string.IsNullOrWhiteSpace(e.ProductName) ? stockItem?.Name ?? e.Sku : e.ProductName,
                    e.EntryType,
                    e.AddedQty,
                    e.StockBefore,
                    e.StockAfter,
                    e.UnitPriceLkr,
                    $"LKR {e.UnitPriceLkr.ToString("N0", System.Globalization.CultureInfo.InvariantCulture)}",
                    e.TotalPriceLkr,
                    $"LKR {e.TotalPriceLkr.ToString("N0", System.Globalization.CultureInfo.InvariantCulture)}",
                    e.ExpiryDate,
                    e.ZoneCode,
                    e.LocationSummary,
                    scanEntryActors.GetValueOrDefault(e.Actor, e.Actor),
                    e.Notes,
                    e.RecordedAtUtc,
                    string.IsNullOrWhiteSpace(e.BrandName) ? null : e.BrandName,
                    string.IsNullOrWhiteSpace(e.Manufacturer) ? stockItem?.Supplier : e.Manufacturer,
                    string.IsNullOrWhiteSpace(e.NetWeight) ? null : e.NetWeight,
                    string.IsNullOrWhiteSpace(e.Variant) ? null : e.Variant,
                    string.IsNullOrWhiteSpace(e.CountryOfRegistration) ? null : e.CountryOfRegistration,
                    string.IsNullOrWhiteSpace(e.Department) ? null : e.Department,
                    string.IsNullOrWhiteSpace(e.BatchNumber) ? stockItem?.BatchNumber : e.BatchNumber);
            })
            .ToList();

        var exceptionDecisionCodes = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        await EnsureExceptionDecisionHistorySchemaAsync(ct);
        var rawExcHistory = (await db.WarehouseExceptionDecisionHistories
            .AsNoTracking()
            .Where(h => h.WarehouseCode == DefaultWarehouseCode && (manager || h.ReportedBy == currentUsername))
            .ToListAsync(ct))
            .OrderByDescending(h => h.RecordedAtUtc)
            .ToList();
        foreach (var item in rawExcHistory)
            exceptionDecisionCodes.Add(item.ExceptionCode);

        var backfilledExcHistory = exceptionsRaw
            .Where(e => e.ManagerStatus is "Approved" or "Resolved" or "Rejected" && !exceptionDecisionCodes.Contains(e.ExceptionCode))
            .Select(e => BuildDecisionHistoryRecord(
                e,
                e.ManagerStatus == "Rejected" ? "Rejected" : "Approved",
                actor: currentUsername,
                decisionNote: e.ActionRequired,
                nowUtc: e.CreatedAtUtc))
            .ToList();
        var combinedExcHistory = rawExcHistory.Concat(backfilledExcHistory)
            .OrderByDescending(h => h.RecordedAtUtc)
            .ToList();
        var excHistoryNames = await ResolveDisplayNamesAsync(
            combinedExcHistory.Select(h => h.ReportedBy).Concat(combinedExcHistory.Select(h => h.DecidedBy)),
            ct);
        var exceptionDecisionHistory = combinedExcHistory
            .Select(h => new ExceptionDecisionHistoryDto(
                h.Id,
                h.ExceptionCode,
                h.IssueCategory,
                h.CategoryLabel,
                h.Sku,
                h.ProductName,
                h.AffectedQty,
                h.Unit,
                h.Supplier,
                h.Location,
                h.Reason,
                h.ExpiryDate,
                h.ReportedBy,
                excHistoryNames.GetValueOrDefault(h.ReportedBy, h.ReportedBy),
                h.DecidedBy,
                excHistoryNames.GetValueOrDefault(h.DecidedBy, h.DecidedBy),
                h.DecisionStatus,
                h.Notes,
                h.DateLabel,
                h.RecordedAtUtc))
            .ToList();

        var homePriorities = manager
            ? BuildHomePriorities(
                overview,
                requests,
                inboundPurchaseOrders,
                goodsReceipts,
                exceptionsRaw,
                expiryRules,
                exceptionDispositions)
            : [];

        var homeSupportingMetrics = manager
            ? await BuildHomeSupportingMetricsAsync(currentUsername, requests, ct)
            : null;

        var homeKpiCards = manager
            ? BuildHomeKpiCards(overview.Summary)
            : [];

        var inventoryOperations = manager
            ? BuildInventoryOperations(replenishments, adjustments, overview.Zones)
            : [];

        var staffDutySchedules = manager
            ? await BuildStaffDutySchedulesAsync(
                staffMembers, overview, picking, relocations, findings, adjustmentsRaw, exceptionsRaw, ct)
            : [];

        var staffCounts = manager
            ? await BuildStaffSummaryCountsAsync(staffMembers.Count, ct)
            : null;
        var approvedRequestHistory = manager
            ? await LoadApprovedRequestHistoryAsync(requests, ct)
            : [];
        var completedDispatchHistory = manager
            ? await LoadCompletedDispatchHistoryAsync(picking, ct)
            : [];
        return new WarehouseFullWorkspaceDto(
            overview, requests, picking, relocations, staffTasks, adjustments,
            exceptions, instructions, scorecards, findings, staffMembers,
            notifications, conversations, profile,
            replenishments, goodsReceipts, inboundPurchaseOrders, kpiRevisionRequests,
            supplyAdjustments, sopChecklist, assignees, regularPurchases, expiryRules, exceptionDispositions,
            adjustmentHistory, scanIntakeHistory, exceptionDecisionHistory, homePriorities, homeSupportingMetrics, homeKpiCards, inventoryOperations,
            staffDutySchedules, staffCounts, approvedRequestHistory, completedDispatchHistory);
    }

    private static IReadOnlyList<WarehouseInventoryOperationDto> BuildInventoryOperations(
        IReadOnlyList<ReplenishmentRequestDto> replenishments,
        IReadOnlyList<StockAdjustmentDto> adjustments,
        IReadOnlyList<WarehouseZoneDto> zones)
    {
        var openReplenishments = replenishments.Count(r => !string.Equals(r.Status, "Received", StringComparison.OrdinalIgnoreCase));
        var pendingCorrections = adjustments.Count(a => string.Equals(a.Status, "Pending Review", StringComparison.OrdinalIgnoreCase));
        return
        [
            new WarehouseInventoryOperationDto(
                "request-stock",
                "Request Stock",
                "Request products from Purchasing Manager",
                "requests",
                "requests-replenishment",
                openReplenishments),
            new WarehouseInventoryOperationDto(
                "stock-correction",
                "Stock Correction",
                "Review stock correction requests & counts",
                "adjustments",
                "adjustments-corrections",
                pendingCorrections),
            new WarehouseInventoryOperationDto(
                "storage-locations",
                "Storage Locations",
                "View storage zone overview & bin capacities",
                "locations",
                "locations-zones",
                zones.Count),
        ];
    }

    private static IReadOnlyList<WarehouseHomeKpiCardDto> BuildHomeKpiCards(WarehouseSummaryDto summary) =>
    [
        new WarehouseHomeKpiCardDto(
            "total-skus",
            "Total Stock SKUs",
            summary.TotalSkus,
            "inventory",
            "inventory-table",
            "All",
            "blue"),
        new WarehouseHomeKpiCardDto(
            "in-stock",
            "In Stock",
            summary.InStockCount,
            "inventory",
            "inventory-table",
            "In Stock",
            "green"),
        new WarehouseHomeKpiCardDto(
            "low-stock",
            "Low Stock Items",
            summary.LowStockCount,
            "inventory",
            "inventory-table",
            "Low Stock",
            "amber"),
        new WarehouseHomeKpiCardDto(
            "out-of-stock",
            "Out of Stock",
            summary.OutOfStockCount,
            "inventory",
            "inventory-table",
            "Out of Stock",
            "red"),
    ];

    private async Task<WarehouseHomeSupportingMetricsDto> BuildHomeSupportingMetricsAsync(
        string currentUsername,
        IReadOnlyList<BranchRequestDto> requests,
        CancellationToken ct)
    {
        var slOffset = TimeSpan.FromHours(5.5);
        var slNow = DateTimeOffset.UtcNow.ToOffset(slOffset);
        var slToday = DateOnly.FromDateTime(slNow.DateTime);

        var auditCreatedDates = await db.WarehouseAuditLogs
            .AsNoTracking()
            .Where(l => l.WarehouseCode == DefaultWarehouseCode)
            .Select(l => l.CreatedAtUtc)
            .ToListAsync(ct);
        var todayMovementsCount = auditCreatedDates.Count(
            dt => DateOnly.FromDateTime(dt.ToOffset(slOffset).DateTime) == slToday);

        var currentUserId = await db.Users
            .AsNoTracking()
            .Where(u => u.UserName == currentUsername)
            .Select(u => u.Id)
            .SingleOrDefaultAsync(ct);
        var activeChatsCount = string.IsNullOrWhiteSpace(currentUserId)
            ? 0
            : await db.ChatParticipants.AsNoTracking().CountAsync(p => p.UserId == currentUserId, ct);
        var unreadChatMessagesCount = string.IsNullOrWhiteSpace(currentUserId)
            ? 0
            : await (
                from message in db.ChatMessages.AsNoTracking()
                join participant in db.ChatParticipants.AsNoTracking()
                    on message.ConversationId equals participant.ConversationId
                where participant.UserId == currentUserId
                    && message.Sequence > participant.LastReadSequence
                    && message.Sequence > participant.ClearedThroughSequence
                    && message.SenderUserId != currentUserId
                select message.Id
            ).CountAsync(ct);

        var branchesServedCount = requests
            .Select(r => string.IsNullOrWhiteSpace(r.BranchCode) ? r.BranchName : r.BranchCode)
            .Where(b => !string.IsNullOrWhiteSpace(b))
            .Distinct(StringComparer.OrdinalIgnoreCase)
            .Count();

        return new WarehouseHomeSupportingMetricsDto(
            todayMovementsCount,
            slToday.ToString("yyyy-MM-dd", System.Globalization.CultureInfo.InvariantCulture),
            activeChatsCount,
            unreadChatMessagesCount,
            branchesServedCount,
            "history:history-movements",
            "chat:private-chat",
            "requests:requests-dispatched");
    }

    private static IReadOnlyList<WarehouseHomePriorityDto> BuildHomePriorities(
        WarehouseOverviewDto overview,
        IReadOnlyList<BranchRequestDto> requests,
        IReadOnlyList<InboundPurchaseOrderDto> inboundPurchaseOrders,
        IReadOnlyList<GoodsReceiptDto> goodsReceipts,
        IReadOnlyList<WarehouseExceptionRecord> exceptionsRaw,
        IReadOnlyList<ProductExpiryRuleDto> expiryRules,
        IReadOnlyList<ExceptionDispositionDto> exceptionDispositions)
    {
        var lowStockCount = overview.Summary.LowStockCount;
        var pendingBranchRequests = requests.Count(r => string.Equals(r.Status, "Pending", StringComparison.OrdinalIgnoreCase));
        var pendingInboundCount = inboundPurchaseOrders.Count(po => !string.Equals(po.Status, "Received", StringComparison.OrdinalIgnoreCase));
        var inboundCount = inboundPurchaseOrders.Count > 0 ? inboundPurchaseOrders.Count : goodsReceipts.Count;

        var ruleDaysBySku = expiryRules.ToDictionary(r => r.Sku, r => r.ThresholdDays, StringComparer.OrdinalIgnoreCase);
        var disposedSkus = exceptionDispositions
            .Select(d => d.Sku)
            .ToHashSet(StringComparer.OrdinalIgnoreCase);
        var today = DateOnly.FromDateTime(DateTime.UtcNow.AddHours(5).AddMinutes(30));

        var autoExpirySkus = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        foreach (var item in overview.Inventory)
        {
            if (item.StockQty <= 0 || string.IsNullOrWhiteSpace(item.ExpiryDate) || disposedSkus.Contains(item.Sku))
                continue;
            if (!DateOnly.TryParse(item.ExpiryDate, System.Globalization.CultureInfo.InvariantCulture, out var expiryDate))
                continue;

            var thresholdDays = ruleDaysBySku.GetValueOrDefault(item.Sku, 30);
            var daysRemaining = expiryDate.DayNumber - today.DayNumber;
            if (daysRemaining <= thresholdDays)
                autoExpirySkus.Add(item.Sku);
        }

        var manualRegisterCount = exceptionsRaw.Count(e =>
        {
            if (disposedSkus.Contains(e.Sku) || autoExpirySkus.Contains(e.Sku))
                return false;

            var isNearExpiry = string.Equals(e.ExceptionType, "Near Expiry", StringComparison.OrdinalIgnoreCase) ||
                string.Equals(e.ExceptionType, "Expiry within 48h", StringComparison.OrdinalIgnoreCase);
            var isExpired = !isNearExpiry &&
                (e.ExceptionType.Contains("expir", StringComparison.OrdinalIgnoreCase) ||
                 e.Notes.Contains("expir", StringComparison.OrdinalIgnoreCase));
            if (!isNearExpiry && !isExpired)
                return false;

            if (isExpired)
                return string.Equals(e.ManagerStatus, "Approved", StringComparison.OrdinalIgnoreCase) &&
                       !(e.ActionRequired ?? string.Empty).Contains("Direct write-off completed", StringComparison.OrdinalIgnoreCase);

            return e.ManagerStatus is "Open" or "Investigating" or "Approved";
        });

        var exceptionRegisterCount = autoExpirySkus.Count + manualRegisterCount;

        return
        [
            new WarehouseHomePriorityDto(
                "low-stock",
                $"Low Stock Items ({lowStockCount})",
                lowStockCount > 0
                    ? $"{lowStockCount} SKU{(lowStockCount == 1 ? string.Empty : "s")} below reorder threshold"
                    : "All SKUs above reorder threshold",
                lowStockCount,
                "inventory",
                "inventory-table",
                "Low Stock",
                lowStockCount > 0 ? "amber" : "green"),
            new WarehouseHomePriorityDto(
                "branch-requests",
                $"Branch Requests ({pendingBranchRequests})",
                pendingBranchRequests > 0
                    ? $"{pendingBranchRequests} awaiting review in incoming queue"
                    : "Incoming branch queue cleared",
                pendingBranchRequests,
                "requests",
                "requests-incoming",
                null,
                pendingBranchRequests > 0 ? "blue" : "green"),
            new WarehouseHomePriorityDto(
                "inbound-orders",
                $"Inbound Purchase Orders ({inboundCount})",
                inboundPurchaseOrders.Count > 0
                    ? $"{pendingInboundCount} pending arrival · {goodsReceipts.Count} receipts logged"
                    : $"{goodsReceipts.Count} goods receipts from Purchasing",
                inboundCount,
                "requests",
                "requests-inbound",
                null,
                pendingInboundCount > 0 ? "blue" : "green"),
            new WarehouseHomePriorityDto(
                "exceptions",
                $"Exception Register ({exceptionRegisterCount})",
                exceptionRegisterCount > 0
                    ? $"{exceptionRegisterCount} near-expiry or expired items"
                    : "No active expiry exceptions",
                exceptionRegisterCount,
                "exceptions",
                "exceptions-register",
                null,
                exceptionRegisterCount > 0 ? "red" : "green"),
        ];
    }

    public async Task ApproveBranchRequestAsync(string requestCode, string actor, CancellationToken ct, string? assignedStaff = null)
    {
        var req = await db.WarehouseBranchRequests
            .Include(r => r.Items)
            .SingleOrDefaultAsync(r => r.WarehouseCode == DefaultWarehouseCode && r.RequestCode == requestCode, ct)
            ?? throw new WarehouseNotFoundException($"Branch request '{requestCode}' was not found.");

        RequireState(req.Status == "Pending", "Only pending requests can be approved.");
        RequireState(req.Items.Count != 0 && req.Items.All(line => line.Quantity > 0), "Check the request lines.");
        string? resolvedAssignee = null;
        if (!string.IsNullOrWhiteSpace(assignedStaff))
            resolvedAssignee = await ResolveAssigneeAsync(assignedStaff, ct, allowOpenPool: true);

        req.Status = "Approved";
        req.Version++;

        var stockItems = await db.WarehouseStockItems
            .Include(s => s.Zone)
            .Include(s => s.ShelfLocation)
            .Where(s => s.WarehouseCode == DefaultWarehouseCode)
            .ToListAsync(ct);

        var existingPicking = await db.WarehousePickingTasks
            .Where(p => p.WarehouseCode == DefaultWarehouseCode && p.RequestCode == requestCode)
            .ToListAsync(ct);

        int idx = 0;
        foreach (var line in req.Items)
        {
            idx++;
            var stock = ResolveWarehouseStockForRequestLine(stockItems, line.Sku)
                ?? throw new WarehouseValidationException("sku", $"No warehouse stock record exists for {line.Sku}.");
            if (!string.Equals(line.Sku, stock.Sku, StringComparison.OrdinalIgnoreCase))
            {
                line.Sku = stock.Sku;
                line.ProductName = stock.Name;
            }
            RequireState(!stock.IsQuarantined && stock.StockQty >= line.Quantity,
                $"Insufficient available stock for {line.Sku}. Review inventory before approving.");
            stock.StockQty -= line.Quantity;
            stock.UpdatedAtUtc = DateTimeOffset.UtcNow;
            stock.Version++;
            await RefreshShelfOccupancyAsync(stock, ct);

            if (existingPicking.Count == 0)
                AddPickingTask(req, line, stock, idx, resolvedAssignee);
        }

        await SyncLinkedBranchEntriesAsync(req, "Approved", creditBranchStock: false, ct);
        AddAudit("Dispatch", requestCode, $"Approved dispatch of {req.TotalUnits} units to {req.BranchName}.", actor, req.DestinationBay);
        AddNotification("All", $"Branch Request {requestCode} Approved", $"{req.TotalUnits} units queued for picking to {req.BranchName}.", "blue", "◈", "#2563eb", "requests:dispatch");
        await db.SaveChangesAsync(ct);

        await EnsureFulfillmentHistorySchemaAsync(ct);
        var approvedAtUtc = DateTimeOffset.UtcNow;
        var itemsSummary = Limit(
            string.Join(", ", req.Items.Select(i => $"{i.ProductName} ({i.Quantity})")),
            WarehouseDefaults.MaxAuditDetailLength);
        await WarehouseFulfillmentHistorySchema.InsertApprovedRequestAsync(
            db,
            new WarehouseApprovedRequestHistoryRecord
            {
                Id = Guid.NewGuid(),
                WarehouseCode = DefaultWarehouseCode,
                RequestCode = req.RequestCode,
                BranchCode = req.BranchCode,
                BranchName = req.BranchName,
                ItemsSummary = itemsSummary,
                TotalUnits = req.TotalUnits,
                ApprovedBy = actor,
                ApprovedAtLabel = FormatSriLankaDateTime(approvedAtUtc),
                ApprovedAtUtc = approvedAtUtc,
                RecordedAtUtc = approvedAtUtc,
            },
            ct);
    }

    public async Task RejectBranchRequestAsync(string requestCode, string reason, string actor, CancellationToken ct)
    {
        var req = await db.WarehouseBranchRequests
            .SingleOrDefaultAsync(r => r.WarehouseCode == DefaultWarehouseCode && r.RequestCode == requestCode, ct)
            ?? throw new WarehouseNotFoundException($"Branch request '{requestCode}' was not found.");

        RequireState(req.Status == "Pending", "Only pending requests can be rejected.");
        req.Status = "Rejected";
        req.Remarks = reason.Trim();
        req.Version++;
        await SyncLinkedBranchEntriesAsync(req, "Rejected", creditBranchStock: false, ct);
        AddAudit("Dispatch", requestCode, $"Rejected request {requestCode}: {req.Remarks}", actor, req.DestinationBay);
        await db.SaveChangesAsync(ct);
    }

    public async Task AdjustBranchRequestQuantityAsync(
        string requestCode,
        AdjustBranchRequestQuantityInput input,
        string actor,
        CancellationToken ct)
    {
        var req = await db.WarehouseBranchRequests
            .Include(r => r.Items)
            .SingleOrDefaultAsync(r => r.WarehouseCode == DefaultWarehouseCode && r.RequestCode == requestCode, ct)
            ?? throw new WarehouseNotFoundException($"Branch request '{requestCode}' was not found.");

        RequireState(req.Status == "Pending", "Only pending requests can have quantities adjusted.");
        if (string.IsNullOrWhiteSpace(input.Reason))
            throw new WarehouseValidationException(nameof(input.Reason), "Select a reason for changing the quantity.");
        if (input.Items.Count == 0)
            throw new WarehouseValidationException(nameof(input.Items), "Specify at least one item quantity.");

        var itemUpdates = new Dictionary<string, int>(StringComparer.OrdinalIgnoreCase);
        foreach (var line in input.Items)
        {
            var skuKey = line.Sku.Trim();
            if (!itemUpdates.TryAdd(skuKey, line.Quantity))
                throw new WarehouseValidationException(nameof(input.Items), $"Duplicate SKU '{skuKey}' in adjustment.");
        }

        var stockItems = await db.WarehouseStockItems
            .Where(s => s.WarehouseCode == DefaultWarehouseCode)
            .ToListAsync(ct);

        var changes = new List<string>();
        var matchedInputSkus = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        foreach (var existing in req.Items)
        {
            var resolvedStock = ResolveWarehouseStockForRequestLine(stockItems, existing.Sku);
            if (resolvedStock is not null && !string.Equals(existing.Sku, resolvedStock.Sku, StringComparison.OrdinalIgnoreCase))
            {
                existing.Sku = resolvedStock.Sku;
                existing.ProductName = resolvedStock.Name;
            }

            int nextQty;
            if (itemUpdates.TryGetValue(existing.Sku, out nextQty))
            {
                matchedInputSkus.Add(existing.Sku);
            }
            else if (resolvedStock is not null && itemUpdates.TryGetValue(resolvedStock.Sku, out nextQty))
            {
                matchedInputSkus.Add(resolvedStock.Sku);
            }
            else if (string.Equals(existing.Sku, "SKU-R25", StringComparison.OrdinalIgnoreCase) &&
                     itemUpdates.TryGetValue("SAMPLE-RICE-01", out nextQty))
            {
                matchedInputSkus.Add("SAMPLE-RICE-01");
            }
            else
            {
                continue;
            }

            if (nextQty <= 0)
                throw new WarehouseValidationException(nameof(input.Items), $"Supply quantity for {existing.Sku} must be at least 1.");
            if (existing.Quantity != nextQty)
                changes.Add($"{existing.ProductName}: {existing.Quantity} -> {nextQty}");
            existing.Quantity = nextQty;
        }

        foreach (var skuKey in itemUpdates.Keys)
        {
            if (!matchedInputSkus.Contains(skuKey))
                throw new WarehouseValidationException(nameof(input.Items), $"Item SKU '{skuKey}' is not part of this branch request.");
        }

        var reasonText = string.IsNullOrWhiteSpace(input.Note)
            ? input.Reason.Trim()
            : $"{input.Reason.Trim()} — {input.Note.Trim()}";
        var summaryChanges = changes.Count > 0 ? string.Join(", ", changes) : $"{req.Items.Sum(i => i.Quantity)} units confirmed";

        req.TotalUnits = req.Items.Sum(i => i.Quantity);
        req.Remarks = Limit($"Qty adjusted ({summaryChanges}). Reason: {reasonText}", 500);
        req.Version++;

        if (req.BranchEntryGroupId.HasValue)
        {
            var groupId = req.BranchEntryGroupId.Value;
            var linkedEntries = await db.BranchEntries
                .Where(e => e.Kind == "Warehouse request" && (e.RequestGroupId == groupId || e.Id == groupId))
                .ToListAsync(ct);
            var skuIds = linkedEntries
                .Where(e => e.ProductSkuId.HasValue)
                .Select(e => e.ProductSkuId!.Value)
                .Distinct()
                .ToList();
            var skuMap = skuIds.Count == 0
                ? new Dictionary<Guid, string>()
                : await db.ProductSkus.AsNoTracking()
                    .Where(s => skuIds.Contains(s.Id))
                    .ToDictionaryAsync(s => s.Id, s => s.Sku, ct);

            foreach (var entry in linkedEntries)
            {
                if (entry.ProductSkuId.HasValue && skuMap.TryGetValue(entry.ProductSkuId.Value, out var entrySku))
                {
                    var matchingLine = req.Items.FirstOrDefault(i =>
                        string.Equals(i.Sku, entrySku, StringComparison.OrdinalIgnoreCase) ||
                        (string.Equals(entrySku, "SAMPLE-RICE-01", StringComparison.OrdinalIgnoreCase) &&
                         string.Equals(i.Sku, "SKU-R25", StringComparison.OrdinalIgnoreCase)));
                    if (matchingLine is not null)
                    {
                        var previousQty = entry.Quantity;
                        entry.Quantity = matchingLine.Quantity;
                        entry.Note = Limit(
                            $"Warehouse supply updated ({previousQty} -> {matchingLine.Quantity} units). Reason: {reasonText}",
                            1000);
                    }
                }
            }
        }

        AddAudit("Request", requestCode, $"Adjusted supply quantity for {requestCode} to {req.TotalUnits} units. Reason: {reasonText}", actor, req.DestinationBay);
        AddNotification("All", $"Branch Request {requestCode} Quantity Updated", $"Adjusted {req.BranchName} supply to {req.TotalUnits} units ({reasonText}).", "amber", "◈", "#d97706", "requests:incoming");
        await db.SaveChangesAsync(ct);
    }

    public async Task CreatePickingListAsync(string requestCode, string? assignedStaff, string actor, CancellationToken ct)
    {
        var req = await db.WarehouseBranchRequests
            .Include(r => r.Items)
            .SingleOrDefaultAsync(r => r.WarehouseCode == DefaultWarehouseCode && r.RequestCode == requestCode, ct)
            ?? throw new WarehouseNotFoundException($"Branch request '{requestCode}' was not found.");

        RequireState(req.Status == "Approved", "Approve the request before creating a picking list.");
        if (!string.IsNullOrWhiteSpace(assignedStaff)) assignedStaff = await ResolveAssigneeAsync(assignedStaff, ct, allowOpenPool: true);
        if (await db.WarehousePickingTasks.AnyAsync(p => p.WarehouseCode == DefaultWarehouseCode && p.RequestCode == requestCode, ct))
            return;

        var stockItems = await db.WarehouseStockItems.Include(s => s.Zone).Where(s => s.WarehouseCode == DefaultWarehouseCode).ToListAsync(ct);
        int idx = 0;
        foreach (var line in req.Items)
        {
            idx++;
            var stock = ResolveWarehouseStockForRequestLine(stockItems, line.Sku)
                ?? throw new WarehouseValidationException("sku", $"No warehouse stock record exists for {line.Sku}.");
            AddPickingTask(req, line, stock, idx, assignedStaff);
        }
        AddAudit("Dispatch", requestCode, $"Created picking list for {requestCode}.", actor, req.DestinationBay);
        await db.SaveChangesAsync(ct);
    }

    private static WarehouseStockItem? ResolveWarehouseStockForRequestLine(
        IReadOnlyCollection<WarehouseStockItem> stockItems,
        string requestedSku)
    {
        var exact = stockItems.FirstOrDefault(s => string.Equals(s.Sku, requestedSku, StringComparison.OrdinalIgnoreCase));
        if (exact is not null) return exact;
        if (string.Equals(requestedSku, "SAMPLE-RICE-01", StringComparison.OrdinalIgnoreCase))
            return stockItems.FirstOrDefault(s => string.Equals(s.Sku, "SKU-R25", StringComparison.OrdinalIgnoreCase))
                ?? stockItems.FirstOrDefault(s => s.Name.Contains("Keeri Samba Rice", StringComparison.OrdinalIgnoreCase));
        return null;
    }

    private static void RequireState(bool allowed, string message)
    {
        if (!allowed) throw new WarehouseValidationException("workflow", message);
    }

    /// <summary>Builds the Warehouse Staff Directory by merging persisted roster entries with live WarehouseStaff user accounts.</summary>
    private async Task<List<StaffMemberDto>> BuildStaffDirectoryAsync(
        IReadOnlyList<PickingTaskDto> picking,
        IReadOnlyList<RelocationTaskDto> relocations,
        CancellationToken ct)
    {
        var rosterRows = await db.WarehouseStaffMembers
            .AsNoTracking()
            .Where(s => s.WarehouseCode == DefaultWarehouseCode)
            .OrderBy(s => s.SortOrder)
            .ToListAsync(ct);

        var staffUsers = await db.Users
            .AsNoTracking()
            .Where(u =>
                u.UserName != null &&
                u.UserName.Length > 0 &&
                u.UserName.Length < 120 &&
                db.UserRoles.Any(ur =>
                    ur.UserId == u.Id &&
                    db.Roles.Any(r => r.Id == ur.RoleId && r.Name == "WarehouseStaff")) &&
                (!db.UserLocationAssignments.Any(a => a.UserId == u.Id) ||
                 db.UserLocationAssignments.Any(a =>
                     a.UserId == u.Id &&
                     db.Locations.Any(l =>
                         l.Id == a.LocationId &&
                         l.Status == "Active" &&
                         (l.Type == "Warehouse" || l.Type == "Storage")))))
            .OrderBy(u => u.FullName ?? u.UserName)
            .ToListAsync(ct);

        var usernames = staffUsers.Select(u => u.UserName!).ToList();
        var userIds = staffUsers.Select(u => u.Id).ToList();

        var profiles = usernames.Count > 0
            ? (await db.WarehouseUserProfiles
                .AsNoTracking()
                .Where(p => usernames.Contains(p.Username))
                .ToListAsync(ct))
                .ToDictionary(p => p.Username, StringComparer.OrdinalIgnoreCase)
            : new Dictionary<string, WarehouseUserProfile>(StringComparer.OrdinalIgnoreCase);

        var siteNames = userIds.Count > 0
            ? (await (from assignment in db.UserLocationAssignments.AsNoTracking()
                      join location in db.Locations on assignment.LocationId equals location.Id
                      where userIds.Contains(assignment.UserId) &&
                            location.Status == "Active" &&
                            (location.Type == "Warehouse" || location.Type == "Storage")
                      select new { assignment.UserId, location.Name, location.Code })
                      .ToListAsync(ct))
                .GroupBy(x => x.UserId)
                .ToDictionary(g => g.Key, g =>
                {
                    var first = g.First();
                    return string.IsNullOrWhiteSpace(first.Code) ? first.Name : $"{first.Name} ({first.Code})";
                })
            : new Dictionary<string, string>();

        var userByUsername = staffUsers.ToDictionary(u => u.UserName!, StringComparer.OrdinalIgnoreCase);
        var coveredUsernames = new HashSet<string>(StringComparer.OrdinalIgnoreCase);

        int CountCompletedForUser(string? username, string? displayName, int baseCompleted)
        {
            var handle = (username ?? string.Empty).Trim().TrimStart('@');
            var cleanName = (displayName ?? string.Empty).Trim();
            bool MatchesStaff(string assignee)
            {
                var trimmed = assignee.Trim().TrimStart('@');
                return (!string.IsNullOrEmpty(handle) && string.Equals(trimmed, handle, StringComparison.OrdinalIgnoreCase)) ||
                       (!string.IsNullOrEmpty(cleanName) && string.Equals(trimmed, cleanName, StringComparison.OrdinalIgnoreCase));
            }
            var pickingDone = picking.Count(p =>
                (p.Status == "Completed" || p.Status == "Packed") && MatchesStaff(p.AssignedStaff));
            var relocationDone = relocations.Count(r =>
                r.Status == "Completed" && MatchesStaff(r.AssignedStaff));
            return Math.Max(baseCompleted, pickingDone + relocationDone);
        }

        var result = new List<StaffMemberDto>(rosterRows.Count + staffUsers.Count);
        foreach (var s in rosterRows)
        {
            var normalizedUser = s.Username.Trim().TrimStart('@');
            ApplicationUser? matchedUser = null;
            if (!string.IsNullOrEmpty(normalizedUser) && userByUsername.TryGetValue(normalizedUser, out matchedUser))
                coveredUsernames.Add(matchedUser.UserName!);

            var email = !string.IsNullOrWhiteSpace(s.Email) && s.Email != "—"
                ? s.Email
                : matchedUser?.Email ?? "—";
            var phone = !string.IsNullOrWhiteSpace(s.Phone) && s.Phone != "—"
                ? s.Phone
                : matchedUser?.PhoneNumber ?? "—";
            var status = matchedUser is not null && !matchedUser.IsActive ? "Off Duty" : s.Status;
            var completed = CountCompletedForUser(s.Username, s.Name, s.CompletedTasks);

            result.Add(new StaffMemberDto(
                s.EmployeeCode,
                string.IsNullOrWhiteSpace(s.Name) ? matchedUser?.FullName ?? s.Username : s.Name,
                s.Username,
                s.RoleTitle,
                s.Zone,
                s.Shift,
                status,
                string.IsNullOrWhiteSpace(phone) ? "—" : phone,
                string.IsNullOrWhiteSpace(email) ? "—" : email,
                completed));
        }

        var staffCodes = await ResolveRoleEmployeeCodesAsync("WarehouseStaff", ct);
        foreach (var user in staffUsers)
        {
            if (coveredUsernames.Contains(user.UserName!))
                continue;

            profiles.TryGetValue(user.UserName!, out var prof);
            var placeholder = prof is not null &&
                              (prof.EmployeeId is "EMP-WHM-002" or "EMP-WHS-011") &&
                              prof.JoinedDate == "15 August 2021";

            var fullName = string.IsNullOrWhiteSpace(user.FullName) ? user.UserName! : user.FullName.Trim();
            var employeeCode = prof is not null && !placeholder && !string.IsNullOrWhiteSpace(prof.EmployeeId)
                ? prof.EmployeeId
                : staffCodes.GetValueOrDefault(user.UserName!, user.UserName!);
            var email = string.IsNullOrWhiteSpace(user.Email) ? "—" : user.Email.Trim();
            var profilePhone = prof is not null && !(placeholder && prof.Phone == "011 555 0198")
                ? prof.Phone
                : string.Empty;
            var phone = !string.IsNullOrWhiteSpace(profilePhone)
                ? profilePhone.Trim()
                : string.IsNullOrWhiteSpace(user.PhoneNumber) ? "—" : user.PhoneNumber.Trim();
            var zone = prof is not null && !placeholder && !string.IsNullOrWhiteSpace(prof.AssignedZones)
                ? prof.AssignedZones.Trim()
                : siteNames.GetValueOrDefault(user.Id, "Central Warehouse (WH_001)");
            var shift = prof is not null && !placeholder && !string.IsNullOrWhiteSpace(prof.ShiftHours)
                ? prof.ShiftHours.Trim()
                : "Day Shift";
            var status = user.IsActive ? "On Duty" : "Off Duty";
            var completed = CountCompletedForUser(user.UserName, fullName, 0);

            result.Add(new StaffMemberDto(
                employeeCode,
                fullName,
                user.UserName!,
                "Warehouse Staff",
                zone,
                shift,
                status,
                phone,
                email,
                completed));
        }

        return result;
    }

    // Managed usernames are immutable. Use @username for new assignments.
    // A legacy roster label is safe only when it has a unique username mapping.
    private IQueryable<ApplicationUser> StaffAccounts() => db.Users.AsNoTracking().Where(u =>
        u.IsActive && u.AccountSetup == AccountSetupState.Complete && u.UserName != null &&
        u.UserName.Length > 0 && u.UserName.Length < 120 &&
        db.UserRoles.Any(ur => ur.UserId == u.Id && db.Roles.Any(r => r.Id == ur.RoleId && r.Name == "WarehouseStaff")) &&
        (!db.UserLocationAssignments.Any(a => a.UserId == u.Id) ||
         db.UserLocationAssignments.Any(a => a.UserId == u.Id && db.Locations.Any(l =>
             l.Id == a.LocationId && l.Status == "Active" && (l.Type == "Warehouse" || l.Type == "Storage")))));

    private async Task<string[]> AssignmentKeysAsync(string username, CancellationToken ct)
    {
        if (!await StaffAccounts().AnyAsync(u => u.UserName == username, ct)) return [];
        var roster = await db.WarehouseStaffMembers.AsNoTracking()
            .Where(s => s.WarehouseCode == DefaultWarehouseCode)
            .Select(s => new { s.Name, s.Username }).ToListAsync(ct);
        return roster.Where(m => !string.IsNullOrWhiteSpace(m.Name) && !m.Name.StartsWith('@'))
            .GroupBy(m => m.Name, StringComparer.OrdinalIgnoreCase)
            .Where(g => g.Count() == 1 && string.Equals(g.Single().Username.TrimStart('@'), username, StringComparison.OrdinalIgnoreCase))
            .Select(g => g.Single().Name).Append("@" + username).ToArray();
    }

    private async Task<string> ResolveAssigneeAsync(string name, CancellationToken ct, bool allowOpenPool = false)
    {
        var key = name.Trim();
        if (allowOpenPool && string.Equals(key, WarehouseDefaults.OpenPoolAssignee, StringComparison.OrdinalIgnoreCase))
            return WarehouseDefaults.OpenPoolAssignee;
        if (!key.StartsWith('@'))
        {
            var mapped = await db.WarehouseStaffMembers.AsNoTracking()
                .Where(m => m.WarehouseCode == DefaultWarehouseCode && m.Name == key)
                .Select(m => m.Username).Take(2).ToListAsync(ct);
            RequireState(mapped.Count == 1, "Select a unique warehouse staff account.");
            key = mapped[0];
        }
        var normalized = key.TrimStart('@').ToUpperInvariant();
        var user = await StaffAccounts().SingleOrDefaultAsync(u => u.NormalizedUserName == normalized, ct);
        if (user == null) throw new WarehouseValidationException("staffName", "Choose an active warehouse staff account.");
        return "@" + user.UserName;
    }

    private async Task EnsureAssignedAsync(string owner, string actor, string role, CancellationToken ct, bool allowOpenPool = false)
    {
        if (role == "WarehouseManager") return;
        var keys = await AssignmentKeysAsync(actor, ct);
        if (allowOpenPool && string.Equals(owner, WarehouseDefaults.OpenPoolAssignee, StringComparison.OrdinalIgnoreCase) && keys.Length > 0)
            return;
        if (!keys.Contains(owner))
            throw new WarehouseNotFoundException("Assigned work was not found.");
    }

    // Shift tasks are shared, except where their reference links to individually assigned work.
    private IQueryable<WarehouseStaffTask> VisibleStaffTasks(bool manager, string[] keys)
    {
        var tasks = db.WarehouseStaffTasks.Where(t => t.WarehouseCode == DefaultWarehouseCode);
        if (manager) return tasks;
        return tasks.Where(t => !db.WarehousePickingTasks.Any(p => p.WarehouseCode == t.WarehouseCode &&
                    p.TaskCode == t.ReferenceCode && !keys.Contains(p.AssignedStaff)) &&
            !db.WarehouseRelocationTasks.Any(r => r.WarehouseCode == t.WarehouseCode &&
                    r.TaskCode == t.ReferenceCode && !keys.Contains(r.AssignedStaff)) &&
            !db.WarehouseSopFindings.Any(f => f.WarehouseCode == t.WarehouseCode &&
                    f.FindingCode == t.ReferenceCode && !keys.Contains(f.AssignedStaff)));
    }

    private void AddPickingTask(WarehouseBranchRequest request, WarehouseBranchRequestItem line,
        WarehouseStockItem stock, int index, string? assignee)
    {
        db.WarehousePickingTasks.Add(new WarehousePickingTask
        {
            Id = Guid.NewGuid(), WarehouseCode = DefaultWarehouseCode,
            TaskCode = $"PKL-{request.RequestCode.Replace("BREQ-", "")}-{index:00}",
            RequestCode = request.RequestCode, BranchName = request.BranchName, BranchCode = request.BranchCode,
            Department = stock.Zone.Name, AssignedStaff = assignee?.Trim() ?? string.Empty,
            ProductName = line.ProductName, Sku = stock.Sku, Barcode = stock.Barcode,
            BatchNumber = stock.BatchNumber, ExpiryDate = stock.ExpiryDate?.ToString("yyyy-MM-dd") ?? "",
            StorageLocation = stock.Zone.Name, RackShelf = $"{stock.Rack} · {stock.Bin}",
            ApprovedQty = line.Quantity, RemainingQty = line.Quantity, Status = "Pending",
            UpdatedAtUtc = DateTimeOffset.UtcNow,
        });
    }

    public async Task UpdatePickingTaskAsync(
        string taskCode, string action, string? staffName, int? pickedQty, string? note, string actor, CancellationToken ct, string role, string? barcode = null)
    {
        var task = await db.WarehousePickingTasks
            .SingleOrDefaultAsync(t => t.WarehouseCode == DefaultWarehouseCode && t.TaskCode == taskCode, ct)
            ?? throw new WarehouseNotFoundException($"Picking task '{taskCode}' was not found.");
        await EnsureAssignedAsync(task.AssignedStaff, actor, role, ct, allowOpenPool: action == "start");

        var allowed = action switch
        {
            "assign" => task.Status is not ("Completed" or "Ready for Dispatch" or "On Hold" or "Rejected"),
            "start" => task.Status is "Pending" or "Discrepancy",
            "confirm_qty" or "discrepancy" => task.Status is "Pending" or "In Progress",
            "verify" or "start_packing" => task.Status == "Picked" && task.PickedQty == task.ApprovedQty,
            "complete_packing" or "reopen_packing" => (action == "complete_packing" && task.Status == "Packing") ||
                                                       (action == "reopen_packing" && task.Status == "Packed"),
            "ready_dispatch" or "submit_dispatch" => task.Status == "Packed",
            "hold_dispatch" or "reject_dispatch" or "complete" => task.Status is "Packed" or "Ready for Dispatch" or "On Hold" ||
                                                                   (task.Status is "Picked" or "Packing" && task.Progress >= 100),
            _ => false,
        };
        RequireState(allowed, "The task is not at the required stage. Refresh and review its status.");
        WarehouseCompletedDispatchHistoryRecord? pendingCompletedHistory = null;
        switch (action)
        {
            case "assign":
                task.AssignedStaff = await ResolveAssigneeAsync(staffName!, ct);
                break;
            case "start":
                if (string.Equals(task.AssignedStaff, WarehouseDefaults.OpenPoolAssignee, StringComparison.OrdinalIgnoreCase))
                    task.AssignedStaff = "@" + actor;
                task.Status = "In Progress";
                break;
            case "confirm_qty":
                if (role == "WarehouseStaff" || barcode is not null)
                    RequireState(!string.IsNullOrWhiteSpace(task.Barcode) && barcode?.Trim() == task.Barcode,
                        "Scan the barcode assigned to this picking task.");
                var q = pickedQty ?? 0;
                RequireState(q > task.PickedQty && q <= task.ApprovedQty, "Check the remaining quantity before confirming.");
                RequireState(!DateOnly.TryParse(task.ExpiryDate, out var expiry) || expiry >= DateOnly.FromDateTime(DateTime.UtcNow),
                    "This batch has expired. Report a discrepancy.");
                task.PickedQty = q;
                task.RemainingQty = Math.Max(0, task.ApprovedQty - q);
                task.Progress = task.ApprovedQty > 0 ? (int)Math.Round(q * 100.0 / task.ApprovedQty) : 100;
                task.Status = task.RemainingQty == 0 ? "Picked" : "In Progress";
                break;
            case "discrepancy":
                task.Status = "Discrepancy";
                task.DiscrepancyNote = note?.Trim();
                break;
            case "verify":
                task.Status = "Picked";
                break;
            case "start_packing":
                task.Status = "Packing";
                break;
            case "complete_packing":
                task.Status = "Packed";
                task.PackingSlipId ??= await NextCodeAsync(
                    "PSL-",
                    db.WarehousePickingTasks
                        .Where(p => p.WarehouseCode == DefaultWarehouseCode && p.PackingSlipId != null)
                        .Select(p => p.PackingSlipId!),
                    1001, 4, ct);
                break;
            case "reopen_packing":
                task.Status = "Packing";
                break;
            case "ready_dispatch":
            case "submit_dispatch":
                task.Status = "Ready for Dispatch";
                task.DiscrepancyNote = null;
                if (action == "submit_dispatch")
                {
                    AddNotification("All", $"Ready for Dispatch ({task.PackingSlipId ?? taskCode})",
                        $"{actor} completed picking & packing for {task.ProductName} ({task.ApprovedQty} units) to {task.BranchName}.",
                        "blue", "◈", "#2563eb", "requests:dispatch");
                }
                break;
            case "hold_dispatch":
                if (task.Status == "On Hold")
                {
                    task.Status = "Ready for Dispatch";
                    task.DiscrepancyNote = null;
                }
                else
                {
                    task.Status = "On Hold";
                    task.DiscrepancyNote = string.IsNullOrWhiteSpace(note)
                        ? "Placed on hold by Warehouse Manager."
                        : note.Trim();
                }
                break;
            case "reject_dispatch":
                var rejectReason = string.IsNullOrWhiteSpace(note)
                    ? "Dispatch rejected by Warehouse Manager."
                    : note.Trim();
                task.Status = "Rejected";
                task.DiscrepancyNote = rejectReason;

                var restoreStock = await db.WarehouseStockItems
                    .Include(s => s.ShelfLocation)
                    .FirstOrDefaultAsync(s => s.WarehouseCode == DefaultWarehouseCode && s.Sku == task.Sku, ct);
                if (restoreStock is not null && task.ApprovedQty > 0)
                {
                    restoreStock.StockQty += task.ApprovedQty;
                    restoreStock.UpdatedAtUtc = DateTimeOffset.UtcNow;
                    restoreStock.Version++;
                    await RefreshShelfOccupancyAsync(restoreStock, ct);
                }

                var linkedReq = await db.WarehouseBranchRequests.SingleOrDefaultAsync(
                    r => r.WarehouseCode == DefaultWarehouseCode && r.RequestCode == task.RequestCode, ct);
                if (linkedReq is not null)
                {
                    linkedReq.Version++;
                    var hasRemainingActive = await db.WarehousePickingTasks.AnyAsync(
                        other => other.WarehouseCode == DefaultWarehouseCode &&
                                 other.RequestCode == task.RequestCode &&
                                 other.Id != task.Id &&
                                 other.Status != "Rejected",
                        ct);
                    if (!hasRemainingActive && linkedReq.Status == "Approved")
                    {
                        linkedReq.Status = "Rejected";
                        linkedReq.Remarks = rejectReason;
                        await SyncLinkedBranchEntriesAsync(linkedReq, "Rejected", creditBranchStock: false, ct);
                    }
                }
                AddNotification("All", $"Dispatch Rejected ({taskCode})",
                    $"{actor} rejected dispatch {taskCode} for {task.BranchName}: {rejectReason}",
                    "amber", "⚠", "#dc2626", "requests:dispatch");
                break;
            case "complete":
                task.Status = "Completed";
                var req = await db.WarehouseBranchRequests.SingleOrDefaultAsync(
                    r => r.WarehouseCode == DefaultWarehouseCode && r.RequestCode == task.RequestCode, ct);
                if (req is null || req.Status != "Approved")
                    throw new WarehouseValidationException("request", "An approved request is required.");
                // Serialize concurrent line completions with the existing request concurrency token.
                req.Version++;
                if (!await db.WarehousePickingTasks.AnyAsync(other => other.WarehouseCode == DefaultWarehouseCode &&
                        other.RequestCode == task.RequestCode && other.Id != task.Id && other.Status != "Completed", ct))
                {
                    req.Status = "Dispatched";
                    await SyncLinkedBranchEntriesAsync(req, "Dispatched", creditBranchStock: true, ct);
                }
                var completedAtUtc = DateTimeOffset.UtcNow;
                pendingCompletedHistory = new WarehouseCompletedDispatchHistoryRecord
                {
                    Id = Guid.NewGuid(),
                    WarehouseCode = DefaultWarehouseCode,
                    TaskCode = task.TaskCode,
                    RequestCode = task.RequestCode,
                    PackingSlipId = string.IsNullOrWhiteSpace(task.PackingSlipId) ? task.TaskCode : task.PackingSlipId,
                    BranchCode = task.BranchCode,
                    BranchName = task.BranchName,
                    Sku = task.Sku,
                    ProductName = task.ProductName,
                    Units = task.ApprovedQty,
                    StaffMember = task.AssignedStaff,
                    ApprovedBy = actor,
                    CompletedAtLabel = FormatSriLankaDateTime(completedAtUtc),
                    CompletedAtUtc = completedAtUtc,
                    RecordedAtUtc = completedAtUtc,
                };
                break;
            default:
                throw new WarehouseValidationException("action", "Unsupported picking task action.");
        }

        task.UpdatedAtUtc = DateTimeOffset.UtcNow;
        task.Version++;
        AddAudit("Dispatch", taskCode, $"Picking task {taskCode} updated ({action} -> {task.Status}).", actor, task.StorageLocation);
        await db.SaveChangesAsync(ct);

        if (pendingCompletedHistory is not null)
        {
            await EnsureFulfillmentHistorySchemaAsync(ct);
            await WarehouseFulfillmentHistorySchema.InsertCompletedDispatchAsync(db, pendingCompletedHistory, ct);
        }
    }

    public async Task ConfirmRelocationAsync(string taskCode, string actor, CancellationToken ct, string role)
    {
        var task = await db.WarehouseRelocationTasks
            .SingleOrDefaultAsync(t => t.WarehouseCode == DefaultWarehouseCode && t.TaskCode == taskCode, ct)
            ?? throw new WarehouseNotFoundException($"Relocation task '{taskCode}' was not found.");
        await EnsureAssignedAsync(task.AssignedStaff, actor, role, ct);
        RequireState(task.Status is "Relocation requested" or "Putaway assigned", "This move is already complete.");

        var stock = await db.WarehouseStockItems
            .SingleOrDefaultAsync(s => s.WarehouseCode == DefaultWarehouseCode && s.Sku == task.Sku, ct)
            ?? throw new WarehouseNotFoundException("The stock item for this move was not found.");
        var parts = task.DestLocation.Split('/', StringSplitOptions.TrimEntries | StringSplitOptions.RemoveEmptyEntries);
        RequireState(parts.Length >= 2 && task.Quantity > 0 && task.Quantity <= stock.StockQty &&
            (string.IsNullOrWhiteSpace(task.BatchNumber) || task.BatchNumber == stock.BatchNumber),
            "Check the move destination, available quantity and batch with your manager.");

        task.Status = "Completed";
        task.Version++;
        AddAudit("Relocation", taskCode, $"Confirmed physical move of {task.Quantity}x {task.Sku} to {task.DestLocation}.", actor, task.DestLocation);
        // Same scoped context. Save the task, stock, shelves and audit trail together.
        await workspaceService.UpdateStockAsync(task.Sku, new UpdateWarehouseStockRequest
        {
            StockQty = stock.StockQty, Version = stock.Version, Bin = parts[^1], ZoneCode = parts[0],
            StaffStorageStatus = "Stored", Reason = $"Confirmed move {taskCode}",
        }, actor, ct, staffOperation: true);
    }

    public async Task<StaffTaskDto> CreateStaffTaskAsync(
        CreateStaffTaskInput input, string actor, CancellationToken ct)
    {
        var tone = input.Tone.Trim().ToLowerInvariant() is "blue" or "amber" or "green" or "red"
            ? input.Tone.Trim().ToLowerInvariant()
            : "blue";
        var code = await NextCodeAsync(
            "TSK-",
            db.WarehouseStaffTasks.Where(t => t.WarehouseCode == DefaultWarehouseCode).Select(t => t.TaskCode),
            105, 3, ct);
        var entity = new WarehouseStaffTask
        {
            Id = Guid.NewGuid(),
            WarehouseCode = DefaultWarehouseCode,
            TaskCode = code,
            Title = Limit(input.Title.Trim(), 160),
            Detail = Limit(input.Detail.Trim(), 500),
            Status = "Pending",
            Tone = tone,
            ReferenceCode = string.IsNullOrWhiteSpace(input.ReferenceCode) ? null : Limit(input.ReferenceCode.Trim(), 64),
            UpdatedAtUtc = DateTimeOffset.UtcNow,
        };
        db.WarehouseStaffTasks.Add(entity);
        AddAudit("Task", code, $"Assigned shift task '{entity.Title}'.", actor, "Central Warehouse");
        AddNotification("WarehouseStaff", $"New Shift Task ({code})", entity.Title, tone, "✓", "#2563eb", "home:tasks");
        await db.SaveChangesAsync(ct);
        return new StaffTaskDto(entity.TaskCode, entity.Title, entity.Detail, entity.Status, entity.Tone, entity.ReferenceCode);
    }

    public async Task<RelocationTaskDto> CreateRelocationTaskAsync(
        CreateRelocationTaskInput input, string actor, CancellationToken ct)
    {
        var normalizedSku = input.Sku.Trim().ToUpperInvariant();
        var stock = await db.WarehouseStockItems
            .Include(i => i.Zone)
            .SingleOrDefaultAsync(i => i.WarehouseCode == DefaultWarehouseCode && i.NormalizedSku == normalizedSku, ct)
            ?? throw new WarehouseValidationException(nameof(input.Sku), $"Warehouse SKU '{input.Sku}' was not found.");
        RequireState(input.Qty > 0 && input.Qty <= stock.StockQty, "Relocation quantity must be between 1 and available stock.");

        var locCode = input.DestLocationCode.Trim().ToUpperInvariant();
        var shelf = await db.WarehouseShelfLocations
            .Include(s => s.Zone)
            .SingleOrDefaultAsync(s => s.WarehouseCode == DefaultWarehouseCode && s.NormalizedLocationCode == locCode, ct)
            ?? throw new WarehouseValidationException(nameof(input.DestLocationCode), $"Shelf location '{input.DestLocationCode}' was not found.");
        RequireState(shelf.Status != "Unavailable / Maintenance", "Destination shelf is currently unavailable.");

        var assignee = await ResolveAssigneeAsync(input.AssignedStaff, ct);
        var tone = input.PriorityTone.Trim().ToLowerInvariant() is "amber" or "blue" ? input.PriorityTone.Trim().ToLowerInvariant() : "blue";
        var code = await NextCodeAsync(
            "REL-",
            db.WarehouseRelocationTasks.Where(t => t.WarehouseCode == DefaultWarehouseCode).Select(t => t.TaskCode),
            203, 3, ct);
        var source = $"{stock.Zone.Code} / {stock.Bin}";
        var dest = $"{shelf.Zone.Code} / {shelf.LocationCode}";
        var title = Limit(
            string.IsNullOrWhiteSpace(input.Title)
                ? $"Move {stock.Name} to {shelf.LocationCode}"
                : input.Title.Trim(),
            WarehouseLimits.RelocationTitleLength
        );

        var entity = new WarehouseRelocationTask
        {
            Id = Guid.NewGuid(),
            WarehouseCode = DefaultWarehouseCode,
            TaskCode = code,
            Sku = stock.Sku,
            ProductName = stock.Name,
            Title = title,
            SourceLocation = source,
            DestLocation = dest,
            Quantity = input.Qty,
            BatchNumber = stock.BatchNumber,
            Status = stock.StaffStorageStatus == "Awaiting Putaway" ? "Putaway assigned" : "Relocation requested",
            PriorityTone = tone,
            AssignedStaff = assignee,
            CreatedAtUtc = DateTimeOffset.UtcNow,
        };
        db.WarehouseRelocationTasks.Add(entity);
        AddAudit("Relocation", code, $"Assigned {assignee} to move {input.Qty}x {stock.Sku} from {source} to {dest}.", actor, dest);
        AddNotification("WarehouseStaff", $"Relocation Task ({code})", $"{stock.Name} -> {dest}", tone, "⇄", "#2563eb", "locations:relocations");
        await db.SaveChangesAsync(ct);

        return new RelocationTaskDto(
            entity.TaskCode, entity.Sku, entity.ProductName, entity.Title,
            entity.SourceLocation, entity.DestLocation, entity.Quantity, entity.BatchNumber,
            entity.Status, entity.PriorityTone, entity.AssignedStaff);
    }

    public async Task ToggleStaffTaskAsync(string taskCode, string actor, CancellationToken ct, string role)
    {
        var manager = role == "WarehouseManager";
        var task = await VisibleStaffTasks(manager, manager ? [] : await AssignmentKeysAsync(actor, ct))
            .SingleOrDefaultAsync(t => t.WarehouseCode == DefaultWarehouseCode && t.TaskCode == taskCode, ct)
            ?? throw new WarehouseNotFoundException($"Staff task '{taskCode}' was not found.");

        task.Status = task.Status == "Completed" ? "In Progress" : "Completed";
        task.Tone = task.Status == "Completed" ? "green" : "blue";
        task.UpdatedAtUtc = DateTimeOffset.UtcNow;
        task.Version++;
        AddAudit("Task", taskCode, $"Staff task '{task.Title}' marked as {task.Status}.", actor, "Central Warehouse");
        await db.SaveChangesAsync(ct);
    }

    public async Task<ManagerInstructionDto> CreateManagerInstructionAsync(
        CreateManagerInstructionInput input, string actor, CancellationToken ct)
    {
        var tone = input.Tone.Trim().ToLowerInvariant() is "blue" or "red" or "amber"
            ? input.Tone.Trim().ToLowerInvariant()
            : "amber";
        var code = await NextCodeAsync(
            "INS-",
            db.WarehouseManagerInstructions.Where(i => i.WarehouseCode == DefaultWarehouseCode).Select(i => i.InstructionCode),
            101, 3, ct);
        var entity = new WarehouseManagerInstruction
        {
            Id = Guid.NewGuid(),
            WarehouseCode = DefaultWarehouseCode,
            InstructionCode = code,
            Title = Limit(input.Title.Trim(), 160),
            ProductName = Limit(input.Product.Trim(), 200),
            Detail = Limit(input.Detail.Trim(), 500),
            Tag = string.IsNullOrWhiteSpace(input.Tag) ? "Manager Directive" : Limit(input.Tag.Trim(), 64),
            ActionLabel = string.IsNullOrWhiteSpace(input.ActionLabel) ? "Acknowledge" : Limit(input.ActionLabel.Trim(), 80),
            Tone = tone,
            Note = string.IsNullOrWhiteSpace(input.Note) ? $"Issued by {actor}." : Limit(input.Note.Trim(), 500),
            Acknowledged = false,
            CreatedAtUtc = DateTimeOffset.UtcNow,
        };
        db.WarehouseManagerInstructions.Add(entity);
        AddAudit("Exception", code, $"Issued manager instruction '{entity.Title}' for {entity.ProductName}.", actor, "Central Warehouse");
        AddNotification("WarehouseStaff", $"New Manager Instruction ({code})", entity.Title, tone, "!", "#d97706", "exceptions:instructions");
        await db.SaveChangesAsync(ct);

        return new ManagerInstructionDto(
            entity.InstructionCode, entity.Title, entity.ProductName, entity.Detail,
            entity.Tag, entity.ActionLabel, entity.Tone, entity.Note, entity.Acknowledged);
    }

    public async Task AcknowledgeInstructionAsync(string code, string actor, CancellationToken ct)
    {
        var inst = await db.WarehouseManagerInstructions
            .SingleOrDefaultAsync(i => i.WarehouseCode == DefaultWarehouseCode && i.InstructionCode == code, ct)
            ?? throw new WarehouseNotFoundException($"Instruction '{code}' was not found.");
        RequireState(!inst.Acknowledged, "This instruction was already acknowledged.");
        inst.Acknowledged = true;
        AddAudit("Exception", code, $"Staff acknowledged manager instruction: {inst.Title}", actor, "Central Warehouse");
        await db.SaveChangesAsync(ct);
    }

    public async Task SubmitSopEvidenceAsync(string findingCode, string evidenceNote, string actor, CancellationToken ct, string role)
    {
        var finding = await db.WarehouseSopFindings
            .SingleOrDefaultAsync(f => f.WarehouseCode == DefaultWarehouseCode && f.FindingCode == findingCode, ct)
            ?? throw new WarehouseNotFoundException($"SOP finding '{findingCode}' was not found.");
        await EnsureAssignedAsync(finding.AssignedStaff, actor, role, ct);
        RequireState(finding.StaffStatus is "Assigned" or "Critical" or "Warning", "Evidence is already under review or verified.");

        finding.EvidenceNote = evidenceNote.Trim();
        finding.EvidenceSubmittedAt = DateTimeOffset.UtcNow.ToLocalTime().ToString("dd MMM, HH:mm");
        finding.StaffStatus = "Awaiting admin review";
        finding.ManagerStatus = "Restoration Requested";
        finding.ActionLabel = "View submission  →";
        finding.UpdatedAtUtc = DateTimeOffset.UtcNow;
        finding.Version++;

        AddAudit("SOP", findingCode, $"Submitted SOP corrective evidence for {finding.Criterion}.", actor, finding.Zone);
        AddNotification("All", $"SOP Evidence Submitted ({findingCode})", $"{actor} submitted corrective action for Manager sign-off.", "blue", "◈", "#2563eb", "sop:findings");
        await db.SaveChangesAsync(ct);
    }

    public async Task SignOffSopRestorationAsync(string findingCode, string actor, CancellationToken ct)
    {
        var finding = await db.WarehouseSopFindings
            .SingleOrDefaultAsync(f => f.WarehouseCode == DefaultWarehouseCode && f.FindingCode == findingCode, ct)
            ?? throw new WarehouseNotFoundException($"SOP finding '{findingCode}' was not found.");

        RequireState(finding.ManagerStatus == "Restoration Requested" && !string.IsNullOrWhiteSpace(finding.EvidenceNote),
            "Review submitted evidence before signing off.");
        if (finding.ManagerStatus != "Verified & Restored")
        {
            finding.ManagerStatus = "Verified & Restored";
            finding.StaffStatus = "Verified correction";
            finding.ActionLabel = "View verification  →";
            finding.UpdatedAtUtc = DateTimeOffset.UtcNow;
            finding.Version++;

            var scorecard = await db.WarehouseSopScorecards
                .SingleOrDefaultAsync(s => s.WarehouseCode == DefaultWarehouseCode && s.Department == finding.Department, ct);
            if (scorecard is not null && int.TryParse(scorecard.Score, out var currentScore))
            {
                var restorePts = Math.Abs(finding.Points);
                var maxScore = int.TryParse(scorecard.MaxScore, out var maxVal) ? maxVal : 25;
                scorecard.Score = Math.Min(maxScore, currentScore + restorePts).ToString();
                scorecard.Restored += restorePts;
                scorecard.Movement = $"↑ +{scorecard.Restored} restored";
                scorecard.Status = "Compliant";
            }
        }

        AddAudit("SOP", findingCode, $"Manager signed off SOP restoration for {finding.Criterion}.", actor, finding.Zone);
        AddNotification("All", $"SOP Verified ({findingCode})", $"{actor} verified SOP compliance restoration.", "green", "✓", "#16a34a", "sop:findings");
        await db.SaveChangesAsync(ct);
    }

    public async Task AcknowledgeSopFindingAsync(string findingCode, string actor, CancellationToken ct, string role)
    {
        var finding = await db.WarehouseSopFindings
            .SingleOrDefaultAsync(f => f.WarehouseCode == DefaultWarehouseCode && f.FindingCode == findingCode, ct)
            ?? throw new WarehouseNotFoundException($"SOP finding '{findingCode}' was not found.");
        await EnsureAssignedAsync(finding.AssignedStaff, actor, role, ct);
        RequireState(finding.StaffStatus is "Critical" or "Warning", "This finding has already been acknowledged.");

        if (finding.StaffStatus is "Critical" or "Warning")
        {
            finding.StaffStatus = "Assigned";
            finding.UpdatedAtUtc = DateTimeOffset.UtcNow;
            finding.Version++;
        }

        AddAudit("SOP", findingCode, $"Acknowledged SOP corrective finding {finding.Criterion}.", actor, finding.Zone);
        await db.SaveChangesAsync(ct);
    }

    public async Task InitializeSopAuditAsync(string actor, CancellationToken ct)
    {
        if (await WarehouseWorkflowSeeder.SeedSopDataAsync(db, ct))
        {
            AddAudit("SOP", "SOP-INIT", "Initialized warehouse department SOP scorecards and audit findings.", actor, "Central Warehouse");
            await db.SaveChangesAsync(ct);
        }
    }

    public async Task RequestSopFollowUpAsync(string actor, CancellationToken ct)
    {
        AddAudit("SOP", "SOP", "Warehouse Manager requested Central Operations Admin SOP restoration follow-up review.", actor, "Central Warehouse");
        AddNotification("All", "SOP Restoration Follow-Up Requested", $"{actor} submitted an SOP follow-up review request to Operations Admin.", "blue", "◈", "#2563eb", "sop:findings");
        await db.SaveChangesAsync(ct);
    }

    public async Task<SopChecklistItemDto> ToggleSopChecklistAsync(string code, string actor, CancellationToken ct)
    {
        var item = await db.WarehouseSopChecklistItems
            .SingleOrDefaultAsync(c => c.WarehouseCode == DefaultWarehouseCode && c.Code == code, ct)
            ?? throw new WarehouseNotFoundException($"SOP checklist item '{code}' was not found.");

        item.IsChecked = !item.IsChecked;
        item.UpdatedBy = actor;
        item.UpdatedAtUtc = DateTimeOffset.UtcNow;

        AddAudit("SOP", item.Code, $"{actor} marked shift checklist '{item.Title}' as {(item.IsChecked ? "completed" : "unchecked")}.", actor, "Central Warehouse");
        await db.SaveChangesAsync(ct);

        return new SopChecklistItemDto(
            item.Code, item.Title, item.Description, item.IsChecked, item.UpdatedBy,
            item.UpdatedAtUtc.ToLocalTime().ToString("dd MMM, HH:mm"));
    }

    public async Task<SupplyAdjustmentRequestDto> CreateSupplyAdjustmentAsync(
        CreateSupplyAdjustmentInput input, string actor, CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(input.Product))
            throw new WarehouseValidationException(nameof(input.Product), "Select a product.");

        var code = await NextCodeAsync(
            "SUP-",
            db.WarehouseSupplyAdjustmentRequests.Where(s => s.WarehouseCode == DefaultWarehouseCode).Select(s => s.RequestCode),
            101, 3, ct);
        var entity = new WarehouseSupplyAdjustmentRequest
        {
            Id = Guid.NewGuid(),
            WarehouseCode = DefaultWarehouseCode,
            RequestCode = code,
            ProductSummary = input.Product.Trim(),
            CurrentQtyLabel = string.IsNullOrWhiteSpace(input.CurrentQty) ? "" : input.CurrentQty.Trim(),
            RequestedQtyLabel = input.RequestedQty.Trim(),
            DeliveryFrequency = string.IsNullOrWhiteSpace(input.DeliveryFrequency) ? "" : input.DeliveryFrequency.Trim(),
            EffectiveDate = input.EffectiveDate.Trim(),
            Reason = input.Reason.Trim(),
            RequestedBy = actor,
            Status = "Pending Review",
            CreatedAtUtc = DateTimeOffset.UtcNow,
        };
        db.WarehouseSupplyAdjustmentRequests.Add(entity);
        AddAudit("Adjustment", code, $"Submitted recurring supply adjustment {code} for {entity.ProductSummary} ({entity.RequestedQtyLabel}).", actor, "Central Warehouse");
        AddNotification("All", $"Supply Adjustment {code}", $"Requested {entity.RequestedQtyLabel} ({entity.DeliveryFrequency}) for {entity.ProductSummary}.", "blue", "◈", "#2563eb", "requests:regular");
        await db.SaveChangesAsync(ct);

        return new SupplyAdjustmentRequestDto(
            entity.RequestCode, entity.ProductSummary, entity.CurrentQtyLabel, entity.RequestedQtyLabel,
            entity.DeliveryFrequency, entity.EffectiveDate, entity.Reason, entity.RequestedBy, entity.Status);
    }

    public async Task<ReplenishmentRequestDto> CreateReplenishmentRequestAsync(
        CreateReplenishmentRequestInput input, string actor, CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(input.Items))
            throw new WarehouseValidationException(nameof(input.Items), "Specify items to replenish.");

        var code = await NextCodeAsync(
            "RPL-",
            db.WarehouseReplenishmentRequests.Where(r => r.WarehouseCode == DefaultWarehouseCode).Select(r => r.ReplenishmentCode),
            2043, 4, ct);
        var entity = new WarehouseReplenishmentRequest
        {
            Id = Guid.NewGuid(),
            WarehouseCode = DefaultWarehouseCode,
            ReplenishmentCode = code,
            ItemsSummary = input.Items.Trim(),
            QuantitiesSummary = input.Quantities.Trim(),
            DateLabel = DateTimeOffset.UtcNow.ToLocalTime().ToString("dd MMM yyyy"),
            PurchasingOfficer = string.IsNullOrWhiteSpace(input.PurchasingOfficer) ? "" : input.PurchasingOfficer.Trim(),
            Status = "Pending",
            Notes = input.Notes?.Trim() ?? string.Empty,
            CreatedAtUtc = DateTimeOffset.UtcNow,
        };
        db.WarehouseReplenishmentRequests.Add(entity);
        AddAudit("Request", code, $"Recorded replenishment request {code} for {entity.ItemsSummary}.", actor, "Central Warehouse");
        AddNotification("All", $"Replenishment Requested ({code})", $"Requested {entity.ItemsSummary} from Purchasing.", "blue", "◈", "#2563eb", "requests:replenishment");
        await db.SaveChangesAsync(ct);

        return new ReplenishmentRequestDto(
            entity.ReplenishmentCode, entity.ItemsSummary, entity.QuantitiesSummary, entity.DateLabel,
            entity.PurchasingOfficer, entity.Status, entity.Notes);
    }

    private static readonly HashSet<string> AllowedRegularDeliveryStatuses = new(StringComparer.OrdinalIgnoreCase)
    {
        "New Product", "Scheduled", "Arrived", "Pending Delivery", "Not Arrived", "Delayed"
    };

    private async Task<string> NextCodeAsync(
        string prefix,
        IQueryable<string?> existingCodesQuery,
        int startNumber,
        int padDigits,
        CancellationToken ct)
    {
        var existing = await existingCodesQuery.ToListAsync(ct);
        return WarehouseShortCodeUtility.NextSequentialCode(prefix, existing, startNumber, padDigits);
    }

    private async Task EnsureFulfillmentSamplesAsync(string currentUsername, string currentRole, CancellationToken ct)
    {
        var hasCatalogStock = await db.WarehouseStockItems
            .AnyAsync(i => i.WarehouseCode == DefaultWarehouseCode && i.Sku == "SKU-YGT", ct);
        if (!hasCatalogStock)
            return;

        if (await db.WarehouseAuditLogs.AnyAsync(l => l.WarehouseCode == DefaultWarehouseCode && l.Reference == "FULFILL-SEED", ct))
            return;

        if (await db.WarehouseBranchRequests.AnyAsync(
                r => r.WarehouseCode == DefaultWarehouseCode &&
                     (r.RequestCode == "BREQ-1048" || r.RequestCode == "BREQ-1051"),
                ct))
        {
            return;
        }

        var staffUsers = await StaffAccounts().OrderBy(u => u.UserName).ToListAsync(ct);
        string assignee;
        var kapilaUser = staffUsers.FirstOrDefault(u =>
            (u.FullName?.Contains("Kapila", StringComparison.OrdinalIgnoreCase) ?? false) ||
            (u.UserName?.Contains("kapila", StringComparison.OrdinalIgnoreCase) ?? false));
        if (kapilaUser?.UserName is { Length: > 0 } kapilaHandle)
        {
            assignee = "@" + kapilaHandle;
        }
        else if (currentRole == "WarehouseStaff" && !string.IsNullOrWhiteSpace(currentUsername))
        {
            assignee = "@" + currentUsername;
        }
        else if (staffUsers.FirstOrDefault()?.UserName is { Length: > 0 } firstStaff)
        {
            assignee = "@" + firstStaff;
        }
        else
        {
            return;
        }

        var stockBySku = (await db.WarehouseStockItems
            .AsNoTracking()
            .Include(s => s.Zone)
            .Where(s => s.WarehouseCode == DefaultWarehouseCode)
            .ToListAsync(ct))
            .ToDictionary(s => s.Sku, StringComparer.OrdinalIgnoreCase);

        if (stockBySku.Count == 0)
            return;

        var now = DateTimeOffset.UtcNow;
        WarehouseStockItem PickStock(string sku) =>
            stockBySku.TryGetValue(sku, out var exact) ? exact : stockBySku.Values.First();

        WarehouseBranchRequest MakeReq(
            string code, string branchName, string branchCode, string dateLabel,
            string priority, string status, string bay, string remarks, int minutesAgo,
            params (string Sku, int Qty)[] lines)
        {
            var items = lines.Select(line =>
            {
                var st = PickStock(line.Sku);
                return new WarehouseBranchRequestItem
                {
                    Id = Guid.NewGuid(),
                    Sku = st.Sku,
                    ProductName = st.Name,
                    Quantity = line.Qty,
                };
            }).ToList();

            return new WarehouseBranchRequest
            {
                Id = Guid.NewGuid(),
                WarehouseCode = DefaultWarehouseCode,
                RequestCode = code,
                BranchName = branchName,
                BranchCode = branchCode,
                RequestedDateLabel = dateLabel,
                TotalUnits = items.Sum(i => i.Quantity),
                Priority = priority,
                Status = status,
                DestinationBay = bay,
                Remarks = remarks,
                CreatedAtUtc = now.AddMinutes(-minutesAgo),
                Items = items,
            };
        }

        WarehousePickingTask MakeTask(
            string taskCode, WarehouseBranchRequest req, string sku, int approvedQty, int pickedQty,
            string status, string? slipId, int minutesAgo)
        {
            var st = PickStock(sku);
            var rem = Math.Max(0, approvedQty - pickedQty);
            var prog = approvedQty > 0 ? (int)Math.Round(pickedQty * 100.0 / approvedQty) : 100;
            return new WarehousePickingTask
            {
                Id = Guid.NewGuid(),
                WarehouseCode = DefaultWarehouseCode,
                TaskCode = taskCode,
                RequestCode = req.RequestCode,
                BranchName = req.BranchName,
                BranchCode = req.BranchCode,
                Department = st.Zone?.Name ?? "Central Warehouse",
                AssignedStaff = assignee,
                ProductName = st.Name,
                Sku = st.Sku,
                Barcode = st.Barcode,
                BatchNumber = st.BatchNumber,
                ExpiryDate = st.ExpiryDate?.ToString("yyyy-MM-dd") ?? "",
                StorageLocation = st.Zone?.Name ?? "Central Warehouse",
                RackShelf = $"{st.Rack} · {st.Bin}",
                ApprovedQty = approvedQty,
                PickedQty = pickedQty,
                RemainingQty = rem,
                Status = status,
                Progress = prog,
                FefoCompliant = true,
                PackingSlipId = slipId,
                UpdatedAtUtc = now.AddMinutes(-minutesAgo),
            };
        }

        // 2 Incoming Requests (Pending Manager approval)
        var req1 = MakeReq("BREQ-1051", "Kandy City Branch", "BR_002", "Today · 09:45", "Urgent", "Pending", "Dispatch Bay 01",
            "Morning fresh fruit restock.", 15, ("SKU-APP", 25));
        var req2 = MakeReq("BREQ-1052", "Galle Fort Branch", "BR_003", "Today · 10:15", "Standard", "Pending", "Dispatch Bay 02",
            "Fresh produce order for weekend rush.", 12, ("SKU-CAR", 35), ("SKU-TOM", 25));

        // 2 Approved Requests ready in Approved tab + awaiting Staff Pick (Pending)
        var req3 = MakeReq("BREQ-1053", "Negombo Branch", "BR_005", "Today · 08:30", "Urgent", "Approved", "Dispatch Bay 01",
            "Approved for immediate picking.", 40, ("SKU-R25", 25));
        var req4 = MakeReq("BREQ-1054", "Kurunegala Branch", "BR_004", "Today · 08:50", "Standard", "Approved", "Reefer Bay 01",
            "Approved chilled milk transfer.", 35, ("SKU-M01", 30));

        // 2 Approved Requests active in Picking & Packing (In Progress + Packed)
        var req5 = MakeReq("BREQ-1055", "Gampaha Branch", "BR_006", "Today · 08:10", "Standard", "Approved", "Reefer Bay 02",
            "Chilled yoghurt batch active on floor.", 55, ("SKU-YGT", 40));
        var req6 = MakeReq("BREQ-1056", "Panadura Branch", "BR_007", "Yesterday · 16:40", "Urgent", "Approved", "Dispatch Bay 03",
            "Packed and ready for final staff check.", 70, ("SKU-BTR", 30));

        // 2 Staged in Ready for Dispatch (awaiting Manager Approve / Hold / Reject)
        var req7 = MakeReq("BREQ-1057", "Maharagama Branch", "BR_008", "Yesterday · 15:20", "Standard", "Approved", "Dispatch Bay 02",
            "Staged at outbound dock for dispatch check.", 95, ("SKU-FLR", 35));
        var req8 = MakeReq("BREQ-1058", "Matara Branch", "BR_009", "Yesterday · 14:15", "Standard", "Approved", "Dispatch Bay 04",
            "Pallet wrapped and slip verified.", 110, ("SKU-OIL", 20));

        // 2 Completed & Dispatched Requests
        var req9 = MakeReq("BREQ-1059", "Nugegoda Branch", "BR_010", "Yesterday · 11:00", "Standard", "Dispatched", "Dispatch Bay 01",
            "Approved and dispatched to branch.", 180, ("SKU-DHL", 40));
        var req10 = MakeReq("BREQ-1060", "Wattala Branch", "BR_011", "Yesterday · 10:15", "Standard", "Dispatched", "Dispatch Bay 02",
            "Completed branch transfer.", 210, ("SKU-TEA", 25));

        db.WarehouseBranchRequests.AddRange(req1, req2, req3, req4, req5, req6, req7, req8, req9, req10);
        db.WarehousePickingTasks.AddRange(
            MakeTask("PKL-1053-01", req3, "SKU-R25", 25, 0, "Pending", null, 38),
            MakeTask("PKL-1054-01", req4, "SKU-M01", 30, 0, "Pending", null, 33),
            MakeTask("PKL-1055-01", req5, "SKU-YGT", 40, 25, "In Progress", null, 25),
            MakeTask("PKL-1056-01", req6, "SKU-BTR", 30, 30, "Packed", "PSL-1002", 20),
            MakeTask("PKL-1057-01", req7, "SKU-FLR", 35, 35, "Ready for Dispatch", "PSL-1003", 12),
            MakeTask("PKL-1058-01", req8, "SKU-OIL", 20, 20, "Ready for Dispatch", "PSL-1004", 10),
            MakeTask("PKL-1059-01", req9, "SKU-DHL", 40, 40, "Completed", "PSL-1005", 170),
            MakeTask("PKL-1060-01", req10, "SKU-TEA", 25, 25, "Completed", "PSL-1006", 200));

        AddAudit("Dispatch", "FULFILL-SEED", "Seeded sample branch request fulfillment workflows across all stages.", "Warehouse System", DefaultWarehouseCode);
        await db.SaveChangesAsync(ct);
    }

    private static string NormalizeRegularDeliveryStatus(string? status, string defaultStatus = "Scheduled")
    {
        var trimmed = string.IsNullOrWhiteSpace(status) ? defaultStatus : status.Trim();
        var matched = AllowedRegularDeliveryStatuses.FirstOrDefault(s => string.Equals(s, trimmed, StringComparison.OrdinalIgnoreCase));
        if (matched is null)
            throw new WarehouseValidationException("lastDeliveryStatus", "Choose a valid previous delivery status.");
        return matched;
    }

    private static RegularPurchaseScheduleDto ToRegularPurchaseDto(WarehouseRegularPurchaseSchedule entity) =>
        new(
            entity.ScheduleCode,
            entity.ItemSku,
            entity.ItemName,
            entity.Quantity,
            entity.Unit,
            entity.FrequencyDays,
            entity.LastDeliveryStatus,
            entity.LastDeliveryDate,
            entity.PurchasingOfficer,
            entity.PurchasingStatus,
            entity.Notes,
            entity.UpdatedBy);

    public async Task<RegularPurchaseScheduleDto> CreateRegularPurchaseAsync(
        UpsertRegularPurchaseInput input, string actor, CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(input.ItemSku))
            throw new WarehouseValidationException(nameof(input.ItemSku), "Enter an item SKU or ID.");
        if (string.IsNullOrWhiteSpace(input.ItemName))
            throw new WarehouseValidationException(nameof(input.ItemName), "Enter an item name.");
        if (input.Quantity <= 0)
            throw new WarehouseValidationException(nameof(input.Quantity), "Quantity must be greater than zero.");
        if (input.FrequencyDays < 1)
            throw new WarehouseValidationException(nameof(input.FrequencyDays), "Frequency days must be at least 1.");

        await WarehouseRegularPurchaseSchema.EnsureTableAsync(db, ct);
        var deliveryStatus = NormalizeRegularDeliveryStatus(input.LastDeliveryStatus, "New Product");
        var unit = string.IsNullOrWhiteSpace(input.Unit) ? "units" : input.Unit.Trim();
        var code = await NextCodeAsync(
            "REG-",
            db.WarehouseRegularPurchaseSchedules.Where(r => r.WarehouseCode == DefaultWarehouseCode).Select(r => r.ScheduleCode),
            101, 3, ct);
        var now = DateTimeOffset.UtcNow;

        var entity = new WarehouseRegularPurchaseSchedule
        {
            Id = Guid.NewGuid(),
            WarehouseCode = DefaultWarehouseCode,
            ScheduleCode = code,
            ItemSku = input.ItemSku.Trim(),
            ItemName = input.ItemName.Trim(),
            Quantity = decimal.Round(input.Quantity, 2),
            Unit = unit,
            FrequencyDays = input.FrequencyDays,
            LastDeliveryStatus = deliveryStatus,
            LastDeliveryDate = input.LastDeliveryDate?.Trim() ?? string.Empty,
            PurchasingOfficer = string.Empty,
            PurchasingStatus = "Sent to Purchasing",
            Notes = input.Notes?.Trim() ?? string.Empty,
            UpdatedBy = actor,
            CreatedAtUtc = now,
            UpdatedAtUtc = now,
        };

        db.WarehouseRegularPurchaseSchedules.Add(entity);
        AddAudit("Request", code, $"Added regular purchase schedule {code} for {entity.ItemSku} / {entity.ItemName} ({entity.Quantity} {entity.Unit} every {entity.FrequencyDays} days).", actor, "Central Warehouse");
        AddNotification("All", $"Regular Purchase Added ({code})", $"Scheduled {entity.Quantity} {entity.Unit} of {entity.ItemName} every {entity.FrequencyDays} days for Purchasing.", "blue", "◈", "#2563eb", "requests:regular");
        await db.SaveChangesAsync(ct);

        return ToRegularPurchaseDto(entity);
    }

    public async Task<RegularPurchaseScheduleDto> UpdateRegularPurchaseAsync(
        string scheduleCode, UpsertRegularPurchaseInput input, string actor, CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(input.ItemSku))
            throw new WarehouseValidationException(nameof(input.ItemSku), "Enter an item SKU or ID.");
        if (string.IsNullOrWhiteSpace(input.ItemName))
            throw new WarehouseValidationException(nameof(input.ItemName), "Enter an item name.");
        if (input.Quantity <= 0)
            throw new WarehouseValidationException(nameof(input.Quantity), "Quantity must be greater than zero.");
        if (input.FrequencyDays < 1)
            throw new WarehouseValidationException(nameof(input.FrequencyDays), "Frequency days must be at least 1.");

        await WarehouseRegularPurchaseSchema.EnsureTableAsync(db, ct);
        var entity = await db.WarehouseRegularPurchaseSchedules
            .SingleOrDefaultAsync(r => r.WarehouseCode == DefaultWarehouseCode && r.ScheduleCode == scheduleCode, ct)
            ?? throw new WarehouseNotFoundException($"Regular purchase schedule '{scheduleCode}' was not found.");

        entity.ItemSku = input.ItemSku.Trim();
        entity.ItemName = input.ItemName.Trim();
        entity.Quantity = decimal.Round(input.Quantity, 2);
        entity.Unit = string.IsNullOrWhiteSpace(input.Unit) ? "units" : input.Unit.Trim();
        entity.FrequencyDays = input.FrequencyDays;
        entity.LastDeliveryStatus = NormalizeRegularDeliveryStatus(input.LastDeliveryStatus);
        entity.LastDeliveryDate = input.LastDeliveryDate?.Trim() ?? string.Empty;
        entity.Notes = input.Notes?.Trim() ?? string.Empty;
        entity.UpdatedBy = actor;
        entity.UpdatedAtUtc = DateTimeOffset.UtcNow;

        AddAudit("Request", scheduleCode, $"Updated regular purchase {scheduleCode} ({entity.ItemSku} · {entity.Quantity} {entity.Unit} every {entity.FrequencyDays} days, delivery: {entity.LastDeliveryStatus}).", actor, "Central Warehouse");
        await db.SaveChangesAsync(ct);

        return ToRegularPurchaseDto(entity);
    }

    public async Task DeleteRegularPurchaseAsync(string scheduleCode, string actor, CancellationToken ct)
    {
        await WarehouseRegularPurchaseSchema.EnsureTableAsync(db, ct);
        var entity = await db.WarehouseRegularPurchaseSchedules
            .SingleOrDefaultAsync(r => r.WarehouseCode == DefaultWarehouseCode && r.ScheduleCode == scheduleCode, ct)
            ?? throw new WarehouseNotFoundException($"Regular purchase schedule '{scheduleCode}' was not found.");

        db.WarehouseRegularPurchaseSchedules.Remove(entity);
        AddAudit("Request", scheduleCode, $"Removed regular purchase schedule {scheduleCode} ({entity.ItemSku} / {entity.ItemName}).", actor, "Central Warehouse");
        await db.SaveChangesAsync(ct);
    }

    public async Task<GoodsReceiptDto> ReceiveInboundGoodsAsync(
        ReceiveInboundGoodsInput input, string actor, CancellationToken ct, string? supplierSite = null)
    {
        var receivingCode = supplierSite ?? DefaultWarehouseCode;
        if (input.Lines.Count == 0)
            throw new WarehouseValidationException(nameof(input.Lines), "Include at least one received item line.");

        var linkedRef = input.LinkedReference.Trim();
        // SupplierPortalService validates the outstanding quantities and updates the
        // supplier concurrency token in this same unit of work before we save.
        var issued = supplierSite is null ? null : await db.SupplierOrders.AsNoTracking()
            .Include(s => s.Revision).ThenInclude(r => r.Lines)
            .SingleOrDefaultAsync(s => s.Revision.Reference == linkedRef && s.WarehouseCode == supplierSite &&
                s.Response == "Accepted", ct);
        var rpl = await db.WarehouseReplenishmentRequests
            .FirstOrDefaultAsync(r => r.WarehouseCode == receivingCode && r.ReplenishmentCode == linkedRef, ct);

        var stockItems = await db.WarehouseStockItems
            .Include(s => s.ShelfLocation)
            .Where(s => s.WarehouseCode == receivingCode)
            .ToListAsync(ct);

        RequireState(issued is not null || (supplierSite is null && rpl is not null),
            "Use an accepted purchase order or an existing replenishment reference.");
        RequireState(input.Lines.Select(l => l.Sku.Trim()).Distinct(StringComparer.OrdinalIgnoreCase).Count() == input.Lines.Count,
            "Each SKU can appear only once per receipt.");
        if (issued is null)
        {
            RequireState(rpl!.Status != "Received", "This replenishment was already received.");
            RequireState(input.Lines.All(l => l.ReceivedQty <= l.OrderedQty), "Check the ordered and received quantities.");
        }

        var totalReceived = 0;
        var summaryNames = new List<string>();
        var receiptLines = new List<WarehouseGoodsReceiptLine>();

        foreach (var line in input.Lines)
        {
            RequireState(totalReceived <= int.MaxValue - line.ReceivedQty, "Receipt quantity exceeds the supported range.");
            totalReceived += line.ReceivedQty;


            var stock = stockItems.FirstOrDefault(s => string.Equals(s.Sku, line.Sku.Trim(), StringComparison.OrdinalIgnoreCase));
            if (stock is null && supplierSite is null)
                throw new WarehouseValidationException("sku", "No stock record exists for this SKU.");
            if (stock is not null)
            {
                if (issued is null) line.ProductName = stock.Name;
                RequireState(stock.StockQty <= int.MaxValue - line.ReceivedQty, "Stock quantity exceeds the supported range.");
                stock.StockQty += line.ReceivedQty;
                if (!string.IsNullOrWhiteSpace(line.BatchNumber))
                    stock.BatchNumber = line.BatchNumber.Trim();
                stock.UpdatedAtUtc = DateTimeOffset.UtcNow;
                stock.Version++;
                if (stock.ShelfLocation is not null)
                {
                    stock.ShelfLocation.Status = "Occupied";
                    stock.ShelfLocation.Version++;
                }
            }

            summaryNames.Add(line.ProductName.Trim());
            receiptLines.Add(new WarehouseGoodsReceiptLine
            {
                Id = Guid.NewGuid(),
                Sku = line.Sku.Trim().ToUpperInvariant(),
                ProductName = line.ProductName.Trim(),
                OrderedQty = line.OrderedQty > 0 ? line.OrderedQty : line.ReceivedQty,
                ReceivedQty = line.ReceivedQty,
            });
        }

        var partial = input.Lines.Any(l => l.OrderedQty > 0 && l.ReceivedQty < l.OrderedQty);
        if (issued is not null)
        {
            var prior = await db.WarehouseGoodsReceipts.AsNoTracking().Include(g => g.Lines)
                .Where(g => g.PurchaseOrderId == issued.PurchaseOrderId && g.WarehouseCode == receivingCode)
                .ToListAsync(ct);
            var received = prior.Where(g => g.ReceivedAtUtc >= issued.IssuedAt)
                .SelectMany(g => g.Lines).Concat(receiptLines).ToList();
            partial = issued.Revision.Lines.Any(line => received.Where(l => string.Equals(l.Sku, line.ProductCodeSnapshot,
                StringComparison.OrdinalIgnoreCase)).Sum(l => l.ReceivedQty) < line.Quantity);
        }
        var status = partial ? "Partially Received" : "Received";
        var receiptCode = await NextCodeAsync(
            "RCV-",
            db.WarehouseGoodsReceipts.Where(r => r.WarehouseCode == receivingCode).Select(r => r.ReceiptCode),
            2043, 4, ct);
        var dateLabel = DateTimeOffset.UtcNow.ToLocalTime().ToString("dd MMM yyyy");

        var others = summaryNames.Count > 2 ? $" (+{summaryNames.Count - 2})" : string.Empty;
        var names = string.Join(", ", summaryNames.Take(2));
        var receipt = new WarehouseGoodsReceipt
        {
            Id = Guid.NewGuid(),
            WarehouseCode = receivingCode,
            ReceiptCode = receiptCode,
            PurchaseOrderId = issued?.PurchaseOrderId,
            LinkedReference = linkedRef,
            SupplierName = input.SupplierName.Trim(),
            ItemsSummary = Limit(names, WarehouseLimits.ReceiptSummaryLength - others.Length) + others,
            QuantitiesSummary = $"{totalReceived} units",
            TotalReceivedQty = totalReceived,
            ReceivedDateLabel = dateLabel,
            ReceivedBy = actor,
            Status = status,
            ReceivedAtUtc = DateTimeOffset.UtcNow,
            Lines = receiptLines,
        };
        db.WarehouseGoodsReceipts.Add(receipt);

        if (issued is null && rpl is not null)
        {
            rpl.Status = status == "Received" ? "Received" : "In Progress";
        }

        AddAudit("Receipt", receiptCode, $"Received {totalReceived} units ({linkedRef}) from {receipt.SupplierName}.", actor, receivingCode);
        AddNotification("All", $"Goods Received ({receiptCode})", $"Checked in {totalReceived} units against {linkedRef}.", "green", "✓", "#16a34a", "requests:inbound");
        await db.SaveChangesAsync(ct);

        return new GoodsReceiptDto(
            receipt.ReceiptCode, receipt.LinkedReference, receipt.SupplierName, receipt.ItemsSummary,
            receipt.QuantitiesSummary, receipt.ReceivedDateLabel, receipt.ReceivedBy, receipt.Status);
    }

    public async Task<KpiRevisionRequestDto> CreateKpiRevisionRequestAsync(
        CreateKpiRevisionRequestInput input, string actor, CancellationToken ct)
    {
        var matches = kpis.GetDefinitions(DefaultWarehouseCode)
            .Where(d => string.Equals(d.Code, input.KpiCode.Trim(), StringComparison.OrdinalIgnoreCase)).ToList();
        RequireState(matches.Count == 1, "Choose a current warehouse KPI.");
        var definition = matches[0];
        RequireState(input.CurrentTarget == definition.TargetValue, "The target changed. Refresh the scorecard.");
        RequireState(input.RequestedTarget >= 0 && input.RequestedTarget < 10_000_000_000_000_000m &&
            (definition.Unit != "%" || input.RequestedTarget <= 100) &&
            decimal.Round(input.RequestedTarget, 2) == input.RequestedTarget,
            "Check the target units and use up to two decimal places.");
        if (string.IsNullOrWhiteSpace(input.Reason))
            throw new WarehouseValidationException(nameof(input.Reason), "Provide a justification for the target revision.");

        var entity = new WarehouseKpiRevisionRequest
        {
            Id = Guid.NewGuid(),
            WarehouseCode = DefaultWarehouseCode,
            KpiCode = definition.Code,
            KpiName = definition.Name,
            CurrentTarget = definition.TargetValue,
            RequestedTarget = input.RequestedTarget,
            Reason = input.Reason.Trim(),
            RequestedBy = actor,
            Status = "Pending Audit",
            CreatedAtUtc = DateTimeOffset.UtcNow,
        };
        db.WarehouseKpiRevisionRequests.Add(entity);
        AddAudit("KPI", entity.KpiCode, $"Requested KPI target revision for {entity.KpiName} ({entity.CurrentTarget} -> {entity.RequestedTarget}): {entity.Reason}", actor, "Central Warehouse");
        AddNotification("All", $"KPI Target Revision Requested ({entity.KpiName})", $"{actor} requested audit review for {entity.KpiName}.", "amber", "◈", "#d97706", "kpi:revisions");
        await db.SaveChangesAsync(ct);

        return new KpiRevisionRequestDto(
            entity.Id, entity.KpiCode, entity.KpiName, entity.CurrentTarget, entity.RequestedTarget,
            entity.Reason, entity.RequestedBy, entity.Status, entity.CreatedAtUtc.ToLocalTime().ToString("dd MMM, HH:mm"));
    }

    public async Task<WarehouseReportsDto> GetReportsAsync(
        string? period, string? reportType, string? category, CancellationToken ct)
    {
        var normalizedPeriod = string.IsNullOrWhiteSpace(period) ? "Last 30 days" : period.Trim();
        var normalizedType = string.IsNullOrWhiteSpace(reportType) ? "All report types" : reportType.Trim();
        var normalizedCategory = string.IsNullOrWhiteSpace(category) ? "All categories" : category.Trim();

        var itemsQuery = db.WarehouseStockItems
            .AsNoTracking()
            .Include(i => i.Zone)
            .Where(i => i.WarehouseCode == DefaultWarehouseCode);

        var allItems = await itemsQuery.ToListAsync(ct);
        var filteredItems = normalizedCategory == "All categories"
            ? allItems
            : allItems.Where(i =>
                string.Equals(i.Category, normalizedCategory, StringComparison.OrdinalIgnoreCase) ||
                string.Equals(i.Zone.Category, normalizedCategory, StringComparison.OrdinalIgnoreCase)).ToList();

        var today = DateOnly.FromDateTime(DateTime.UtcNow);
        var totalUnits = filteredItems.Sum(i => i.StockQty);
        var inventoryValueLkr = Math.Round(filteredItems.Sum(i => i.StockQty * i.UnitPriceLkr), 2);
        var lowStockItems = filteredItems.Where(i => i.StockQty <= i.ReorderLevel).ToList();
        var urgentLowStockCount = lowStockItems.Count(i => i.StockQty == 0 || i.StockQty <= Math.Max(1, i.ReorderLevel / 2));
        var expiredItems = filteredItems.Where(i => i.ExpiryDate.HasValue && i.ExpiryDate.Value <= today).ToList();
        var expiredUnits = expiredItems.Sum(i => i.StockQty);

        var openExceptions = (await db.WarehouseExceptionRecords
            .AsNoTracking()
            .Where(e => e.WarehouseCode == DefaultWarehouseCode && e.ManagerStatus != "Resolved")
            .ToListAsync(ct));
        var scopedSkus = filteredItems.Select(i => i.Sku).ToHashSet(StringComparer.OrdinalIgnoreCase);
        bool Matches(string sku) => normalizedCategory == "All categories" || scopedSkus.Contains(sku);
        var days = normalizedPeriod switch
        {
            "Last 7 days" => 7, "Last 10 days" => 10, "Last 30 days" => 30,
            _ => throw new WarehouseValidationException("period", "Choose a supported reporting period."),
        };
        var firstDay = DateTimeOffset.UtcNow.Date.AddDays(1 - days);
        var exceptionExposureLkr = Math.Round(openExceptions.Sum(e =>
        {
            var matched = filteredItems.FirstOrDefault(i => string.Equals(i.Sku, e.Sku, StringComparison.OrdinalIgnoreCase));
            return e.Quantity * (matched?.UnitPriceLkr ?? 0m);
        }), 2);

        var requests = (await db.WarehouseBranchRequests.AsNoTracking().Include(r => r.Items)
            .Where(r => r.WarehouseCode == DefaultWarehouseCode).ToListAsync(ct))
            .Where(r => r.CreatedAtUtc.UtcDateTime >= firstDay && r.Items.Any(line => Matches(line.Sku))).ToList();
        var eligibleReqs = requests.Count(r => r.Status != "Rejected");
        var fulfilledReqs = requests.Count(r => r.Status == "Dispatched");
        var branchFulfillmentPct = eligibleReqs > 0 ? Math.Round(fulfilledReqs * 100m / eligibleReqs, 1) : 0m;

        var receipts = (await db.WarehouseGoodsReceipts.AsNoTracking().Include(g => g.Lines)
            .Where(g => g.WarehouseCode == DefaultWarehouseCode).ToListAsync(ct))
            .Where(g => g.ReceivedAtUtc.UtcDateTime >= firstDay).ToList();
        int Received(WarehouseGoodsReceipt item) => normalizedCategory == "All categories"
            ? item.TotalReceivedQty : item.Lines.Where(l => Matches(l.Sku)).Sum(l => l.ReceivedQty);
        int Issued(WarehouseBranchRequest item) => item.Items.Where(l => Matches(l.Sku)).Sum(l => l.Quantity);
        var totalReceived = receipts.Sum(Received);
        var totalDispatched = requests.Where(r => r.Status is "Dispatched" or "Approved").Sum(Issued);
        var stockMovementDeltaPct = totalUnits > 0 ? Math.Round((totalReceived - totalDispatched) * 100m / Math.Max(1, totalUnits), 1) : 0m;

        var categoryGroups = filteredItems
            .GroupBy(i => string.IsNullOrWhiteSpace(i.Zone.Category) ? "General" : i.Zone.Category)
            .Select(g => new { Label = g.Key, Units = g.Sum(x => x.StockQty) })
            .OrderByDescending(g => g.Units)
            .ToList();
        var catSum = Math.Max(1, categoryGroups.Sum(c => c.Units));
        string[] palette = ["#2563eb", "#0d9488", "#d97706", "#94a3b8", "#7c3aed"];
        var categoryBreakdown = categoryGroups
            .Take(5)
            .Select((g, i) => new WarehouseReportCategoryDto(
                g.Label,
                g.Units,
                (int)Math.Round(g.Units * 100.0 / catSum),
                palette[i % palette.Length]))
            .ToList();

        var movementSeries = new List<WarehouseReportDayDto>(days);
        for (int offset = days - 1; offset >= 0; offset--)
        {
            var day = DateTimeOffset.UtcNow.Date.AddDays(-offset);
            var recForDay = receipts
                .Where(r => r.ReceivedAtUtc.UtcDateTime.Date == day)
                .Sum(Received);
            var dispForDay = requests
                .Where(r => r.CreatedAtUtc.UtcDateTime.Date == day && r.Status is "Approved" or "Dispatched")
                .Sum(Issued);
            movementSeries.Add(new WarehouseReportDayDto(day.ToString("dd MMM"), recForDay, dispForDay));
        }

        var nowLabel = DateTimeOffset.UtcNow.ToLocalTime().ToString("dd MMM, HH:mm");
        var snapshots = new List<WarehouseReportSnapshotDto>
        {
            new("Central warehouse inventory summary", normalizedPeriod, "Stock level", nowLabel, "Ready"),
            new("Inbound & branch dispatch analysis", normalizedPeriod, "Movement", nowLabel, "Ready"),
            new("Exceptions & expiry report", normalizedPeriod, "Exceptions", nowLabel, "Ready"),
            new("Low-stock replenishment alerts", normalizedPeriod, "Alerts", nowLabel, "Ready"),
        };

        return new WarehouseReportsDto(
            normalizedPeriod,
            normalizedType,
            normalizedCategory,
            totalUnits,
            inventoryValueLkr,
            lowStockItems.Count,
            urgentLowStockCount,
            expiredUnits,
            expiredItems.Count,
            branchFulfillmentPct,
            stockMovementDeltaPct,
            exceptionExposureLkr,
            movementSeries,
            categoryBreakdown,
            snapshots.Where(item => normalizedType == "All report types" || item.Type == normalizedType).ToList());
    }

    private async Task SyncBranchEntriesAsync(CancellationToken ct)
    {
        var pendingBranchRequests = await db.BranchEntries
            .AsNoTracking()
            .Where(e => e.Kind == "Warehouse request" && e.ProductSkuId != null)
            .ToListAsync(ct);
        if (pendingBranchRequests.Count == 0) return;

        var existingGroupIds = (await db.WarehouseBranchRequests
            .AsNoTracking()
            .Where(r => r.BranchEntryGroupId != null)
            .Select(r => r.BranchEntryGroupId!.Value)
            .ToListAsync(ct))
            .ToHashSet();

        var groups = pendingBranchRequests
            .GroupBy(e => e.RequestGroupId ?? e.Id)
            .Where(g => !existingGroupIds.Contains(g.Key))
            .ToList();
        if (groups.Count == 0) return;

        var locations = await db.Locations.AsNoTracking().ToDictionaryAsync(l => l.Id, ct);
        var skus = await db.ProductSkus.AsNoTracking().ToDictionaryAsync(s => s.Id, ct);
        var products = await db.Products.AsNoTracking().ToDictionaryAsync(p => p.Id, ct);
        var warehouseStockItems = await db.WarehouseStockItems.AsNoTracking()
            .Where(s => s.WarehouseCode == DefaultWarehouseCode)
            .ToListAsync(ct);

        var existingRequestCodes = await db.WarehouseBranchRequests
            .AsNoTracking()
            .Where(r => r.WarehouseCode == DefaultWarehouseCode)
            .Select(r => r.RequestCode)
            .ToListAsync(ct);

        foreach (var group in groups)
        {
            var first = group.First();
            if (!locations.TryGetValue(first.LocationId, out var branchLoc)) continue;
            var requestCode = Domain.WarehouseShortCodeUtility.NextSequentialCode("BREQ-", existingRequestCodes, 1049, 4);
            existingRequestCodes.Add(requestCode);
            var items = new List<WarehouseBranchRequestItem>();
            foreach (var line in group)
            {
                if (!line.ProductSkuId.HasValue || !skus.TryGetValue(line.ProductSkuId.Value, out var sku)) continue;
                var matchedStock = ResolveWarehouseStockForRequestLine(warehouseStockItems, sku.Sku);
                var itemSku = matchedStock?.Sku ?? sku.Sku;
                var productName = matchedStock?.Name
                    ?? (products.TryGetValue(sku.ProductId, out var prod) ? prod.Name : sku.Sku);
                items.Add(new WarehouseBranchRequestItem
                {
                    Id = Guid.NewGuid(),
                    Sku = itemSku,
                    ProductName = productName,
                    Quantity = line.Quantity,
                });
            }
            if (items.Count == 0) continue;

            var status = first.Status switch
            {
                "Approved" => "Approved",
                "Rejected" => "Rejected",
                "Dispatched" => "Dispatched",
                _ => "Pending",
            };
            db.WarehouseBranchRequests.Add(new WarehouseBranchRequest
            {
                Id = Guid.NewGuid(),
                WarehouseCode = DefaultWarehouseCode,
                RequestCode = requestCode,
                BranchName = branchLoc.Name,
                BranchCode = branchLoc.Code,
                RequestedDateLabel = first.CreatedUtc.ToLocalTime().ToString("dd MMM · HH:mm"),
                TotalUnits = items.Sum(i => i.Quantity),
                Priority = string.IsNullOrWhiteSpace(first.Priority) ? "Standard" : first.Priority!,
                Status = status,
                DestinationBay = "",
                Remarks = first.Note ?? "",
                BranchEntryGroupId = group.Key,
                BranchLocationId = branchLoc.Id,
                CreatedAtUtc = new DateTimeOffset(DateTime.SpecifyKind(first.CreatedUtc, DateTimeKind.Utc)),
                Items = items,
            });
            AddNotification("All", $"Branch Request {requestCode}", $"{branchLoc.Name} requested {items.Sum(i => i.Quantity)} units.", "blue", "◈", "#2563eb", "requests:incoming");
        }

        await db.SaveChangesAsync(ct);
    }

    private async Task SyncLinkedBranchEntriesAsync(
        WarehouseBranchRequest req, string branchEntryStatus, bool creditBranchStock, CancellationToken ct)
    {
        if (!req.BranchEntryGroupId.HasValue) return;
        var groupId = req.BranchEntryGroupId.Value;
        var entries = await db.BranchEntries
            .Where(e => e.Kind == "Warehouse request" && (e.RequestGroupId == groupId || e.Id == groupId))
            .ToListAsync(ct);
        if (entries.Count == 0) return;

        foreach (var entry in entries)
        {
            entry.Status = branchEntryStatus;
            entry.ReviewedUtc = DateTime.UtcNow;
            if (creditBranchStock && entry.ProductSkuId.HasValue && entry.Quantity > 0)
            {
                var stock = await db.BranchStocks.FindAsync([entry.LocationId, entry.ProductSkuId.Value], ct);
                if (stock is null)
                {
                    db.BranchStocks.Add(new Modules.Branch.BranchStock
                    {
                        LocationId = entry.LocationId,
                        ProductSkuId = entry.ProductSkuId.Value,
                        Quantity = entry.Quantity,
                        Threshold = 10,
                        Version = Guid.NewGuid(),
                    });
                }
                else
                {
                    stock.Quantity += entry.Quantity;
                    stock.Version = Guid.NewGuid();
                }
            }
        }
    }

    // This schema is a shared, role-targeted inbox. Preferences are per account.
    private IQueryable<WarehouseNotificationRecord> Inbox(string role) =>
        db.WarehouseNotifications.Where(n => n.WarehouseCode == DefaultWarehouseCode &&
            !n.IsDismissed && (n.TargetRole == "All" || n.TargetRole == role));

    public async Task MarkAllNotificationsReadAsync(string role, CancellationToken ct)
    {
        foreach (var n in await Inbox(role).Where(n => !n.IsRead).ToListAsync(ct))
            n.IsRead = true;
        await db.SaveChangesAsync(ct);
    }

    public async Task DismissNotificationAsync(Guid id, string role, CancellationToken ct)
    {
        var notification = await Inbox(role).SingleOrDefaultAsync(n => n.Id == id, ct)
            ?? throw new WarehouseNotFoundException("Notification not found.");
        notification.IsDismissed = true;
        await db.SaveChangesAsync(ct);
    }

    public async Task SendChatMessageAsync(string slug, string senderUsername, string body, CancellationToken ct)
    {
        var convo = await db.WarehouseChatConversations
            .Include(c => c.Messages)
            .SingleOrDefaultAsync(c => c.WarehouseCode == DefaultWarehouseCode && c.Slug == slug &&
                (c.ParticipantAUsername == senderUsername || c.ParticipantBUsername == senderUsername), ct)
            ?? throw new WarehouseNotFoundException($"Conversation '{slug}' was not found.");

        var recipient = convo.ParticipantAUsername == senderUsername
            ? convo.ParticipantBUsername : convo.ParticipantAUsername;
        if (!await EligibleWarehouseUsers().AnyAsync(u => u.UserName == recipient, ct))
            throw new WarehouseNotFoundException("Conversation unavailable.");
        var trimmed = body.Trim();
        if (trimmed.Length is 0 or > 2000)
            throw new WarehouseValidationException(nameof(body), "Enter a message of 1 to 2,000 characters.");
        var msg = new WarehouseChatMessage
        {
            Id = Guid.NewGuid(),
            ConversationId = convo.Id,
            SenderUsername = senderUsername,
            Body = trimmed,
            SentAtUtc = DateTimeOffset.UtcNow,
        };
        db.WarehouseChatMessages.Add(msg);
        convo.LastSnippet = Limit(trimmed, 500);
        convo.UpdatedAtUtc = DateTimeOffset.UtcNow;
        await db.SaveChangesAsync(ct);
    }

    private IQueryable<ApplicationUser> EligibleWarehouseUsers() =>
        db.Users.Where(u => u.IsActive && u.AccountSetup == AccountSetupState.Complete &&
            db.UserRoles.Any(ur => ur.UserId == u.Id && db.Roles.Any(r => r.Id == ur.RoleId &&
                (r.Name == "WarehouseManager" || r.Name == "WarehouseStaff"))));

    // Retain participant-only legacy threads for the existing staff client.
    public async Task<string> StartNewChatAsync(string currentUsername, StartChatInput input, CancellationToken ct)
    {
        var normalized = input.Username.Trim().TrimStart('@').ToUpperInvariant();
        var user = await EligibleWarehouseUsers().SingleOrDefaultAsync(u => u.NormalizedUserName == normalized, ct);
        if (user?.UserName is not { } peer || peer == currentUsername || peer.Length > 120)
            throw new WarehouseNotFoundException("Warehouse contact unavailable.");
        var existing = await db.WarehouseChatConversations
            .FirstOrDefaultAsync(c => c.WarehouseCode == DefaultWarehouseCode &&
                ((c.ParticipantAUsername == currentUsername && c.ParticipantBUsername == peer) ||
                 (c.ParticipantAUsername == peer && c.ParticipantBUsername == currentUsername)), ct);
        if (existing is not null) return existing.Slug;

        var manager = await db.UserRoles.AnyAsync(ur => ur.UserId == user.Id &&
            db.Roles.Any(r => r.Id == ur.RoleId && r.Name == "WarehouseManager"), ct);
        var display = string.IsNullOrWhiteSpace(user.FullName) ? peer : user.FullName;
        var convo = new WarehouseChatConversation
        {
            Id = Guid.NewGuid(), WarehouseCode = DefaultWarehouseCode, Slug = Guid.NewGuid().ToString("N"),
            ParticipantAUsername = currentUsername, ParticipantBUsername = peer,
            ParticipantBName = display, ParticipantBRole = manager ? "Warehouse Manager" : "Warehouse Staff",
            Initials = ComputeInitials(display), LastSnippet = "", UpdatedAtUtc = DateTimeOffset.UtcNow,
        };
        db.WarehouseChatConversations.Add(convo);
        await db.SaveChangesAsync(ct);
        return convo.Slug;
    }

    // Reads never provision a profile. Identity owns the name, security email and status.
    private async Task<(ApplicationUser User, WarehouseUserProfile Profile)> AccountAsync(
        string username, string role, bool forUpdate, CancellationToken ct)
    {
        var user = await db.Users.SingleOrDefaultAsync(u => u.UserName == username && u.IsActive, ct)
            ?? throw new WarehouseNotFoundException("Account unavailable.");
        var profile = await db.WarehouseUserProfiles.SingleOrDefaultAsync(p => p.Username == username, ct);
        if (profile is null)
        {
            profile = new WarehouseUserProfile
            {
                Id = Guid.NewGuid(), Username = username, Role = role,
                Facility = "", FacilityCode = "", City = "", Province = "", ShiftHours = "", AssignedZones = "",
                Phone = user.PhoneNumber ?? "",
            };
            if (forUpdate) db.WarehouseUserProfiles.Add(profile);
        }
        return (user, profile);
    }

    public async Task<UserProfileDto> GetOrCreateProfileAsync(string username, string role, CancellationToken ct)
    {
        var (user, profile) = await AccountAsync(username, role, false, ct);
        return await ProfileViewAsync(user, profile, role, ct);
    }

    public async Task<UserProfileDto> UpdateProfileAsync(string username, string role, UpdateUserProfileInput input, CancellationToken ct)
    {
        if (!ValidPhoto(input.Photo))
            throw new WarehouseValidationException(nameof(input.Photo), "Profile photo must be a PNG or JPEG image up to 5 MB.");
        var (user, entity) = await AccountAsync(username, role, true, ct);
        if (!string.IsNullOrEmpty(input.Email) &&
            !string.Equals(input.Email.Trim(), user.Email, StringComparison.OrdinalIgnoreCase))
            throw new WarehouseValidationException(nameof(input.Email), "Manage your registered email in Email & Security.");

        var name = input.DisplayName.Trim();
        var ageTrimmed = input.Age.Trim();
        if (!string.IsNullOrEmpty(ageTrimmed) && (!int.TryParse(ageTrimmed, out var parsedAge) || parsedAge is < 16 or > 100))
            throw new WarehouseValidationException(nameof(input.Age), "Enter a valid age between 16 and 100.");

        entity.City = input.City.Trim();
        entity.Province = input.Province.Trim();
        entity.Age = ageTrimmed;
        entity.JoinedDate = input.JoinedDate.Trim();

        if (role == "WarehouseStaff")
        {
            entity.FirstName = input.FirstName.Trim();
            entity.MiddleName = input.MiddleName.Trim();
            entity.LastName = input.LastName.Trim();
            if (name.Length == 0) name = $"{entity.FirstName} {entity.LastName}".Trim();
            entity.BirthDate = input.Birth.Trim();
            entity.Nic = input.Nic.Trim();
            entity.Gender = input.Gender.Trim();
            entity.HomeTown = input.HomeTown.Trim();
        }
        if (name.Length is 0 or > 120)
            throw new WarehouseValidationException(nameof(input.DisplayName), "Enter a full name of up to 120 characters.");

        if (string.IsNullOrWhiteSpace(entity.EmployeeId) || entity.EmployeeId is "EMP-WHM-002" or "EMP-WHS-011")
        {
            var codes = await ResolveRoleEmployeeCodesAsync(role, ct);
            if (codes.TryGetValue(username, out var assignedEmployeeId))
                entity.EmployeeId = assignedEmployeeId;
        }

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
        string username, string role, UpdateWarehousePreferencesInput input, CancellationToken ct)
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
        if (input.NotificationsEnabled.HasValue) entity.NotificationsEnabled = input.NotificationsEnabled.Value;
        entity.UpdatedAtUtc = DateTimeOffset.UtcNow;
        await db.SaveChangesAsync(ct);
        return await ProfileViewAsync(user, entity, role, ct);
    }

    private async Task<UserProfileDto> ProfileViewAsync(ApplicationUser user, WarehouseUserProfile entity,
        string role, CancellationToken ct)
    {
        var site = await (from assignment in db.UserLocationAssignments.AsNoTracking()
                          join location in db.Locations on assignment.LocationId equals location.Id
                          where assignment.UserId == user.Id && (location.Type == "Warehouse" || location.Type == "Storage") && location.Status == "Active"
                          select new { location.Name, location.Code }).SingleOrDefaultAsync(ct);
        var records = role == "WarehouseStaff" ? await db.WarehouseStaffMembers.AsNoTracking()
            .Where(m => m.WarehouseCode == DefaultWarehouseCode && (m.Username == user.UserName || m.Username == "@" + user.UserName))
            .Take(2).ToListAsync(ct) : [];
        var staff = records.Count == 1 ? records[0] : null;
        // Suppress the exact legacy seed signature without deleting stored data.
        var placeholder = (entity.EmployeeId is "EMP-WHM-002" or "EMP-WHS-011") && entity.JoinedDate == "15 August 2021";
        var display = string.IsNullOrWhiteSpace(user.FullName) ? user.UserName! : user.FullName;
        var resolvedEmployeeId = staff?.EmployeeCode;
        if (string.IsNullOrWhiteSpace(resolvedEmployeeId))
        {
            resolvedEmployeeId = !placeholder && !string.IsNullOrWhiteSpace(entity.EmployeeId)
                ? entity.EmployeeId
                : (await ResolveRoleEmployeeCodesAsync(role, ct)).GetValueOrDefault(user.UserName!, "");
        }
        return new UserProfileDto(
            user.UserName!, role, entity.FirstName, entity.MiddleName, entity.LastName,
            display, resolvedEmployeeId, site?.Name ?? (placeholder ? "" : entity.Facility),
            site?.Code ?? (placeholder ? "" : entity.FacilityCode),
            user.Email ?? "",
            placeholder && entity.Phone == "011 555 0198" ? user.PhoneNumber ?? "" : entity.Phone,
            placeholder && entity.Address == "Central Warehouse, Colombo" ? "" : entity.Address,
            placeholder ? "" : entity.City, placeholder ? "" : entity.Province,
            entity.BirthDate, entity.Nic, entity.Gender, entity.HomeTown, entity.Age,
            staff?.Shift ?? (placeholder ? "" : entity.ShiftHours), staff?.Zone ?? (placeholder ? "" : entity.AssignedZones),
            placeholder ? "" : entity.JoinedDate, entity.PhotoDataUrl, entity.ThemePreference, entity.NotificationsEnabled)
            { IsActive = user.IsActive };
    }

    private async Task<Dictionary<string, string>> ResolveRoleEmployeeCodesAsync(string role, CancellationToken ct)
    {
        var roleName = role == "WarehouseManager" ? "WarehouseManager" : "WarehouseStaff";
        var prefix = roleName == "WarehouseManager" ? "WHM" : "WHS";

        var roleUsernames = await db.Users
            .AsNoTracking()
            .Where(u => u.UserName != null &&
                        db.UserRoles.Any(ur => ur.UserId == u.Id && db.Roles.Any(r => r.Id == ur.RoleId && r.Name == roleName)))
            .OrderBy(u => u.NormalizedUserName ?? u.UserName)
            .Select(u => u.UserName!)
            .ToListAsync(ct);

        var savedProfiles = await db.WarehouseUserProfiles
            .AsNoTracking()
            .Where(p => p.EmployeeId != "" && p.EmployeeId != "EMP-WHM-002" && p.EmployeeId != "EMP-WHS-011")
            .Select(p => new { p.Username, p.EmployeeId })
            .ToListAsync(ct);

        var staffCodes = await db.WarehouseStaffMembers
            .AsNoTracking()
            .Where(m => m.WarehouseCode == DefaultWarehouseCode && m.EmployeeCode != "")
            .Select(m => new { m.Username, m.EmployeeCode })
            .ToListAsync(ct);

        var usedCodes = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        var result = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);

        foreach (var s in staffCodes)
        {
            usedCodes.Add(s.EmployeeCode.Trim());
            var key = s.Username.Trim().TrimStart('@');
            if (!string.IsNullOrEmpty(key) && roleName == "WarehouseStaff")
                result[key] = s.EmployeeCode.Trim();
        }

        foreach (var p in savedProfiles)
        {
            usedCodes.Add(p.EmployeeId.Trim());
            if (!result.ContainsKey(p.Username))
                result[p.Username] = p.EmployeeId.Trim();
        }

        var seq = 1;
        foreach (var uname in roleUsernames)
        {
            if (result.ContainsKey(uname)) continue;
            while (usedCodes.Contains($"{prefix}-{seq:000}"))
                seq++;
            var nextCode = $"{prefix}-{seq:000}";
            usedCodes.Add(nextCode);
            result[uname] = nextCode;
            seq++;
        }

        return result;
    }

    private Task EnsureFulfillmentHistorySchemaAsync(CancellationToken ct) =>
        WarehouseFulfillmentHistorySchema.EnsureTablesAsync(db, ct);

    private async Task<IReadOnlyList<ApprovedRequestHistoryDto>> LoadApprovedRequestHistoryAsync(
        IReadOnlyList<BranchRequestDto> requests,
        CancellationToken ct)
    {
        var stored = await WarehouseFulfillmentHistorySchema.ReadApprovedRequestsAsync(db, DefaultWarehouseCode, ct);

        var existingCodes = stored
            .Select(h => h.RequestCode)
            .ToHashSet(StringComparer.OrdinalIgnoreCase);

        var combined = stored
            .Select(h => new
            {
                h.Id,
                h.RequestCode,
                h.BranchCode,
                h.BranchName,
                h.ItemsSummary,
                h.TotalUnits,
                h.ApprovedBy,
                h.ApprovedAtLabel,
                h.ApprovedAtUtc,
            })
            .ToList();

        foreach (var req in requests.Where(r =>
                     (string.Equals(r.Status, "Approved", StringComparison.OrdinalIgnoreCase) ||
                      string.Equals(r.Status, "Dispatched", StringComparison.OrdinalIgnoreCase)) &&
                     !existingCodes.Contains(r.Id)))
        {
            var fallbackUtc = req.ApprovedAtUtc ?? DateTimeOffset.UtcNow;
            combined.Add(new
            {
                Id = Guid.NewGuid(),
                RequestCode = req.Id,
                req.BranchCode,
                req.BranchName,
                ItemsSummary = Limit(string.Join(", ", req.Items.Select(i => $"{i.Name} ({i.Qty})")), WarehouseDefaults.MaxAuditDetailLength),
                req.TotalUnits,
                ApprovedBy = "Warehouse Manager",
                ApprovedAtLabel = req.ApprovedAt ?? FormatSriLankaDateTime(fallbackUtc),
                ApprovedAtUtc = fallbackUtc,
            });
        }

        var ordered = combined.OrderByDescending(x => x.ApprovedAtUtc).ToList();
        var names = await ResolveDisplayNamesAsync(ordered.Select(x => x.ApprovedBy), ct);
        return ordered
            .Select(x => new ApprovedRequestHistoryDto(
                x.Id,
                x.RequestCode,
                x.BranchCode,
                x.BranchName,
                x.ItemsSummary,
                x.TotalUnits,
                x.ApprovedBy,
                names.GetValueOrDefault(x.ApprovedBy, x.ApprovedBy),
                x.ApprovedAtLabel,
                x.ApprovedAtUtc))
            .ToList();
    }

    private async Task<IReadOnlyList<CompletedDispatchHistoryDto>> LoadCompletedDispatchHistoryAsync(
        IReadOnlyList<PickingTaskDto> pickingTasks,
        CancellationToken ct)
    {
        var stored = await WarehouseFulfillmentHistorySchema.ReadCompletedDispatchesAsync(db, DefaultWarehouseCode, ct);

        var existingTaskCodes = stored
            .Select(h => h.TaskCode)
            .ToHashSet(StringComparer.OrdinalIgnoreCase);

        var combined = stored
            .Select(h => new
            {
                h.Id,
                h.TaskCode,
                h.RequestCode,
                h.PackingSlipId,
                h.BranchCode,
                h.BranchName,
                h.Sku,
                h.ProductName,
                h.Units,
                h.StaffMember,
                h.ApprovedBy,
                h.CompletedAtLabel,
                h.CompletedAtUtc,
            })
            .ToList();

        foreach (var task in pickingTasks.Where(t =>
                     string.Equals(t.Status, "Completed", StringComparison.OrdinalIgnoreCase) &&
                     !existingTaskCodes.Contains(t.Id)))
        {
            var fallbackUtc = task.DispatchedAtUtc ?? task.CompletedAtUtc ?? DateTimeOffset.UtcNow;
            combined.Add(new
            {
                Id = Guid.NewGuid(),
                TaskCode = task.Id,
                RequestCode = task.RequestId,
                PackingSlipId = string.IsNullOrWhiteSpace(task.PackingSlipId) ? task.Id : task.PackingSlipId,
                task.BranchCode,
                task.BranchName,
                task.Sku,
                task.ProductName,
                Units = task.ApprovedQty,
                StaffMember = task.AssignedStaff,
                ApprovedBy = "Warehouse Manager",
                CompletedAtLabel = task.DispatchedAt ?? task.CompletedAt ?? FormatSriLankaDateTime(fallbackUtc),
                CompletedAtUtc = fallbackUtc,
            });
        }

        var ordered = combined.OrderByDescending(x => x.CompletedAtUtc).ToList();
        var names = await ResolveDisplayNamesAsync(
            ordered.Select(x => x.StaffMember).Concat(ordered.Select(x => x.ApprovedBy)),
            ct);
        return ordered
            .Select(x => new CompletedDispatchHistoryDto(
                x.Id,
                x.TaskCode,
                x.RequestCode,
                x.PackingSlipId,
                x.BranchCode,
                x.BranchName,
                x.Sku,
                x.ProductName,
                x.Units,
                x.StaffMember,
                names.GetValueOrDefault(x.StaffMember, x.StaffMember),
                x.ApprovedBy,
                names.GetValueOrDefault(x.ApprovedBy, x.ApprovedBy),
                x.CompletedAtLabel,
                x.CompletedAtUtc))
            .ToList();
    }

    private static bool ValidPhoto(string photo)
    {
        if (string.IsNullOrEmpty(photo)) return true;
        var png = photo.StartsWith("data:image/png;base64,", StringComparison.Ordinal);
        if (!png && !photo.StartsWith("data:image/jpeg;base64,", StringComparison.Ordinal)) return false;
        try
        {
            var bytes = Convert.FromBase64String(photo[(photo.IndexOf(',') + 1)..]);
            return bytes.Length <= 5 * 1024 * 1024 && (png
                ? bytes.AsSpan().StartsWith(new byte[] { 137, 80, 78, 71, 13, 10, 26, 10 })
                : bytes.AsSpan().StartsWith(new byte[] { 255, 216, 255 }));
        }
        catch (FormatException)
        {
            return false;
        }
    }
}
