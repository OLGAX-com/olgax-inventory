using Aurevix.Api.Data;
using Aurevix.Api.Modules.Warehouse.Domain;
using Microsoft.EntityFrameworkCore;

namespace Aurevix.Api.Modules.Warehouse;

public static class WarehouseShelfRules
{
    public const string Occupied = "Occupied";
    public const string Available = "Available";
    public const string Unavailable = "Unavailable / Maintenance";

    public static readonly IReadOnlyList<string> Statuses = [Occupied, Available, Unavailable];

    /// <summary>
    /// Sets the status after stock on the shelf changed. A shelf can hold several products, so it is
    /// available only when all of them are out of stock. A shelf in maintenance stays in maintenance.
    /// </summary>
    internal static async Task RefreshStatusAsync(
        ApplicationDbContext db,
        WarehouseShelfLocation shelf,
        CancellationToken ct
    )
    {
        // These rows are tracked, so they already contain the new quantities that are not saved yet.
        var stock = await db.WarehouseStockItems.Where(item => item.ShelfLocationId == shelf.Id).ToListAsync(ct);
        if (shelf.Status != Unavailable)
            shelf.Status = stock.Any(item => item.StockQty > 0) ? Occupied : Available;
        shelf.Version++;
    }
}
