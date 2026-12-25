using Aurevix.Api.Modules.Warehouse.Contracts;
using Aurevix.Api.Modules.Warehouse.Domain;
using Microsoft.EntityFrameworkCore;

namespace Aurevix.Api.Modules.Warehouse;

public sealed partial class WarehouseWorkflowService
{
    public async Task<GoodsReceiptDto> ReceiveInboundGoodsAsync(
        ReceiveInboundGoodsInput input,
        string actor,
        CancellationToken ct,
        string? supplierSite = null
    )
    {
        var receivingCode = supplierSite ?? DefaultWarehouseCode;
        if (input.Lines.Count == 0)
            throw new WarehouseValidationException(nameof(input.Lines), "Include at least one received item line.");

        var linkedRef = input.LinkedReference.Trim();
        // SupplierPortalService validates the outstanding quantities and updates the
        // supplier concurrency token in this same unit of work before we save.
        var issued = supplierSite is null
            ? null
            : await db
                .SupplierOrders.AsNoTracking()
                .Include(s => s.Revision)
                    .ThenInclude(r => r.Lines)
                .SingleOrDefaultAsync(
                    s =>
                        s.Revision.Reference == linkedRef
                        && s.WarehouseCode == supplierSite
                        && s.Response == "Accepted",
                    ct
                );
        var rpl = await db.WarehouseReplenishmentRequests.FirstOrDefaultAsync(
            r => r.WarehouseCode == receivingCode && r.ReplenishmentCode == linkedRef,
            ct
        );

        var stockItems = await db
            .WarehouseStockItems.Include(s => s.ShelfLocation)
            .Where(s => s.WarehouseCode == receivingCode)
            .ToListAsync(ct);

        RequireState(
            issued is not null || (supplierSite is null && rpl is not null),
            "Use an accepted purchase order or an existing replenishment reference."
        );
        RequireState(
            input.Lines.Select(l => l.Sku.Trim()).Distinct(StringComparer.OrdinalIgnoreCase).Count()
                == input.Lines.Count,
            "Each SKU can appear only once per receipt."
        );
        if (issued is null)
        {
            RequireState(rpl!.Status != "Received", "This replenishment was already received.");
            RequireState(
                input.Lines.All(l => l.ReceivedQty <= l.OrderedQty),
                "Check the ordered and received quantities."
            );
        }

        var totalReceived = 0;
        var summaryNames = new List<string>();
        var receiptLines = new List<WarehouseGoodsReceiptLine>();

        foreach (var line in input.Lines)
        {
            RequireState(
                totalReceived <= int.MaxValue - line.ReceivedQty,
                "Receipt quantity exceeds the supported range."
            );
            totalReceived += line.ReceivedQty;

            var stock = stockItems.FirstOrDefault(s =>
                string.Equals(s.Sku, line.Sku.Trim(), StringComparison.OrdinalIgnoreCase)
            );
            if (stock is null && supplierSite is null)
                throw new WarehouseValidationException("sku", "No stock record exists for this SKU.");
            if (stock is not null)
            {
                if (issued is null)
                    line.ProductName = stock.Name;
                RequireState(
                    stock.StockQty <= int.MaxValue - line.ReceivedQty,
                    "Stock quantity exceeds the supported range."
                );
                stock.StockQty += line.ReceivedQty;
                if (!string.IsNullOrWhiteSpace(line.BatchNumber))
                    stock.BatchNumber = line.BatchNumber.Trim();
                stock.UpdatedAtUtc = DateTimeOffset.UtcNow;
                stock.Version++;
                if (stock.ShelfLocation is not null)
                {
                    stock.ShelfLocation.Status = WarehouseShelfRules.Occupied;
                    stock.ShelfLocation.Version++;
                }
            }

            summaryNames.Add(line.ProductName.Trim());
            receiptLines.Add(
                new WarehouseGoodsReceiptLine
                {
                    Id = Guid.NewGuid(),
                    Sku = line.Sku.Trim().ToUpperInvariant(),
                    ProductName = line.ProductName.Trim(),
                    OrderedQty = line.OrderedQty > 0 ? line.OrderedQty : line.ReceivedQty,
                    ReceivedQty = line.ReceivedQty,
                }
            );
        }

        var partial = input.Lines.Any(l => l.OrderedQty > 0 && l.ReceivedQty < l.OrderedQty);
        if (issued is not null)
        {
            var prior = await db
                .WarehouseGoodsReceipts.AsNoTracking()
                .Include(g => g.Lines)
                .Where(g => g.PurchaseOrderId == issued.PurchaseOrderId && g.WarehouseCode == receivingCode)
                .ToListAsync(ct);
            var received = prior
                .Where(g => g.ReceivedAtUtc >= issued.IssuedAt)
                .SelectMany(g => g.Lines)
                .Concat(receiptLines)
                .ToList();
            partial = issued.Revision.Lines.Any(line =>
                received
                    .Where(l => string.Equals(l.Sku, line.ProductCodeSnapshot, StringComparison.OrdinalIgnoreCase))
                    .Sum(l => l.ReceivedQty) < line.Quantity
            );
        }
        var status = partial ? "Partially Received" : "Received";
        var receiptCode = "RCV-" + Guid.NewGuid().ToString("N")[..16];
        var dateLabel = DateTimeOffset.UtcNow.ToLocalTime().ToString("dd MMM yyyy");

        var receipt = new WarehouseGoodsReceipt
        {
            Id = Guid.NewGuid(),
            WarehouseCode = receivingCode,
            ReceiptCode = receiptCode,
            PurchaseOrderId = issued?.PurchaseOrderId,
            LinkedReference = linkedRef,
            SupplierName = input.SupplierName.Trim(),
            ItemsSummary = SummarizeItems(summaryNames),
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

        AddAudit(
            "Receipt",
            receiptCode,
            $"Received {totalReceived} units ({linkedRef}) from {receipt.SupplierName}.",
            actor,
            receivingCode
        );
        AddNotification(
            "All",
            $"Goods Received ({receiptCode})",
            $"Checked in {totalReceived} units against {linkedRef}.",
            "green",
            "✓",
            "#16a34a",
            "requests"
        );
        await db.SaveChangesAsync(ct);

        return WarehouseDtoMapper.ToDto(receipt);
    }

    /// <summary>The first two products by name and the number of other products, for example "Rice, Tea (+3)".</summary>
    private static string SummarizeItems(List<string> productNames)
    {
        var others = productNames.Count > 2 ? $" (+{productNames.Count - 2})" : "";
        var names = string.Join(", ", productNames.Take(2));
        return Limit(names, WarehouseLimits.ReceiptSummaryLength - others.Length) + others;
    }
}
