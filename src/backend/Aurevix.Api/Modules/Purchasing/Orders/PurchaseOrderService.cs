using Aurevix.Api.Data;
using Aurevix.Api.Modules.Purchasing.Orders.Contracts;
using Microsoft.EntityFrameworkCore;

namespace Aurevix.Api.Modules.Purchasing.Orders;

public sealed class PurchaseOrderNotFoundException : Exception { }
public sealed class PurchaseOrderNotDraftException : Exception { }
public sealed class PurchasingReferenceUnavailableException : Exception { }
public sealed class PurchaseOrderValidationException(IDictionary<string, string[]> errors) : Exception
{
    public IDictionary<string, string[]> Errors { get; } = errors;
}

public sealed class PurchaseOrderService(ApplicationDbContext database, IPurchasingReferenceCatalog references, TimeProvider clock)
{
    public PurchasingReferenceChoices GetChoices()
    {
        if (!references.IsAvailable) throw new PurchasingReferenceUnavailableException();
        return references.GetChoices();
    }

    public async Task<IReadOnlyList<PurchaseOrderResponse>> GetDraftsAsync(string userId, CancellationToken cancellationToken)
    {
        var orders = await database.PurchaseOrders.AsNoTracking().Include(order => order.Lines)
            .Where(order => order.CreatedByUserId == userId && order.Status == PurchaseOrder.DraftStatus)
            .ToListAsync(cancellationToken);
        return orders.Select(ToResponse).ToArray();
    }

    public async Task<PurchaseOrderResponse> GetDraftAsync(Guid id, string userId, CancellationToken cancellationToken)
    {
        var order = await FindOwnedAsync(id, userId, cancellationToken);
        if (order.Status != PurchaseOrder.DraftStatus) throw new PurchaseOrderNotDraftException();
        return ToResponse(order);
    }

    public async Task<PurchaseOrderResponse> CreateDraftAsync(string userId, DraftPurchaseOrderRequest request, CancellationToken cancellationToken)
    {
        var resolved = ValidateAndResolve(request);
        var now = clock.GetUtcNow();
        var order = new PurchaseOrder
        {
            Id = Guid.NewGuid(),
            Reference = $"POD-{Guid.NewGuid():N}"[..16].ToUpperInvariant(),
            Status = PurchaseOrder.DraftStatus,
            SupplierId = resolved.Supplier.Id,
            SupplierNameSnapshot = resolved.Supplier.Name,
            WarehouseId = resolved.Warehouse.Id,
            WarehouseNameSnapshot = resolved.Warehouse.Name,
            ExpectedDeliveryDate = request.ExpectedDeliveryDate,
            Notes = CleanNotes(request.Notes),
            CreatedByUserId = userId,
            CreatedAtUtc = now,
            UpdatedAtUtc = now,
            Revision = 1,
            Lines = resolved.Lines.Select(line => new PurchaseOrderLine
            {
                Id = Guid.NewGuid(), ProductId = line.Product.Id, ProductCodeSnapshot = line.Product.Code,
                ProductNameSnapshot = line.Product.Name, UnitSnapshot = line.Product.Unit, Quantity = line.Quantity
            }).ToList()
        };
        await using var transaction = await database.Database.BeginTransactionAsync(cancellationToken);
        database.PurchaseOrders.Add(order);
        await database.SaveChangesAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);
        return ToResponse(order);
    }

    public async Task<PurchaseOrderResponse> UpdateDraftAsync(Guid id, string userId, int revision,
        DraftPurchaseOrderRequest request, CancellationToken cancellationToken)
    {
        var resolved = ValidateAndResolve(request);
        var order = await FindOwnedAsync(id, userId, cancellationToken);
        if (order.Status != PurchaseOrder.DraftStatus) throw new PurchaseOrderNotDraftException();
        if (order.Revision != revision) throw new DbUpdateConcurrencyException("Draft has changed since it was loaded.");

        var now = clock.GetUtcNow();
        await using var transaction = await database.Database.BeginTransactionAsync(cancellationToken);
        order.SupplierId = resolved.Supplier.Id;
        order.SupplierNameSnapshot = resolved.Supplier.Name;
        order.WarehouseId = resolved.Warehouse.Id;
        order.WarehouseNameSnapshot = resolved.Warehouse.Name;
        order.ExpectedDeliveryDate = request.ExpectedDeliveryDate;
        order.Notes = CleanNotes(request.Notes);
        order.UpdatedAtUtc = now;
        order.Revision++;
        order.Lines.Clear();
        foreach (var line in resolved.Lines)
        {
            var replacementLine = new PurchaseOrderLine
            {
                Id = Guid.NewGuid(), PurchaseOrderId = order.Id, ProductId = line.Product.Id,
                ProductCodeSnapshot = line.Product.Code, ProductNameSnapshot = line.Product.Name,
                UnitSnapshot = line.Product.Unit, Quantity = line.Quantity
            };
            order.Lines.Add(replacementLine);
            database.PurchaseOrderLines.Add(replacementLine);
        }
        try { await database.SaveChangesAsync(cancellationToken); }
        catch (DbUpdateConcurrencyException) { throw; }
        await transaction.CommitAsync(cancellationToken);
        return ToResponse(order);
    }

    private async Task<PurchaseOrder> FindOwnedAsync(Guid id, string userId, CancellationToken cancellationToken)
    {
        var order = await database.PurchaseOrders.Include(item => item.Lines)
            .FirstOrDefaultAsync(item => item.Id == id && item.CreatedByUserId == userId, cancellationToken);
        return order ?? throw new PurchaseOrderNotFoundException();
    }

    private (SupplierChoice Supplier, WarehouseChoice Warehouse, List<(ProductChoice Product, int Quantity)> Lines)
        ValidateAndResolve(DraftPurchaseOrderRequest request)
    {
        if (!references.IsAvailable) throw new PurchasingReferenceUnavailableException();
        var errors = new Dictionary<string, string[]>();
        if (!references.TryGetSupplier(request.SupplierId, out var supplier)) errors["supplierId"] = ["Select an active supplier."];
        if (!references.TryGetWarehouse(request.WarehouseId, out var warehouse)) errors["warehouseId"] = ["Select an active warehouse."];
        if (request.Lines is null || request.Lines.Count is < 1 or > 50) errors["lines"] = ["Add between 1 and 50 product lines."];
        var resolvedLines = new List<(ProductChoice Product, int Quantity)>();
        if (request.Lines is not null)
            for (var i = 0; i < request.Lines.Count; i++)
            {
                var line = request.Lines[i];
                if (line.Quantity is < 1 or > 1_000_000) errors[$"lines[{i}].quantity"] = ["Quantity must be between 1 and 1,000,000."];
                if (!references.TryGetProduct(line.ProductId, out var product)) errors[$"lines[{i}].productId"] = ["Select an active product."];
                else resolvedLines.Add((product, line.Quantity));
            }
        if (request.Notes?.Length > 2000) errors["notes"] = ["Notes may not exceed 2,000 characters."];
        if (errors.Count > 0) throw new PurchaseOrderValidationException(errors);
        return (supplier!, warehouse!, resolvedLines);
    }

    private static string? CleanNotes(string? value) => string.IsNullOrWhiteSpace(value) ? null : value.Trim();

    private PurchaseOrderResponse ToResponse(PurchaseOrder order) => new()
    {
        Id = order.Id, Reference = order.Reference, Status = order.Status,
        Supplier = new(order.SupplierId, order.SupplierNameSnapshot, true),
        Warehouse = new(order.WarehouseId, order.WarehouseNameSnapshot, true),
        ExpectedDeliveryDate = order.ExpectedDeliveryDate, Notes = order.Notes,
        CreatedAtUtc = order.CreatedAtUtc, UpdatedAtUtc = order.UpdatedAtUtc, Revision = order.Revision,
        Lines = order.Lines.Select(line => new PurchaseOrderLineResponse
        {
            Id = line.Id, ProductId = line.ProductId, ProductCode = line.ProductCodeSnapshot,
            ProductName = line.ProductNameSnapshot, Unit = line.UnitSnapshot, Quantity = line.Quantity
        }).ToArray()
    };
}
