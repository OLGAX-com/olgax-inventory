using Aurevix.Api.Data;
using Aurevix.Api.Modules.Warehouse.Domain;
using Microsoft.EntityFrameworkCore;

namespace Aurevix.Api.Modules.Warehouse;

/// <summary>The food-safety scorecards, findings and checklist a new warehouse starts with.</summary>
public static class WarehouseSopTemplate
{
    private const string DefaultWarehouseCode = WarehouseCodes.Central;

    /// <summary>Adds each missing part. Returns false when nothing was missing. The caller saves.</summary>
    public static async Task<bool> AddMissingAsync(ApplicationDbContext db, CancellationToken ct)
    {
        var added = false;

        if (!await db.WarehouseSopScorecards.AnyAsync(x => x.WarehouseCode == DefaultWarehouseCode, ct))
        {
            added = true;
            db.WarehouseSopScorecards.AddRange(
                Scorecard(
                    "Vegetable & Fresh Foods",
                    "🍎",
                    "19",
                    "25",
                    "Needs attention",
                    9,
                    3,
                    "↑ +3 restored",
                    "Zone A · Fruits & Vegetables\nZone D · Dairy & Chilled Products",
                    "Bulk-bin cleanliness, freshness and expiry checks.",
                    1
                ),
                Scorecard(
                    "Dry department",
                    "🌾",
                    "22",
                    "25",
                    "Improving",
                    5,
                    2,
                    "↑ +2 restored",
                    "Zone C · Grocery & Dry Products\nZone G · Beverages\nZone H · Personal Care & Health\nZone I · Household Products\nZone J · Other Products",
                    "Date labels, pest checks and food/non-food separation.",
                    2
                ),
                Scorecard(
                    "Meat & Seafood",
                    "🥩",
                    "18",
                    "25",
                    "Critical findings",
                    7,
                    0,
                    "Needs action",
                    "Zone B · Meat & Seafood\nZone E · Frozen Products",
                    "Raw-product segregation, leakage and freezer records.",
                    3
                ),
                Scorecard(
                    "Hot Kitchen",
                    "🥐",
                    "21",
                    "25",
                    "Needs action",
                    4,
                    0,
                    "Needs action",
                    "Zone F · Bakery & Prepared Food",
                    "Preparation-area hygiene and completed shift checks.",
                    4
                )
            );
        }

        if (!await db.WarehouseSopFindings.AnyAsync(x => x.WarehouseCode == DefaultWarehouseCode, ct))
        {
            added = true;
            db.WarehouseSopFindings.AddRange(
                Finding(
                    "SOP-F-01",
                    "Expired produce in bulk bin",
                    "SOP-02 · Expiry control",
                    "Vegetable & Fresh Foods",
                    "Zone A · Fruits & Vegetables",
                    -5,
                    "Pending Action",
                    "Critical",
                    "Kapila Gamage",
                    "Fix & submit  →",
                    "Separate expired stock to quarantine bin immediately and sanitize bulk crate.",
                    null,
                    null
                ),
                Finding(
                    "SOP-F-02",
                    "Raw seafood leakage risk",
                    "SOP-05 · Safe separation",
                    "Meat & Seafood",
                    "Zone B · Meat & Seafood",
                    -4,
                    "Pending Action",
                    "Critical",
                    "Samantha Fernando",
                    "Fix & submit  →",
                    "Empty drip tray, sanitize floor mat and verify raw protein segregation.",
                    null,
                    null
                ),
                Finding(
                    "SOP-F-03",
                    "Freezer -18°C temperature log record",
                    "SOP-06 · Freezer records",
                    "Meat & Seafood",
                    "Zone E · Frozen Products",
                    -3,
                    "Restoration Requested",
                    "Awaiting admin review",
                    "Sunil Fernando",
                    "View submission  →",
                    "Recalibrate digital datalogger and sign shift temperature register.",
                    "Digital datalogger recalibrated and morning/evening records signed.",
                    "Yesterday · 17:45"
                ),
                Finding(
                    "SOP-F-04",
                    "Handwashing check not recorded",
                    "SOP-07 · Prep-area hygiene",
                    "Hot Kitchen",
                    "Zone F · Bakery & Prepared Food",
                    -4,
                    "Warning",
                    "Warning",
                    "Mahesh Bandara",
                    "Acknowledge & log  →",
                    "Complete shift handwashing sign-off sheet before bakery prep start.",
                    null,
                    null
                ),
                Finding(
                    "SOP-F-05",
                    "Date labels missing on bulk rice cartons",
                    "SOP-03 · Date identification",
                    "Dry department",
                    "Zone C · Grocery & Dry Products",
                    -3,
                    "Restoration Requested",
                    "Awaiting admin review",
                    "Roshan Silva",
                    "View submission  →",
                    "Apply thermal date tags across all bulk cartons.",
                    "40 bulk cartons retagged with thermal expiry labels.",
                    "Today · 09:10"
                ),
                Finding(
                    "SOP-F-06",
                    "Chiller seal replacement & bin cleaning",
                    "SOP-01 · Bulk cleanliness & seal",
                    "Vegetable & Fresh Foods",
                    "Zone D · Dairy & Chilled Products",
                    -4,
                    "Verified & Restored",
                    "Verified correction",
                    "Nuwan Kumara",
                    "View verification  →",
                    "Replace chiller gasket and sanitize produce and dairy holding bins.",
                    "+3 pts restored after chiller seal replacement and bulk bin sanitization.",
                    "17 Nov, 14:15"
                ),
                Finding(
                    "SOP-F-07",
                    "Pallet spacing & pest trap audit",
                    "SOP-04 · Pest & non-food separation",
                    "Dry department",
                    "Zone I · Household Products",
                    -2,
                    "Verified & Restored",
                    "Verified correction",
                    "Dileep Madushan",
                    "View verification  →",
                    "Maintain 45cm wall clearance and verify isolated chemical zone.",
                    "+2 pts restored after pallet spacing and chemical isolation audit.",
                    "17 Nov, 16:00"
                )
            );
        }

        if (!await db.WarehouseSopChecklistItems.AnyAsync(x => x.WarehouseCode == DefaultWarehouseCode, ct))
        {
            added = true;
            db.WarehouseSopChecklistItems.AddRange(
                new WarehouseSopChecklistItem
                {
                    Id = Guid.NewGuid(),
                    WarehouseCode = DefaultWarehouseCode,
                    Code = "SOP-01",
                    Title = "SOP-01 · Bulk-bin hygiene & crate cleanliness",
                    Description = "Wash and disinfect produce crates before refilling with fresh stock.",
                    IsChecked = true,
                    UpdatedBy = "Kapila Gamage",
                    SortOrder = 1,
                },
                new WarehouseSopChecklistItem
                {
                    Id = Guid.NewGuid(),
                    WarehouseCode = DefaultWarehouseCode,
                    Code = "SOP-02",
                    Title = "SOP-02 · Expiry date monitoring & FIFO rotation",
                    Description = "Rotate oldest goods to front. Quarantine items within 48h of expiry.",
                    IsChecked = true,
                    UpdatedBy = "Kapila Gamage",
                    SortOrder = 2,
                },
                new WarehouseSopChecklistItem
                {
                    Id = Guid.NewGuid(),
                    WarehouseCode = DefaultWarehouseCode,
                    Code = "SOP-03",
                    Title = "SOP-03 · Date identification & barcode labels",
                    Description = "Every stored carton must have visible thermal label and SKU barcode.",
                    IsChecked = true,
                    UpdatedBy = "Kapila Gamage",
                    SortOrder = 3,
                },
                new WarehouseSopChecklistItem
                {
                    Id = Guid.NewGuid(),
                    WarehouseCode = DefaultWarehouseCode,
                    Code = "SOP-04",
                    Title = "SOP-04 · Chemical & Food Segregation",
                    Description = "Store cleaning liquids on isolated lower shelves in Zone I only.",
                    IsChecked = true,
                    UpdatedBy = "Kapila Gamage",
                    SortOrder = 4,
                },
                new WarehouseSopChecklistItem
                {
                    Id = Guid.NewGuid(),
                    WarehouseCode = DefaultWarehouseCode,
                    Code = "SOP-05",
                    Title = "SOP-05 · Meat & Seafood drip tray containment",
                    Description = "Never store raw poultry directly above prepared foods or fish.",
                    IsChecked = true,
                    UpdatedBy = "Samantha Fernando",
                    SortOrder = 5,
                }
            );
        }

        return added;
    }

    private static WarehouseSopScorecard Scorecard(
        string dept,
        string sym,
        string score,
        string max,
        string status,
        int ded,
        int rest,
        string move,
        string zones,
        string focus,
        int sort
    ) =>
        new()
        {
            Id = Guid.NewGuid(),
            WarehouseCode = DefaultWarehouseCode,
            Department = dept,
            Symbol = sym,
            Score = score,
            MaxScore = max,
            Status = status,
            Deductions = ded,
            Restored = rest,
            Movement = move,
            Zones = zones,
            KeyFocus = focus,
            SortOrder = sort,
        };

    private static WarehouseSopFinding Finding(
        string code,
        string title,
        string crit,
        string dept,
        string zone,
        int pts,
        string mgrStatus,
        string staffStatus,
        string staff,
        string actionLabel,
        string? contain,
        string? evNote,
        string? evTime
    ) =>
        new()
        {
            Id = Guid.NewGuid(),
            WarehouseCode = DefaultWarehouseCode,
            FindingCode = code,
            Title = title,
            Criterion = crit,
            Department = dept,
            Zone = zone,
            Points = pts,
            ManagerStatus = mgrStatus,
            StaffStatus = staffStatus,
            AssignedStaff = staff,
            ActionLabel = actionLabel,
            ContainmentAction = contain,
            EvidenceNote = evNote,
            EvidenceSubmittedAt = evTime,
            UpdatedAtUtc = DateTimeOffset.UtcNow,
        };
}
