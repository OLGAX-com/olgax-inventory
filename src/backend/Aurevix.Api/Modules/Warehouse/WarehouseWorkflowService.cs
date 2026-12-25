using Aurevix.Api.Auth;
using Aurevix.Api.Data;
using Aurevix.Api.Modules.Warehouse.Contracts;
using Aurevix.Api.Modules.Warehouse.Domain;
using Microsoft.EntityFrameworkCore;

namespace Aurevix.Api.Modules.Warehouse;

public sealed class WarehouseWorkflowService(
    ApplicationDbContext db,
    WarehouseWorkspaceService workspaceService,
    Kpi.WarehouseKpiCalculationService kpis)
{
    private const string DefaultWarehouseCode = "WH_001";

    public async Task<WarehouseFullWorkspaceDto> GetFullWorkspaceAsync(
        string currentUsername, string currentRole, CancellationToken ct)
    {
        if (currentRole == "WarehouseManager") await SyncBranchEntriesAsync(ct);
        await WarehouseShortCodeUtility.NormalizeLegacyCodesAsync(db, DefaultWarehouseCode, ct);
        await EnsureFulfillmentSamplesAsync(currentUsername, currentRole, ct);
        await EnsureAdjustmentHistorySchemaAsync(ct);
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

        var requests = (await db.WarehouseBranchRequests
            .AsNoTracking()
            .Include(r => r.Items)
            .Where(r => manager && r.WarehouseCode == DefaultWarehouseCode)
            .ToListAsync(ct))
            .OrderByDescending(r => r.CreatedAtUtc)
            .Select(r => new BranchRequestDto(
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
                r.Remarks))
            .ToList();

        var picking = (await db.WarehousePickingTasks
            .AsNoTracking()
            .Where(t => t.WarehouseCode == DefaultWarehouseCode && (manager || assignments.Contains(t.AssignedStaff)))
            .ToListAsync(ct))
            .OrderByDescending(t => t.UpdatedAtUtc)
            .Select(t => new PickingTaskDto(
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
                t.DiscrepancyNote))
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

        var staffMembers = await db.WarehouseStaffMembers.Where(s => manager)
            .AsNoTracking()
            .Where(s => s.WarehouseCode == DefaultWarehouseCode)
            .OrderBy(s => s.SortOrder)
            .Select(s => new StaffMemberDto(
                s.EmployeeCode, s.Name, s.Username, s.RoleTitle, s.Zone, s.Shift,
                s.Status, s.Phone, s.Email, s.CompletedTasks))
            .ToListAsync(ct);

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

        return new WarehouseFullWorkspaceDto(
            overview, requests, picking, relocations, staffTasks, adjustments,
            exceptions, instructions, scorecards, findings, staffMembers,
            notifications, conversations, profile,
            replenishments, goodsReceipts, inboundPurchaseOrders, kpiRevisionRequests,
            supplyAdjustments, sopChecklist, assignees, regularPurchases, expiryRules, exceptionDispositions,
            adjustmentHistory, scanIntakeHistory, exceptionDecisionHistory);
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
            resolvedAssignee = await ResolveAssigneeAsync(assignedStaff, ct);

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
            if (stock.ShelfLocation is not null)
            {
                stock.ShelfLocation.Status = stock.StockQty > 0 ? "Occupied" : "Available";
                stock.ShelfLocation.Version++;
            }

            if (existingPicking.Count == 0)
                AddPickingTask(req, line, stock, idx, resolvedAssignee);
        }

        await SyncLinkedBranchEntriesAsync(req, "Approved", creditBranchStock: false, ct);
        AddAudit("Dispatch", requestCode, $"Approved dispatch of {req.TotalUnits} units to {req.BranchName}.", actor, req.DestinationBay);
        AddNotification("All", $"Branch Request {requestCode} Approved", $"{req.TotalUnits} units queued for picking to {req.BranchName}.", "blue", "◈", "#2563eb", "requests:dispatch");
        await db.SaveChangesAsync(ct);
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
        if (!string.IsNullOrWhiteSpace(assignedStaff)) assignedStaff = await ResolveAssigneeAsync(assignedStaff, ct);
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

    private async Task<string> ResolveAssigneeAsync(string name, CancellationToken ct)
    {
        var key = name.Trim();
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

    private async Task EnsureAssignedAsync(string owner, string actor, string role, CancellationToken ct)
    {
        if (role == "WarehouseManager") return;
        if (!(await AssignmentKeysAsync(actor, ct)).Contains(owner))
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
        await EnsureAssignedAsync(task.AssignedStaff, actor, role, ct);

        var allowed = action switch
        {
            "assign" => task.Status is not ("Completed" or "Ready for Dispatch" or "On Hold" or "Rejected"),
            "start" => task.Status is "Pending" or "Discrepancy",
            "confirm_qty" or "discrepancy" => task.Status is "Pending" or "In Progress",
            "verify" or "start_packing" => task.Status == "Picked" && task.PickedQty == task.ApprovedQty,
            "complete_packing" or "reopen_packing" => (action == "complete_packing" && task.Status == "Packing") ||
                                                       (action == "reopen_packing" && task.Status == "Packed"),
            "ready_dispatch" or "submit_dispatch" => task.Status == "Packed",
            "hold_dispatch" or "reject_dispatch" or "complete" => task.Status is "Ready for Dispatch" or "On Hold",
            _ => false,
        };
        RequireState(allowed, "The task is not at the required stage. Refresh and review its status.");
        switch (action)
        {
            case "assign":
                task.AssignedStaff = await ResolveAssigneeAsync(staffName!, ct);
                break;
            case "start":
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
                    if (restoreStock.ShelfLocation is not null)
                    {
                        restoreStock.ShelfLocation.Status = restoreStock.StockQty > 0 ? "Occupied" : "Available";
                        restoreStock.ShelfLocation.Version++;
                    }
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
                break;
            default:
                throw new WarehouseValidationException("action", "Unsupported picking task action.");
        }

        task.UpdatedAtUtc = DateTimeOffset.UtcNow;
        task.Version++;
        AddAudit("Dispatch", taskCode, $"Picking task {taskCode} updated ({action} -> {task.Status}).", actor, task.StorageLocation);
        await db.SaveChangesAsync(ct);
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
        var title = string.IsNullOrWhiteSpace(input.Title)
            ? $"Move {stock.Name} to {shelf.LocationCode}"
            : Limit(input.Title.Trim(), 160);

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

    public async Task<StockAdjustmentDto> CreateAdjustmentAsync(CreateStockAdjustmentInput input, string actor, CancellationToken ct)
    {
        await EnsureAdjustmentHistorySchemaAsync(ct);
        var sku = input.Sku.Trim().ToUpperInvariant();
        var current = await db.WarehouseStockItems.AsNoTracking().SingleOrDefaultAsync(
            x => x.WarehouseCode == DefaultWarehouseCode && x.NormalizedSku == sku, ct)
            ?? throw new WarehouseValidationException("sku", "Select an existing warehouse SKU.");
        RequireState(input.RecordedQty == current.StockQty, "Stock has changed. Refresh before recording a count.");
        var code = await NextCodeAsync(
            "ADJ-WH-",
            db.WarehouseStockAdjustments.Where(a => a.WarehouseCode == DefaultWarehouseCode).Select(a => a.AdjustmentCode),
            82, 3, ct);
        var nowUtc = DateTimeOffset.UtcNow;
        var entity = new WarehouseStockAdjustment
        {
            Id = Guid.NewGuid(),
            WarehouseCode = DefaultWarehouseCode,
            AdjustmentCode = code,
            Sku = current.Sku,
            ProductName = current.Name,
            Location = input.Location.Trim(),
            RecordedQty = input.RecordedQty,
            CountedQty = input.CountedQty,
            Variance = input.CountedQty - input.RecordedQty,
            Reason = input.Reason.Trim(),
            DateLabel = FormatSriLankaDateTime(nowUtc),
            ReportedBy = actor,
            Status = "Pending Review",
            CreatedAtUtc = nowUtc,
        };
        db.WarehouseStockAdjustments.Add(entity);
        RecordAdjustmentHistory(entity, "Submitted", actor, nowUtc);
        var names = await ResolveDisplayNamesAsync([actor], ct);
        var actorName = names.GetValueOrDefault(actor, actor);
        AddAudit("Adjustment", code, $"Logged stock adjustment for {entity.ProductName} ({entity.Variance:+#;-#;0} units).", actorName, entity.Location);
        await db.SaveChangesAsync(ct);
        return new StockAdjustmentDto(entity.AdjustmentCode, entity.Sku, entity.ProductName, entity.Location, entity.RecordedQty, entity.CountedQty, entity.Variance, entity.Reason, entity.DateLabel, entity.ReportedBy, entity.Status, entity.CreatedAtUtc, actorName);
    }

    public async Task ApproveAdjustmentAsync(string adjustmentCode, string actor, CancellationToken ct)
    {
        await EnsureAdjustmentHistorySchemaAsync(ct);
        var adj = await db.WarehouseStockAdjustments
            .SingleOrDefaultAsync(a => a.WarehouseCode == DefaultWarehouseCode && a.AdjustmentCode == adjustmentCode, ct)
            ?? throw new WarehouseNotFoundException($"Stock adjustment '{adjustmentCode}' was not found.");

        RequireState(adj.Status == "Pending Review", "This adjustment was already reviewed.");
        adj.Status = "Approved";
        adj.Version++;

        var stock = await db.WarehouseStockItems
            .Include(s => s.Zone)
            .Include(s => s.ShelfLocation)
            .SingleOrDefaultAsync(s => s.WarehouseCode == DefaultWarehouseCode && s.Sku == adj.Sku, ct);
        if (stock is null || stock.StockQty != adj.RecordedQty)
            throw new WarehouseValidationException("recordedQty", "Stock changed or is missing. Review the count.");

        if (db.Database.IsNpgsql())
            await WarehouseStockEntrySchema.EnsureTableAsync(db, ct);

        var prevQty = stock.StockQty;
        var nowUtc = DateTimeOffset.UtcNow;
        stock.StockQty = adj.CountedQty;
        stock.UpdatedAtUtc = nowUtc;
        stock.Version++;
        var deltaQty = stock.StockQty - prevQty;

        if (stock.ShelfLocation is not null)
        {
            stock.ShelfLocation.Status = stock.StockQty > 0 ? "Occupied" : "Available";
            stock.ShelfLocation.Version++;
        }

        var actorNames = await ResolveDisplayNamesAsync([adj.ReportedBy, actor], ct);
        var reporterDisplay = actorNames.GetValueOrDefault(adj.ReportedBy, adj.ReportedBy);
        var managerDisplay = actorNames.GetValueOrDefault(actor, actor);

        db.WarehouseStockEntries.Add(new WarehouseStockEntryRecord
        {
            Id = Guid.NewGuid(),
            WarehouseCode = DefaultWarehouseCode,
            Sku = stock.Sku,
            Barcode = stock.Barcode,
            ProductName = stock.Name,
            EntryType = deltaQty >= 0 ? "Stock Correction (+)" : "Stock Correction (-)",
            AddedQty = deltaQty,
            StockBefore = prevQty,
            StockAfter = stock.StockQty,
            UnitPriceLkr = stock.UnitPriceLkr,
            TotalPriceLkr = Math.Abs(deltaQty) * stock.UnitPriceLkr,
            ExpiryDate = stock.ExpiryDate?.ToString("yyyy-MM-dd", System.Globalization.CultureInfo.InvariantCulture) ?? "N/A",
            ZoneCode = stock.Zone.Code,
            LocationSummary = $"{stock.Zone.Code} · {stock.Bin}",
            Actor = Limit($"Checked by {reporterDisplay} · Approved by {managerDisplay}", 120),
            Notes = Limit($"{adjustmentCode}: {adj.Reason}", 500),
            RecordedAtUtc = nowUtc,
        });

        AddAudit("Adjustment", adjustmentCode, $"Approved adjustment {adjustmentCode}; {adj.Sku} stock updated from {prevQty} to {adj.CountedQty} units.", actor, adj.Location);
        RecordAdjustmentHistory(adj, "Approved", actor, nowUtc);
        await db.SaveChangesAsync(ct);
    }

    public async Task RejectAdjustmentAsync(string adjustmentCode, string actor, CancellationToken ct)
    {
        await EnsureAdjustmentHistorySchemaAsync(ct);
        var adj = await db.WarehouseStockAdjustments
            .SingleOrDefaultAsync(a => a.WarehouseCode == DefaultWarehouseCode && a.AdjustmentCode == adjustmentCode, ct)
            ?? throw new WarehouseNotFoundException($"Stock adjustment '{adjustmentCode}' was not found.");

        RequireState(adj.Status == "Pending Review", "This adjustment was already reviewed.");
        var nowUtc = DateTimeOffset.UtcNow;
        adj.Status = "Rejected";
        adj.Version++;
        RecordAdjustmentHistory(adj, "Rejected", actor, nowUtc);
        AddAudit("Adjustment", adjustmentCode, $"Rejected adjustment {adjustmentCode}.", actor, adj.Location);
        await db.SaveChangesAsync(ct);
    }

    public async Task<StockAdjustmentDto> ResubmitRejectedAdjustmentAsync(
        string adjustmentCode,
        CreateStockAdjustmentInput input,
        string actor,
        bool isManager,
        CancellationToken ct)
    {
        await EnsureAdjustmentHistorySchemaAsync(ct);
        var adj = await db.WarehouseStockAdjustments
            .SingleOrDefaultAsync(a => a.WarehouseCode == DefaultWarehouseCode && a.AdjustmentCode == adjustmentCode, ct)
            ?? throw new WarehouseNotFoundException($"Stock adjustment '{adjustmentCode}' was not found.");

        if (!isManager && !string.Equals(adj.ReportedBy, actor, StringComparison.OrdinalIgnoreCase))
            throw new UnauthorizedAccessException("You can only resubmit your own rejected stock correction requests.");

        RequireState(adj.Status == "Rejected", "Only rejected stock correction requests can be edited and resubmitted.");

        var sku = input.Sku.Trim().ToUpperInvariant();
        var current = await db.WarehouseStockItems.AsNoTracking().SingleOrDefaultAsync(
            x => x.WarehouseCode == DefaultWarehouseCode && x.NormalizedSku == sku, ct)
            ?? throw new WarehouseValidationException("sku", "Select an existing warehouse SKU.");

        RequireState(input.RecordedQty == current.StockQty, "Stock has changed. Refresh before resubmitting this count.");

        var nowUtc = DateTimeOffset.UtcNow;
        adj.Sku = current.Sku;
        adj.ProductName = current.Name;
        adj.Location = input.Location.Trim();
        adj.RecordedQty = current.StockQty;
        adj.CountedQty = input.CountedQty;
        adj.Variance = input.CountedQty - current.StockQty;
        adj.Reason = input.Reason.Trim();
        adj.DateLabel = FormatSriLankaDateTime(nowUtc);
        adj.CreatedAtUtc = nowUtc;
        adj.Status = "Pending Review";
        adj.Version++;

        var names = await ResolveDisplayNamesAsync([adj.ReportedBy, actor], ct);
        var reportedName = names.GetValueOrDefault(adj.ReportedBy, adj.ReportedBy);
        var actorName = names.GetValueOrDefault(actor, actor);
        RecordAdjustmentHistory(adj, "Resubmitted", actor, nowUtc);
        AddAudit("Adjustment", adj.AdjustmentCode, $"Resubmitted rejected adjustment {adj.AdjustmentCode} for {adj.ProductName} ({adj.Variance:+#;-#;0} units).", actorName, adj.Location);
        AddNotification("All", $"Resubmitted Correction {adj.AdjustmentCode}", $"{actorName} updated and resubmitted {adj.ProductName} ({adj.Variance:+#;-#;0} units) for review.", "blue", "◈", "#2563eb", "adjustments:corrections");
        await db.SaveChangesAsync(ct);

        return new StockAdjustmentDto(adj.AdjustmentCode, adj.Sku, adj.ProductName, adj.Location, adj.RecordedQty, adj.CountedQty, adj.Variance, adj.Reason, adj.DateLabel, adj.ReportedBy, adj.Status, adj.CreatedAtUtc, reportedName);
    }

    public async Task DeleteRejectedAdjustmentAsync(
        string adjustmentCode,
        string actor,
        bool isManager,
        CancellationToken ct)
    {
        await EnsureAdjustmentHistorySchemaAsync(ct);
        var adj = await db.WarehouseStockAdjustments
            .SingleOrDefaultAsync(a => a.WarehouseCode == DefaultWarehouseCode && a.AdjustmentCode == adjustmentCode, ct)
            ?? throw new WarehouseNotFoundException($"Stock adjustment '{adjustmentCode}' was not found.");

        if (!isManager && !string.Equals(adj.ReportedBy, actor, StringComparison.OrdinalIgnoreCase))
            throw new UnauthorizedAccessException("You can only delete your own rejected stock correction requests.");

        RequireState(adj.Status == "Rejected", "Only rejected stock correction requests can be deleted.");

        var nowUtc = DateTimeOffset.UtcNow;
        var names = await ResolveDisplayNamesAsync([actor], ct);
        var actorName = names.GetValueOrDefault(actor, actor);
        RecordAdjustmentHistory(adj, "Deleted", actor, nowUtc);
        db.WarehouseStockAdjustments.Remove(adj);
        AddAudit("Adjustment", adj.AdjustmentCode, $"Deleted rejected stock correction request {adj.AdjustmentCode} ({adj.ProductName}).", actorName, adj.Location);
        await db.SaveChangesAsync(ct);
    }

    private void RecordAdjustmentHistory(
        WarehouseStockAdjustment adj,
        string actionType,
        string actionBy,
        DateTimeOffset nowUtc)
    {
        db.WarehouseAdjustmentHistories.Add(new WarehouseAdjustmentHistoryRecord
        {
            Id = Guid.NewGuid(),
            WarehouseCode = adj.WarehouseCode,
            AdjustmentCode = adj.AdjustmentCode,
            Sku = adj.Sku,
            ProductName = adj.ProductName,
            Location = adj.Location,
            RecordedQty = adj.RecordedQty,
            CountedQty = adj.CountedQty,
            Variance = adj.Variance,
            Reason = adj.Reason,
            DateLabel = FormatSriLankaDateTime(nowUtc),
            ReportedBy = adj.ReportedBy,
            ActionBy = actionBy,
            ActionType = actionType,
            Status = adj.Status,
            RecordedAtUtc = nowUtc,
        });
    }

    private Task EnsureAdjustmentHistorySchemaAsync(CancellationToken ct) =>
        db.Database.IsNpgsql()
            ? WarehouseAdjustmentHistorySchema.EnsureTableAsync(db, ct)
            : Task.CompletedTask;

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
            Zone = string.IsNullOrWhiteSpace(input.Location) ? "Central Warehouse" : Limit(input.Location.Trim(), 160),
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
        AddNotification("All", $"New Exception {code}", $"{actorName} reported {entity.ExceptionType} ({entity.Source}) on {entity.ProductName}.", "amber", "⚠", "#d97706", isExpiredNew ? "adjustments:expired" : "adjustments:damaged");
        await db.SaveChangesAsync(ct);

        return ToExceptionDto(entity, names);
    }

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
                    ExpiryDate = stock.ExpiryDate?.ToString("yyyy-MM-dd", System.Globalization.CultureInfo.InvariantCulture) ?? "N/A",
                    ZoneCode = stock.Zone.Code,
                    LocationSummary = $"{stock.Zone.Code} · {stock.Bin}",
                    Actor = Limit($"Checked by {reporterName} · Approved by {managerName}", 120),
                    Notes = Limit(historyNote, 500),
                    RecordedAtUtc = nowUtc,
                });
            }
        }

        await EnsureExceptionDecisionHistorySchemaAsync(ct);
        RecordExceptionDecisionHistory(exc, "Approved", actor, decisionNote, nowUtc);
        AddAudit("Exception", code, $"Approved {exc.ExceptionType} report {code} ({exc.Quantity} units, {exc.Source}).", managerName, exc.Zone);
        AddNotification("All", $"Exception {code} Approved", $"{managerName} approved {exc.ExceptionType} report on {exc.ProductName}.", "green", "✓", "#16a34a", isExpired ? "exceptions:register" : "adjustments:damaged");
        await db.SaveChangesAsync(ct);
    }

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
        AddNotification("All", $"Exception {code} Rejected", $"{managerName} rejected {exc.ExceptionType} report on {exc.ProductName}.", "red", "✕", "#dc2626", isExpiredRej ? "history:expired" : "history:damaged");
        await db.SaveChangesAsync(ct);
    }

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
            : stock.ExpiryDate?.ToString("yyyy-MM-dd", System.Globalization.CultureInfo.InvariantCulture) ?? "N/A";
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
                Notes = Limit($"{code}: Removed {deducted} units due to Expired Stock (Exp: {expiryStr}) — Approved by {managerName} on {slTime}.", 500),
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
        AddNotification("All", $"Exception {code} Resolved", $"{actor} resolved {exc.Sku} exception.", "green", "✓", "#16a34a", "exceptions:register");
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
        var dateLabel = now.ToLocalTime().ToString("yyyy-MM-dd", System.Globalization.CultureInfo.InvariantCulture);

        ExceptionDispositionDto resultDto;
        var target = Limit(input.TargetOrOrganization.Trim(), 160);
        var reasonText = Limit(input.Reason?.Trim() ?? string.Empty, 240);
        var notesText = Limit(input.Notes?.Trim() ?? string.Empty, 500);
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
                ExpiryDate = stock.ExpiryDate?.ToString("yyyy-MM-dd", System.Globalization.CultureInfo.InvariantCulture) ?? expiryText,
                ZoneCode = stock.Zone.Code,
                LocationSummary = $"{stock.Zone.Code} · {stock.Bin}",
                Actor = actorDisplay,
                Notes = Limit($"{code}: {status} ({measureLabel}) -> {target}{(string.IsNullOrWhiteSpace(reasonText) ? "" : $" ({reasonText})")}.", 500),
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

        AddAudit("Exception", code, $"{canonicalType} disposition {code} for {resultDto.ProductName} ({normalizedSku}, {input.Qty} units) -> {target}.", actor, "Central Warehouse");
        if (canonicalType == "Return")
        {
            AddNotification("All", $"Exception Return Sent ({code})", $"{resultDto.ProductName} ({input.Qty} units) routed to {target}.", "amber", "↩", "#d97706", "exceptions:returns");
        }
        else if (canonicalType == "Disposal")
        {
            AddNotification("All", $"Expired Stock Disposed ({code})", $"{resultDto.ProductName} ({input.Qty} units) disposed via {target}.", "red", "✕", "#dc2626", "exceptions:disposals");
        }
        else if (canonicalType == "QuickDeal")
        {
            AddNotification("WarehouseManager", $"Quick Deal Sent ({code})", $"{resultDto.ProductName} ({measureLabel}) offered to {target} at {discountPct}% off.", "blue", "◈", "#2563eb", "exceptions:quick-deals");
        }
        else if (canonicalType == "Charity")
        {
            AddNotification("WarehouseManager", $"Charity Allocation ({code})", $"{resultDto.ProductName} ({measureLabel}) allocated to {target}.", "green", "✓", "#16a34a", "exceptions:charity");
        }
        await db.SaveChangesAsync(ct);

        return resultDto;
    }

    private Task EnsureExceptionDecisionHistorySchemaAsync(CancellationToken ct) =>
        db.Database.IsNpgsql()
            ? WarehouseExceptionDecisionHistorySchema.EnsureTableAsync(db, ct)
            : Task.CompletedTask;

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
            Notes = Limit(string.IsNullOrWhiteSpace(decisionNote) ? exc.ActionRequired : decisionNote.Trim(), 500),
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

        var receipt = new WarehouseGoodsReceipt
        {
            Id = Guid.NewGuid(),
            WarehouseCode = receivingCode,
            ReceiptCode = receiptCode,
            PurchaseOrderId = issued?.PurchaseOrderId,
            LinkedReference = linkedRef,
            SupplierName = input.SupplierName.Trim(),
            ItemsSummary = string.Join(", ", summaryNames.Take(2)) + (summaryNames.Count > 2 ? $" (+{summaryNames.Count - 2})" : string.Empty),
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
        if (role == "WarehouseStaff")
        {
            entity.FirstName = input.FirstName.Trim();
            entity.MiddleName = input.MiddleName.Trim();
            entity.LastName = input.LastName.Trim();
            if (name.Length == 0) name = $"{entity.FirstName} {entity.LastName}".Trim();
            entity.City = input.City.Trim();
            entity.Province = input.Province.Trim();
            entity.BirthDate = input.Birth.Trim();
            entity.Nic = input.Nic.Trim();
            entity.Gender = input.Gender.Trim();
            entity.HomeTown = input.HomeTown.Trim();
            entity.Age = input.Age.Trim();
        }
        if (name.Length is 0 or > 120)
            throw new WarehouseValidationException(nameof(input.DisplayName), "Enter a full name of up to 120 characters.");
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
        return new UserProfileDto(
            user.UserName!, role, entity.FirstName, entity.MiddleName, entity.LastName,
            display, staff?.EmployeeCode ?? (placeholder ? "" : entity.EmployeeId), site?.Name ?? (placeholder ? "" : entity.Facility),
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

    private static string Limit(string value, int length) =>
        value.Length <= length ? value : value[..(char.IsHighSurrogate(value[length - 1]) ? length - 1 : length)];

    private void AddAudit(string type, string reference, string detail, string actor, string location)
    {
        db.WarehouseAuditLogs.Add(new WarehouseAuditLog
        {
            Id = Guid.NewGuid(),
            WarehouseCode = DefaultWarehouseCode,
            Type = type,
            Reference = Limit(reference, 64),
            Detail = Limit(detail, 500),
            Actor = actor,
            Location = location,
            CreatedAtUtc = DateTimeOffset.UtcNow,
        });
    }

    private void AddNotification(string role, string title, string detail, string tone, string symbol, string accent, string page)
    {
        db.WarehouseNotifications.Add(new WarehouseNotificationRecord
        {
            Id = Guid.NewGuid(),
            WarehouseCode = DefaultWarehouseCode,
            TargetRole = role,
            Title = title,
            Detail = Limit(detail, 500),
            TimeLabel = "Just now",
            Tone = tone,
            Symbol = symbol,
            CategoryAccent = accent,
            TargetPage = Limit(page, 32),
            CreatedAtUtc = DateTimeOffset.UtcNow,
        });
    }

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

        var excMatch = System.Text.RegularExpressions.Regex.Match(title, @"EXC-\d+", System.Text.RegularExpressions.RegexOptions.IgnoreCase);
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

    private static string ComputeInitials(string name)
    {
        var chars = name.Split(' ', StringSplitOptions.RemoveEmptyEntries)
            .Select(w => char.ToUpperInvariant(w[0]))
            .Take(2)
            .ToArray();
        return chars.Length > 0 ? new string(chars) : "WH";
    }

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

    private static string FormatSriLankaDateTime(DateTimeOffset utc)
    {
        var sl = utc.ToOffset(TimeSpan.FromHours(5.5));
        return sl.ToString("yyyy-MM-dd · hh:mm:ss tt", System.Globalization.CultureInfo.InvariantCulture);
    }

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
