using Aurevix.Api.Data;
using Aurevix.Api.Modules.Purchasing.Orders.Contracts;
using Microsoft.EntityFrameworkCore;

namespace Aurevix.Api.Modules.Purchasing.Orders;

public sealed class PurchaseOrderNotFoundException : Exception { }

public sealed class PurchaseOrderNotDraftException : Exception { }

public sealed class PurchaseOrderActorNotFoundException : Exception { }

public sealed class PurchasingReferenceUnavailableException : Exception { }

/// <summary>
/// Creates, reads and updates draft purchase orders. The rules for valid input are in
/// PurchaseOrderValidator, and the history records are built in PurchaseOrderRevisionMapper.
/// </summary>
public sealed class PurchaseOrderService(
    ApplicationDbContext database,
    IPurchasingReferenceCatalog references,
    TimeProvider clock
)
{
    public PurchasingReferenceChoices GetChoices()
    {
        if (!references.IsAvailable)
            throw new PurchasingReferenceUnavailableException();
        return references.GetChoices();
    }

    public async Task<IReadOnlyList<PurchaseOrderResponse>> GetDraftsAsync(
        string userId,
        CancellationToken cancellationToken
    )
    {
        // A supplier order exists after a draft is issued. From then on it is no longer an editable draft.
        var orders = await database
            .PurchaseOrders.AsNoTracking()
            .Include(order => order.Lines)
            .Where(order =>
                order.CreatedByUserId == userId
                && order.Status == PurchaseOrder.DraftStatus
                && !database.SupplierOrders.Any(supplierOrder => supplierOrder.PurchaseOrderId == order.Id)
            )
            .ToListAsync(cancellationToken);
        return orders.Select(ToResponse).ToArray();
    }

    public async Task<PurchaseOrderResponse> GetDraftAsync(Guid id, string userId, CancellationToken cancellationToken)
    {
        var order = await FindOwnedAsync(id, userId, cancellationToken);
        await EnsureEditableDraftAsync(order, cancellationToken);
        return ToResponse(order);
    }

    public async Task<IReadOnlyList<PurchaseOrderRevisionResponse>> GetDraftHistoryAsync(
        Guid id,
        string userId,
        CancellationToken cancellationToken
    )
    {
        var ownedDraftExists = await database
            .PurchaseOrders.AsNoTracking()
            .AnyAsync(
                order => order.Id == id && order.CreatedByUserId == userId && order.Status == PurchaseOrder.DraftStatus,
                cancellationToken
            );
        if (!ownedDraftExists)
            throw new PurchaseOrderNotFoundException();

        var revisions = await database
            .PurchaseOrderRevisions.AsNoTracking()
            .Include(revision => revision.Lines)
            .Where(revision => revision.PurchaseOrderId == id)
            .OrderBy(revision => revision.Revision)
            .ToListAsync(cancellationToken);

        // Each revision is compared with the one before it to describe what the user changed.
        var responses = new List<PurchaseOrderRevisionResponse>(revisions.Count);
        PurchaseOrderRevision? previous = null;
        foreach (var revision in revisions)
        {
            responses.Add(PurchaseOrderRevisionMapper.ToRevisionResponse(revision, previous));
            previous = revision;
        }
        return responses;
    }

    public async Task<PurchaseOrderResponse> CreateDraftAsync(
        string userId,
        DraftPurchaseOrderRequest request,
        CancellationToken cancellationToken
    )
    {
        var draft = ValidateRequest(request);
        var now = clock.GetUtcNow().ToUniversalTime();
        var username = await GetActorUsernameAsync(userId, cancellationToken);
        var orderId = Guid.NewGuid();
        var order = new PurchaseOrder
        {
            Id = orderId,
            Reference = $"POD-{Guid.NewGuid():N}"[..16].ToUpperInvariant(),
            Status = PurchaseOrder.DraftStatus,
            CreatedByUserId = userId,
            CreatedAtUtc = now,
            UpdatedAtUtc = now,
            Revision = 1,
            Lines = CreateLines(orderId, draft.Lines),
        };
        CopyDetails(draft, request.ExpectedDeliveryDate, order);

        // The draft and its first history record are saved together, or not at all.
        await using var transaction = await database.Database.BeginTransactionAsync(cancellationToken);
        database.PurchaseOrders.Add(order);
        database.PurchaseOrderRevisions.Add(PurchaseOrderRevisionMapper.CreateRevision(order, userId, username, now));
        await database.SaveChangesAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);
        return ToResponse(order);
    }

    public async Task<PurchaseOrderResponse> UpdateDraftAsync(
        Guid id,
        string userId,
        int revision,
        DraftPurchaseOrderRequest request,
        CancellationToken cancellationToken
    )
    {
        var draft = ValidateRequest(request);
        var order = await FindOwnedAsync(id, userId, cancellationToken);
        await EnsureEditableDraftAsync(order, cancellationToken);
        // Reject a stale revision, so one browser tab cannot overwrite a newer edit. The API answers 409.
        // Two saves at the same moment are caught by the Revision concurrency token in SaveChangesAsync.
        if (order.Revision != revision)
            throw new DbUpdateConcurrencyException("Draft has changed since it was loaded.");

        var now = clock.GetUtcNow().ToUniversalTime();
        var username = await GetActorUsernameAsync(userId, cancellationToken);
        await using var transaction = await database.Database.BeginTransactionAsync(cancellationToken);
        CopyDetails(draft, request.ExpectedDeliveryDate, order);
        order.UpdatedAtUtc = now;
        order.Revision++;
        order.Lines.Clear();
        foreach (var line in CreateLines(order.Id, draft.Lines))
        {
            order.Lines.Add(line);
            // The new line already has an ID, so EF Core would treat it as an existing row without this Add.
            database.PurchaseOrderLines.Add(line);
        }
        database.PurchaseOrderRevisions.Add(PurchaseOrderRevisionMapper.CreateRevision(order, userId, username, now));
        await database.SaveChangesAsync(cancellationToken);
        // The row update now holds the same lock as publication. Roll back if issuance won the race.
        await EnsureNotIssuedAsync(id, cancellationToken);
        await transaction.CommitAsync(cancellationToken);
        return ToResponse(order);
    }

    private ValidatedDraft ValidateRequest(DraftPurchaseOrderRequest request)
    {
        if (!references.IsAvailable)
            throw new PurchasingReferenceUnavailableException();
        return PurchaseOrderValidator.Validate(request, references, BusinessCalendar.Today(clock));
    }

    // Another manager's draft gives the same "not found" result as a missing one, so its existence is not revealed.
    private async Task<PurchaseOrder> FindOwnedAsync(Guid id, string userId, CancellationToken cancellationToken)
    {
        var order = await database
            .PurchaseOrders.Include(item => item.Lines)
            .FirstOrDefaultAsync(item => item.Id == id && item.CreatedByUserId == userId, cancellationToken);
        return order ?? throw new PurchaseOrderNotFoundException();
    }

    private async Task EnsureEditableDraftAsync(PurchaseOrder order, CancellationToken cancellationToken)
    {
        if (order.Status != PurchaseOrder.DraftStatus)
            throw new PurchaseOrderNotDraftException();
        await EnsureNotIssuedAsync(order.Id, cancellationToken);
    }

    private async Task EnsureNotIssuedAsync(Guid id, CancellationToken cancellationToken)
    {
        if (
            await database.SupplierOrders.AnyAsync(
                supplierOrder => supplierOrder.PurchaseOrderId == id,
                cancellationToken
            )
        )
            throw new PurchaseOrderNotDraftException();
    }

    private async Task<string> GetActorUsernameAsync(string userId, CancellationToken cancellationToken) =>
        await database
            .Users.AsNoTracking()
            .Where(user => user.Id == userId)
            .Select(user => user.UserName)
            .SingleOrDefaultAsync(cancellationToken)
        ?? throw new PurchaseOrderActorNotFoundException();

    // Names are saved as snapshots, so an old order still shows the names used when it was saved.
    private static void CopyDetails(ValidatedDraft draft, DateOnly? expectedDeliveryDate, PurchaseOrder order)
    {
        order.SupplierId = draft.Supplier.Id;
        order.SupplierNameSnapshot = draft.Supplier.Name;
        order.WarehouseId = draft.Warehouse.Id;
        order.WarehouseNameSnapshot = draft.Warehouse.Name;
        order.ExpectedDeliveryDate = expectedDeliveryDate;
        order.Notes = draft.Notes;
    }

    private static List<PurchaseOrderLine> CreateLines(Guid orderId, IReadOnlyList<ValidatedDraftLine> lines) =>
        lines
            .Select(line => new PurchaseOrderLine
            {
                Id = Guid.NewGuid(),
                PurchaseOrderId = orderId,
                ProductId = line.Product.Id,
                ProductCodeSnapshot = line.Product.Code,
                ProductNameSnapshot = line.Product.Name,
                UnitSnapshot = line.Product.Unit,
                Quantity = line.Quantity,
            })
            .ToList();

    private static PurchaseOrderResponse ToResponse(PurchaseOrder order) =>
        new()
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
            Lines = order
                .Lines.Select(line => new PurchaseOrderLineResponse
                {
                    Id = line.Id,
                    ProductId = line.ProductId,
                    ProductCode = line.ProductCodeSnapshot,
                    ProductName = line.ProductNameSnapshot,
                    Unit = line.UnitSnapshot,
                    Quantity = line.Quantity,
                })
                .ToArray(),
        };
}
