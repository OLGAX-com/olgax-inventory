using Aurevix.Api.Data;
using Aurevix.Api.Modules.Purchasing.Orders.Contracts;
using Microsoft.EntityFrameworkCore;

namespace Aurevix.Api.Modules.Purchasing.Orders;

public sealed class PurchaseOrderNotFoundException : Exception { }
public sealed class PurchaseOrderNotDraftException : Exception { }
public sealed class PurchaseOrderActorNotFoundException : Exception { }
public sealed class PurchasingReferenceUnavailableException : Exception { }
public sealed class PurchaseOrderValidationException(IDictionary<string, string[]> errors) : Exception
{
    public IDictionary<string, string[]> Errors { get; } = errors;
}

public sealed class PurchaseOrderService(
    ApplicationDbContext database,
    IPurchasingReferenceCatalog references,
    TimeProvider clock)
{
    public PurchasingReferenceChoices GetChoices()
    {
        if (!references.IsAvailable) throw new PurchasingReferenceUnavailableException();
        return references.GetChoices();
    }

    public async Task<IReadOnlyList<PurchaseOrderResponse>> GetDraftsAsync(string userId, CancellationToken cancellationToken)
    {
        var orders = await database.PurchaseOrders.AsNoTracking().Include(order => order.Lines)
            .Where(order => order.CreatedByUserId == userId && order.Status == PurchaseOrder.DraftStatus &&
                !database.SupplierOrders.Any(s => s.PurchaseOrderId == order.Id))
            .ToListAsync(cancellationToken);
        return orders.Select(ToResponse).ToArray();
    }

    public async Task<PurchaseOrderResponse> GetDraftAsync(Guid id, string userId, CancellationToken cancellationToken)
    {
        var order = await FindOwnedAsync(id, userId, cancellationToken);
        if (order.Status != PurchaseOrder.DraftStatus ||
            await database.SupplierOrders.AnyAsync(s => s.PurchaseOrderId == id, cancellationToken))
            throw new PurchaseOrderNotDraftException();
        return ToResponse(order);
    }

    public async Task<IReadOnlyList<PurchaseOrderRevisionResponse>> GetDraftHistoryAsync(
        Guid id, string userId, CancellationToken cancellationToken)
    {
        var ownedDraftExists = await database.PurchaseOrders.AsNoTracking()
            .AnyAsync(order => order.Id == id && order.CreatedByUserId == userId &&
                order.Status == PurchaseOrder.DraftStatus, cancellationToken);
        if (!ownedDraftExists) throw new PurchaseOrderNotFoundException();

        var revisions = await database.PurchaseOrderRevisions.AsNoTracking()
            .Include(revision => revision.Lines)
            .Where(revision => revision.PurchaseOrderId == id)
            .OrderBy(revision => revision.Revision)
            .ToListAsync(cancellationToken);
        var responses = new List<PurchaseOrderRevisionResponse>(revisions.Count);
        PurchaseOrderRevision? previous = null;
        foreach (var revision in revisions)
        {
            responses.Add(ToRevisionResponse(revision, previous));
            previous = revision;
        }
        return responses;
    }

    public async Task<PurchaseOrderResponse> CreateDraftAsync(string userId, DraftPurchaseOrderRequest request,
        CancellationToken cancellationToken)
    {
        var resolved = ValidateAndResolve(request);
        var now = clock.GetUtcNow().ToUniversalTime();
        var username = await GetActorUsernameAsync(userId, cancellationToken);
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
                Id = Guid.NewGuid(),
                ProductId = line.Product.Id,
                ProductCodeSnapshot = line.Product.Code,
                ProductNameSnapshot = line.Product.Name,
                UnitSnapshot = line.Product.Unit,
                Quantity = line.Quantity
            }).ToList()
        };
        await using var transaction = await database.Database.BeginTransactionAsync(cancellationToken);
        database.PurchaseOrders.Add(order);
        database.PurchaseOrderRevisions.Add(CreateRevision(order, userId, username, now));
        await database.SaveChangesAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);
        return ToResponse(order);
    }

    public async Task<PurchaseOrderResponse> UpdateDraftAsync(Guid id, string userId, int revision,
        DraftPurchaseOrderRequest request, CancellationToken cancellationToken)
    {
        var resolved = ValidateAndResolve(request);
        var order = await FindOwnedAsync(id, userId, cancellationToken);
        if (order.Status != PurchaseOrder.DraftStatus ||
            await database.SupplierOrders.AnyAsync(s => s.PurchaseOrderId == id, cancellationToken))
            throw new PurchaseOrderNotDraftException();
        if (order.Revision != revision) throw new DbUpdateConcurrencyException("Draft has changed since it was loaded.");

        var now = clock.GetUtcNow().ToUniversalTime();
        var username = await GetActorUsernameAsync(userId, cancellationToken);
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
                Id = Guid.NewGuid(),
                PurchaseOrderId = order.Id,
                ProductId = line.Product.Id,
                ProductCodeSnapshot = line.Product.Code,
                ProductNameSnapshot = line.Product.Name,
                UnitSnapshot = line.Product.Unit,
                Quantity = line.Quantity
            };
            order.Lines.Add(replacementLine);
            database.PurchaseOrderLines.Add(replacementLine);
        }
        database.PurchaseOrderRevisions.Add(CreateRevision(order, userId, username, now));
        try { await database.SaveChangesAsync(cancellationToken); }
        catch (DbUpdateConcurrencyException) { throw; }
        // The row update now holds the same lock as publication. Roll back if issuance won the race.
        if (await database.SupplierOrders.AnyAsync(s => s.PurchaseOrderId == id, cancellationToken))
            throw new PurchaseOrderNotDraftException();
        await transaction.CommitAsync(cancellationToken);
        return ToResponse(order);
    }

    private async Task<PurchaseOrder> FindOwnedAsync(Guid id, string userId, CancellationToken cancellationToken)
    {
        var order = await database.PurchaseOrders.Include(item => item.Lines)
            .FirstOrDefaultAsync(item => item.Id == id && item.CreatedByUserId == userId, cancellationToken);
        return order ?? throw new PurchaseOrderNotFoundException();
    }

    private async Task<string> GetActorUsernameAsync(string userId, CancellationToken cancellationToken) =>
        await database.Users.AsNoTracking().Where(user => user.Id == userId).Select(user => user.UserName)
            .SingleOrDefaultAsync(cancellationToken)
        ?? throw new PurchaseOrderActorNotFoundException();

    private static PurchaseOrderRevision CreateRevision(PurchaseOrder order, string userId, string username,
        DateTimeOffset changedAtUtc) => new()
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
            Lines = order.Lines.Select((line, index) => new PurchaseOrderRevisionLine
            {
                Id = Guid.NewGuid(),
                LineNumber = index + 1,
                ProductId = line.ProductId,
                ProductCodeSnapshot = line.ProductCodeSnapshot,
                ProductNameSnapshot = line.ProductNameSnapshot,
                UnitSnapshot = line.UnitSnapshot,
                Quantity = line.Quantity,
            }).ToList(),
        };

    private static PurchaseOrderRevisionResponse ToRevisionResponse(PurchaseOrderRevision revision,
        PurchaseOrderRevision? previous)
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
            Lines = revision.Lines.OrderBy(line => line.LineNumber).Select(line => new PurchaseOrderRevisionLineResponse
            {
                LineNumber = line.LineNumber,
                ProductId = line.ProductId,
                ProductCode = line.ProductCodeSnapshot,
                ProductName = line.ProductNameSnapshot,
                Unit = line.UnitSnapshot,
                Quantity = line.Quantity,
            }).ToArray(),
        };
    }

    private static IReadOnlyList<string> DescribeChanges(PurchaseOrderRevision current, PurchaseOrderRevision? previous)
    {
        if (previous is null)
            return [current.Revision == 1 ? "Draft created" : "First captured revision; earlier revisions were not recorded"];

        var changes = new List<string>();
        if (current.SupplierId != previous.SupplierId || current.SupplierNameSnapshot != previous.SupplierNameSnapshot)
            changes.Add("Supplier changed");
        if (current.WarehouseId != previous.WarehouseId || current.WarehouseNameSnapshot != previous.WarehouseNameSnapshot)
            changes.Add("Destination warehouse changed");
        if (current.ExpectedDeliveryDate != previous.ExpectedDeliveryDate)
            changes.Add("Expected delivery date changed");
        if (current.Notes != previous.Notes)
            changes.Add("Notes changed");
        if (!SameLines(current.Lines, previous.Lines))
            changes.Add("Product lines or quantities changed");
        return changes.Count == 0 ? ["Draft saved; no tracked field differences"] : changes;
    }

    private static bool SameLines(IReadOnlyCollection<PurchaseOrderRevisionLine> left,
        IReadOnlyCollection<PurchaseOrderRevisionLine> right) =>
        left.OrderBy(line => line.LineNumber).Select(LineSignature)
            .SequenceEqual(right.OrderBy(line => line.LineNumber).Select(LineSignature));

    private static (int Number, string ProductId, string Code, string Name, string Unit, int Quantity) LineSignature(
        PurchaseOrderRevisionLine line) =>
        (line.LineNumber, line.ProductId, line.ProductCodeSnapshot, line.ProductNameSnapshot, line.UnitSnapshot, line.Quantity);

    private (SupplierChoice Supplier, WarehouseChoice Warehouse, List<(ProductChoice Product, int Quantity)> Lines)
        ValidateAndResolve(DraftPurchaseOrderRequest request)
    {
        if (!references.IsAvailable) throw new PurchasingReferenceUnavailableException();
        var errors = new Dictionary<string, string[]>();
        if (!references.TryGetSupplier(request.SupplierId, out var supplier))
            errors["supplierId"] = ["Select an active supplier."];
        if (!references.TryGetWarehouse(request.WarehouseId, out var warehouse))
            errors["warehouseId"] = ["Select an active warehouse."];
        // Only new input is checked. Older drafts keep their saved date and can still be opened and corrected.
        if (request.ExpectedDeliveryDate < BusinessCalendar.Today(clock))
            errors["expectedDeliveryDate"] = ["Expected delivery date cannot be in the past."];
        if (request.Lines is null || request.Lines.Count is < 1 or > 50)
            errors["lines"] = ["Add between 1 and 50 product lines."];
        var resolvedLines = new List<(ProductChoice Product, int Quantity)>();
        // An order can be issued only when each product appears once, so stop duplicates before saving.
        var productIds = new HashSet<string>();
        if (request.Lines is not null)
            for (var i = 0; i < request.Lines.Count; i++)
            {
                var line = request.Lines[i];
                if (line.Quantity is < 1 or > 1_000_000)
                    errors[$"lines[{i}].quantity"] = ["Quantity must be between 1 and 1,000,000."];
                if (!references.TryGetProduct(line.ProductId, out var product))
                    errors[$"lines[{i}].productId"] = ["Select an active product."];
                else if (!productIds.Add(product.Id))
                    errors[$"lines[{i}].productId"] = ["This product is already in the order. Use one line for each product."];
                else
                    resolvedLines.Add((product, line.Quantity));
            }
        if (request.Notes?.Length > 2000)
            errors["notes"] = ["Notes may not exceed 2,000 characters."];
        if (errors.Count > 0) throw new PurchaseOrderValidationException(errors);
        return (supplier!, warehouse!, resolvedLines);
    }

    private static string? CleanNotes(string? value) => string.IsNullOrWhiteSpace(value) ? null : value.Trim();

    private PurchaseOrderResponse ToResponse(PurchaseOrder order) => new()
    {
        Id = order.Id,
        Reference = order.Reference,
        Status = order.Status,
        Supplier = new(order.SupplierId, order.SupplierNameSnapshot, true),
        Warehouse = new(order.WarehouseId, order.WarehouseNameSnapshot, true),
        ExpectedDeliveryDate = order.ExpectedDeliveryDate,
        Notes = order.Notes,
        CreatedAtUtc = order.CreatedAtUtc,
        UpdatedAtUtc = order.UpdatedAtUtc,
        Revision = order.Revision,
        Lines = order.Lines.Select(line => new PurchaseOrderLineResponse
        {
            Id = line.Id,
            ProductId = line.ProductId,
            ProductCode = line.ProductCodeSnapshot,
            ProductName = line.ProductNameSnapshot,
            Unit = line.UnitSnapshot,
            Quantity = line.Quantity
        }).ToArray()
    };
}
