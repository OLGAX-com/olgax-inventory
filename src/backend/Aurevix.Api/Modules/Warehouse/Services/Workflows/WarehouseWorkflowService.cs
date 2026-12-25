using Aurevix.Api.Data;
using Aurevix.Api.Modules.Warehouse.Domain;

namespace Aurevix.Api.Modules.Warehouse;

/// <summary>
/// Warehouse work of managers and staff. The class is split into one file per task area, for example
/// WarehouseWorkflowService.Picking.cs. This file holds the helpers that every area uses.
/// </summary>
public sealed partial class WarehouseWorkflowService(
    ApplicationDbContext db,
    WarehouseWorkspaceService workspaceService,
    Kpi.WarehouseKpiCalculationService kpis
)
{
    private const string DefaultWarehouseCode = WarehouseCodes.Central;

    private static void RequireState(bool allowed, string message)
    {
        if (!allowed)
            throw new WarehouseValidationException("workflow", message);
    }

    private static string Limit(string value, int length) =>
        value.Length <= length ? value : value[..(char.IsHighSurrogate(value[length - 1]) ? length - 1 : length)];

    private void AddAudit(string type, string reference, string detail, string actor, string location)
    {
        db.WarehouseAuditLogs.Add(
            new WarehouseAuditLog
            {
                Id = Guid.NewGuid(),
                WarehouseCode = DefaultWarehouseCode,
                Type = type,
                Reference = Limit(reference, WarehouseLimits.AuditReferenceLength),
                Detail = Limit(detail, WarehouseLimits.AuditDetailLength),
                Actor = actor,
                Location = location,
                CreatedAtUtc = DateTimeOffset.UtcNow,
            }
        );
    }

    private void AddNotification(
        string role,
        string title,
        string detail,
        string tone,
        string symbol,
        string accent,
        string page
    )
    {
        db.WarehouseNotifications.Add(
            new WarehouseNotificationRecord
            {
                Id = Guid.NewGuid(),
                WarehouseCode = DefaultWarehouseCode,
                TargetRole = role,
                Title = title,
                Detail = Limit(detail, WarehouseLimits.NotificationDetailLength),
                TimeLabel = "Just now",
                Tone = tone,
                Symbol = symbol,
                CategoryAccent = accent,
                TargetPage = page,
                CreatedAtUtc = DateTimeOffset.UtcNow,
            }
        );
    }
}
