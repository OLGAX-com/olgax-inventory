using Aurevix.Api.Auth;
using Aurevix.Api.Modules.Supplier;
using Aurevix.Api.Modules.Warehouse.Contracts;
using Aurevix.Api.Modules.Warehouse.Domain;
using Microsoft.EntityFrameworkCore;

namespace Aurevix.Api.Modules.Warehouse;

public sealed partial class WarehouseWorkflowService
{
    /// <summary>
    /// Everything the warehouse screens show, in one answer. A manager sees all work. A staff member
    /// sees only their own assignments, and the manager-only lists stay empty.
    /// </summary>
    public async Task<WarehouseFullWorkspaceDto> GetFullWorkspaceAsync(
        string currentUsername,
        string currentRole,
        CancellationToken ct
    )
    {
        var manager = currentRole == SystemRoles.WarehouseManager;
        if (manager)
            await SyncBranchEntriesAsync(ct);

        var assignments = manager ? [] : await AssignmentKeysAsync(currentUsername, ct);
        var overview = await workspaceService.GetOverviewAsync(ct, manager ? null : currentUsername);
        var profile = await GetOrCreateProfileAsync(currentUsername, currentRole, ct);
        var receiving = await LoadReceivingAsync(currentUsername, ct);
        return new WarehouseFullWorkspaceDto(
            overview,
            manager ? await LoadBranchRequestsAsync(ct) : [],
            await LoadPickingTasksAsync(manager, assignments, ct),
            await LoadRelocationsAsync(manager, assignments, ct),
            await LoadStaffTasksAsync(manager, assignments, ct),
            await LoadAdjustmentsAsync(manager, currentUsername, ct),
            await LoadExceptionsAsync(manager, currentUsername, ct),
            await LoadInstructionsAsync(ct),
            await LoadScorecardsAsync(ct),
            await LoadFindingsAsync(manager, assignments, ct),
            manager ? await LoadStaffMembersAsync(ct) : [],
            await LoadNotificationsAsync(currentRole, ct),
            await LoadConversationsAsync(currentUsername, ct),
            profile,
            await LoadReplenishmentsAsync(ct),
            receiving.Receipts,
            receiving.Orders,
            manager ? await LoadKpiRevisionsAsync(ct) : [],
            manager ? await LoadSupplyAdjustmentsAsync(ct) : [],
            await LoadSopChecklistAsync(ct),
            manager ? await LoadAssigneesAsync(ct) : []
        );
    }

    // SQLite, which the tests use, cannot sort by DateTimeOffset. These lists are sorted in memory.

    private async Task<List<BranchRequestDto>> LoadBranchRequestsAsync(CancellationToken ct)
    {
        var rows = await db
            .WarehouseBranchRequests.AsNoTracking()
            .Include(r => r.Items)
            .Where(r => r.WarehouseCode == DefaultWarehouseCode)
            .ToListAsync(ct);
        return rows.OrderByDescending(r => r.CreatedAtUtc).Select(WarehouseDtoMapper.ToDto).ToList();
    }

    private async Task<List<PickingTaskDto>> LoadPickingTasksAsync(
        bool manager,
        string[] assignments,
        CancellationToken ct
    )
    {
        var rows = await db
            .WarehousePickingTasks.AsNoTracking()
            .Where(t => t.WarehouseCode == DefaultWarehouseCode && (manager || assignments.Contains(t.AssignedStaff)))
            .ToListAsync(ct);
        return rows.OrderByDescending(t => t.UpdatedAtUtc).Select(WarehouseDtoMapper.ToDto).ToList();
    }

    private async Task<List<RelocationTaskDto>> LoadRelocationsAsync(
        bool manager,
        string[] assignments,
        CancellationToken ct
    )
    {
        var rows = await db
            .WarehouseRelocationTasks.AsNoTracking()
            .Where(t => t.WarehouseCode == DefaultWarehouseCode && (manager || assignments.Contains(t.AssignedStaff)))
            .ToListAsync(ct);
        return rows.OrderByDescending(t => t.CreatedAtUtc).Select(WarehouseDtoMapper.ToDto).ToList();
    }

    private async Task<List<StaffTaskDto>> LoadStaffTasksAsync(bool manager, string[] assignments, CancellationToken ct)
    {
        var rows = await VisibleStaffTasks(manager, assignments).AsNoTracking().ToListAsync(ct);
        return rows.OrderBy(t => t.TaskCode).Select(WarehouseDtoMapper.ToDto).ToList();
    }

    private async Task<List<StockAdjustmentDto>> LoadAdjustmentsAsync(
        bool manager,
        string username,
        CancellationToken ct
    )
    {
        var rows = await db
            .WarehouseStockAdjustments.AsNoTracking()
            .Where(a => a.WarehouseCode == DefaultWarehouseCode && (manager || a.ReportedBy == username))
            .ToListAsync(ct);
        return rows.OrderByDescending(a => a.CreatedAtUtc).Select(WarehouseDtoMapper.ToDto).ToList();
    }

    private async Task<List<ExceptionRecordDto>> LoadExceptionsAsync(
        bool manager,
        string username,
        CancellationToken ct
    )
    {
        var rows = await db
            .WarehouseExceptionRecords.AsNoTracking()
            .Where(e => e.WarehouseCode == DefaultWarehouseCode && (manager || e.ReportedBy == username))
            .ToListAsync(ct);
        return rows.OrderByDescending(e => e.CreatedAtUtc).Select(WarehouseDtoMapper.ToDto).ToList();
    }

    private async Task<List<ManagerInstructionDto>> LoadInstructionsAsync(CancellationToken ct)
    {
        var rows = await db
            .WarehouseManagerInstructions.AsNoTracking()
            .Where(i => i.WarehouseCode == DefaultWarehouseCode)
            .ToListAsync(ct);
        return rows.OrderBy(i => i.InstructionCode).Select(WarehouseDtoMapper.ToDto).ToList();
    }

    private async Task<List<SopScorecardDto>> LoadScorecardsAsync(CancellationToken ct)
    {
        var rows = await db
            .WarehouseSopScorecards.AsNoTracking()
            .Where(s => s.WarehouseCode == DefaultWarehouseCode)
            .OrderBy(s => s.SortOrder)
            .ToListAsync(ct);
        return rows.Select(WarehouseDtoMapper.ToDto).ToList();
    }

    private async Task<List<SopFindingDto>> LoadFindingsAsync(bool manager, string[] assignments, CancellationToken ct)
    {
        var rows = await db
            .WarehouseSopFindings.AsNoTracking()
            .Where(f => f.WarehouseCode == DefaultWarehouseCode && (manager || assignments.Contains(f.AssignedStaff)))
            .ToListAsync(ct);
        return rows.OrderBy(f => f.FindingCode).Select(WarehouseDtoMapper.ToDto).ToList();
    }

    private async Task<List<SopChecklistItemDto>> LoadSopChecklistAsync(CancellationToken ct)
    {
        var rows = await db
            .WarehouseSopChecklistItems.AsNoTracking()
            .Where(c => c.WarehouseCode == DefaultWarehouseCode)
            .OrderBy(c => c.SortOrder)
            .ToListAsync(ct);
        return rows.Select(WarehouseDtoMapper.ToDto).ToList();
    }

    private async Task<List<StaffMemberDto>> LoadStaffMembersAsync(CancellationToken ct)
    {
        var rows = await db
            .WarehouseStaffMembers.AsNoTracking()
            .Where(s => s.WarehouseCode == DefaultWarehouseCode)
            .OrderBy(s => s.SortOrder)
            .ToListAsync(ct);
        return rows.Select(WarehouseDtoMapper.ToDto).ToList();
    }

    private Task<List<WarehouseAssigneeDto>> LoadAssigneesAsync(CancellationToken ct) =>
        StaffAccounts()
            .OrderBy(u => u.UserName)
            .Select(u => new WarehouseAssigneeDto(u.UserName!, u.FullName ?? u.UserName!))
            .ToListAsync(ct);

    private async Task<List<NotificationDto>> LoadNotificationsAsync(string role, CancellationToken ct)
    {
        var rows = await Inbox(role).AsNoTracking().ToListAsync(ct);
        return rows.OrderByDescending(n => n.CreatedAtUtc).Select(WarehouseDtoMapper.ToDto).ToList();
    }

    private async Task<List<ReplenishmentRequestDto>> LoadReplenishmentsAsync(CancellationToken ct)
    {
        var rows = await db
            .WarehouseReplenishmentRequests.AsNoTracking()
            .Where(r => r.WarehouseCode == DefaultWarehouseCode)
            .ToListAsync(ct);
        return rows.OrderByDescending(r => r.CreatedAtUtc).Select(WarehouseDtoMapper.ToDto).ToList();
    }

    private async Task<List<KpiRevisionRequestDto>> LoadKpiRevisionsAsync(CancellationToken ct)
    {
        var rows = await db
            .WarehouseKpiRevisionRequests.AsNoTracking()
            .Where(k => k.WarehouseCode == DefaultWarehouseCode)
            .ToListAsync(ct);
        return rows.OrderByDescending(k => k.CreatedAtUtc).Select(WarehouseDtoMapper.ToDto).ToList();
    }

    private async Task<List<SupplyAdjustmentRequestDto>> LoadSupplyAdjustmentsAsync(CancellationToken ct)
    {
        var rows = await db
            .WarehouseSupplyAdjustmentRequests.AsNoTracking()
            .Where(s => s.WarehouseCode == DefaultWarehouseCode)
            .ToListAsync(ct);
        return rows.OrderByDescending(s => s.CreatedAtUtc).Select(WarehouseDtoMapper.ToDto).ToList();
    }

    private async Task<List<ChatConversationDto>> LoadConversationsAsync(string username, CancellationToken ct)
    {
        var rows = await db
            .WarehouseChatConversations.AsNoTracking()
            .Include(c => c.Messages)
            .Where(c =>
                c.WarehouseCode == DefaultWarehouseCode
                && (c.ParticipantAUsername == username || c.ParticipantBUsername == username)
            )
            .ToListAsync(ct);

        // Old records may contain names and roles supplied by an untrusted client, so read them again.
        var peers = rows.Select(c => PeerOf(c, username)).Distinct().ToArray();
        var contacts = await EligibleWarehouseUsers()
            .AsNoTracking()
            .Where(u => peers.Contains(u.UserName!))
            .Select(u => new ChatContact(
                u.UserName!,
                u.FullName,
                db.UserRoles.Any(ur =>
                    ur.UserId == u.Id && db.Roles.Any(r => r.Id == ur.RoleId && r.Name == SystemRoles.WarehouseManager)
                )
            ))
            .ToDictionaryAsync(u => u.Username, ct);
        return rows.OrderByDescending(c => c.UpdatedAtUtc)
            .Select(c => ToConversationDto(c, username, contacts.GetValueOrDefault(PeerOf(c, username))))
            .ToList();
    }

    private sealed record ChatContact(string Username, string? FullName, bool IsManager);

    private static string PeerOf(WarehouseChatConversation conversation, string username) =>
        string.Equals(conversation.ParticipantBUsername, username, StringComparison.OrdinalIgnoreCase)
            ? conversation.ParticipantAUsername
            : conversation.ParticipantBUsername;

    private static ChatConversationDto ToConversationDto(
        WarehouseChatConversation conversation,
        string username,
        ChatContact? contact
    )
    {
        var peer = PeerOf(conversation, username);
        var name = string.IsNullOrWhiteSpace(contact?.FullName) ? peer : contact.FullName;
        var role =
            contact is null ? ""
            : contact.IsManager ? "Warehouse Manager"
            : "Warehouse Staff";
        var messages = conversation
            .Messages.OrderBy(m => m.SentAtUtc)
            .Select(
                (m, index) =>
                    new ChatMessageDto(
                        index + 1,
                        string.Equals(m.SenderUsername, username, StringComparison.OrdinalIgnoreCase) ? "me" : "other",
                        m.SenderUsername,
                        m.Body,
                        m.SentAtUtc.ToLocalTime().ToString("HH:mm")
                    )
            )
            .ToList();
        return new ChatConversationDto(
            conversation.Slug,
            name,
            "@" + peer,
            role,
            ComputeInitials(name),
            conversation.LastSnippet,
            false,
            messages
        );
    }

    /// <summary>The deliveries this user's site received and the accepted supplier orders it still expects.</summary>
    private async Task<(List<GoodsReceiptDto> Receipts, List<InboundPurchaseOrderDto> Orders)> LoadReceivingAsync(
        string username,
        CancellationToken ct
    )
    {
        var site = await (
            from assignment in db.UserLocationAssignments
            join user in db.Users on assignment.UserId equals user.Id
            join location in db.Locations on assignment.LocationId equals location.Id
            where user.UserName == username && location.Status == "Active" && location.Type == "Warehouse"
            select location.Code
        ).SingleOrDefaultAsync(ct);
        var ordersOfSite = db.SupplierOrders.Where(s => s.WarehouseCode == site);

        // Receipts of supplier orders belong to one site. All other receipts belong to the central warehouse.
        var receipts = await db
            .WarehouseGoodsReceipts.AsNoTracking()
            .Include(g => g.Lines)
            .Where(g =>
                db.SupplierOrders.Any(s => s.PurchaseOrderId == g.PurchaseOrderId)
                    ? g.WarehouseCode == site && ordersOfSite.Any(s => s.PurchaseOrderId == g.PurchaseOrderId)
                    : g.WarehouseCode == DefaultWarehouseCode
            )
            .ToListAsync(ct);

        // PurchaseOrders stay Draft by design. Only the issued revision is visible
        // to the receiving site. Never publish draft notes or change buyer revisions.
        var orders = await ordersOfSite
            .AsNoTracking()
            .Include(s => s.Revision)
                .ThenInclude(r => r.Lines)
            .Where(s => s.Response == "Accepted")
            .ToListAsync(ct);
        return (
            receipts.OrderByDescending(g => g.ReceivedAtUtc).Select(WarehouseDtoMapper.ToDto).ToList(),
            orders.OrderByDescending(s => s.IssuedAt).Select(order => ToInboundOrder(order, receipts)).ToList()
        );
    }

    private static InboundPurchaseOrderDto ToInboundOrder(SupplierOrder order, List<WarehouseGoodsReceipt> receipts)
    {
        var received = receipts
            // An order can be issued again after a change. Deliveries of the old version do not count.
            .Where(g => g.PurchaseOrderId == order.PurchaseOrderId && g.ReceivedAtUtc >= order.IssuedAt)
            .SelectMany(g => g.Lines)
            .GroupBy(l => l.Sku, StringComparer.OrdinalIgnoreCase)
            .ToDictionary(g => g.Key, g => g.Sum(l => l.ReceivedQty), StringComparer.OrdinalIgnoreCase);
        var revision = order.Revision;
        var lines = revision
            .Lines.OrderBy(l => l.LineNumber)
            .Select(l => new InboundPurchaseOrderLineDto(
                l.ProductCodeSnapshot,
                l.ProductNameSnapshot,
                l.UnitSnapshot,
                l.Quantity,
                received.GetValueOrDefault(l.ProductCodeSnapshot)
            ))
            .ToList();
        var status =
            lines.Count > 0 && lines.All(l => l.ReceivedQty >= l.OrderedQty) ? "Received"
            : lines.Any(l => l.ReceivedQty > 0) ? "Partially Received"
            : order.Response;
        return new InboundPurchaseOrderDto(
            order.PurchaseOrderId,
            revision.Reference,
            status,
            revision.SupplierNameSnapshot,
            revision.WarehouseNameSnapshot,
            revision.ExpectedDeliveryDate?.ToString("yyyy-MM-dd"),
            null,
            lines
        );
    }
}
