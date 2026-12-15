using Aurevix.Api.Data;
using Aurevix.Api.Modules.Warehouse.Contracts;
using Aurevix.Api.Modules.Warehouse.Domain;
using Microsoft.EntityFrameworkCore;

namespace Aurevix.Api.Modules.Warehouse;

public sealed class WarehouseWorkflowService(
    ApplicationDbContext db,
    WarehouseWorkspaceService workspaceService,
    IHostEnvironment environment)
{
    private const string DefaultWarehouseCode = "WH_001";

    public async Task<WarehouseFullWorkspaceDto> GetFullWorkspaceAsync(
        string currentUsername, string currentRole, CancellationToken ct)
    {
        if (environment.IsDevelopment())
        {
            await workspaceService.EnsureBaselineSeededAsync(ct);
            await WarehouseWorkflowSeeder.EnsureSeededAsync(db, ct);
        }

        await SyncBranchEntriesAsync(ct);

        var overview = await workspaceService.GetOverviewAsync(ct);

        var requests = (await db.WarehouseBranchRequests
            .AsNoTracking()
            .Include(r => r.Items)
            .Where(r => r.WarehouseCode == DefaultWarehouseCode)
            .ToListAsync(ct))
            .OrderByDescending(r => r.CreatedAtUtc)
            .Select(r => new BranchRequestDto(
                r.RequestCode,
                r.BranchName,
                r.BranchCode,
                r.RequestedDateLabel,
                r.Items.Select(i => new BranchRequestItemDto(i.Sku, i.ProductName, i.Quantity)).ToList(),
                r.TotalUnits,
                r.Priority,
                r.Status,
                r.DestinationBay,
                r.Remarks))
            .ToList();

        var picking = (await db.WarehousePickingTasks
            .AsNoTracking()
            .Where(t => t.WarehouseCode == DefaultWarehouseCode)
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
            .Where(t => t.WarehouseCode == DefaultWarehouseCode)
            .ToListAsync(ct))
            .OrderByDescending(t => t.CreatedAtUtc)
            .Select(t => new RelocationTaskDto(
                t.TaskCode, t.Sku, t.ProductName, t.Title, t.SourceLocation, t.DestLocation,
                t.Quantity, t.BatchNumber, t.Status, t.PriorityTone, t.AssignedStaff))
            .ToList();

        var staffTasks = (await db.WarehouseStaffTasks
            .AsNoTracking()
            .Where(t => t.WarehouseCode == DefaultWarehouseCode)
            .ToListAsync(ct))
            .OrderBy(t => t.TaskCode)
            .Select(t => new StaffTaskDto(t.TaskCode, t.Title, t.Detail, t.Status, t.Tone, t.ReferenceCode))
            .ToList();

        var adjustments = (await db.WarehouseStockAdjustments
            .AsNoTracking()
            .Where(a => a.WarehouseCode == DefaultWarehouseCode)
            .ToListAsync(ct))
            .OrderByDescending(a => a.CreatedAtUtc)
            .Select(a => new StockAdjustmentDto(
                a.AdjustmentCode, a.Sku, a.ProductName, a.Location, a.RecordedQty, a.CountedQty,
                a.Variance, a.Reason, a.DateLabel, a.ReportedBy, a.Status))
            .ToList();

        var exceptions = (await db.WarehouseExceptionRecords
            .AsNoTracking()
            .Where(e => e.WarehouseCode == DefaultWarehouseCode)
            .ToListAsync(ct))
            .OrderByDescending(e => e.CreatedAtUtc)
            .Select(e => new ExceptionRecordDto(
                e.ExceptionCode, e.Sku, e.ProductName, e.Zone, e.ExceptionType, e.Severity,
                e.Source, e.BatchNumber, e.Supplier, e.ExpiryDate, e.Quantity,
                e.ReportedDateLabel, e.ReportedBy, e.ManagerStatus, e.StaffStatus,
                e.Notes, e.ActionRequired))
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
            .Where(f => f.WarehouseCode == DefaultWarehouseCode)
            .ToListAsync(ct))
            .OrderBy(f => f.FindingCode)
            .Select(f => new SopFindingDto(
                f.FindingCode, f.Title, f.Criterion, f.Department, f.Zone, f.Points,
                f.ManagerStatus, f.StaffStatus, f.AssignedStaff, f.ActionLabel,
                f.ContainmentAction, f.EvidenceNote, f.EvidenceSubmittedAt))
            .ToList();

        var staffMembers = await db.WarehouseStaffMembers
            .AsNoTracking()
            .Where(s => s.WarehouseCode == DefaultWarehouseCode)
            .OrderBy(s => s.SortOrder)
            .Select(s => new StaffMemberDto(
                s.EmployeeCode, s.Name, s.Username, s.RoleTitle, s.Zone, s.Shift,
                s.Status, s.Phone, s.Email, s.CompletedTasks))
            .ToListAsync(ct);

        var notifications = (await db.WarehouseNotifications
            .AsNoTracking()
            .Where(n => n.WarehouseCode == DefaultWarehouseCode && !n.IsDismissed)
            .ToListAsync(ct))
            .OrderByDescending(n => n.CreatedAtUtc)
            .Select(n => new NotificationDto(
                n.Id.ToString(), n.Title, n.Detail, n.TimeLabel, n.Tone, n.Symbol, n.CategoryAccent, n.IsRead, n.TargetPage))
            .ToList();

        var convosRaw = (await db.WarehouseChatConversations
            .AsNoTracking()
            .Include(c => c.Messages)
            .Where(c => c.WarehouseCode == DefaultWarehouseCode &&
                        (c.ParticipantAUsername == currentUsername ||
                         c.ParticipantBUsername == currentUsername ||
                         c.Slug.StartsWith("sahiru-")))
            .ToListAsync(ct))
            .OrderByDescending(c => c.UpdatedAtUtc)
            .ToList();

        var conversations = convosRaw.Select(c =>
        {
            var isParticipantB = string.Equals(c.ParticipantBUsername, currentUsername, StringComparison.OrdinalIgnoreCase);
            var peerUsername = isParticipantB ? c.ParticipantAUsername : c.ParticipantBUsername;
            var peerName = isParticipantB ? FormatDisplayName(c.ParticipantAUsername) : c.ParticipantBName;
            var peerRole = isParticipantB ? "Warehouse Manager" : c.ParticipantBRole;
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
                c.Slug, peerName, "@" + peerUsername, peerRole, initials, c.LastSnippet, true, msgs);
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

        var receivedByOrderAndSku = rawReceipts
            .Where(g => g.PurchaseOrderId.HasValue)
            .SelectMany(g => g.Lines.Select(l => new { OrderId = g.PurchaseOrderId!.Value, l.Sku, l.ReceivedQty }))
            .GroupBy(x => (x.OrderId, x.Sku.ToUpperInvariant()))
            .ToDictionary(grp => grp.Key, grp => grp.Sum(x => x.ReceivedQty));

        var inboundPurchaseOrders = (await db.PurchaseOrders
            .Where(p => !db.SupplierOrders.Any(s => s.PurchaseOrderId == p.Id)
                || issuedHere.Any(s => s.PurchaseOrderId == p.Id && s.Response == "Accepted"))
            .AsNoTracking()
            .Include(p => p.Lines)
            .ToListAsync(ct))
            .OrderByDescending(p => p.UpdatedAtUtc)
            .Select(p => new InboundPurchaseOrderDto(
                p.Id,
                p.Reference,
                p.Status,
                p.SupplierNameSnapshot,
                p.WarehouseNameSnapshot,
                p.ExpectedDeliveryDate?.ToString("yyyy-MM-dd"),
                p.Notes,
                p.Lines.Select(l => new InboundPurchaseOrderLineDto(
                    l.ProductCodeSnapshot,
                    l.ProductNameSnapshot,
                    l.UnitSnapshot,
                    l.Quantity,
                    receivedByOrderAndSku.GetValueOrDefault((p.Id, l.ProductCodeSnapshot.ToUpperInvariant()), 0)
                )).ToList()))
            .ToList();

        var kpiRevisionRequests = (await db.WarehouseKpiRevisionRequests
            .AsNoTracking()
            .Where(k => k.WarehouseCode == DefaultWarehouseCode)
            .ToListAsync(ct))
            .OrderByDescending(k => k.CreatedAtUtc)
            .Select(k => new KpiRevisionRequestDto(
                k.Id, k.KpiCode, k.KpiName, k.CurrentTarget, k.RequestedTarget,
                k.Reason, k.RequestedBy, k.Status, k.CreatedAtUtc.ToLocalTime().ToString("dd MMM, HH:mm")))
            .ToList();

        var supplyAdjustments = (await db.WarehouseSupplyAdjustmentRequests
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

        return new WarehouseFullWorkspaceDto(
            overview, requests, picking, relocations, staffTasks, adjustments,
            exceptions, instructions, scorecards, findings, staffMembers,
            notifications, conversations, profile,
            replenishments, goodsReceipts, inboundPurchaseOrders, kpiRevisionRequests,
            supplyAdjustments, sopChecklist);
    }

    public async Task ApproveBranchRequestAsync(string requestCode, string actor, CancellationToken ct)
    {
        var req = await db.WarehouseBranchRequests
            .Include(r => r.Items)
            .SingleOrDefaultAsync(r => r.WarehouseCode == DefaultWarehouseCode && r.RequestCode == requestCode, ct)
            ?? throw new WarehouseNotFoundException($"Branch request '{requestCode}' was not found.");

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
            var stock = stockItems.FirstOrDefault(s => string.Equals(s.Sku, line.Sku, StringComparison.OrdinalIgnoreCase));
            if (stock is not null)
            {
                stock.StockQty = Math.Max(0, stock.StockQty - line.Quantity);
                stock.UpdatedAtUtc = DateTimeOffset.UtcNow;
                stock.Version++;
                if (stock.ShelfLocation is not null)
                {
                    stock.ShelfLocation.Status = stock.StockQty > 0 ? "Occupied" : "Available";
                    stock.ShelfLocation.Version++;
                }
            }

            if (existingPicking.Count == 0)
            {
                var taskCode = $"PKL-{requestCode.Replace("BREQ-", "")}-{idx:00}";
                db.WarehousePickingTasks.Add(new WarehousePickingTask
                {
                    Id = Guid.NewGuid(),
                    WarehouseCode = DefaultWarehouseCode,
                    TaskCode = taskCode,
                    RequestCode = requestCode,
                    BranchName = req.BranchName,
                    BranchCode = req.BranchCode,
                    Department = stock?.Zone.Name ?? "Zone C · Grocery & Dry Foods",
                    AssignedStaff = stock?.Zone.AssignedStaff.Split(',')[0].Trim() ?? "Kapila Gamage",
                    ProductName = line.ProductName,
                    Sku = line.Sku,
                    Barcode = stock?.Barcode ?? "890103000001",
                    BatchNumber = stock?.BatchNumber ?? $"BATCH-{DateTime.UtcNow:yyyyMM}-{idx}",
                    ExpiryDate = stock?.ExpiryDate?.ToString("yyyy-MM-dd") ?? "2027-04-15",
                    StorageLocation = stock?.Zone.Name ?? "Zone C · Rack 05",
                    RackShelf = stock is not null ? $"{stock.Rack} · {stock.Bin}" : "Rack C01 · Shelf 1",
                    ApprovedQty = line.Quantity,
                    PickedQty = 0,
                    RemainingQty = line.Quantity,
                    Status = "Pending",
                    Progress = 0,
                    FefoCompliant = true,
                    UpdatedAtUtc = DateTimeOffset.UtcNow,
                });
            }
        }

        await SyncLinkedBranchEntriesAsync(req, "Approved", creditBranchStock: false, ct);
        AddAudit("Dispatch", requestCode, $"Approved dispatch of {req.TotalUnits} units to {req.BranchName}.", actor, req.DestinationBay);
        AddNotification("All", $"Branch Request {requestCode} Approved", $"{req.TotalUnits} units queued for picking to {req.BranchName}.", "blue", "◈", "#2563eb", "requests");
        await db.SaveChangesAsync(ct);
    }

    public async Task RejectBranchRequestAsync(string requestCode, string reason, string actor, CancellationToken ct)
    {
        var req = await db.WarehouseBranchRequests
            .SingleOrDefaultAsync(r => r.WarehouseCode == DefaultWarehouseCode && r.RequestCode == requestCode, ct)
            ?? throw new WarehouseNotFoundException($"Branch request '{requestCode}' was not found.");

        req.Status = "Rejected";
        req.Remarks = reason.Trim();
        req.Version++;
        await SyncLinkedBranchEntriesAsync(req, "Rejected", creditBranchStock: false, ct);
        AddAudit("Dispatch", requestCode, $"Rejected request {requestCode}: {req.Remarks}", actor, req.DestinationBay);
        await db.SaveChangesAsync(ct);
    }

    public async Task CreatePickingListAsync(string requestCode, string? assignedStaff, string actor, CancellationToken ct)
    {
        var req = await db.WarehouseBranchRequests
            .Include(r => r.Items)
            .SingleOrDefaultAsync(r => r.WarehouseCode == DefaultWarehouseCode && r.RequestCode == requestCode, ct)
            ?? throw new WarehouseNotFoundException($"Branch request '{requestCode}' was not found.");

        if (await db.WarehousePickingTasks.AnyAsync(p => p.WarehouseCode == DefaultWarehouseCode && p.RequestCode == requestCode, ct))
            return;

        var stockItems = await db.WarehouseStockItems.Include(s => s.Zone).Where(s => s.WarehouseCode == DefaultWarehouseCode).ToListAsync(ct);
        int idx = 0;
        foreach (var line in req.Items)
        {
            idx++;
            var stock = stockItems.FirstOrDefault(s => string.Equals(s.Sku, line.Sku, StringComparison.OrdinalIgnoreCase));
            db.WarehousePickingTasks.Add(new WarehousePickingTask
            {
                Id = Guid.NewGuid(),
                WarehouseCode = DefaultWarehouseCode,
                TaskCode = $"PKL-{requestCode.Replace("BREQ-", "")}-{idx:00}",
                RequestCode = requestCode,
                BranchName = req.BranchName,
                BranchCode = req.BranchCode,
                Department = stock?.Zone.Name ?? "Zone C · Grocery & Dry Foods",
                AssignedStaff = string.IsNullOrWhiteSpace(assignedStaff) ? "Kapila Gamage" : assignedStaff.Trim(),
                ProductName = line.ProductName,
                Sku = line.Sku,
                Barcode = stock?.Barcode ?? "890103000001",
                BatchNumber = stock?.BatchNumber ?? $"BATCH-{DateTime.UtcNow:yyyyMM}-{idx}",
                ExpiryDate = stock?.ExpiryDate?.ToString("yyyy-MM-dd") ?? "2027-04-15",
                StorageLocation = stock?.Zone.Name ?? "Zone C · Rack 05",
                RackShelf = stock is not null ? $"{stock.Rack} · {stock.Bin}" : "Rack C01 · Shelf 1",
                ApprovedQty = line.Quantity,
                PickedQty = 0,
                RemainingQty = line.Quantity,
                Status = "Pending",
                Progress = 0,
                FefoCompliant = true,
                UpdatedAtUtc = DateTimeOffset.UtcNow,
            });
        }
        AddAudit("Dispatch", requestCode, $"Created picking list for {requestCode}.", actor, req.DestinationBay);
        await db.SaveChangesAsync(ct);
    }

    public async Task UpdatePickingTaskAsync(
        string taskCode, string action, string? staffName, int? pickedQty, string? note, string actor, CancellationToken ct)
    {
        var task = await db.WarehousePickingTasks
            .SingleOrDefaultAsync(t => t.WarehouseCode == DefaultWarehouseCode && t.TaskCode == taskCode, ct)
            ?? throw new WarehouseNotFoundException($"Picking task '{taskCode}' was not found.");

        switch (action)
        {
            case "assign":
                task.AssignedStaff = (staffName ?? task.AssignedStaff).Trim();
                break;
            case "start":
                task.Status = "In Progress";
                break;
            case "confirm_qty":
                var q = Math.Clamp(pickedQty ?? 0, 0, task.ApprovedQty);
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
                task.PackingSlipId ??= $"PSL-{DateTimeOffset.UtcNow.ToUnixTimeMilliseconds() % 10000:0000}";
                break;
            case "ready_dispatch":
                task.Status = "Ready for Dispatch";
                break;
            case "complete":
                task.Status = "Completed";
                var req = await db.WarehouseBranchRequests.SingleOrDefaultAsync(
                    r => r.WarehouseCode == DefaultWarehouseCode && r.RequestCode == task.RequestCode, ct);
                if (req is not null && req.Status == "Approved")
                {
                    req.Status = "Dispatched";
                    req.Version++;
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

    public async Task ConfirmRelocationAsync(string taskCode, string actor, CancellationToken ct)
    {
        var task = await db.WarehouseRelocationTasks
            .SingleOrDefaultAsync(t => t.WarehouseCode == DefaultWarehouseCode && t.TaskCode == taskCode, ct)
            ?? throw new WarehouseNotFoundException($"Relocation task '{taskCode}' was not found.");

        task.Status = "Completed";
        task.Version++;

        var stock = await db.WarehouseStockItems
            .Include(s => s.Zone)
            .SingleOrDefaultAsync(s => s.WarehouseCode == DefaultWarehouseCode && s.Sku == task.Sku, ct);
        if (stock is not null)
        {
            var parts = task.DestLocation.Split('/', StringSplitOptions.TrimEntries);
            if (parts.Length >= 2)
                stock.Bin = parts[^1];
            stock.StaffStorageStatus = "Stored";
            stock.UpdatedAtUtc = DateTimeOffset.UtcNow;
            stock.Version++;
        }

        AddAudit("Relocation", taskCode, $"Confirmed physical move of {task.Quantity}x {task.Sku} to {task.DestLocation}.", actor, task.DestLocation);
        await db.SaveChangesAsync(ct);
    }

    public async Task ToggleStaffTaskAsync(string taskCode, string actor, CancellationToken ct)
    {
        var task = await db.WarehouseStaffTasks
            .SingleOrDefaultAsync(t => t.WarehouseCode == DefaultWarehouseCode && t.TaskCode == taskCode, ct)
            ?? throw new WarehouseNotFoundException($"Staff task '{taskCode}' was not found.");

        task.Status = task.Status == "Completed" ? "In Progress" : "Completed";
        task.Tone = task.Status == "Completed" ? "green" : "blue";
        task.UpdatedAtUtc = DateTimeOffset.UtcNow;
        task.Version++;
        AddAudit("Receipt", taskCode, $"Staff task '{task.Title}' marked as {task.Status}.", actor, "Central Warehouse");
        await db.SaveChangesAsync(ct);
    }

    public async Task<StockAdjustmentDto> CreateAdjustmentAsync(CreateStockAdjustmentInput input, string actor, CancellationToken ct)
    {
        var code = $"ADJ-WH-{DateTimeOffset.UtcNow.ToUnixTimeMilliseconds() % 10000:0000}";
        var entity = new WarehouseStockAdjustment
        {
            Id = Guid.NewGuid(),
            WarehouseCode = DefaultWarehouseCode,
            AdjustmentCode = code,
            Sku = input.Sku.Trim(),
            ProductName = input.Product.Trim(),
            Location = input.Location.Trim(),
            RecordedQty = input.RecordedQty,
            CountedQty = input.CountedQty,
            Variance = input.CountedQty - input.RecordedQty,
            Reason = input.Reason.Trim(),
            DateLabel = "Today · " + DateTimeOffset.UtcNow.ToLocalTime().ToString("HH:mm"),
            ReportedBy = string.IsNullOrWhiteSpace(input.ReportedBy) ? actor : input.ReportedBy.Trim(),
            Status = "Pending Review",
            CreatedAtUtc = DateTimeOffset.UtcNow,
        };
        db.WarehouseStockAdjustments.Add(entity);
        AddAudit("Adjustment", code, $"Logged stock adjustment for {entity.ProductName} ({entity.Variance:+#;-#;0} units).", actor, entity.Location);
        await db.SaveChangesAsync(ct);
        return new StockAdjustmentDto(entity.AdjustmentCode, entity.Sku, entity.ProductName, entity.Location, entity.RecordedQty, entity.CountedQty, entity.Variance, entity.Reason, entity.DateLabel, entity.ReportedBy, entity.Status);
    }

    public async Task ApproveAdjustmentAsync(string adjustmentCode, string actor, CancellationToken ct)
    {
        var adj = await db.WarehouseStockAdjustments
            .SingleOrDefaultAsync(a => a.WarehouseCode == DefaultWarehouseCode && a.AdjustmentCode == adjustmentCode, ct)
            ?? throw new WarehouseNotFoundException($"Stock adjustment '{adjustmentCode}' was not found.");

        adj.Status = "Approved";
        adj.Version++;

        var stock = await db.WarehouseStockItems
            .Include(s => s.ShelfLocation)
            .SingleOrDefaultAsync(s => s.WarehouseCode == DefaultWarehouseCode && s.Sku == adj.Sku, ct);
        if (stock is not null)
        {
            stock.StockQty = Math.Max(0, adj.CountedQty);
            stock.UpdatedAtUtc = DateTimeOffset.UtcNow;
            stock.Version++;
            if (stock.ShelfLocation is not null)
            {
                stock.ShelfLocation.Status = stock.StockQty > 0 ? "Occupied" : "Available";
                stock.ShelfLocation.Version++;
            }
        }

        AddAudit("Adjustment", adjustmentCode, $"Approved adjustment {adjustmentCode}; {adj.Sku} stock updated to {adj.CountedQty} units.", actor, adj.Location);
        await db.SaveChangesAsync(ct);
    }

    public async Task RejectAdjustmentAsync(string adjustmentCode, string actor, CancellationToken ct)
    {
        var adj = await db.WarehouseStockAdjustments
            .SingleOrDefaultAsync(a => a.WarehouseCode == DefaultWarehouseCode && a.AdjustmentCode == adjustmentCode, ct)
            ?? throw new WarehouseNotFoundException($"Stock adjustment '{adjustmentCode}' was not found.");

        adj.Status = "Rejected";
        adj.Version++;
        AddAudit("Adjustment", adjustmentCode, $"Rejected adjustment {adjustmentCode}.", actor, adj.Location);
        await db.SaveChangesAsync(ct);
    }

    public async Task<ExceptionRecordDto> CreateExceptionAsync(CreateWarehouseExceptionInput input, string actor, CancellationToken ct)
    {
        var code = $"EXC-{DateTimeOffset.UtcNow.ToUnixTimeMilliseconds() % 10000:0000}";
        var entity = new WarehouseExceptionRecord
        {
            Id = Guid.NewGuid(),
            WarehouseCode = DefaultWarehouseCode,
            ExceptionCode = code,
            Sku = input.Sku.Trim(),
            ProductName = input.Product.Trim(),
            Zone = string.IsNullOrWhiteSpace(input.Location) ? "Central Warehouse" : input.Location.Trim(),
            ExceptionType = input.Type.Trim(),
            Severity = string.IsNullOrWhiteSpace(input.Severity) ? "High" : input.Severity.Trim(),
            Source = string.IsNullOrWhiteSpace(input.Source) ? "Stored stock" : input.Source.Trim(),
            BatchNumber = input.Batch.Trim(),
            Supplier = input.Supplier?.Trim(),
            ExpiryDate = input.ExpiryDate?.Trim(),
            Quantity = input.Qty,
            ReportedDateLabel = "Today · " + DateTimeOffset.UtcNow.ToLocalTime().ToString("HH:mm"),
            ReportedBy = actor,
            ManagerStatus = "Open",
            StaffStatus = "Pending Review",
            Notes = input.Note.Trim(),
            ActionRequired = "Pending Warehouse Manager review and containment instruction.",
            CreatedAtUtc = DateTimeOffset.UtcNow,
        };
        db.WarehouseExceptionRecords.Add(entity);
        AddAudit("Exception", code, $"{entity.ExceptionType} reported on {entity.ProductName} ({entity.Quantity} units).", actor, entity.Zone);
        AddNotification("All", $"New Exception {code}", $"{actor} reported {entity.ExceptionType} on {entity.Sku}.", "amber", "⚠", "#d97706", "exceptions");
        await db.SaveChangesAsync(ct);

        return new ExceptionRecordDto(entity.ExceptionCode, entity.Sku, entity.ProductName, entity.Zone, entity.ExceptionType, entity.Severity, entity.Source, entity.BatchNumber, entity.Supplier, entity.ExpiryDate, entity.Quantity, entity.ReportedDateLabel, entity.ReportedBy, entity.ManagerStatus, entity.StaffStatus, entity.Notes, entity.ActionRequired);
    }

    public async Task AddExceptionNoteAsync(string code, string text, string actor, CancellationToken ct)
    {
        var exc = await db.WarehouseExceptionRecords
            .SingleOrDefaultAsync(e => e.WarehouseCode == DefaultWarehouseCode && e.ExceptionCode == code, ct)
            ?? throw new WarehouseNotFoundException($"Exception '{code}' was not found.");

        exc.Notes = $"{exc.Notes} | {text.Trim()}";
        exc.ManagerStatus = exc.ManagerStatus == "Resolved" ? "Resolved" : "Investigating";
        exc.StaffStatus = exc.StaffStatus == "Resolved" ? "Resolved" : "Task Issued";
        exc.Version++;
        AddAudit("Exception", code, $"Added investigation note on {code}.", actor, exc.Zone);
        await db.SaveChangesAsync(ct);
    }

    public async Task ResolveExceptionAsync(string code, string resolutionNotes, string actor, CancellationToken ct)
    {
        var exc = await db.WarehouseExceptionRecords
            .SingleOrDefaultAsync(e => e.WarehouseCode == DefaultWarehouseCode && e.ExceptionCode == code, ct)
            ?? throw new WarehouseNotFoundException($"Exception '{code}' was not found.");

        exc.ManagerStatus = "Resolved";
        exc.StaffStatus = "Resolved";
        exc.Notes = $"{exc.Notes} · Resolved: {resolutionNotes.Trim()}";
        exc.Version++;
        AddAudit("Exception", code, $"Resolved exception {code}: {resolutionNotes.Trim()}", actor, exc.Zone);
        AddNotification("All", $"Exception {code} Resolved", $"{actor} resolved {exc.Sku} exception.", "green", "✓", "#16a34a", "exceptions");
        await db.SaveChangesAsync(ct);
    }

    public async Task AcknowledgeInstructionAsync(string code, string actor, CancellationToken ct)
    {
        var inst = await db.WarehouseManagerInstructions
            .SingleOrDefaultAsync(i => i.WarehouseCode == DefaultWarehouseCode && i.InstructionCode == code, ct)
            ?? throw new WarehouseNotFoundException($"Instruction '{code}' was not found.");
        inst.Acknowledged = true;
        AddAudit("Exception", code, $"Staff acknowledged manager instruction: {inst.Title}", actor, "Central Warehouse");
        await db.SaveChangesAsync(ct);
    }

    public async Task SubmitSopEvidenceAsync(string findingCode, string evidenceNote, string actor, CancellationToken ct)
    {
        var finding = await db.WarehouseSopFindings
            .SingleOrDefaultAsync(f => f.WarehouseCode == DefaultWarehouseCode && f.FindingCode == findingCode, ct)
            ?? throw new WarehouseNotFoundException($"SOP finding '{findingCode}' was not found.");

        finding.EvidenceNote = evidenceNote.Trim();
        finding.EvidenceSubmittedAt = DateTimeOffset.UtcNow.ToLocalTime().ToString("dd MMM, HH:mm");
        finding.StaffStatus = "Awaiting admin review";
        finding.ManagerStatus = "Restoration Requested";
        finding.ActionLabel = "View submission  →";
        finding.UpdatedAtUtc = DateTimeOffset.UtcNow;
        finding.Version++;

        AddAudit("Receipt", findingCode, $"Submitted SOP corrective evidence for {finding.Criterion}.", actor, finding.Zone);
        AddNotification("All", $"SOP Evidence Submitted ({findingCode})", $"{actor} submitted corrective action for Manager sign-off.", "blue", "◈", "#2563eb", "sop");
        await db.SaveChangesAsync(ct);
    }

    public async Task SignOffSopRestorationAsync(string findingCode, string actor, CancellationToken ct)
    {
        var finding = await db.WarehouseSopFindings
            .SingleOrDefaultAsync(f => f.WarehouseCode == DefaultWarehouseCode && f.FindingCode == findingCode, ct)
            ?? throw new WarehouseNotFoundException($"SOP finding '{findingCode}' was not found.");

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

        AddAudit("Receipt", findingCode, $"Manager signed off SOP restoration for {finding.Criterion}.", actor, finding.Zone);
        AddNotification("All", $"SOP Verified ({findingCode})", $"{actor} verified SOP compliance restoration.", "green", "✓", "#16a34a", "sop");
        await db.SaveChangesAsync(ct);
    }

    public async Task AcknowledgeSopFindingAsync(string findingCode, string actor, CancellationToken ct)
    {
        var finding = await db.WarehouseSopFindings
            .SingleOrDefaultAsync(f => f.WarehouseCode == DefaultWarehouseCode && f.FindingCode == findingCode, ct)
            ?? throw new WarehouseNotFoundException($"SOP finding '{findingCode}' was not found.");

        if (finding.StaffStatus is "Critical" or "Warning")
        {
            finding.StaffStatus = "Assigned";
            finding.UpdatedAtUtc = DateTimeOffset.UtcNow;
            finding.Version++;
        }

        AddAudit("Exception", findingCode, $"Acknowledged SOP corrective finding {finding.Criterion}.", actor, finding.Zone);
        await db.SaveChangesAsync(ct);
    }

    public async Task RequestSopFollowUpAsync(string actor, CancellationToken ct)
    {
        AddAudit("Receipt", "SOP-WH-019", "Warehouse Manager requested Central Operations Admin SOP restoration follow-up review.", actor, "Central Warehouse");
        AddNotification("All", "SOP Restoration Follow-Up Requested", $"{actor} submitted SOP-WH-019 follow-up review request to Operations Admin.", "blue", "◈", "#2563eb", "sop");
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

        AddAudit("Exception", item.Code, $"{actor} marked shift checklist '{item.Title}' as {(item.IsChecked ? "completed" : "unchecked")}.", actor, "Central Warehouse");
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

        var count = await db.WarehouseSupplyAdjustmentRequests.CountAsync(s => s.WarehouseCode == DefaultWarehouseCode, ct);
        var code = $"SUP-2026-{15 + count:D3}";
        var entity = new WarehouseSupplyAdjustmentRequest
        {
            Id = Guid.NewGuid(),
            WarehouseCode = DefaultWarehouseCode,
            RequestCode = code,
            ProductSummary = input.Product.Trim(),
            CurrentQtyLabel = string.IsNullOrWhiteSpace(input.CurrentQty) ? "200 units" : input.CurrentQty.Trim(),
            RequestedQtyLabel = input.RequestedQty.Trim(),
            DeliveryFrequency = string.IsNullOrWhiteSpace(input.DeliveryFrequency) ? "Weekly" : input.DeliveryFrequency.Trim(),
            EffectiveDate = string.IsNullOrWhiteSpace(input.EffectiveDate) ? DateTimeOffset.UtcNow.ToLocalTime().ToString("dd MMM yyyy") : input.EffectiveDate.Trim(),
            Reason = input.Reason.Trim(),
            RequestedBy = actor,
            Status = "Pending Review",
            CreatedAtUtc = DateTimeOffset.UtcNow,
        };
        db.WarehouseSupplyAdjustmentRequests.Add(entity);
        AddAudit("Adjustment", code, $"Submitted recurring supply adjustment {code} for {entity.ProductSummary} ({entity.RequestedQtyLabel}).", actor, "Central Warehouse");
        AddNotification("All", $"Supply Adjustment {code}", $"Requested {entity.RequestedQtyLabel} ({entity.DeliveryFrequency}) for {entity.ProductSummary}.", "blue", "◈", "#2563eb", "adjustments");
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

        var count = await db.WarehouseReplenishmentRequests.CountAsync(r => r.WarehouseCode == DefaultWarehouseCode, ct);
        var code = $"RPL-{2043 + count}";
        var entity = new WarehouseReplenishmentRequest
        {
            Id = Guid.NewGuid(),
            WarehouseCode = DefaultWarehouseCode,
            ReplenishmentCode = code,
            ItemsSummary = input.Items.Trim(),
            QuantitiesSummary = string.IsNullOrWhiteSpace(input.Quantities) ? "Scheduled batch" : input.Quantities.Trim(),
            DateLabel = DateTimeOffset.UtcNow.ToLocalTime().ToString("dd MMM yyyy"),
            PurchasingOfficer = string.IsNullOrWhiteSpace(input.PurchasingOfficer) ? "Sakith Wijesinghe" : input.PurchasingOfficer.Trim(),
            Status = "Pending",
            Notes = input.Notes?.Trim() ?? string.Empty,
            CreatedAtUtc = DateTimeOffset.UtcNow,
        };
        db.WarehouseReplenishmentRequests.Add(entity);
        AddAudit("Receipt", code, $"Sent replenishment request {code} to {entity.PurchasingOfficer}: {entity.ItemsSummary}.", actor, "Central Warehouse");
        AddNotification("All", $"Replenishment Sent ({code})", $"Requested {entity.ItemsSummary} from Purchasing.", "blue", "◈", "#2563eb", "requests");
        await db.SaveChangesAsync(ct);

        return new ReplenishmentRequestDto(
            entity.ReplenishmentCode, entity.ItemsSummary, entity.QuantitiesSummary, entity.DateLabel,
            entity.PurchasingOfficer, entity.Status, entity.Notes);
    }

    public async Task<GoodsReceiptDto> ReceiveInboundGoodsAsync(
        ReceiveInboundGoodsInput input, string actor, CancellationToken ct, string? supplierSite = null)
    {
        var receivingCode = supplierSite ?? DefaultWarehouseCode;
        if (input.Lines.Count == 0)
            throw new WarehouseValidationException(nameof(input.Lines), "Include at least one received item line.");

        var linkedRef = input.LinkedReference.Trim();
        var po = await db.PurchaseOrders
            .Include(p => p.Lines)
            .FirstOrDefaultAsync(p => p.Reference == linkedRef, ct);
        var rpl = await db.WarehouseReplenishmentRequests
            .FirstOrDefaultAsync(r => r.WarehouseCode == receivingCode && r.ReplenishmentCode == linkedRef, ct);

        var stockItems = await db.WarehouseStockItems
            .Include(s => s.ShelfLocation)
            .Where(s => s.WarehouseCode == receivingCode)
            .ToListAsync(ct);

        var totalReceived = 0;
        var totalOrdered = 0;
        var summaryNames = new List<string>();
        var receiptLines = new List<WarehouseGoodsReceiptLine>();

        foreach (var line in input.Lines)
        {
            totalReceived += line.ReceivedQty;
            totalOrdered += Math.Max(line.OrderedQty, line.ReceivedQty);
            summaryNames.Add(line.ProductName.Trim());

            var stock = stockItems.FirstOrDefault(s => string.Equals(s.Sku, line.Sku.Trim(), StringComparison.OrdinalIgnoreCase));
            if (stock is not null)
            {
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
        var status = partial ? "Partially Received" : "Received";
        var count = await db.WarehouseGoodsReceipts.CountAsync(g => g.WarehouseCode == receivingCode, ct);
        var receiptCode = $"RCV-{2043 + count}";
        var dateLabel = DateTimeOffset.UtcNow.ToLocalTime().ToString("dd MMM yyyy");

        var receipt = new WarehouseGoodsReceipt
        {
            Id = Guid.NewGuid(),
            WarehouseCode = receivingCode,
            ReceiptCode = receiptCode,
            PurchaseOrderId = po?.Id,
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

        if (po is not null && po.Status != Purchasing.Orders.PurchaseOrder.DraftStatus)
        {
            po.Status = status;
            po.UpdatedAtUtc = DateTimeOffset.UtcNow;
        }
        if (rpl is not null)
        {
            rpl.Status = status == "Received" ? "Received" : "In Progress";
        }

        AddAudit("Receipt", receiptCode, $"Received {totalReceived} units ({linkedRef}) from {receipt.SupplierName}.", actor, "Zone J · Receiving Dock");
        AddNotification("All", $"Goods Received ({receiptCode})", $"Checked in {totalReceived} units against {linkedRef}.", "green", "✓", "#16a34a", "requests");
        await db.SaveChangesAsync(ct);

        return new GoodsReceiptDto(
            receipt.ReceiptCode, receipt.LinkedReference, receipt.SupplierName, receipt.ItemsSummary,
            receipt.QuantitiesSummary, receipt.ReceivedDateLabel, receipt.ReceivedBy, receipt.Status);
    }

    public async Task<KpiRevisionRequestDto> CreateKpiRevisionRequestAsync(
        CreateKpiRevisionRequestInput input, string actor, CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(input.Reason))
            throw new WarehouseValidationException(nameof(input.Reason), "Provide a justification for the target revision.");

        var entity = new WarehouseKpiRevisionRequest
        {
            Id = Guid.NewGuid(),
            WarehouseCode = DefaultWarehouseCode,
            KpiCode = input.KpiCode.Trim(),
            KpiName = input.KpiName.Trim(),
            CurrentTarget = input.CurrentTarget,
            RequestedTarget = input.RequestedTarget,
            Reason = input.Reason.Trim(),
            RequestedBy = actor,
            Status = "Pending Audit",
            CreatedAtUtc = DateTimeOffset.UtcNow,
        };
        db.WarehouseKpiRevisionRequests.Add(entity);
        AddAudit("Adjustment", input.KpiCode.Trim(), $"Requested KPI target revision for {entity.KpiName} ({entity.CurrentTarget} -> {entity.RequestedTarget}): {entity.Reason}", actor, "Central Warehouse");
        AddNotification("All", $"KPI Target Revision Requested ({entity.KpiName})", $"{actor} requested audit review for {entity.KpiName}.", "amber", "◈", "#d97706", "kpi");
        await db.SaveChangesAsync(ct);

        return new KpiRevisionRequestDto(
            entity.Id, entity.KpiCode, entity.KpiName, entity.CurrentTarget, entity.RequestedTarget,
            entity.Reason, entity.RequestedBy, entity.Status, entity.CreatedAtUtc.ToLocalTime().ToString("dd MMM, HH:mm"));
    }

    public async Task<WarehouseReportsDto> GetReportsAsync(
        string? period, string? reportType, string? category, CancellationToken ct)
    {
        if (environment.IsDevelopment())
        {
            await workspaceService.EnsureBaselineSeededAsync(ct);
            await WarehouseWorkflowSeeder.EnsureSeededAsync(db, ct);
        }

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
        var exceptionExposureLkr = Math.Round(openExceptions.Sum(e =>
        {
            var matched = allItems.FirstOrDefault(i => string.Equals(i.Sku, e.Sku, StringComparison.OrdinalIgnoreCase));
            return e.Quantity * (matched?.UnitPriceLkr ?? 450m);
        }), 2);

        var requests = await db.WarehouseBranchRequests
            .AsNoTracking()
            .Where(r => r.WarehouseCode == DefaultWarehouseCode)
            .ToListAsync(ct);
        var eligibleReqs = requests.Count(r => r.Status != "Rejected");
        var fulfilledReqs = requests.Count(r => r.Status is "Approved" or "Dispatched");
        var branchFulfillmentPct = eligibleReqs > 0 ? Math.Round(fulfilledReqs * 100m / eligibleReqs, 1) : 100m;

        var receipts = (await db.WarehouseGoodsReceipts
            .AsNoTracking()
            .Where(g => g.WarehouseCode == DefaultWarehouseCode)
            .ToListAsync(ct));
        var totalReceived = receipts.Sum(r => r.TotalReceivedQty);
        var totalDispatched = requests.Where(r => r.Status is "Dispatched" or "Approved").Sum(r => r.TotalUnits);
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

        var days = normalizedPeriod.Contains("10", StringComparison.OrdinalIgnoreCase) ? 10 : 7;
        var movementSeries = new List<WarehouseReportDayDto>(days);
        for (int offset = days - 1; offset >= 0; offset--)
        {
            var day = DateTimeOffset.UtcNow.Date.AddDays(-offset);
            var recForDay = receipts
                .Where(r => r.ReceivedAtUtc.UtcDateTime.Date == day)
                .Sum(r => r.TotalReceivedQty);
            var dispForDay = requests
                .Where(r => r.CreatedAtUtc.UtcDateTime.Date == day && r.Status is "Approved" or "Dispatched")
                .Sum(r => r.TotalUnits);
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
            snapshots);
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

        foreach (var group in groups)
        {
            var first = group.First();
            if (!locations.TryGetValue(first.LocationId, out var branchLoc)) continue;
            var shortCode = group.Key.ToString("N")[..6].ToUpperInvariant();
            var items = new List<WarehouseBranchRequestItem>();
            foreach (var line in group)
            {
                if (!line.ProductSkuId.HasValue || !skus.TryGetValue(line.ProductSkuId.Value, out var sku)) continue;
                var productName = products.TryGetValue(sku.ProductId, out var prod) ? prod.Name : sku.Sku;
                items.Add(new WarehouseBranchRequestItem
                {
                    Id = Guid.NewGuid(),
                    Sku = sku.Sku,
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
                RequestCode = $"BREQ-{shortCode}",
                BranchName = branchLoc.Name,
                BranchCode = branchLoc.Code,
                RequestedDateLabel = first.CreatedUtc.ToLocalTime().ToString("dd MMM · HH:mm"),
                TotalUnits = items.Sum(i => i.Quantity),
                Priority = string.IsNullOrWhiteSpace(first.Priority) ? "Standard" : first.Priority!,
                Status = status,
                DestinationBay = "Dispatch Bay 01",
                Remarks = string.IsNullOrWhiteSpace(first.Note) ? "Live request submitted by branch manager." : first.Note,
                BranchEntryGroupId = group.Key,
                BranchLocationId = branchLoc.Id,
                CreatedAtUtc = new DateTimeOffset(DateTime.SpecifyKind(first.CreatedUtc, DateTimeKind.Utc)),
                Items = items,
            });
            AddNotification("All", $"Branch Request BREQ-{shortCode}", $"{branchLoc.Name} requested {items.Sum(i => i.Quantity)} units.", "blue", "◈", "#2563eb", "requests");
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

    public async Task MarkAllNotificationsReadAsync(CancellationToken ct)
    {
        foreach (var n in await db.WarehouseNotifications.Where(n => n.WarehouseCode == DefaultWarehouseCode && !n.IsRead).ToListAsync(ct))
            n.IsRead = true;
        await db.SaveChangesAsync(ct);
    }

    public async Task DismissNotificationAsync(Guid id, CancellationToken ct)
    {
        var n = await db.WarehouseNotifications.SingleOrDefaultAsync(x => x.Id == id && x.WarehouseCode == DefaultWarehouseCode, ct);
        if (n is not null)
        {
            n.IsDismissed = true;
            await db.SaveChangesAsync(ct);
        }
    }

    public async Task SendChatMessageAsync(string slug, string senderUsername, string body, CancellationToken ct)
    {
        var convo = await db.WarehouseChatConversations
            .Include(c => c.Messages)
            .SingleOrDefaultAsync(c => c.WarehouseCode == DefaultWarehouseCode && c.Slug == slug, ct)
            ?? throw new WarehouseNotFoundException($"Conversation '{slug}' was not found.");

        var trimmed = body.Trim();
        var msg = new WarehouseChatMessage
        {
            Id = Guid.NewGuid(),
            ConversationId = convo.Id,
            SenderUsername = senderUsername,
            Body = trimmed,
            SentAtUtc = DateTimeOffset.UtcNow,
        };
        db.WarehouseChatMessages.Add(msg);
        convo.LastSnippet = trimmed;
        convo.UpdatedAtUtc = DateTimeOffset.UtcNow;
        await db.SaveChangesAsync(ct);
    }

    public async Task<string> StartNewChatAsync(string currentUsername, StartChatInput input, CancellationToken ct)
    {
        var peer = input.Username.Trim().TrimStart('@').ToLowerInvariant();
        var existing = await db.WarehouseChatConversations
            .FirstOrDefaultAsync(c => c.WarehouseCode == DefaultWarehouseCode &&
                ((c.ParticipantAUsername == currentUsername && c.ParticipantBUsername == peer) ||
                 (c.ParticipantAUsername == peer && c.ParticipantBUsername == currentUsername)), ct);
        if (existing is not null) return existing.Slug;

        var slug = $"{currentUsername.Split('.')[0]}-{peer.Split('.')[0]}-{DateTimeOffset.UtcNow.ToUnixTimeSeconds() % 1000}";
        var convo = new WarehouseChatConversation
        {
            Id = Guid.NewGuid(),
            WarehouseCode = DefaultWarehouseCode,
            Slug = slug,
            ParticipantAUsername = currentUsername,
            ParticipantBUsername = peer,
            ParticipantBName = input.Name.Trim(),
            ParticipantBRole = string.IsNullOrWhiteSpace(input.Role) ? "Warehouse Team" : input.Role.Trim(),
            Initials = ComputeInitials(input.Name),
            LastSnippet = "Chat started.",
            UpdatedAtUtc = DateTimeOffset.UtcNow,
            Messages =
            [
                new WarehouseChatMessage
                {
                    Id = Guid.NewGuid(),
                    SenderUsername = currentUsername,
                    Body = $"Hello {input.Name.Trim()}, starting private warehouse coordination.",
                    SentAtUtc = DateTimeOffset.UtcNow,
                }
            ]
        };
        db.WarehouseChatConversations.Add(convo);
        await db.SaveChangesAsync(ct);
        return slug;
    }

    public async Task<UserProfileDto> GetOrCreateProfileAsync(string username, string role, CancellationToken ct)
    {
        var entity = await db.WarehouseUserProfiles.SingleOrDefaultAsync(p => p.Username == username, ct);
        if (entity is null)
        {
            var parts = username.Split(['.', '_', '-'], StringSplitOptions.RemoveEmptyEntries)
                .Select(p => char.ToUpperInvariant(p[0]) + p[1..]).ToArray();
            var first = parts.Length > 0 ? parts[0] : username;
            var last = parts.Length > 1 ? string.Join(" ", parts.Skip(1)) : "";
            var display = parts.Length > 0 ? string.Join(" ", parts) : username;
            entity = new WarehouseUserProfile
            {
                Id = Guid.NewGuid(),
                Username = username,
                Role = role,
                FirstName = first,
                MiddleName = "",
                LastName = last,
                DisplayName = display,
                EmployeeId = role == "WarehouseManager" ? "EMP-WHM-002" : "EMP-WHS-011",
                Facility = "Central Warehouse",
                FacilityCode = DefaultWarehouseCode,
                Email = $"{username}@aurevix.com",
                Phone = "011 555 0198",
                Address = "Central Warehouse, Colombo",
                City = "Colombo",
                Province = "Western province",
                ShiftHours = role == "WarehouseManager" ? "8:00 AM – 8:00 PM" : "07:00 AM – 04:00 PM",
                AssignedZones = role == "WarehouseManager" ? "All Zones (A–J)" : "Zone A & Zone D",
                JoinedDate = "15 August 2021",
                ThemePreference = "light",
                NotificationsEnabled = true,
                UpdatedAtUtc = DateTimeOffset.UtcNow,
            };
            db.WarehouseUserProfiles.Add(entity);
            await db.SaveChangesAsync(ct);
        }

        return ToProfileDto(entity);
    }

    public async Task<UserProfileDto> UpdateProfileAsync(string username, string role, UpdateUserProfileInput input, CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(input.Email) || !input.Email.Contains('@'))
            throw new WarehouseValidationException(nameof(input.Email), "A valid email address is required.");
        if (!ValidPhoto(input.Photo))
            throw new WarehouseValidationException(nameof(input.Photo), "Profile photo must be a PNG or JPEG image up to 5 MB.");

        await GetOrCreateProfileAsync(username, role, ct);
        var entity = await db.WarehouseUserProfiles.SingleAsync(p => p.Username == username, ct);
        entity.FirstName = input.FirstName.Trim();
        entity.MiddleName = input.MiddleName.Trim();
        entity.LastName = input.LastName.Trim();
        entity.DisplayName = string.IsNullOrWhiteSpace(input.DisplayName)
            ? $"{entity.FirstName} {entity.LastName}".Trim()
            : input.DisplayName.Trim();
        entity.Email = input.Email.Trim();
        entity.Phone = input.Phone.Trim();
        entity.Address = input.Address.Trim();
        entity.City = input.City.Trim();
        entity.Province = input.Province.Trim();
        entity.BirthDate = input.Birth.Trim();
        entity.Nic = input.Nic.Trim();
        entity.Gender = input.Gender.Trim();
        entity.HomeTown = input.HomeTown.Trim();
        entity.Age = input.Age.Trim();
        entity.PhotoDataUrl = input.Photo;
        entity.UpdatedAtUtc = DateTimeOffset.UtcNow;

        var identityUser = await db.Users.SingleOrDefaultAsync(u => u.UserName == username, ct);
        if (identityUser is not null)
        {
            identityUser.FullName = entity.DisplayName;
        }

        await db.SaveChangesAsync(ct);

        return ToProfileDto(entity);
    }

    public async Task<UserProfileDto> UpdatePreferencesAsync(
        string username, string role, UpdateWarehousePreferencesInput input, CancellationToken ct)
    {
        await GetOrCreateProfileAsync(username, role, ct);
        var entity = await db.WarehouseUserProfiles.SingleAsync(p => p.Username == username, ct);
        if (!string.IsNullOrWhiteSpace(input.ThemePreference))
        {
            var theme = input.ThemePreference.Trim().ToLowerInvariant();
            if (theme is not ("light" or "dark"))
                throw new WarehouseValidationException(nameof(input.ThemePreference), "Theme must be light or dark.");
            entity.ThemePreference = theme;
        }
        if (input.NotificationsEnabled.HasValue)
        {
            entity.NotificationsEnabled = input.NotificationsEnabled.Value;
        }
        entity.UpdatedAtUtc = DateTimeOffset.UtcNow;
        await db.SaveChangesAsync(ct);
        return ToProfileDto(entity);
    }

    private static UserProfileDto ToProfileDto(WarehouseUserProfile entity) =>
        new(
            entity.Username, entity.Role, entity.FirstName, entity.MiddleName, entity.LastName,
            entity.DisplayName, entity.EmployeeId, entity.Facility, entity.FacilityCode,
            entity.Email, entity.Phone, entity.Address, entity.City, entity.Province,
            entity.BirthDate, entity.Nic, entity.Gender, entity.HomeTown, entity.Age,
            entity.ShiftHours, entity.AssignedZones, entity.JoinedDate, entity.PhotoDataUrl,
            entity.ThemePreference, entity.NotificationsEnabled);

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

    private void AddAudit(string type, string reference, string detail, string actor, string location)
    {
        db.WarehouseAuditLogs.Add(new WarehouseAuditLog
        {
            Id = Guid.NewGuid(),
            WarehouseCode = DefaultWarehouseCode,
            Type = type,
            Reference = reference,
            Detail = detail,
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
            Detail = detail,
            TimeLabel = "Just now",
            Tone = tone,
            Symbol = symbol,
            CategoryAccent = accent,
            TargetPage = page,
            CreatedAtUtc = DateTimeOffset.UtcNow,
        });
    }

    private static string FormatDisplayName(string username) =>
        string.Join(' ', username.Split(['.', '_', '-'], StringSplitOptions.RemoveEmptyEntries)
            .Select(p => char.ToUpperInvariant(p[0]) + p[1..]));

    private static string ComputeInitials(string name)
    {
        var chars = name.Split(' ', StringSplitOptions.RemoveEmptyEntries)
            .Select(w => char.ToUpperInvariant(w[0]))
            .Take(2)
            .ToArray();
        return chars.Length > 0 ? new string(chars) : "WH";
    }
}
