using Aurevix.Api.Modules.Purchasing.Orders.Contracts;

namespace Aurevix.Api.Modules.Purchasing.Orders;

/// <summary>
/// Copies a draft into a permanent history record and describes what changed between two records.
/// History records are only added. ApplicationDbContext rejects any change or delete.
/// </summary>
public static class PurchaseOrderRevisionMapper
{
    /// <summary>Copies every value, so later edits to the draft cannot change its history.</summary>
    public static PurchaseOrderRevision CreateRevision(
        PurchaseOrder order,
        string userId,
        string username,
        DateTimeOffset changedAtUtc
    ) =>
        new()
        {
            Id = Guid.NewGuid(),
            PurchaseOrderId = order.Id,
            Reference = order.Reference,
            Revision = order.Revision,
            Status = order.Status,
            SupplierId = order.SupplierId,
            SupplierNameSnapshot = order.SupplierNameSnapshot,
            WarehouseId = order.WarehouseId,
            WarehouseNameSnapshot = order.WarehouseNameSnapshot,
            OrderCreatedAtUtc = order.CreatedAtUtc.ToUniversalTime(),
            CreatedByUserId = order.CreatedByUserId,
            ExpectedDeliveryDate = order.ExpectedDeliveryDate,
            Notes = order.Notes,
            ChangedByUserId = userId,
            ChangedByUsernameSnapshot = username,
            ChangedAtUtc = changedAtUtc,
            Lines = order
                .Lines.Select(
                    (line, index) =>
                        new PurchaseOrderRevisionLine
                        {
                            Id = Guid.NewGuid(),
                            LineNumber = index + 1,
                            ProductId = line.ProductId,
                            ProductCodeSnapshot = line.ProductCodeSnapshot,
                            ProductNameSnapshot = line.ProductNameSnapshot,
                            UnitSnapshot = line.UnitSnapshot,
                            Quantity = line.Quantity,
                        }
                )
                .ToList(),
        };

    public static PurchaseOrderRevisionResponse ToRevisionResponse(
        PurchaseOrderRevision revision,
        PurchaseOrderRevision? previous
    )
    {
        var changes = DescribeChanges(revision, previous);
        return new PurchaseOrderRevisionResponse
        {
            Id = revision.Id,
            PurchaseOrderId = revision.PurchaseOrderId,
            Reference = revision.Reference,
            Revision = revision.Revision,
            Status = revision.Status,
            SupplierId = revision.SupplierId,
            SupplierName = revision.SupplierNameSnapshot,
            WarehouseId = revision.WarehouseId,
            WarehouseName = revision.WarehouseNameSnapshot,
            OrderCreatedAtUtc = revision.OrderCreatedAtUtc,
            ExpectedDeliveryDate = revision.ExpectedDeliveryDate,
            Notes = revision.Notes,
            ChangedByUsername = revision.ChangedByUsernameSnapshot,
            ChangedAtUtc = revision.ChangedAtUtc,
            Changes = changes,
            Lines = revision
                .Lines.OrderBy(line => line.LineNumber)
                .Select(line => new PurchaseOrderRevisionLineResponse
                {
                    LineNumber = line.LineNumber,
                    ProductId = line.ProductId,
                    ProductCode = line.ProductCodeSnapshot,
                    ProductName = line.ProductNameSnapshot,
                    Unit = line.UnitSnapshot,
                    Quantity = line.Quantity,
                })
                .ToArray(),
        };
    }

    /// <summary>Lists the changed parts of a draft in the words shown on the history page.</summary>
    public static IReadOnlyList<string> DescribeChanges(PurchaseOrderRevision current, PurchaseOrderRevision? previous)
    {
        if (previous is null)
            return
            [
                current.Revision == 1
                    ? "Draft created"
                    : "First captured revision; earlier revisions were not recorded",
            ];

        var changes = new List<string>();
        if (current.SupplierId != previous.SupplierId || current.SupplierNameSnapshot != previous.SupplierNameSnapshot)
            changes.Add("Supplier changed");
        if (
            current.WarehouseId != previous.WarehouseId
            || current.WarehouseNameSnapshot != previous.WarehouseNameSnapshot
        )
            changes.Add("Destination warehouse changed");
        if (current.ExpectedDeliveryDate != previous.ExpectedDeliveryDate)
            changes.Add("Expected delivery date changed");
        if (current.Notes != previous.Notes)
            changes.Add("Notes changed");
        if (!SameLines(current.Lines, previous.Lines))
            changes.Add("Product lines or quantities changed");
        return changes.Count == 0 ? ["Draft saved; no tracked field differences"] : changes;
    }

    private static bool SameLines(
        IReadOnlyCollection<PurchaseOrderRevisionLine> left,
        IReadOnlyCollection<PurchaseOrderRevisionLine> right
    ) =>
        left.OrderBy(line => line.LineNumber)
            .Select(LineSignature)
            .SequenceEqual(right.OrderBy(line => line.LineNumber).Select(LineSignature));

    private static (int Number, string ProductId, string Code, string Name, string Unit, int Quantity) LineSignature(
        PurchaseOrderRevisionLine line
    ) =>
        (
            line.LineNumber,
            line.ProductId,
            line.ProductCodeSnapshot,
            line.ProductNameSnapshot,
            line.UnitSnapshot,
            line.Quantity
        );
}
