using Aurevix.Api.Data;
using Aurevix.Api.Modules.Purchasing.Quotations.Contracts;
using Microsoft.EntityFrameworkCore;

namespace Aurevix.Api.Modules.Purchasing.Quotations;

public sealed class PurchasingQuotationNotFoundException : Exception;

public sealed class PurchasingQuotationActorNotFoundException : Exception;

/// <summary>
/// Stores quotations that a Purchasing Manager received outside AUREVIX. Each manager sees only their own
/// records. The rules for valid input are in PurchasingQuotationValidator.
/// </summary>
public sealed class PurchasingQuotationService(ApplicationDbContext database, TimeProvider clock)
{
    public async Task<IReadOnlyList<PurchasingQuotationResponse>> GetAsync(
        string userId,
        string? search,
        string? supplierId,
        string? productId,
        string? currency,
        CancellationToken cancellationToken
    )
    {
        var query = database
            .PurchasingQuotations.AsNoTracking()
            .Include(item => item.Lines)
            .Where(item => item.CreatedByUserId == userId);
        if (!string.IsNullOrWhiteSpace(supplierId))
            query = query.Where(item => item.SupplierExternalId == supplierId.Trim());
        if (!string.IsNullOrWhiteSpace(productId))
            query = query.Where(item => item.Lines.Any(line => line.ProductExternalId == productId.Trim()));
        if (!string.IsNullOrWhiteSpace(currency))
            query = query.Where(item => item.CurrencyCode == currency.Trim().ToUpperInvariant());
        if (!string.IsNullOrWhiteSpace(search))
        {
            var term = search.Trim().ToLowerInvariant();
            query = query.Where(item =>
                item.Reference.ToLower().Contains(term)
                || (item.ExternalQuotationReference != null && item.ExternalQuotationReference.ToLower().Contains(term))
                || item.SupplierExternalId.ToLower().Contains(term)
                || item.SupplierNameSnapshot.ToLower().Contains(term)
                || (item.Notes != null && item.Notes.ToLower().Contains(term))
                || item.Lines.Any(line =>
                    line.ProductExternalId.ToLower().Contains(term)
                    || line.ProductCodeSnapshot.ToLower().Contains(term)
                    || line.ProductNameSnapshot.ToLower().Contains(term)
                )
            );
        }
        // SQLite test providers cannot translate DateTimeOffset ordering. Apply the ordering
        // after the owner-scoped and user-filtered query has loaded its matching records.
        var records = await query.ToListAsync(cancellationToken);
        records = records.OrderByDescending(item => item.UpdatedAtUtc).ToList();
        return records.Select(ToResponse).ToArray();
    }

    public async Task<PurchasingQuotationResponse> GetAsync(
        Guid id,
        string userId,
        CancellationToken cancellationToken
    ) => ToResponse(await FindOwnedAsync(id, userId, cancellationToken));

    public async Task<IReadOnlyList<PurchasingQuotationHistoryResponse>> GetHistoryAsync(
        Guid id,
        string userId,
        CancellationToken cancellationToken
    )
    {
        if (
            !await database
                .PurchasingQuotations.AsNoTracking()
                .AnyAsync(item => item.Id == id && item.CreatedByUserId == userId, cancellationToken)
        )
            throw new PurchasingQuotationNotFoundException();

        var history = await database
            .PurchasingQuotationHistory.AsNoTracking()
            .Include(item => item.Lines)
            .Where(item => item.PurchasingQuotationId == id)
            .OrderBy(item => item.Revision)
            .ToListAsync(cancellationToken);
        return history
            .Select(item => new PurchasingQuotationHistoryResponse
            {
                Revision = item.Revision,
                SupplierExternalId = item.SupplierExternalId,
                SupplierNameSnapshot = item.SupplierNameSnapshot,
                ExternalQuotationReference = item.ExternalQuotationReference,
                QuotationDate = item.QuotationDate,
                ValidFrom = item.ValidFrom,
                ValidUntil = item.ValidUntil,
                CurrencyCode = item.CurrencyCode,
                Notes = item.Notes,
                ChangedByUsername = item.ChangedByUsernameSnapshot,
                ChangedAtUtc = item.ChangedAtUtc,
                Lines = item.Lines.OrderBy(line => line.LineNumber).Select(ToLineResponse).ToArray(),
            })
            .ToArray();
    }

    public async Task<PurchasingQuotationResponse> CreateAsync(
        string userId,
        PurchasingQuotationRequest request,
        CancellationToken cancellationToken
    )
    {
        var value = PurchasingQuotationValidator.Validate(request);
        var now = clock.GetUtcNow().ToUniversalTime();
        var username = await GetActorUsernameAsync(userId, cancellationToken);
        var quotation = new PurchasingQuotation
        {
            Id = Guid.NewGuid(),
            Reference = $"PQC-{Guid.NewGuid():N}"[..16].ToUpperInvariant(),
            CreatedByUserId = userId,
            CreatedAtUtc = now,
            UpdatedAtUtc = now,
            Revision = 1,
            Lines = CreateLines(value.Lines),
        };
        CopyDetails(value, quotation);

        // The quotation and its first history record are saved together, or not at all.
        await using var transaction = await database.Database.BeginTransactionAsync(cancellationToken);
        database.PurchasingQuotations.Add(quotation);
        database.PurchasingQuotationHistory.Add(CreateHistory(quotation, userId, username, now));
        await database.SaveChangesAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);
        return ToResponse(quotation);
    }

    public async Task<PurchasingQuotationResponse> UpdateAsync(
        Guid id,
        string userId,
        int revision,
        PurchasingQuotationRequest request,
        CancellationToken cancellationToken
    )
    {
        var value = PurchasingQuotationValidator.Validate(request);
        var quotation = await FindOwnedAsync(id, userId, cancellationToken);
        // Reject a stale revision, so one browser tab cannot overwrite a newer edit. The API answers 409.
        if (quotation.Revision != revision)
            throw new DbUpdateConcurrencyException("Quotation record has changed since it was loaded.");

        var now = clock.GetUtcNow().ToUniversalTime();
        var username = await GetActorUsernameAsync(userId, cancellationToken);
        await using var transaction = await database.Database.BeginTransactionAsync(cancellationToken);
        CopyDetails(value, quotation);
        quotation.UpdatedAtUtc = now;
        quotation.Revision++;
        quotation.Lines.Clear();
        foreach (var line in CreateLines(value.Lines))
        {
            line.PurchasingQuotationId = quotation.Id;
            quotation.Lines.Add(line);
            // The new line already has an ID, so EF Core would treat it as an existing row without this Add.
            database.PurchasingQuotationLines.Add(line);
        }
        database.PurchasingQuotationHistory.Add(CreateHistory(quotation, userId, username, now));
        await database.SaveChangesAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);
        return ToResponse(quotation);
    }

    // Another manager's quotation gives the same "not found" result as a missing one.
    private async Task<PurchasingQuotation> FindOwnedAsync(
        Guid id,
        string userId,
        CancellationToken cancellationToken
    ) =>
        await database
            .PurchasingQuotations.Include(item => item.Lines)
            .FirstOrDefaultAsync(item => item.Id == id && item.CreatedByUserId == userId, cancellationToken)
        ?? throw new PurchasingQuotationNotFoundException();

    private async Task<string> GetActorUsernameAsync(string userId, CancellationToken cancellationToken) =>
        await database
            .Users.AsNoTracking()
            .Where(user => user.Id == userId)
            .Select(user => user.UserName)
            .SingleOrDefaultAsync(cancellationToken)
        ?? throw new PurchasingQuotationActorNotFoundException();

    private static void CopyDetails(ValidatedQuotation value, PurchasingQuotation quotation)
    {
        quotation.SupplierExternalId = value.SupplierExternalId;
        quotation.SupplierNameSnapshot = value.SupplierName;
        quotation.ExternalQuotationReference = value.ExternalQuotationReference;
        quotation.QuotationDate = value.QuotationDate;
        quotation.ValidFrom = value.ValidFrom;
        quotation.ValidUntil = value.ValidUntil;
        quotation.CurrencyCode = value.CurrencyCode;
        quotation.Notes = value.Notes;
    }

    private static List<PurchasingQuotationLine> CreateLines(IReadOnlyList<PurchasingQuotationLineRequest> lines) =>
        lines
            .Select(
                (line, index) =>
                    new PurchasingQuotationLine
                    {
                        Id = Guid.NewGuid(),
                        LineNumber = index + 1,
                        ProductExternalId = line.ProductExternalId.Trim(),
                        ProductCodeSnapshot = line.ProductCodeSnapshot.Trim(),
                        ProductNameSnapshot = line.ProductNameSnapshot.Trim(),
                        UnitSnapshot = line.UnitSnapshot.Trim(),
                        QuotedQuantity = line.QuotedQuantity,
                        UnitPrice = line.UnitPrice,
                        AvailableQuantity = line.AvailableQuantity,
                    }
            )
            .ToList();

    // Copies every value, so later edits cannot change what an earlier revision showed.
    private static PurchasingQuotationHistory CreateHistory(
        PurchasingQuotation quotation,
        string userId,
        string username,
        DateTimeOffset now
    ) =>
        new()
        {
            Id = Guid.NewGuid(),
            PurchasingQuotationId = quotation.Id,
            Revision = quotation.Revision,
            SupplierExternalId = quotation.SupplierExternalId,
            SupplierNameSnapshot = quotation.SupplierNameSnapshot,
            ExternalQuotationReference = quotation.ExternalQuotationReference,
            QuotationDate = quotation.QuotationDate,
            ValidFrom = quotation.ValidFrom,
            ValidUntil = quotation.ValidUntil,
            CurrencyCode = quotation.CurrencyCode,
            Notes = quotation.Notes,
            ChangedByUserId = userId,
            ChangedByUsernameSnapshot = username,
            ChangedAtUtc = now,
            Lines = quotation
                .Lines.Select(
                    (line, index) =>
                        new PurchasingQuotationHistoryLine
                        {
                            Id = Guid.NewGuid(),
                            LineNumber = index + 1,
                            ProductExternalId = line.ProductExternalId,
                            ProductCodeSnapshot = line.ProductCodeSnapshot,
                            ProductNameSnapshot = line.ProductNameSnapshot,
                            UnitSnapshot = line.UnitSnapshot,
                            QuotedQuantity = line.QuotedQuantity,
                            UnitPrice = line.UnitPrice,
                            AvailableQuantity = line.AvailableQuantity,
                        }
                )
                .ToList(),
        };

    private static PurchasingQuotationResponse ToResponse(PurchasingQuotation quotation) =>
        new()
        {
            Id = quotation.Id,
            Reference = quotation.Reference,
            SupplierExternalId = quotation.SupplierExternalId,
            SupplierNameSnapshot = quotation.SupplierNameSnapshot,
            ExternalQuotationReference = quotation.ExternalQuotationReference,
            QuotationDate = quotation.QuotationDate,
            ValidFrom = quotation.ValidFrom,
            ValidUntil = quotation.ValidUntil,
            CurrencyCode = quotation.CurrencyCode,
            Notes = quotation.Notes,
            CreatedAtUtc = quotation.CreatedAtUtc,
            UpdatedAtUtc = quotation.UpdatedAtUtc,
            Revision = quotation.Revision,
            Lines = quotation.Lines.OrderBy(line => line.LineNumber).Select(ToLineResponse).ToArray(),
        };

    private static PurchasingQuotationLineResponse ToLineResponse(PurchasingQuotationLine line) =>
        new()
        {
            LineNumber = line.LineNumber,
            ProductExternalId = line.ProductExternalId,
            ProductCodeSnapshot = line.ProductCodeSnapshot,
            ProductNameSnapshot = line.ProductNameSnapshot,
            UnitSnapshot = line.UnitSnapshot,
            QuotedQuantity = line.QuotedQuantity,
            UnitPrice = line.UnitPrice,
            AvailableQuantity = line.AvailableQuantity,
        };

    private static PurchasingQuotationLineResponse ToLineResponse(PurchasingQuotationHistoryLine line) =>
        new()
        {
            LineNumber = line.LineNumber,
            ProductExternalId = line.ProductExternalId,
            ProductCodeSnapshot = line.ProductCodeSnapshot,
            ProductNameSnapshot = line.ProductNameSnapshot,
            UnitSnapshot = line.UnitSnapshot,
            QuotedQuantity = line.QuotedQuantity,
            UnitPrice = line.UnitPrice,
            AvailableQuantity = line.AvailableQuantity,
        };
}
