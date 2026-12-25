using Aurevix.Api.Data;
using Aurevix.Api.Modules.Warehouse;
using Aurevix.Api.Modules.Warehouse.Domain;
using Microsoft.EntityFrameworkCore;

namespace Aurevix.Api.Tests;

/// <summary>Example requests, picking work and exceptions. Only tests use them.</summary>
internal static class WarehouseWorkflowTestData
{
    private const string DefaultWarehouseCode = WarehouseCodes.Central;

    public static async Task EnsureSeededAsync(ApplicationDbContext db, CancellationToken ct)
    {
        if (!await db.WarehouseBranchRequests.AnyAsync(x => x.WarehouseCode == DefaultWarehouseCode, ct))
        {
            var req1 = Request(
                "BREQ-1048",
                "Moratuwa Branch",
                "BR_001",
                "Today · 09:15 AM",
                95,
                "Urgent",
                "Pending",
                "Dispatch Bay 02",
                "Weekend rush restock request.",
                [
                    ("SKU-R25", "Keeri Samba Rice 5kg", 40),
                    ("SKU-M01", "Rich Life Fresh Milk 1L", 30),
                    ("SKU-OIL", "Fortune Cooking Oil 1L", 25),
                ]
            );
            var req2 = Request(
                "BREQ-1047",
                "Kandy City Branch",
                "BR_002",
                "Today · 08:30 AM",
                85,
                "Standard",
                "Pending",
                "Dispatch Bay 04",
                "Scheduled Tuesday delivery transfer.",
                [("SKU-TEA", "Zesta Premium Tea 200g", 50), ("SKU-SUG", "White Sugar 1kg", 35)]
            );
            var req3 = Request(
                "BREQ-1046",
                "Galle Fort Branch",
                "BR_003",
                "Yesterday · 16:20 PM",
                50,
                "Urgent",
                "Approved",
                "Reefer Bay 01",
                "Chilled freight truck departing at 11:30 AM.",
                [("SKU-CHK", "Fresh Whole Chicken 1kg", 30), ("SKU-FSH", "Sailfish Slices 500g", 20)]
            );
            var req4 = Request(
                "BREQ-1045",
                "Kurunegala Branch",
                "BR_004",
                "Yesterday · 14:10 PM",
                105,
                "Standard",
                "Dispatched",
                "Dispatch Bay 01",
                "Dispatched via Waybill WB-9921.",
                [("SKU-FLR", "Wheat Flour 1kg", 45), ("SKU-DET", "Sunlight Detergent 1kg", 60)]
            );
            var req5 = Request(
                "BREQ-1044",
                "Negombo Coastal Branch",
                "BR_005",
                "20 Nov · 11:45 AM",
                15,
                "Low",
                "Rejected",
                "Dispatch Bay 03",
                "Stock quantity insufficient in warehouse cooler.",
                [("SKU-APP", "Royal Gala Apples (Box)", 15)]
            );
            db.WarehouseBranchRequests.AddRange(req1, req2, req3, req4, req5);
        }

        if (!await db.WarehousePickingTasks.AnyAsync(x => x.WarehouseCode == DefaultWarehouseCode, ct))
        {
            db.WarehousePickingTasks.AddRange(
                Pick(
                    "PKL-1047-01",
                    "BREQ-1047",
                    "Kandy Central Branch",
                    "BR_002",
                    "Zone B · Meat & Seafood",
                    "Samantha Fernando",
                    "Chicken Breast Fillet 1kg",
                    "SKU-CHK",
                    "890103022341",
                    "BATCH-2026-11-CH",
                    "2026-12-05",
                    "Zone B · Chiller B1",
                    "Rack B01 · Shelf 2",
                    25,
                    25,
                    "Ready for Dispatch",
                    100,
                    "PSL-1047-B"
                ),
                Pick(
                    "PKL-1047-02",
                    "BREQ-1047",
                    "Kandy Central Branch",
                    "BR_002",
                    "Zone C · Grocery & Dry Products",
                    "Roshan Silva",
                    "Prima Superior Wheat Flour 1kg",
                    "SKU-FLR",
                    "890103066542",
                    "BATCH-2026-10-FL",
                    "2027-04-10",
                    "Zone C · Rack 05",
                    "Rack C03 · Shelf 1",
                    45,
                    40,
                    "In Progress",
                    89,
                    null
                ),
                Pick(
                    "PKL-1045-01",
                    "BREQ-1045",
                    "Kurunegala Town Branch",
                    "BR_004",
                    "Zone D · Dairy & Chilled Products",
                    "Kapila Gamage",
                    "Rich Life Fresh Milk 1L",
                    "SKU-M01",
                    "890103055412",
                    "BATCH-2026-11-BT",
                    "2027-01-20",
                    "Zone D · Bin D01",
                    "Rack D03 · Shelf 2",
                    40,
                    40,
                    "Packed",
                    100,
                    "PSL-1045-A"
                ),
                Pick(
                    "PKL-1045-02",
                    "BREQ-1045",
                    "Kurunegala Town Branch",
                    "BR_004",
                    "Zone C · Grocery & Dry Products",
                    "Dileep Madushan",
                    "Keeri Samba Rice 5kg",
                    "SKU-R25",
                    "890103078914",
                    "BATCH-2026-11-RC",
                    "2027-05-30",
                    "Zone C · Rack 04",
                    "Rack C01 · Shelf 2",
                    45,
                    0,
                    "Pending",
                    0,
                    null
                ),
                Pick(
                    "PKL-1046-01",
                    "BREQ-1046",
                    "Galle Fort Branch",
                    "BR_003",
                    "Zone C · Grocery & Dry Products",
                    "Roshan Silva",
                    "Fortune Cooking Oil 1L Bottle",
                    "SKU-OIL",
                    "890103099120",
                    "BATCH-2026-10-OL",
                    "2027-08-15",
                    "Zone C · Bin C03",
                    "Rack C04 · Shelf 1",
                    30,
                    30,
                    "Completed",
                    100,
                    "PSL-1046-A"
                )
            );
        }

        if (!await db.WarehouseRelocationTasks.AnyAsync(x => x.WarehouseCode == DefaultWarehouseCode, ct))
        {
            db.WarehouseRelocationTasks.AddRange(
                Relocation(
                    "REL-201",
                    "SKU-M01",
                    "Rich Life Fresh Milk 1L",
                    "Relocate Milk pallets to Chiller Bin D01",
                    "Zone J · Receiving Dock",
                    "Zone D / Bin D01",
                    24,
                    "M-2710",
                    "Relocation requested",
                    "amber",
                    "Kapila Gamage"
                ),
                Relocation(
                    "REL-202",
                    "SKU-EGG",
                    "Fresh Farm Brown Eggs (10-pack)",
                    "Put away inbound Eggs batch to Chiller Bin D03",
                    "Zone J · Staging Bay 02",
                    "Zone D / Bin D03",
                    30,
                    "EG-081",
                    "Putaway assigned",
                    "blue",
                    "Kapila Gamage"
                )
            );
        }

        if (!await db.WarehouseStaffTasks.AnyAsync(x => x.WarehouseCode == DefaultWarehouseCode, ct))
        {
            db.WarehouseStaffTasks.AddRange(
                StaffTask(
                    "TSK-101",
                    "Verify inbound produce crates",
                    "Zone A · Cooler A2 · 25 crates awaiting scan",
                    "In Progress",
                    "blue",
                    "SKU-APP"
                ),
                StaffTask(
                    "TSK-102",
                    "Move Rich Life Fresh Milk to Chiller D01",
                    "FEFO priority batch M-2710",
                    "Pending",
                    "amber",
                    "REL-201"
                ),
                StaffTask(
                    "TSK-103",
                    "Complete Kurunegala packing manifest",
                    "40 units verified for Dispatch Bay 01",
                    "Completed",
                    "green",
                    "PKL-1045-01"
                ),
                StaffTask(
                    "TSK-104",
                    "Inspect Zone B chiller seal & log temp",
                    "SOP compliance check requested by Manager",
                    "Pending",
                    "red",
                    "SOP-F-02"
                )
            );
        }

        if (!await db.WarehouseStockAdjustments.AnyAsync(x => x.WarehouseCode == DefaultWarehouseCode, ct))
        {
            db.WarehouseStockAdjustments.AddRange(
                Adjustment(
                    "ADJ-WH-081",
                    "SKU-M01",
                    "Rich Life Fresh Milk 1L",
                    "Zone D · Bin D01",
                    28,
                    24,
                    "Damaged goods",
                    "Today · 09:40 AM",
                    "Kapila Gamage",
                    "Pending Review"
                ),
                Adjustment(
                    "ADJ-WH-080",
                    "SKU-R25",
                    "Keeri Samba Rice 5kg",
                    "Zone C · Bin C02",
                    250,
                    280,
                    "Cycle count discrepancy",
                    "Today · 08:15 AM",
                    "Nimal Perera",
                    "Approved"
                ),
                Adjustment(
                    "ADJ-WH-079",
                    "SKU-OIL",
                    "Fortune Cooking Oil 1L Bottle",
                    "Zone C · Bin C03",
                    147,
                    145,
                    "Spillage",
                    "Yesterday · 17:00 PM",
                    "Sunil Fernando",
                    "Approved"
                ),
                Adjustment(
                    "ADJ-WH-078",
                    "SKU-FLR",
                    "Prima Superior Wheat Flour 1kg",
                    "Zone C · Bin C08",
                    18,
                    12,
                    "Packaging tear",
                    "Yesterday · 13:20 PM",
                    "Roshan Silva",
                    "Recount Requested"
                )
            );
        }

        if (!await db.WarehouseExceptionRecords.AnyAsync(x => x.WarehouseCode == DefaultWarehouseCode, ct))
        {
            db.WarehouseExceptionRecords.AddRange(
                Exc(
                    "EXC-0912",
                    "SKU-M01",
                    "Rich Life Fresh Milk 1L",
                    "Zone D · Bin D01",
                    "Packaging tear",
                    "Medium",
                    "Stored stock",
                    "M-2710",
                    "Lanka Dairy Co.",
                    "2026-11-28",
                    4,
                    "Today · 09:30 AM",
                    "Kapila Gamage",
                    "Open",
                    "Pending Review",
                    "Carton corner punctured during pallet offloading.",
                    "Isolate in return bay and create credit debit memo for supplier."
                ),
                Exc(
                    "EXC-0911",
                    "SKU-APP",
                    "Crisp Royal Gala Apples (Box 5kg)",
                    "Zone A · Bin A01",
                    "Expiry within 48h",
                    "High",
                    "Stored stock",
                    "AP-102",
                    "Lanka Agro Fresh",
                    "2026-11-26",
                    2,
                    "Today · 08:15 AM",
                    "Nuwan Kumara",
                    "Investigating",
                    "Task Issued",
                    "2 boxes showing softness. Immediate clearance suggested.",
                    "Apply 20% discount transfer to Moratuwa branch or write off to compost."
                ),
                Exc(
                    "EXC-0910",
                    "SKU-CHK",
                    "Freezer Fresh Whole Chicken 1kg",
                    "Zone B · Chiller B1",
                    "Temperature break",
                    "High",
                    "Stored stock",
                    "CH-331",
                    "Bairaha Farms",
                    "2026-11-29",
                    12,
                    "Yesterday · 16:45 PM",
                    "Samantha Fernando",
                    "Open",
                    "Awaiting Action",
                    "Door seal left slightly ajar. Chiller temp recorded at +7°C.",
                    "Core temperature inspection required before dispatch clearance."
                ),
                Exc(
                    "EXC-0909",
                    "SKU-FLR",
                    "Prima Superior Wheat Flour 1kg",
                    "Zone C · Bin C08",
                    "Damaged in transit",
                    "Low",
                    "Supplier arrival",
                    "FL-402",
                    "Prima Ceylon",
                    "2026-12-10",
                    6,
                    "Yesterday · 11:20 AM",
                    "Roshan Silva",
                    "Resolved",
                    "Resolved",
                    "Bags torn on delivery pallet. Claim logged with Lanka Haulage.",
                    "Resolved. Full claim reimbursement credited."
                )
            );
        }

        if (!await db.WarehouseManagerInstructions.AnyAsync(x => x.WarehouseCode == DefaultWarehouseCode, ct))
        {
            db.WarehouseManagerInstructions.AddRange(
                Instruction(
                    "INST-01",
                    "Quarantine Damaged Milk Cartons",
                    "Rich Life Fresh Milk 1L (SKU-M01)",
                    "Move 4 punctured cartons from Bin D01 to Quarantine Bay.",
                    "Priority",
                    "Acknowledge Quarantine",
                    "red",
                    "Manager requested photo evidence before supplier debit claim.",
                    false
                ),
                Instruction(
                    "INST-02",
                    "Verify Zone B Chiller Door Gasket",
                    "Freezer Fresh Whole Chicken 1kg (SKU-CHK)",
                    "Confirm core temperature returns to 0°C – 4°C before dispatch.",
                    "Cold Chain",
                    "Confirm Temp Check",
                    "amber",
                    "Record digital logger reading in SOP-05 logbook.",
                    false
                )
            );
        }

        if (!await db.WarehouseStaffMembers.AnyAsync(x => x.WarehouseCode == DefaultWarehouseCode, ct))
        {
            db.WarehouseStaffMembers.AddRange(
                StaffMember(
                    "EMP-WH-011",
                    "Kapila Gamage",
                    "kapila.gamage",
                    "Inventory Auditor",
                    "Zone A & Zone D",
                    "Day Shift",
                    "On Duty",
                    "077 451 2201",
                    "kapila.gamage@aurevix.com",
                    42,
                    1
                ),
                StaffMember(
                    "EMP-WH-012",
                    "Samantha Fernando",
                    "samantha.fernando",
                    "Quality Checker",
                    "Zone B · Meat & Seafood",
                    "Day Shift",
                    "On Duty",
                    "077 451 2202",
                    "samantha.fernando@aurevix.com",
                    38,
                    2
                ),
                StaffMember(
                    "EMP-WH-013",
                    "Roshan Silva",
                    "roshan.silva",
                    "Dispatch Coordinator",
                    "Zone C · Grocery & Dry Products",
                    "Day Shift",
                    "On Duty",
                    "077 451 2203",
                    "roshan.silva@aurevix.com",
                    51,
                    3
                ),
                StaffMember(
                    "EMP-WH-014",
                    "Dileep Madushan",
                    "dileep.madushan",
                    "Forklift Operator",
                    "Zone C & Zone G",
                    "Day Shift",
                    "Break",
                    "077 451 2204",
                    "dileep.madushan@aurevix.com",
                    34,
                    4
                ),
                StaffMember(
                    "EMP-WH-015",
                    "Sunil Fernando",
                    "sunil.fernando",
                    "Inbound Receiver",
                    "Zone E & Zone J",
                    "Night Shift",
                    "Off Duty",
                    "077 451 2205",
                    "sunil.fernando@aurevix.com",
                    29,
                    5
                )
            );
        }

        if (!await db.WarehouseNotifications.AnyAsync(x => x.WarehouseCode == DefaultWarehouseCode, ct))
        {
            db.WarehouseNotifications.AddRange(
                Notif(
                    "All",
                    "Branch Request Pending Approval",
                    "Moratuwa Branch (BREQ-1048) requested 95 urgent units.",
                    "10 mins ago",
                    "blue",
                    "◈",
                    "#2563eb",
                    "requests"
                ),
                Notif(
                    "All",
                    "Exception Logged on SKU-M01",
                    "Kapila Gamage reported 4 punctured milk cartons in Zone D.",
                    "25 mins ago",
                    "amber",
                    "⚠",
                    "#d97706",
                    "exceptions"
                ),
                Notif(
                    "All",
                    "SOP Restoration Evidence Submitted",
                    "SOP-02 bulk-bin containment evidence awaits Manager sign-off.",
                    "1 hr ago",
                    "green",
                    "✓",
                    "#16a34a",
                    "sop"
                )
            );
        }

        if (!await db.WarehouseChatConversations.AnyAsync(x => x.WarehouseCode == DefaultWarehouseCode, ct))
        {
            var c1 = new WarehouseChatConversation
            {
                Id = Guid.NewGuid(),
                WarehouseCode = DefaultWarehouseCode,
                Slug = "sahiru-kapila",
                ParticipantAUsername = "sahiru.sheyan",
                ParticipantBUsername = "kapila.gamage",
                ParticipantBName = "Kapila Gamage",
                ParticipantBRole = "Warehouse Staff",
                Initials = "KG",
                LastSnippet = "Moving Rich Life Milk pallets to Chiller Bin D01 now.",
                UpdatedAtUtc = DateTimeOffset.UtcNow,
                Messages =
                [
                    new WarehouseChatMessage
                    {
                        Id = Guid.NewGuid(),
                        SenderUsername = "sahiru.sheyan",
                        Body =
                            "Hi Kapila, please prioritize the Zone D milk relocation and confirm SKU-BCT stock count.",
                        SentAtUtc = DateTimeOffset.UtcNow.AddMinutes(-20),
                    },
                    new WarehouseChatMessage
                    {
                        Id = Guid.NewGuid(),
                        SenderUsername = "kapila.gamage",
                        Body = "Moving Rich Life Milk pallets to Chiller Bin D01 now.",
                        SentAtUtc = DateTimeOffset.UtcNow.AddMinutes(-10),
                    },
                ],
            };
            var c2 = new WarehouseChatConversation
            {
                Id = Guid.NewGuid(),
                WarehouseCode = DefaultWarehouseCode,
                Slug = "sahiru-sakith",
                ParticipantAUsername = "sahiru.sheyan",
                ParticipantBUsername = "sakith.wijeshighe",
                ParticipantBName = "Sakith Wijesinghe",
                ParticipantBRole = "Purchasing Manager",
                Initials = "SW",
                LastSnippet = "Supplier PO-4582 arriving at Bay 02 tomorrow morning.",
                UpdatedAtUtc = DateTimeOffset.UtcNow.AddHours(-1),
                Messages =
                [
                    new WarehouseChatMessage
                    {
                        Id = Guid.NewGuid(),
                        SenderUsername = "sakith.wijeshighe",
                        Body = "Supplier PO-4582 arriving at Bay 02 tomorrow morning.",
                        SentAtUtc = DateTimeOffset.UtcNow.AddHours(-1),
                    },
                ],
            };
            db.WarehouseChatConversations.AddRange(c1, c2);
        }

        if (!await db.WarehouseReplenishmentRequests.AnyAsync(x => x.WarehouseCode == DefaultWarehouseCode, ct))
        {
            db.WarehouseReplenishmentRequests.AddRange(
                new WarehouseReplenishmentRequest
                {
                    Id = Guid.NewGuid(),
                    WarehouseCode = DefaultWarehouseCode,
                    ReplenishmentCode = "RPL-2042",
                    ItemsSummary = "Keeri Samba Rice 5kg, Rich Life Fresh Milk 1L",
                    QuantitiesSummary = "150 units",
                    DateLabel = "18 Oct 2026",
                    PurchasingOfficer = "Sakith Wijesinghe",
                    Status = "Approved",
                    Notes = "Primary weekly dairy and grain replenishment.",
                    CreatedAtUtc = DateTimeOffset.UtcNow.AddDays(-2),
                },
                new WarehouseReplenishmentRequest
                {
                    Id = Guid.NewGuid(),
                    WarehouseCode = DefaultWarehouseCode,
                    ReplenishmentCode = "RPL-2041",
                    ItemsSummary = "White Sugar 1kg, Zesta Premium Tea 200g",
                    QuantitiesSummary = "120 units · 160 units",
                    DateLabel = "17 Oct 2026",
                    PurchasingOfficer = "Sakith Wijesinghe",
                    Status = "In Progress",
                    Notes = "Queued for supplier transit confirmation.",
                    CreatedAtUtc = DateTimeOffset.UtcNow.AddDays(-3),
                },
                new WarehouseReplenishmentRequest
                {
                    Id = Guid.NewGuid(),
                    WarehouseCode = DefaultWarehouseCode,
                    ReplenishmentCode = "RPL-2040",
                    ItemsSummary = "Prima Superior Wheat Flour 1kg, Farm Brown Eggs 10pk",
                    QuantitiesSummary = "180 units",
                    DateLabel = "15 Oct 2026",
                    PurchasingOfficer = "Sakith Wijesinghe",
                    Status = "Received",
                    Notes = "Verified at Receiving Bay 01.",
                    CreatedAtUtc = DateTimeOffset.UtcNow.AddDays(-5),
                }
            );
        }

        if (!await db.WarehouseGoodsReceipts.AnyAsync(x => x.WarehouseCode == DefaultWarehouseCode, ct))
        {
            db.WarehouseGoodsReceipts.AddRange(
                new WarehouseGoodsReceipt
                {
                    Id = Guid.NewGuid(),
                    WarehouseCode = DefaultWarehouseCode,
                    ReceiptCode = "RCV-2042",
                    LinkedReference = "RPL-2042",
                    SupplierName = "Lanka Dairy Co.",
                    ItemsSummary = "Keeri Samba Rice 5kg, Rich Life Fresh Milk 1L",
                    QuantitiesSummary = "150 units",
                    TotalReceivedQty = 150,
                    ReceivedDateLabel = "19 Oct 2026",
                    ReceivedBy = "Sahiru Sheyan",
                    Status = "Received",
                    ReceivedAtUtc = DateTimeOffset.UtcNow.AddDays(-1),
                },
                new WarehouseGoodsReceipt
                {
                    Id = Guid.NewGuid(),
                    WarehouseCode = DefaultWarehouseCode,
                    ReceiptCode = "RCV-2041",
                    LinkedReference = "RPL-2041",
                    SupplierName = "Watawala Estates",
                    ItemsSummary = "White Sugar 1kg, Zesta Premium Tea 200g",
                    QuantitiesSummary = "120 units · 160 units",
                    TotalReceivedQty = 280,
                    ReceivedDateLabel = "19 Oct 2026",
                    ReceivedBy = "Sunil Fernando",
                    Status = "Partially Received",
                    ReceivedAtUtc = DateTimeOffset.UtcNow.AddDays(-1),
                }
            );
        }

        if (!await db.WarehouseSupplyAdjustmentRequests.AnyAsync(x => x.WarehouseCode == DefaultWarehouseCode, ct))
        {
            db.WarehouseSupplyAdjustmentRequests.AddRange(
                new WarehouseSupplyAdjustmentRequest
                {
                    Id = Guid.NewGuid(),
                    WarehouseCode = DefaultWarehouseCode,
                    RequestCode = "SUP-2026-014",
                    ProductSummary = "White Sugar 1kg · SKU-SUG",
                    CurrentQtyLabel = "200 units",
                    RequestedQtyLabel = "250 units",
                    DeliveryFrequency = "Weekly",
                    EffectiveDate = "01 Dec 2026",
                    Reason = "Higher demand in weekend retail replenishment cycle.",
                    RequestedBy = "Sahiru Sheyan",
                    Status = "Pending Review",
                    CreatedAtUtc = DateTimeOffset.UtcNow.AddDays(-1),
                },
                new WarehouseSupplyAdjustmentRequest
                {
                    Id = Guid.NewGuid(),
                    WarehouseCode = DefaultWarehouseCode,
                    RequestCode = "SUP-2026-012",
                    ProductSummary = "Zesta Tea 200g · SKU-TEA",
                    CurrentQtyLabel = "150 units",
                    RequestedQtyLabel = "120 units",
                    DeliveryFrequency = "Bi-weekly",
                    EffectiveDate = "28 Nov 2026",
                    Reason = "Align order cadence with current dry zone buffer.",
                    RequestedBy = "Sahiru Sheyan",
                    Status = "Approved / Scheduled",
                    CreatedAtUtc = DateTimeOffset.UtcNow.AddDays(-3),
                },
                new WarehouseSupplyAdjustmentRequest
                {
                    Id = Guid.NewGuid(),
                    WarehouseCode = DefaultWarehouseCode,
                    RequestCode = "SUP-2026-009",
                    ProductSummary = "Wheat Flour 1kg · SKU-FLR",
                    CurrentQtyLabel = "120 units",
                    RequestedQtyLabel = "150 units",
                    DeliveryFrequency = "Weekly",
                    EffectiveDate = "20 Nov 2026",
                    Reason = "Seasonal bakery replenishment spike.",
                    RequestedBy = "Sahiru Sheyan",
                    Status = "Rejected",
                    CreatedAtUtc = DateTimeOffset.UtcNow.AddDays(-5),
                }
            );
        }

        await WarehouseSopTemplate.AddMissingAsync(db, ct);

        await db.SaveChangesAsync(ct);
    }

    private static WarehouseBranchRequest Request(
        string code,
        string branch,
        string branchCode,
        string dateLabel,
        int total,
        string priority,
        string status,
        string bay,
        string remarks,
        (string sku, string name, int qty)[] items
    ) =>
        new()
        {
            Id = Guid.NewGuid(),
            WarehouseCode = DefaultWarehouseCode,
            RequestCode = code,
            BranchName = branch,
            BranchCode = branchCode,
            RequestedDateLabel = dateLabel,
            TotalUnits = total,
            Priority = priority,
            Status = status,
            DestinationBay = bay,
            Remarks = remarks,
            CreatedAtUtc = DateTimeOffset.UtcNow,
            Items = items
                .Select(i => new WarehouseBranchRequestItem
                {
                    Id = Guid.NewGuid(),
                    Sku = i.sku,
                    ProductName = i.name,
                    Quantity = i.qty,
                })
                .ToList(),
        };

    private static WarehousePickingTask Pick(
        string code,
        string reqCode,
        string branch,
        string branchCode,
        string dept,
        string staff,
        string prod,
        string sku,
        string barcode,
        string batch,
        string expiry,
        string loc,
        string rack,
        int approved,
        int picked,
        string status,
        int progress,
        string? slip
    ) =>
        new()
        {
            Id = Guid.NewGuid(),
            WarehouseCode = DefaultWarehouseCode,
            TaskCode = code,
            RequestCode = reqCode,
            BranchName = branch,
            BranchCode = branchCode,
            Department = dept,
            AssignedStaff = staff,
            ProductName = prod,
            Sku = sku,
            Barcode = barcode,
            BatchNumber = batch,
            ExpiryDate = expiry,
            StorageLocation = loc,
            RackShelf = rack,
            ApprovedQty = approved,
            PickedQty = picked,
            RemainingQty = Math.Max(0, approved - picked),
            Status = status,
            Progress = progress,
            FefoCompliant = true,
            PackingSlipId = slip,
            UpdatedAtUtc = DateTimeOffset.UtcNow,
        };

    private static WarehouseRelocationTask Relocation(
        string code,
        string sku,
        string prod,
        string title,
        string src,
        string dest,
        int qty,
        string batch,
        string status,
        string tone,
        string staff
    ) =>
        new()
        {
            Id = Guid.NewGuid(),
            WarehouseCode = DefaultWarehouseCode,
            TaskCode = code,
            Sku = sku,
            ProductName = prod,
            Title = title,
            SourceLocation = src,
            DestLocation = dest,
            Quantity = qty,
            BatchNumber = batch,
            Status = status,
            PriorityTone = tone,
            AssignedStaff = staff,
            CreatedAtUtc = DateTimeOffset.UtcNow,
        };

    private static WarehouseStaffTask StaffTask(
        string code,
        string title,
        string detail,
        string status,
        string tone,
        string? refCode
    ) =>
        new()
        {
            Id = Guid.NewGuid(),
            WarehouseCode = DefaultWarehouseCode,
            TaskCode = code,
            Title = title,
            Detail = detail,
            Status = status,
            Tone = tone,
            ReferenceCode = refCode,
            UpdatedAtUtc = DateTimeOffset.UtcNow,
        };

    private static WarehouseStockAdjustment Adjustment(
        string code,
        string sku,
        string prod,
        string loc,
        int rec,
        int cnt,
        string reason,
        string dateLabel,
        string by,
        string status
    ) =>
        new()
        {
            Id = Guid.NewGuid(),
            WarehouseCode = DefaultWarehouseCode,
            AdjustmentCode = code,
            Sku = sku,
            ProductName = prod,
            Location = loc,
            RecordedQty = rec,
            CountedQty = cnt,
            Variance = cnt - rec,
            Reason = reason,
            DateLabel = dateLabel,
            ReportedBy = by,
            Status = status,
            CreatedAtUtc = DateTimeOffset.UtcNow,
        };

    private static WarehouseExceptionRecord Exc(
        string code,
        string sku,
        string prod,
        string zone,
        string type,
        string sev,
        string src,
        string batch,
        string? supplier,
        string? expiry,
        int qty,
        string dateLabel,
        string by,
        string mgrStatus,
        string staffStatus,
        string notes,
        string action
    ) =>
        new()
        {
            Id = Guid.NewGuid(),
            WarehouseCode = DefaultWarehouseCode,
            ExceptionCode = code,
            Sku = sku,
            ProductName = prod,
            Zone = zone,
            ExceptionType = type,
            Severity = sev,
            Source = src,
            BatchNumber = batch,
            Supplier = supplier,
            ExpiryDate = expiry,
            Quantity = qty,
            ReportedDateLabel = dateLabel,
            ReportedBy = by,
            ManagerStatus = mgrStatus,
            StaffStatus = staffStatus,
            Notes = notes,
            ActionRequired = action,
            CreatedAtUtc = DateTimeOffset.UtcNow,
        };

    private static WarehouseManagerInstruction Instruction(
        string code,
        string title,
        string prod,
        string detail,
        string tag,
        string actionLabel,
        string tone,
        string note,
        bool ack
    ) =>
        new()
        {
            Id = Guid.NewGuid(),
            WarehouseCode = DefaultWarehouseCode,
            InstructionCode = code,
            Title = title,
            ProductName = prod,
            Detail = detail,
            Tag = tag,
            ActionLabel = actionLabel,
            Tone = tone,
            Note = note,
            Acknowledged = ack,
            CreatedAtUtc = DateTimeOffset.UtcNow,
        };

    private static WarehouseStaffMemberRecord StaffMember(
        string code,
        string name,
        string username,
        string role,
        string zone,
        string shift,
        string status,
        string phone,
        string email,
        int completed,
        int sort
    ) =>
        new()
        {
            Id = Guid.NewGuid(),
            WarehouseCode = DefaultWarehouseCode,
            EmployeeCode = code,
            Name = name,
            Username = username,
            RoleTitle = role,
            Zone = zone,
            Shift = shift,
            Status = status,
            Phone = phone,
            Email = email,
            CompletedTasks = completed,
            SortOrder = sort,
        };

    private static WarehouseNotificationRecord Notif(
        string role,
        string title,
        string detail,
        string time,
        string tone,
        string sym,
        string accent,
        string page
    ) =>
        new()
        {
            Id = Guid.NewGuid(),
            WarehouseCode = DefaultWarehouseCode,
            TargetRole = role,
            Title = title,
            Detail = detail,
            TimeLabel = time,
            Tone = tone,
            Symbol = sym,
            CategoryAccent = accent,
            TargetPage = page,
            IsRead = false,
            IsDismissed = false,
            CreatedAtUtc = DateTimeOffset.UtcNow,
        };
}
