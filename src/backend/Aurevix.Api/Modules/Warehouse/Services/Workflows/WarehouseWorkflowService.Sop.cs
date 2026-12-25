using Aurevix.Api.Modules.Warehouse.Contracts;
using Microsoft.EntityFrameworkCore;

namespace Aurevix.Api.Modules.Warehouse;

public sealed partial class WarehouseWorkflowService
{
    public async Task SubmitSopEvidenceAsync(
        string findingCode,
        string evidenceNote,
        string actor,
        CancellationToken ct,
        string role
    )
    {
        var finding = await db.WarehouseSopFindings.SingleOrDefaultAsync(
            f => f.WarehouseCode == DefaultWarehouseCode && f.FindingCode == findingCode,
            ct
        ) ?? throw new WarehouseNotFoundException($"SOP finding '{findingCode}' was not found.");
        await EnsureAssignedAsync(finding.AssignedStaff, actor, role, ct);
        RequireState(
            finding.StaffStatus is "Assigned" or "Critical" or "Warning",
            "Evidence is already under review or verified."
        );

        finding.EvidenceNote = evidenceNote.Trim();
        finding.EvidenceSubmittedAt = DateTimeOffset.UtcNow.ToLocalTime().ToString("dd MMM, HH:mm");
        finding.StaffStatus = "Awaiting admin review";
        finding.ManagerStatus = "Restoration Requested";
        finding.ActionLabel = "View submission  →";
        finding.UpdatedAtUtc = DateTimeOffset.UtcNow;
        finding.Version++;

        AddAudit(
            "SOP",
            findingCode,
            $"Submitted SOP corrective evidence for {finding.Criterion}.",
            actor,
            finding.Zone
        );
        AddNotification(
            "All",
            $"SOP Evidence Submitted ({findingCode})",
            $"{actor} submitted corrective action for Manager sign-off.",
            "blue",
            "◈",
            "#2563eb",
            "sop"
        );
        await db.SaveChangesAsync(ct);
    }

    public async Task SignOffSopRestorationAsync(string findingCode, string actor, CancellationToken ct)
    {
        var finding = await db.WarehouseSopFindings.SingleOrDefaultAsync(
            f => f.WarehouseCode == DefaultWarehouseCode && f.FindingCode == findingCode,
            ct
        ) ?? throw new WarehouseNotFoundException($"SOP finding '{findingCode}' was not found.");

        RequireState(
            finding.ManagerStatus == "Restoration Requested" && !string.IsNullOrWhiteSpace(finding.EvidenceNote),
            "Review submitted evidence before signing off."
        );
        finding.ManagerStatus = "Verified & Restored";
        finding.StaffStatus = "Verified correction";
        finding.ActionLabel = "View verification  →";
        finding.UpdatedAtUtc = DateTimeOffset.UtcNow;
        finding.Version++;

        var scorecard = await db.WarehouseSopScorecards.SingleOrDefaultAsync(
            s => s.WarehouseCode == DefaultWarehouseCode && s.Department == finding.Department,
            ct
        );
        if (scorecard is not null && int.TryParse(scorecard.Score, out var currentScore))
        {
            var restorePts = Math.Abs(finding.Points);
            var maxScore = int.TryParse(scorecard.MaxScore, out var maxVal) ? maxVal : 25;
            scorecard.Score = Math.Min(maxScore, currentScore + restorePts).ToString();
            scorecard.Restored += restorePts;
            scorecard.Movement = $"↑ +{scorecard.Restored} restored";
            scorecard.Status = "Compliant";
        }

        AddAudit(
            "SOP",
            findingCode,
            $"Manager signed off SOP restoration for {finding.Criterion}.",
            actor,
            finding.Zone
        );
        AddNotification(
            "All",
            $"SOP Verified ({findingCode})",
            $"{actor} verified SOP compliance restoration.",
            "green",
            "✓",
            "#16a34a",
            "sop"
        );
        await db.SaveChangesAsync(ct);
    }

    public async Task AcknowledgeSopFindingAsync(string findingCode, string actor, CancellationToken ct, string role)
    {
        var finding = await db.WarehouseSopFindings.SingleOrDefaultAsync(
            f => f.WarehouseCode == DefaultWarehouseCode && f.FindingCode == findingCode,
            ct
        ) ?? throw new WarehouseNotFoundException($"SOP finding '{findingCode}' was not found.");
        await EnsureAssignedAsync(finding.AssignedStaff, actor, role, ct);
        RequireState(finding.StaffStatus is "Critical" or "Warning", "This finding has already been acknowledged.");

        finding.StaffStatus = "Assigned";
        finding.UpdatedAtUtc = DateTimeOffset.UtcNow;
        finding.Version++;

        AddAudit("SOP", findingCode, $"Acknowledged SOP corrective finding {finding.Criterion}.", actor, finding.Zone);
        await db.SaveChangesAsync(ct);
    }

    public async Task InitializeSopAuditAsync(string actor, CancellationToken ct)
    {
        if (await WarehouseSopTemplate.AddMissingAsync(db, ct))
        {
            AddAudit(
                "SOP",
                "SOP-INIT",
                "Initialized warehouse department SOP scorecards and audit findings.",
                actor,
                "Central Warehouse"
            );
            await db.SaveChangesAsync(ct);
        }
    }

    public async Task RequestSopFollowUpAsync(string actor, CancellationToken ct)
    {
        AddAudit(
            "SOP",
            "SOP",
            "Warehouse Manager requested Central Operations Admin SOP restoration follow-up review.",
            actor,
            "Central Warehouse"
        );
        AddNotification(
            "All",
            "SOP Restoration Follow-Up Requested",
            $"{actor} submitted an SOP follow-up review request to Operations Admin.",
            "blue",
            "◈",
            "#2563eb",
            "sop"
        );
        await db.SaveChangesAsync(ct);
    }

    public async Task<SopChecklistItemDto> ToggleSopChecklistAsync(string code, string actor, CancellationToken ct)
    {
        var item = await db.WarehouseSopChecklistItems.SingleOrDefaultAsync(
            c => c.WarehouseCode == DefaultWarehouseCode && c.Code == code,
            ct
        ) ?? throw new WarehouseNotFoundException($"SOP checklist item '{code}' was not found.");

        item.IsChecked = !item.IsChecked;
        item.UpdatedBy = actor;
        item.UpdatedAtUtc = DateTimeOffset.UtcNow;

        AddAudit(
            "SOP",
            item.Code,
            $"{actor} marked shift checklist '{item.Title}' as {(item.IsChecked ? "completed" : "unchecked")}.",
            actor,
            "Central Warehouse"
        );
        await db.SaveChangesAsync(ct);

        return WarehouseDtoMapper.ToDto(item);
    }
}
