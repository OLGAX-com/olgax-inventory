using Aurevix.Api.Auth;
using Aurevix.Api.Modules.Warehouse.Contracts;
using Aurevix.Api.Modules.Warehouse.Domain;
using Microsoft.EntityFrameworkCore;

namespace Aurevix.Api.Modules.Warehouse;

public sealed partial class WarehouseWorkflowService
{
    public async Task<ExceptionRecordDto> CreateExceptionAsync(
        CreateWarehouseExceptionInput input,
        string actor,
        CancellationToken ct
    )
    {
        if (string.Equals(input.Source?.Trim(), "Stored stock", StringComparison.OrdinalIgnoreCase))
        {
            var sku = input.Sku.Trim().ToUpperInvariant();
            var stock = await db
                .WarehouseStockItems.AsNoTracking()
                .SingleOrDefaultAsync(i => i.WarehouseCode == DefaultWarehouseCode && i.NormalizedSku == sku, ct)
                ?? throw new WarehouseValidationException("sku", "Select an existing stock item.");
            input.Product = stock.Name;
            input.Sku = stock.Sku;
        }
        var code = $"EXC-{Guid.NewGuid().ToString("N")[..16]}";
        var entity = new WarehouseExceptionRecord
        {
            Id = Guid.NewGuid(),
            WarehouseCode = DefaultWarehouseCode,
            ExceptionCode = code,
            Sku = input.Sku.Trim(),
            ProductName = input.Product.Trim(),
            Zone = string.IsNullOrWhiteSpace(input.Location) ? "Central Warehouse" : input.Location.Trim(),
            ExceptionType = input.Type.Trim(),
            Severity = string.IsNullOrWhiteSpace(input.Severity) ? "High" : input.Severity.Trim(),
            Source = string.IsNullOrWhiteSpace(input.Source) ? "Stored stock" : input.Source.Trim(),
            BatchNumber = input.Batch.Trim(),
            Supplier = input.Supplier?.Trim(),
            ExpiryDate = input.ExpiryDate?.Trim(),
            Quantity = input.Qty,
            ReportedDateLabel = DateTimeOffset.UtcNow.ToString("dd MMM yyyy HH:mm 'UTC'"),
            ReportedBy = actor,
            ManagerStatus = "Open",
            StaffStatus = "Pending Review",
            Notes = input.Note.Trim(),
            ActionRequired = "Pending Warehouse Manager review and containment instruction.",
            CreatedAtUtc = DateTimeOffset.UtcNow,
        };
        db.WarehouseExceptionRecords.Add(entity);
        AddAudit(
            "Exception",
            code,
            $"{entity.ExceptionType} reported on {entity.ProductName} ({entity.Quantity} units).",
            actor,
            entity.Zone
        );
        AddNotification(
            "All",
            $"New Exception {code}",
            $"{actor} reported {entity.ExceptionType} on {entity.Sku}.",
            "amber",
            "⚠",
            "#d97706",
            "exceptions"
        );
        await db.SaveChangesAsync(ct);

        return WarehouseDtoMapper.ToDto(entity);
    }

    public async Task AddExceptionNoteAsync(
        string code,
        string text,
        string actor,
        CancellationToken ct,
        string? status = null,
        string? actionRequired = null
    )
    {
        var exc = await db.WarehouseExceptionRecords.SingleOrDefaultAsync(
            e => e.WarehouseCode == DefaultWarehouseCode && e.ExceptionCode == code,
            ct
        ) ?? throw new WarehouseNotFoundException($"Exception '{code}' was not found.");

        var notes = string.IsNullOrWhiteSpace(exc.Notes) ? text.Trim() : $"{exc.Notes} | {text.Trim()}";
        RequireState(
            notes.Length <= WarehouseLimits.ExceptionNotesLength,
            $"All notes of one exception can hold {WarehouseLimits.ExceptionNotesLength:N0} characters together. Shorten the note."
        );
        exc.Notes = notes;
        if (!string.IsNullOrWhiteSpace(actionRequired))
            exc.ActionRequired = Limit(actionRequired.Trim(), WarehouseLimits.ExceptionActionLength);

        if (exc.ManagerStatus != "Resolved")
        {
            // Every update starts the investigation, unless the manager explicitly keeps it open.
            var nextManagerStatus = status?.Trim() == "Open" ? "Open" : "Investigating";
            exc.ManagerStatus = nextManagerStatus;
            if (exc.StaffStatus != "Resolved")
                exc.StaffStatus = nextManagerStatus == "Investigating" ? "Task Issued" : "Pending Review";
        }

        exc.Version++;
        AddAudit("Exception", code, $"Updated investigation on {code} ({exc.ManagerStatus}).", actor, exc.Zone);
        await db.SaveChangesAsync(ct);
    }

    public async Task ResolveExceptionAsync(string code, string resolutionNotes, string actor, CancellationToken ct)
    {
        var exc = await db.WarehouseExceptionRecords.SingleOrDefaultAsync(
            e => e.WarehouseCode == DefaultWarehouseCode && e.ExceptionCode == code,
            ct
        ) ?? throw new WarehouseNotFoundException($"Exception '{code}' was not found.");

        RequireState(exc.ManagerStatus != "Resolved", "This exception was already resolved.");
        exc.ManagerStatus = "Resolved";
        exc.StaffStatus = "Resolved";
        // Full notes must not stop a manager from closing the exception, so the text is shortened here.
        // The audit log below keeps the resolution text.
        exc.Notes = Limit($"{exc.Notes} · Resolved: {resolutionNotes.Trim()}", WarehouseLimits.ExceptionNotesLength);
        exc.Version++;
        AddAudit("Exception", code, $"Resolved exception {code}: {resolutionNotes.Trim()}", actor, exc.Zone);
        AddNotification(
            "All",
            $"Exception {code} Resolved",
            $"{actor} resolved {exc.Sku} exception.",
            "green",
            "✓",
            "#16a34a",
            "exceptions"
        );
        await db.SaveChangesAsync(ct);
    }

    public async Task<ManagerInstructionDto> CreateManagerInstructionAsync(
        CreateManagerInstructionInput input,
        string actor,
        CancellationToken ct
    )
    {
        var tone = input.Tone.Trim().ToLowerInvariant() is "blue" or "red" or "amber"
            ? input.Tone.Trim().ToLowerInvariant()
            : "amber";
        var code = $"INS-{Guid.NewGuid().ToString("N")[..8].ToUpperInvariant()}";
        var entity = new WarehouseManagerInstruction
        {
            Id = Guid.NewGuid(),
            WarehouseCode = DefaultWarehouseCode,
            InstructionCode = code,
            Title = input.Title.Trim(),
            ProductName = input.Product.Trim(),
            Detail = input.Detail.Trim(),
            Tag = string.IsNullOrWhiteSpace(input.Tag) ? "Manager Directive" : input.Tag.Trim(),
            ActionLabel = string.IsNullOrWhiteSpace(input.ActionLabel) ? "Acknowledge" : input.ActionLabel.Trim(),
            Tone = tone,
            Note = string.IsNullOrWhiteSpace(input.Note) ? $"Issued by {actor}." : input.Note.Trim(),
            Acknowledged = false,
            CreatedAtUtc = DateTimeOffset.UtcNow,
        };
        db.WarehouseManagerInstructions.Add(entity);
        AddAudit(
            "Exception",
            code,
            $"Issued manager instruction '{entity.Title}' for {entity.ProductName}.",
            actor,
            "Central Warehouse"
        );
        AddNotification(
            SystemRoles.WarehouseStaff,
            $"New Manager Instruction ({code})",
            entity.Title,
            tone,
            "!",
            "#d97706",
            "exceptions"
        );
        await db.SaveChangesAsync(ct);

        return WarehouseDtoMapper.ToDto(entity);
    }

    public async Task AcknowledgeInstructionAsync(string code, string actor, CancellationToken ct)
    {
        var inst = await db.WarehouseManagerInstructions.SingleOrDefaultAsync(
            i => i.WarehouseCode == DefaultWarehouseCode && i.InstructionCode == code,
            ct
        ) ?? throw new WarehouseNotFoundException($"Instruction '{code}' was not found.");
        RequireState(!inst.Acknowledged, "This instruction was already acknowledged.");
        inst.Acknowledged = true;
        AddAudit(
            "Exception",
            code,
            $"Staff acknowledged manager instruction: {inst.Title}",
            actor,
            "Central Warehouse"
        );
        await db.SaveChangesAsync(ct);
    }
}
