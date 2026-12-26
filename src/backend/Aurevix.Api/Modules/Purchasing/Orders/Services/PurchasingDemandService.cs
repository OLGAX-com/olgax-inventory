using Aurevix.Api.Data;
using Aurevix.Api.Modules.Warehouse;
using Aurevix.Api.Modules.Warehouse.Domain;
using Microsoft.EntityFrameworkCore;

namespace Aurevix.Api.Modules.Purchasing.Orders;

public sealed record StockPosition(
    Guid Id,
    Guid? ProductId,
    string ProductName,
    string Sku,
    Guid? WarehouseId,
    string WarehouseName,
    int PhysicalQuantity,
    int ReorderLevel,
    string Unit,
    string Status,
    DateTimeOffset UpdatedAtUtc
);

public sealed record BranchDemand(
    Guid Id,
    string Branch,
    string Warehouse,
    DateTime CreatedUtc,
    string Status,
    IReadOnlyList<BranchDemandLine> Lines
);

public sealed record BranchDemandLine(string Sku, string Product, int Quantity);

public sealed record WarehouseReplenishmentDemand(
    Guid Id,
    string ReplenishmentCode,
    string WarehouseCode,
    string WarehouseName,
    string ItemsSummary,
    string QuantitiesSummary,
    string DateLabel,
    string PurchasingOfficer,
    string Status,
    string Notes,
    DateTimeOffset CreatedAtUtc
);

public sealed record UpdateReplenishmentStatusRequest(string Status);

public enum ReplenishmentStatusUpdateOutcome
{
    Updated,
    NotFound,
    InvalidStatus,
    AlreadyReceived,
}

public sealed record ReplenishmentStatusUpdateResult(
    ReplenishmentStatusUpdateOutcome Outcome,
    WarehouseReplenishmentDemand? Replenishment = null
);

public sealed record WarehouseRegularPurchaseDemand(
    Guid Id,
    string ScheduleCode,
    string WarehouseCode,
    string WarehouseName,
    string ItemSku,
    string ItemName,
    decimal Quantity,
    string Unit,
    int FrequencyDays,
    string LastDeliveryStatus,
    string LastDeliveryDate,
    string PurchasingOfficer,
    string PurchasingStatus,
    string Notes,
    DateTimeOffset UpdatedAtUtc
);

public sealed record RegularPurchaseStatusUpdateResult(
    ReplenishmentStatusUpdateOutcome Outcome,
    WarehouseRegularPurchaseDemand? Schedule = null
);

// Cross-site inventory visibility for Purchasing. Never invoke the Warehouse workspace
// initializer or expose staff comments, supplier prices, or internal storage details.
public sealed class PurchasingDemandService(ApplicationDbContext db)
{
    public async Task<StockPosition[]> StockAsync(CancellationToken ct)
    {
        var rows = await (
            from item in db.WarehouseStockItems.AsNoTracking()
            join location in db.Locations.Where(l => l.Type == "Warehouse" && l.Status == "Active")
                on item.WarehouseCode equals location.Code
                into sites
            from site in sites.DefaultIfEmpty()
            join productSku in db.ProductSkus on item.MasterProductSkuId equals productSku.Id into skus
            from sku in skus.DefaultIfEmpty()
            join product in db.Products on sku.ProductId equals product.Id into products
            from product in products.DefaultIfEmpty()
            select new
            {
                Item = item,
                SiteId = (Guid?)site.Id,
                Site = site.Name,
                ProductId = product.Status == "Active" && product.BaseUnit.Status == "Active" ? (Guid?)sku.Id : null,
                Unit = product.BaseUnit.Name,
            }
        ).ToListAsync(ct);
        return rows.Select(x => new StockPosition(
                x.Item.Id,
                x.ProductId,
                x.Item.Name,
                x.Item.Sku,
                x.SiteId,
                x.Site ?? x.Item.WarehouseCode,
                x.Item.StockQty,
                x.Item.ReorderLevel,
                x.Unit ?? "",
                WarehouseWorkspaceService.ComputeManagerStatus(x.Item),
                x.Item.UpdatedAtUtc
            ))
            .OrderBy(x => x.ProductName)
            .ThenBy(x => x.Id)
            .ToArray();
    }

    public async Task<BranchDemand[]> RequestsAsync(CancellationToken ct)
    {
        // Branch writes one row per SKU. Warehouse updates these same rows on review.
        var rows = await (
            from entry in db.BranchEntries.AsNoTracking()
            where entry.Kind == "Warehouse request" && entry.RequestGroupId != null
            join branch in db.Locations on entry.LocationId equals branch.Id
            join warehouse in db.Locations on entry.DestinationId equals warehouse.Id
            join sku in db.ProductSkus on entry.ProductSkuId equals sku.Id
            join product in db.Products on sku.ProductId equals product.Id
            where branch.Type == "Branch" && warehouse.Type == "Warehouse"
            select new
            {
                Group = entry.RequestGroupId!.Value,
                Branch = branch.Name,
                Warehouse = warehouse.Name,
                entry.CreatedUtc,
                entry.Status,
                sku.Sku,
                product.Name,
                entry.Quantity,
            }
        ).ToListAsync(ct);
        return rows.GroupBy(x => x.Group)
            .Select(group => new BranchDemand(
                group.Key,
                group.First().Branch,
                group.First().Warehouse,
                group.Min(x => x.CreatedUtc),
                string.Join(", ", group.Select(x => x.Status).Distinct().Order()),
                group.OrderBy(x => x.Sku).Select(x => new BranchDemandLine(x.Sku, x.Name, x.Quantity)).ToArray()
            ))
            .OrderByDescending(x => x.CreatedUtc)
            .ThenBy(x => x.Id)
            .ToArray();
    }

    public async Task<WarehouseReplenishmentDemand[]> ReplenishmentsAsync(CancellationToken ct)
    {
        await WarehouseShortCodeUtility.NormalizeLegacyCodesAsync(db, "WH_001", ct);
        var rows = await (
            from rpl in db.WarehouseReplenishmentRequests.AsNoTracking()
            join location in db.Locations.Where(l => l.Type == "Warehouse" && l.Status == "Active")
                on rpl.WarehouseCode equals location.Code
                into sites
            from site in sites.DefaultIfEmpty()
            select new WarehouseReplenishmentDemand(
                rpl.Id,
                rpl.ReplenishmentCode,
                rpl.WarehouseCode,
                site != null ? site.Name : rpl.WarehouseCode,
                rpl.ItemsSummary,
                rpl.QuantitiesSummary,
                rpl.DateLabel,
                rpl.PurchasingOfficer,
                rpl.Status,
                rpl.Notes,
                rpl.CreatedAtUtc
            )
        ).ToListAsync(ct);
        return rows.OrderByDescending(r => r.CreatedAtUtc).ThenBy(r => r.Id).ToArray();
    }

    public async Task<ReplenishmentStatusUpdateResult> UpdateReplenishmentStatusAsync(
        Guid id,
        string requestedStatus,
        string actorUserId,
        CancellationToken ct
    )
    {
        var normalized = NormalizePurchasingDecision(requestedStatus);
        if (normalized is null)
            return new ReplenishmentStatusUpdateResult(ReplenishmentStatusUpdateOutcome.InvalidStatus);

        var entity = await db.WarehouseReplenishmentRequests.SingleOrDefaultAsync(r => r.Id == id, ct);
        if (entity is null)
            return new ReplenishmentStatusUpdateResult(ReplenishmentStatusUpdateOutcome.NotFound);
        if (string.Equals(entity.Status, "Received", StringComparison.OrdinalIgnoreCase))
            return new ReplenishmentStatusUpdateResult(ReplenishmentStatusUpdateOutcome.AlreadyReceived);

        var officerName = await ResolveOfficerNameAsync(actorUserId, ct);
        entity.Status = normalized;
        entity.PurchasingOfficer = officerName;

        AddWarehouseDecisionNotification(
            entity.WarehouseCode,
            $"Replenishment {normalized} ({entity.ReplenishmentCode})",
            $"Purchasing Manager ({officerName}) marked {entity.ItemsSummary} ({entity.QuantitiesSummary}) as {normalized}.",
            normalized
        );

        await db.SaveChangesAsync(ct);

        var warehouseName = await ResolveWarehouseNameAsync(entity.WarehouseCode, ct);

        return new ReplenishmentStatusUpdateResult(
            ReplenishmentStatusUpdateOutcome.Updated,
            new WarehouseReplenishmentDemand(
                entity.Id,
                entity.ReplenishmentCode,
                entity.WarehouseCode,
                warehouseName,
                entity.ItemsSummary,
                entity.QuantitiesSummary,
                entity.DateLabel,
                entity.PurchasingOfficer,
                entity.Status,
                entity.Notes,
                entity.CreatedAtUtc
            )
        );
    }

    public async Task<WarehouseRegularPurchaseDemand[]> RegularPurchasesAsync(CancellationToken ct)
    {
        await WarehouseRegularPurchaseSchema.EnsureDefaultSchedulesAsync(db, "WH_001", "Warehouse System", ct);
        await WarehouseShortCodeUtility.NormalizeLegacyCodesAsync(db, "WH_001", ct);
        var rows = await (
            from schedule in db.WarehouseRegularPurchaseSchedules.AsNoTracking()
            join location in db.Locations.Where(l => l.Type == "Warehouse" && l.Status == "Active")
                on schedule.WarehouseCode equals location.Code
                into sites
            from site in sites.DefaultIfEmpty()
            select new WarehouseRegularPurchaseDemand(
                schedule.Id,
                schedule.ScheduleCode,
                schedule.WarehouseCode,
                site != null ? site.Name : schedule.WarehouseCode,
                schedule.ItemSku,
                schedule.ItemName,
                schedule.Quantity,
                schedule.Unit,
                schedule.FrequencyDays,
                schedule.LastDeliveryStatus,
                schedule.LastDeliveryDate,
                schedule.PurchasingOfficer,
                schedule.PurchasingStatus,
                schedule.Notes,
                schedule.UpdatedAtUtc
            )
        ).ToListAsync(ct);
        return rows.OrderByDescending(r => r.UpdatedAtUtc).ThenBy(r => r.Id).ToArray();
    }

    public async Task<RegularPurchaseStatusUpdateResult> UpdateRegularPurchaseStatusAsync(
        Guid id,
        string requestedStatus,
        string actorUserId,
        CancellationToken ct
    )
    {
        var normalized = NormalizePurchasingDecision(requestedStatus);
        if (normalized is null)
            return new RegularPurchaseStatusUpdateResult(ReplenishmentStatusUpdateOutcome.InvalidStatus);

        await WarehouseRegularPurchaseSchema.EnsureTableAsync(db, ct);
        var entity = await db.WarehouseRegularPurchaseSchedules.SingleOrDefaultAsync(r => r.Id == id, ct);
        if (entity is null)
            return new RegularPurchaseStatusUpdateResult(ReplenishmentStatusUpdateOutcome.NotFound);

        var officerName = await ResolveOfficerNameAsync(actorUserId, ct);
        entity.PurchasingStatus = normalized;
        entity.PurchasingOfficer = officerName;

        AddWarehouseDecisionNotification(
            entity.WarehouseCode,
            $"Regular Purchase {normalized} ({entity.ScheduleCode})",
            $"Purchasing Manager ({officerName}) marked regular schedule {entity.ItemSku} / {entity.ItemName} ({entity.Quantity} {entity.Unit} every {entity.FrequencyDays} days) as {normalized}.",
            normalized
        );

        await db.SaveChangesAsync(ct);
        var warehouseName = await ResolveWarehouseNameAsync(entity.WarehouseCode, ct);

        return new RegularPurchaseStatusUpdateResult(
            ReplenishmentStatusUpdateOutcome.Updated,
            new WarehouseRegularPurchaseDemand(
                entity.Id,
                entity.ScheduleCode,
                entity.WarehouseCode,
                warehouseName,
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
                entity.UpdatedAtUtc
            )
        );
    }

    private static string? NormalizePurchasingDecision(string? requestedStatus) =>
        requestedStatus?.Trim() switch
        {
            var s when string.Equals(s, "In Progress", StringComparison.OrdinalIgnoreCase) => "In Progress",
            var s when string.Equals(s, "Approved", StringComparison.OrdinalIgnoreCase) => "Approved",
            _ => null,
        };

    private async Task<string> ResolveOfficerNameAsync(string actorUserId, CancellationToken ct)
    {
        var actor = await db
            .Users.AsNoTracking()
            .Where(u => u.Id == actorUserId)
            .Select(u => new { u.FullName, u.UserName })
            .SingleOrDefaultAsync(ct);
        return !string.IsNullOrWhiteSpace(actor?.FullName)
            ? actor.FullName.Trim()
            : actor?.UserName?.Trim() ?? "Purchasing Manager";
    }

    private async Task<string> ResolveWarehouseNameAsync(string warehouseCode, CancellationToken ct) =>
        await db
            .Locations.AsNoTracking()
            .Where(l => l.Type == "Warehouse" && l.Status == "Active" && l.Code == warehouseCode)
            .Select(l => l.Name)
            .FirstOrDefaultAsync(ct) ?? warehouseCode;

    private void AddWarehouseDecisionNotification(
        string warehouseCode,
        string title,
        string detail,
        string normalized
    )
    {
        db.WarehouseNotifications.Add(
            new WarehouseNotificationRecord
            {
                Id = Guid.NewGuid(),
                WarehouseCode = warehouseCode,
                TargetRole = "All",
                Title = title.Length <= 160 ? title : title[..160],
                Detail = detail.Length <= 500 ? detail : detail[..500],
                TimeLabel = "Just now",
                Tone = normalized == "Approved" ? "green" : "blue",
                Symbol = normalized == "Approved" ? "✓" : "◈",
                CategoryAccent = normalized == "Approved" ? "#16a34a" : "#2563eb",
                TargetPage = "requests",
                CreatedAtUtc = DateTimeOffset.UtcNow,
            }
        );
    }
}
