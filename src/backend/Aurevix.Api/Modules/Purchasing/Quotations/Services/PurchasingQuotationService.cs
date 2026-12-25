using Aurevix.Api.Data;
using Aurevix.Api.Modules.Purchasing.Quotations.Contracts;
using Microsoft.EntityFrameworkCore;

namespace Aurevix.Api.Modules.Purchasing.Quotations;

public sealed class PurchasingQuotationNotFoundException : Exception;
public sealed class PurchasingQuotationActorNotFoundException : Exception;
public sealed class PurchasingQuotationValidationException(IDictionary<string, string[]> errors) : Exception
{
    public IDictionary<string, string[]> Errors { get; } = errors;
}

public sealed class PurchasingQuotationService(ApplicationDbContext database, TimeProvider clock)
{
    public async Task<IReadOnlyList<PurchasingQuotationResponse>> GetAsync(string userId, string? search,
        string? supplierId, string? productId, string? currency, CancellationToken cancellationToken)
    {
        var query = database.PurchasingQuotations.AsNoTracking().Include(item => item.Lines)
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
            query = query.Where(item => item.Reference.ToLower().Contains(term) ||
                (item.ExternalQuotationReference != null && item.ExternalQuotationReference.ToLower().Contains(term)) ||
                item.SupplierExternalId.ToLower().Contains(term) || item.SupplierNameSnapshot.ToLower().Contains(term) ||
                (item.Notes != null && item.Notes.ToLower().Contains(term)) || item.Lines.Any(line =>
                    line.ProductExternalId.ToLower().Contains(term) || line.ProductCodeSnapshot.ToLower().Contains(term) ||
                    line.ProductNameSnapshot.ToLower().Contains(term)));
        }
        // SQLite test providers cannot translate DateTimeOffset ordering. Apply the ordering
        // after the owner-scoped and user-filtered query has loaded its matching records.
        var records = await query.ToListAsync(cancellationToken);
        records = records.OrderByDescending(item => item.UpdatedAtUtc).ToList();
        return records.Select(ToResponse).ToArray();
    }

    public async Task<PurchasingQuotationResponse> GetAsync(Guid id, string userId, CancellationToken cancellationToken) =>
        ToResponse(await FindOwnedAsync(id, userId, cancellationToken));

    public async Task<IReadOnlyList<PurchasingQuotationHistoryResponse>> GetHistoryAsync(Guid id, string userId,
        CancellationToken cancellationToken)
    {
        if (!await database.PurchasingQuotations.AsNoTracking()
                .AnyAsync(item => item.Id == id && item.CreatedByUserId == userId, cancellationToken))
            throw new PurchasingQuotationNotFoundException();

        var history = await database.PurchasingQuotationHistory.AsNoTracking().Include(item => item.Lines)
            .Where(item => item.PurchasingQuotationId == id).OrderBy(item => item.Revision).ToListAsync(cancellationToken);
        return history.Select(item => new PurchasingQuotationHistoryResponse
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
        }).ToArray();
    }

    public async Task<PurchasingQuotationResponse> CreateAsync(string userId, PurchasingQuotationRequest request,
        CancellationToken cancellationToken)
    {
        var value = Validate(request);
        var now = clock.GetUtcNow().ToUniversalTime();
        var username = await GetActorUsernameAsync(userId, cancellationToken);
        var quotation = new PurchasingQuotation
        {
            Id = Guid.NewGuid(),
            Reference = $"PQC-{Guid.NewGuid():N}"[..16].ToUpperInvariant(),
            SupplierExternalId = value.SupplierExternalId,
            SupplierNameSnapshot = value.SupplierNameSnapshot,
            ExternalQuotationReference = value.ExternalQuotationReference,
            QuotationDate = request.QuotationDate,
            ValidFrom = request.ValidFrom,
            ValidUntil = request.ValidUntil,
            CurrencyCode = value.CurrencyCode,
            Notes = value.Notes,
            CreatedByUserId = userId,
            CreatedAtUtc = now,
            UpdatedAtUtc = now,
            Revision = 1,
            Lines = CreateLines(value.Lines),
        };
        await using var transaction = await database.Database.BeginTransactionAsync(cancellationToken);
        database.PurchasingQuotations.Add(quotation);
        database.PurchasingQuotationHistory.Add(CreateHistory(quotation, userId, username, now));
        await database.SaveChangesAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);
        return ToResponse(quotation);
    }

    public async Task<PurchasingQuotationResponse> UpdateAsync(Guid id, string userId, int revision,
        PurchasingQuotationRequest request, CancellationToken cancellationToken)
    {
        var value = Validate(request);
        var quotation = await FindOwnedAsync(id, userId, cancellationToken);
        if (quotation.Revision != revision)
            throw new DbUpdateConcurrencyException("Quotation record has changed since it was loaded.");

        var now = clock.GetUtcNow().ToUniversalTime();
        var username = await GetActorUsernameAsync(userId, cancellationToken);
        await using var transaction = await database.Database.BeginTransactionAsync(cancellationToken);
        quotation.SupplierExternalId = value.SupplierExternalId;
        quotation.SupplierNameSnapshot = value.SupplierNameSnapshot;
        quotation.ExternalQuotationReference = value.ExternalQuotationReference;
        quotation.QuotationDate = request.QuotationDate;
        quotation.ValidFrom = request.ValidFrom;
        quotation.ValidUntil = request.ValidUntil;
        quotation.CurrencyCode = value.CurrencyCode;
        quotation.Notes = value.Notes;
        quotation.UpdatedAtUtc = now;
        quotation.Revision++;
        quotation.Lines.Clear();
        foreach (var line in CreateLines(value.Lines))
        {
            line.PurchasingQuotationId = quotation.Id;
            quotation.Lines.Add(line);
            database.PurchasingQuotationLines.Add(line);
        }
        database.PurchasingQuotationHistory.Add(CreateHistory(quotation, userId, username, now));
        await database.SaveChangesAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);
        return ToResponse(quotation);
    }

    private async Task<PurchasingQuotation> FindOwnedAsync(Guid id, string userId, CancellationToken cancellationToken) =>
        await database.PurchasingQuotations.Include(item => item.Lines)
            .FirstOrDefaultAsync(item => item.Id == id && item.CreatedByUserId == userId, cancellationToken)
        ?? throw new PurchasingQuotationNotFoundException();

    private async Task<string> GetActorUsernameAsync(string userId, CancellationToken cancellationToken) =>
        await database.Users.AsNoTracking().Where(user => user.Id == userId).Select(user => user.UserName)
            .SingleOrDefaultAsync(cancellationToken)
        ?? throw new PurchasingQuotationActorNotFoundException();

    private static (string SupplierExternalId, string SupplierNameSnapshot, string? ExternalQuotationReference,
        string CurrencyCode, string? Notes, IReadOnlyList<PurchasingQuotationLineRequest> Lines) Validate(
        PurchasingQuotationRequest request)
    {
        var errors = new Dictionary<string, string[]>();
        var supplierId = request.SupplierExternalId.Trim();
        var supplierName = request.SupplierNameSnapshot.Trim();
        var currency = request.CurrencyCode.Trim().ToUpperInvariant();
        if (supplierId.Length == 0 || supplierId.Length > 128)
            errors["supplierExternalId"] = ["Enter a valid external Supplier identifier."];
        if (supplierName.Length == 0 || supplierName.Length > 160)
            errors["supplierNameSnapshot"] = ["Enter the Supplier name as shown on the source quotation."];
        if (request.QuotationDate == DateOnly.MinValue)
            errors["quotationDate"] = ["Enter the date shown on the source quotation."];
        if (request.ValidFrom.HasValue && request.ValidUntil.HasValue && request.ValidUntil < request.ValidFrom)
            errors["validUntil"] = ["The validity end date must be on or after its start date."];
        if (request.ExternalQuotationReference?.Length > 128)
            errors["externalQuotationReference"] = ["The external quotation reference may not exceed 128 characters."];
        if (currency.Length != 3 || !currency.All(char.IsAsciiLetter))
            errors["currencyCode"] = ["Enter a three-letter currency code."];
        if (request.Notes?.Length > 2000)
            errors["notes"] = ["Notes may not exceed 2,000 characters."];
        if (request.Lines is null || request.Lines.Count is < 1 or > 50)
            errors["lines"] = ["Add between 1 and 50 quoted product lines."];

        var signatures = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        if (request.Lines is not null)
            for (var index = 0; index < request.Lines.Count; index++)
            {
                var line = request.Lines[index];
                var prefix = $"lines[{index}]";
                var productId = line.ProductExternalId.Trim();
                var productCode = line.ProductCodeSnapshot.Trim();
                var productName = line.ProductNameSnapshot.Trim();
                var unit = line.UnitSnapshot.Trim();
                if (productId.Length == 0 || productId.Length > 128)
                    errors[$"{prefix}.productExternalId"] = ["Enter the external product identifier from the source quotation."];
                if (productCode.Length == 0 || productCode.Length > 64)
                    errors[$"{prefix}.productCodeSnapshot"] = ["Enter the product code shown on the source quotation."];
                if (productName.Length == 0 || productName.Length > 160)
                    errors[$"{prefix}.productNameSnapshot"] = ["Enter the product name shown on the source quotation."];
                if (unit.Length == 0 || unit.Length > 64)
                    errors[$"{prefix}.unitSnapshot"] = ["Enter the quoted unit."];
                if (line.QuotedQuantity <= 0 || line.QuotedQuantity > 999999999999999.999m ||
                    decimal.Round(line.QuotedQuantity, 3) != line.QuotedQuantity)
                    errors[$"{prefix}.quotedQuantity"] = ["Quoted quantity must be positive and use no more than three decimal places."];
                if (line.UnitPrice < 0 || line.UnitPrice > 99999999999999.9999m ||
                    decimal.Round(line.UnitPrice, 4) != line.UnitPrice)
                    errors[$"{prefix}.unitPrice"] = ["Unit price must be non-negative and use no more than four decimal places."];
                if (line.AvailableQuantity < 0 || line.AvailableQuantity > 999999999999999.999m ||
                    line.AvailableQuantity.HasValue && decimal.Round(line.AvailableQuantity.Value, 3) != line.AvailableQuantity.Value)
                    errors[$"{prefix}.availableQuantity"] = ["Availability must be non-negative and use no more than three decimal places."];
                if (productId.Length > 0 && unit.Length > 0 && !signatures.Add($"{productId}\u001f{unit}"))
                    errors[$"{prefix}.productExternalId"] = ["A product and unit may appear only once in a quotation."];
            }
        if (errors.Count > 0) throw new PurchasingQuotationValidationException(errors);
        return (supplierId, supplierName, Clean(request.ExternalQuotationReference, 128), currency,
            Clean(request.Notes, 2000), request.Lines!);
    }

    private static List<PurchasingQuotationLine> CreateLines(IReadOnlyList<PurchasingQuotationLineRequest> lines) =>
        lines.Select((line, index) => new PurchasingQuotationLine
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
        }).ToList();

    private static PurchasingQuotationHistory CreateHistory(PurchasingQuotation quotation, string userId,
        string username, DateTimeOffset now) => new()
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
            Lines = quotation.Lines.Select((line, index) => new PurchasingQuotationHistoryLine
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
            }).ToList(),
        };

    private static PurchasingQuotationResponse ToResponse(PurchasingQuotation quotation) => new()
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

    private static PurchasingQuotationLineResponse ToLineResponse(PurchasingQuotationLine line) => new()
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

    private static PurchasingQuotationLineResponse ToLineResponse(PurchasingQuotationHistoryLine line) => new()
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

    private static string? Clean(string? value, int maxLength)
    {
        var trimmed = value?.Trim();
        return string.IsNullOrEmpty(trimmed) || trimmed.Length > maxLength ? null : trimmed;
    }
}
