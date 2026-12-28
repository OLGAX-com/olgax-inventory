using System.ComponentModel.DataAnnotations;
using Aurevix.Api.Common.Validation;

namespace Aurevix.Api.Modules.Branch;

public record StockCount(
    Guid SkuId,
    [Range(0, int.MaxValue)] int Quantity,
    Guid? ExpectedVersion,
    [Required, MaxLength(BranchLimits.CountReasonLength)] string Reason,
    [Range(0, int.MaxValue)] int? Threshold
);

public record EntryInput(
    string Kind,
    Guid? SkuId,
    int Quantity,
    [MaxLength(BranchLimits.NoteLength)] string Note,
    string? RecipientId,
    string? Priority = null
);

public record ReviewInput(
    string Status,
    Guid? ExpectedVersion = null,
    [MaxLength(BranchLimits.NoteLength)] string? Comment = null
);

public record RequestLine(Guid? SkuId, [Range(1, int.MaxValue)] int Quantity, [MaxLength(64)] string? Sku = null,
    Guid? StockItemId = null);

public record WarehouseRequest(
    Guid DestinationId,
    [Required, MinLength(1), MaxLength(BranchLimits.WarehouseRequestLines), NoEmptyItems] RequestLine[] Lines,
    [Required, MaxLength(120)] string Title,
    [Required] string Priority,
    DateOnly RequiredOn,
    [Required, MaxLength(BranchLimits.NoteLength)] string Reason,
    [MaxLength(BranchLimits.NoteLength)] string? AdditionalNotes = null,
    Guid? SubmissionId = null
);

public record ExportInput(string Report, string Format);

public record ThemeInput(string Theme);
