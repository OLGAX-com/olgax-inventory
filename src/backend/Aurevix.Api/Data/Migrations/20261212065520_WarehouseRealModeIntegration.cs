using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Aurevix.Api.Data.Migrations
{
    /// <inheritdoc />
    public partial class WarehouseRealModeIntegration : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "WarehouseAuditLogs",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    WarehouseCode = table.Column<string>(type: "character varying(32)", maxLength: 32, nullable: false),
                    Type = table.Column<string>(type: "character varying(32)", maxLength: 32, nullable: false),
                    Reference = table.Column<string>(type: "character varying(64)", maxLength: 64, nullable: false),
                    Detail = table.Column<string>(type: "character varying(500)", maxLength: 500, nullable: false),
                    Actor = table.Column<string>(type: "character varying(120)", maxLength: 120, nullable: false),
                    Location = table.Column<string>(type: "character varying(160)", maxLength: 160, nullable: false),
                    CreatedAtUtc = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_WarehouseAuditLogs", x => x.Id);
                });

            migrationBuilder.CreateTable(
                name: "WarehouseBranchRequests",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    WarehouseCode = table.Column<string>(type: "character varying(32)", maxLength: 32, nullable: false),
                    RequestCode = table.Column<string>(type: "character varying(32)", maxLength: 32, nullable: false),
                    BranchName = table.Column<string>(type: "character varying(120)", maxLength: 120, nullable: false),
                    BranchCode = table.Column<string>(type: "character varying(32)", maxLength: 32, nullable: false),
                    RequestedDateLabel = table.Column<string>(type: "character varying(64)", maxLength: 64, nullable: false),
                    TotalUnits = table.Column<int>(type: "integer", nullable: false),
                    Priority = table.Column<string>(type: "character varying(24)", maxLength: 24, nullable: false),
                    Status = table.Column<string>(type: "character varying(32)", maxLength: 32, nullable: false),
                    DestinationBay = table.Column<string>(type: "character varying(64)", maxLength: 64, nullable: false),
                    Remarks = table.Column<string>(type: "character varying(500)", maxLength: 500, nullable: true),
                    CreatedAtUtc = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    Version = table.Column<int>(type: "integer", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_WarehouseBranchRequests", x => x.Id);
                });

            migrationBuilder.CreateTable(
                name: "WarehouseChatConversations",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    WarehouseCode = table.Column<string>(type: "character varying(32)", maxLength: 32, nullable: false),
                    Slug = table.Column<string>(type: "character varying(120)", maxLength: 120, nullable: false),
                    ParticipantAUsername = table.Column<string>(type: "character varying(120)", maxLength: 120, nullable: false),
                    ParticipantBUsername = table.Column<string>(type: "character varying(120)", maxLength: 120, nullable: false),
                    ParticipantBName = table.Column<string>(type: "character varying(120)", maxLength: 120, nullable: false),
                    ParticipantBRole = table.Column<string>(type: "character varying(80)", maxLength: 80, nullable: false),
                    Initials = table.Column<string>(type: "character varying(8)", maxLength: 8, nullable: false),
                    LastSnippet = table.Column<string>(type: "character varying(500)", maxLength: 500, nullable: false),
                    UpdatedAtUtc = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_WarehouseChatConversations", x => x.Id);
                });

            migrationBuilder.CreateTable(
                name: "WarehouseExceptionRecords",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    WarehouseCode = table.Column<string>(type: "character varying(32)", maxLength: 32, nullable: false),
                    ExceptionCode = table.Column<string>(type: "character varying(32)", maxLength: 32, nullable: false),
                    Sku = table.Column<string>(type: "character varying(64)", maxLength: 64, nullable: false),
                    ProductName = table.Column<string>(type: "character varying(200)", maxLength: 200, nullable: false),
                    Zone = table.Column<string>(type: "character varying(160)", maxLength: 160, nullable: false),
                    ExceptionType = table.Column<string>(type: "character varying(64)", maxLength: 64, nullable: false),
                    Severity = table.Column<string>(type: "character varying(24)", maxLength: 24, nullable: false),
                    Source = table.Column<string>(type: "character varying(40)", maxLength: 40, nullable: false),
                    BatchNumber = table.Column<string>(type: "character varying(64)", maxLength: 64, nullable: false),
                    Supplier = table.Column<string>(type: "character varying(160)", maxLength: 160, nullable: true),
                    ExpiryDate = table.Column<string>(type: "character varying(32)", maxLength: 32, nullable: true),
                    Quantity = table.Column<int>(type: "integer", nullable: false),
                    ReportedDateLabel = table.Column<string>(type: "character varying(64)", maxLength: 64, nullable: false),
                    ReportedBy = table.Column<string>(type: "character varying(120)", maxLength: 120, nullable: false),
                    ManagerStatus = table.Column<string>(type: "character varying(32)", maxLength: 32, nullable: false),
                    StaffStatus = table.Column<string>(type: "character varying(32)", maxLength: 32, nullable: false),
                    Notes = table.Column<string>(type: "character varying(1000)", maxLength: 1000, nullable: false),
                    ActionRequired = table.Column<string>(type: "character varying(500)", maxLength: 500, nullable: false),
                    CreatedAtUtc = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    Version = table.Column<int>(type: "integer", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_WarehouseExceptionRecords", x => x.Id);
                });

            migrationBuilder.CreateTable(
                name: "WarehouseManagerInstructions",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    WarehouseCode = table.Column<string>(type: "character varying(32)", maxLength: 32, nullable: false),
                    InstructionCode = table.Column<string>(type: "character varying(32)", maxLength: 32, nullable: false),
                    Title = table.Column<string>(type: "character varying(200)", maxLength: 200, nullable: false),
                    ProductName = table.Column<string>(type: "character varying(200)", maxLength: 200, nullable: false),
                    Detail = table.Column<string>(type: "character varying(400)", maxLength: 400, nullable: false),
                    Tag = table.Column<string>(type: "character varying(64)", maxLength: 64, nullable: false),
                    ActionLabel = table.Column<string>(type: "character varying(64)", maxLength: 64, nullable: false),
                    Tone = table.Column<string>(type: "character varying(16)", maxLength: 16, nullable: false),
                    Note = table.Column<string>(type: "character varying(500)", maxLength: 500, nullable: false),
                    Acknowledged = table.Column<bool>(type: "boolean", nullable: false),
                    CreatedAtUtc = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_WarehouseManagerInstructions", x => x.Id);
                });

            migrationBuilder.CreateTable(
                name: "WarehouseNotifications",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    WarehouseCode = table.Column<string>(type: "character varying(32)", maxLength: 32, nullable: false),
                    TargetRole = table.Column<string>(type: "character varying(32)", maxLength: 32, nullable: false),
                    Title = table.Column<string>(type: "character varying(200)", maxLength: 200, nullable: false),
                    Detail = table.Column<string>(type: "character varying(500)", maxLength: 500, nullable: false),
                    TimeLabel = table.Column<string>(type: "character varying(64)", maxLength: 64, nullable: false),
                    Tone = table.Column<string>(type: "character varying(16)", maxLength: 16, nullable: false),
                    Symbol = table.Column<string>(type: "character varying(16)", maxLength: 16, nullable: false),
                    CategoryAccent = table.Column<string>(type: "character varying(24)", maxLength: 24, nullable: false),
                    TargetPage = table.Column<string>(type: "character varying(32)", maxLength: 32, nullable: true),
                    IsRead = table.Column<bool>(type: "boolean", nullable: false),
                    IsDismissed = table.Column<bool>(type: "boolean", nullable: false),
                    CreatedAtUtc = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_WarehouseNotifications", x => x.Id);
                });

            migrationBuilder.CreateTable(
                name: "WarehousePickingTasks",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    WarehouseCode = table.Column<string>(type: "character varying(32)", maxLength: 32, nullable: false),
                    TaskCode = table.Column<string>(type: "character varying(32)", maxLength: 32, nullable: false),
                    RequestCode = table.Column<string>(type: "character varying(32)", maxLength: 32, nullable: false),
                    BranchName = table.Column<string>(type: "character varying(120)", maxLength: 120, nullable: false),
                    BranchCode = table.Column<string>(type: "character varying(32)", maxLength: 32, nullable: false),
                    Department = table.Column<string>(type: "character varying(120)", maxLength: 120, nullable: false),
                    AssignedStaff = table.Column<string>(type: "character varying(120)", maxLength: 120, nullable: false),
                    ProductName = table.Column<string>(type: "character varying(200)", maxLength: 200, nullable: false),
                    Sku = table.Column<string>(type: "character varying(64)", maxLength: 64, nullable: false),
                    Barcode = table.Column<string>(type: "character varying(64)", maxLength: 64, nullable: false),
                    BatchNumber = table.Column<string>(type: "character varying(64)", maxLength: 64, nullable: false),
                    ExpiryDate = table.Column<string>(type: "character varying(32)", maxLength: 32, nullable: false),
                    StorageLocation = table.Column<string>(type: "character varying(160)", maxLength: 160, nullable: false),
                    RackShelf = table.Column<string>(type: "character varying(120)", maxLength: 120, nullable: false),
                    ApprovedQty = table.Column<int>(type: "integer", nullable: false),
                    PickedQty = table.Column<int>(type: "integer", nullable: false),
                    RemainingQty = table.Column<int>(type: "integer", nullable: false),
                    Status = table.Column<string>(type: "character varying(32)", maxLength: 32, nullable: false),
                    Progress = table.Column<int>(type: "integer", nullable: false),
                    FefoCompliant = table.Column<bool>(type: "boolean", nullable: false),
                    PackingSlipId = table.Column<string>(type: "character varying(40)", maxLength: 40, nullable: true),
                    DiscrepancyNote = table.Column<string>(type: "character varying(500)", maxLength: 500, nullable: true),
                    UpdatedAtUtc = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    Version = table.Column<int>(type: "integer", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_WarehousePickingTasks", x => x.Id);
                });

            migrationBuilder.CreateTable(
                name: "WarehouseRelocationTasks",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    WarehouseCode = table.Column<string>(type: "character varying(32)", maxLength: 32, nullable: false),
                    TaskCode = table.Column<string>(type: "character varying(32)", maxLength: 32, nullable: false),
                    Sku = table.Column<string>(type: "character varying(64)", maxLength: 64, nullable: false),
                    ProductName = table.Column<string>(type: "character varying(200)", maxLength: 200, nullable: false),
                    Title = table.Column<string>(type: "character varying(200)", maxLength: 200, nullable: false),
                    SourceLocation = table.Column<string>(type: "character varying(160)", maxLength: 160, nullable: false),
                    DestLocation = table.Column<string>(type: "character varying(160)", maxLength: 160, nullable: false),
                    Quantity = table.Column<int>(type: "integer", nullable: false),
                    BatchNumber = table.Column<string>(type: "character varying(64)", maxLength: 64, nullable: false),
                    Status = table.Column<string>(type: "character varying(40)", maxLength: 40, nullable: false),
                    PriorityTone = table.Column<string>(type: "character varying(16)", maxLength: 16, nullable: false),
                    AssignedStaff = table.Column<string>(type: "character varying(120)", maxLength: 120, nullable: false),
                    CreatedAtUtc = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    Version = table.Column<int>(type: "integer", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_WarehouseRelocationTasks", x => x.Id);
                });

            migrationBuilder.CreateTable(
                name: "WarehouseSopFindings",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    WarehouseCode = table.Column<string>(type: "character varying(32)", maxLength: 32, nullable: false),
                    FindingCode = table.Column<string>(type: "character varying(32)", maxLength: 32, nullable: false),
                    Title = table.Column<string>(type: "character varying(200)", maxLength: 200, nullable: false),
                    Criterion = table.Column<string>(type: "character varying(200)", maxLength: 200, nullable: false),
                    Department = table.Column<string>(type: "character varying(120)", maxLength: 120, nullable: false),
                    Zone = table.Column<string>(type: "character varying(160)", maxLength: 160, nullable: false),
                    Points = table.Column<int>(type: "integer", nullable: false),
                    ManagerStatus = table.Column<string>(type: "character varying(40)", maxLength: 40, nullable: false),
                    StaffStatus = table.Column<string>(type: "character varying(40)", maxLength: 40, nullable: false),
                    AssignedStaff = table.Column<string>(type: "character varying(120)", maxLength: 120, nullable: false),
                    ActionLabel = table.Column<string>(type: "character varying(64)", maxLength: 64, nullable: false),
                    ContainmentAction = table.Column<string>(type: "character varying(500)", maxLength: 500, nullable: true),
                    EvidenceNote = table.Column<string>(type: "character varying(1000)", maxLength: 1000, nullable: true),
                    EvidenceSubmittedAt = table.Column<string>(type: "character varying(64)", maxLength: 64, nullable: true),
                    UpdatedAtUtc = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    Version = table.Column<int>(type: "integer", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_WarehouseSopFindings", x => x.Id);
                });

            migrationBuilder.CreateTable(
                name: "WarehouseSopScorecards",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    WarehouseCode = table.Column<string>(type: "character varying(32)", maxLength: 32, nullable: false),
                    Department = table.Column<string>(type: "character varying(120)", maxLength: 120, nullable: false),
                    Symbol = table.Column<string>(type: "character varying(16)", maxLength: 16, nullable: false),
                    Score = table.Column<string>(type: "character varying(16)", maxLength: 16, nullable: false),
                    MaxScore = table.Column<string>(type: "character varying(16)", maxLength: 16, nullable: false),
                    Status = table.Column<string>(type: "character varying(40)", maxLength: 40, nullable: false),
                    Deductions = table.Column<int>(type: "integer", nullable: false),
                    Restored = table.Column<int>(type: "integer", nullable: false),
                    Movement = table.Column<string>(type: "character varying(40)", maxLength: 40, nullable: false),
                    Zones = table.Column<string>(type: "character varying(200)", maxLength: 200, nullable: false),
                    KeyFocus = table.Column<string>(type: "character varying(500)", maxLength: 500, nullable: false),
                    SortOrder = table.Column<int>(type: "integer", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_WarehouseSopScorecards", x => x.Id);
                });

            migrationBuilder.CreateTable(
                name: "WarehouseStaffMembers",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    WarehouseCode = table.Column<string>(type: "character varying(32)", maxLength: 32, nullable: false),
                    EmployeeCode = table.Column<string>(type: "character varying(32)", maxLength: 32, nullable: false),
                    Name = table.Column<string>(type: "character varying(120)", maxLength: 120, nullable: false),
                    Username = table.Column<string>(type: "character varying(120)", maxLength: 120, nullable: false),
                    RoleTitle = table.Column<string>(type: "character varying(80)", maxLength: 80, nullable: false),
                    Zone = table.Column<string>(type: "character varying(120)", maxLength: 120, nullable: false),
                    Shift = table.Column<string>(type: "character varying(32)", maxLength: 32, nullable: false),
                    Status = table.Column<string>(type: "character varying(32)", maxLength: 32, nullable: false),
                    Phone = table.Column<string>(type: "character varying(40)", maxLength: 40, nullable: false),
                    Email = table.Column<string>(type: "character varying(160)", maxLength: 160, nullable: false),
                    CompletedTasks = table.Column<int>(type: "integer", nullable: false),
                    SortOrder = table.Column<int>(type: "integer", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_WarehouseStaffMembers", x => x.Id);
                });

            migrationBuilder.CreateTable(
                name: "WarehouseStaffTasks",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    WarehouseCode = table.Column<string>(type: "character varying(32)", maxLength: 32, nullable: false),
                    TaskCode = table.Column<string>(type: "character varying(32)", maxLength: 32, nullable: false),
                    Title = table.Column<string>(type: "character varying(200)", maxLength: 200, nullable: false),
                    Detail = table.Column<string>(type: "character varying(400)", maxLength: 400, nullable: false),
                    Status = table.Column<string>(type: "character varying(32)", maxLength: 32, nullable: false),
                    Tone = table.Column<string>(type: "character varying(16)", maxLength: 16, nullable: false),
                    ReferenceCode = table.Column<string>(type: "character varying(64)", maxLength: 64, nullable: true),
                    UpdatedAtUtc = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    Version = table.Column<int>(type: "integer", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_WarehouseStaffTasks", x => x.Id);
                });

            migrationBuilder.CreateTable(
                name: "WarehouseStockAdjustments",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    WarehouseCode = table.Column<string>(type: "character varying(32)", maxLength: 32, nullable: false),
                    AdjustmentCode = table.Column<string>(type: "character varying(32)", maxLength: 32, nullable: false),
                    Sku = table.Column<string>(type: "character varying(64)", maxLength: 64, nullable: false),
                    ProductName = table.Column<string>(type: "character varying(200)", maxLength: 200, nullable: false),
                    Location = table.Column<string>(type: "character varying(160)", maxLength: 160, nullable: false),
                    RecordedQty = table.Column<int>(type: "integer", nullable: false),
                    CountedQty = table.Column<int>(type: "integer", nullable: false),
                    Variance = table.Column<int>(type: "integer", nullable: false),
                    Reason = table.Column<string>(type: "character varying(80)", maxLength: 80, nullable: false),
                    DateLabel = table.Column<string>(type: "character varying(64)", maxLength: 64, nullable: false),
                    ReportedBy = table.Column<string>(type: "character varying(120)", maxLength: 120, nullable: false),
                    Status = table.Column<string>(type: "character varying(32)", maxLength: 32, nullable: false),
                    CreatedAtUtc = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    Version = table.Column<int>(type: "integer", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_WarehouseStockAdjustments", x => x.Id);
                });

            migrationBuilder.CreateTable(
                name: "WarehouseUserProfiles",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    Username = table.Column<string>(type: "character varying(120)", maxLength: 120, nullable: false),
                    Role = table.Column<string>(type: "character varying(40)", maxLength: 40, nullable: false),
                    FirstName = table.Column<string>(type: "character varying(80)", maxLength: 80, nullable: false),
                    MiddleName = table.Column<string>(type: "character varying(80)", maxLength: 80, nullable: false),
                    LastName = table.Column<string>(type: "character varying(80)", maxLength: 80, nullable: false),
                    DisplayName = table.Column<string>(type: "character varying(120)", maxLength: 120, nullable: false),
                    EmployeeId = table.Column<string>(type: "character varying(40)", maxLength: 40, nullable: false),
                    Facility = table.Column<string>(type: "character varying(120)", maxLength: 120, nullable: false),
                    FacilityCode = table.Column<string>(type: "character varying(32)", maxLength: 32, nullable: false),
                    Email = table.Column<string>(type: "character varying(160)", maxLength: 160, nullable: false),
                    Phone = table.Column<string>(type: "character varying(40)", maxLength: 40, nullable: false),
                    Address = table.Column<string>(type: "character varying(300)", maxLength: 300, nullable: false),
                    City = table.Column<string>(type: "character varying(80)", maxLength: 80, nullable: false),
                    Province = table.Column<string>(type: "character varying(80)", maxLength: 80, nullable: false),
                    BirthDate = table.Column<string>(type: "character varying(32)", maxLength: 32, nullable: false),
                    Nic = table.Column<string>(type: "character varying(32)", maxLength: 32, nullable: false),
                    Gender = table.Column<string>(type: "character varying(24)", maxLength: 24, nullable: false),
                    HomeTown = table.Column<string>(type: "character varying(80)", maxLength: 80, nullable: false),
                    Age = table.Column<string>(type: "character varying(16)", maxLength: 16, nullable: false),
                    ShiftHours = table.Column<string>(type: "character varying(64)", maxLength: 64, nullable: false),
                    AssignedZones = table.Column<string>(type: "character varying(200)", maxLength: 200, nullable: false),
                    JoinedDate = table.Column<string>(type: "character varying(64)", maxLength: 64, nullable: false),
                    PhotoDataUrl = table.Column<string>(type: "text", nullable: false),
                    UpdatedAtUtc = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_WarehouseUserProfiles", x => x.Id);
                });

            migrationBuilder.CreateTable(
                name: "WarehouseZones",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    WarehouseCode = table.Column<string>(type: "character varying(32)", maxLength: 32, nullable: false),
                    Code = table.Column<string>(type: "character varying(32)", maxLength: 32, nullable: false),
                    NormalizedCode = table.Column<string>(type: "character varying(32)", maxLength: 32, nullable: false),
                    Name = table.Column<string>(type: "character varying(160)", maxLength: 160, nullable: false),
                    Category = table.Column<string>(type: "character varying(120)", maxLength: 120, nullable: false),
                    Emoji = table.Column<string>(type: "character varying(16)", maxLength: 16, nullable: false),
                    TotalCapacity = table.Column<int>(type: "integer", nullable: false),
                    OccupiedPallets = table.Column<int>(type: "integer", nullable: false),
                    Temperature = table.Column<string>(type: "character varying(64)", maxLength: 64, nullable: false),
                    Aisles = table.Column<string>(type: "character varying(64)", maxLength: 64, nullable: false),
                    AssignedStaff = table.Column<string>(type: "character varying(120)", maxLength: 120, nullable: false),
                    Status = table.Column<string>(type: "character varying(32)", maxLength: 32, nullable: false),
                    Description = table.Column<string>(type: "character varying(500)", maxLength: 500, nullable: false),
                    SortOrder = table.Column<int>(type: "integer", nullable: false),
                    Version = table.Column<int>(type: "integer", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_WarehouseZones", x => x.Id);
                });

            migrationBuilder.CreateTable(
                name: "WarehouseBranchRequestItems",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    BranchRequestId = table.Column<Guid>(type: "uuid", nullable: false),
                    Sku = table.Column<string>(type: "character varying(64)", maxLength: 64, nullable: false),
                    ProductName = table.Column<string>(type: "character varying(200)", maxLength: 200, nullable: false),
                    Quantity = table.Column<int>(type: "integer", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_WarehouseBranchRequestItems", x => x.Id);
                    table.ForeignKey(
                        name: "FK_WarehouseBranchRequestItems_WarehouseBranchRequests_BranchR~",
                        column: x => x.BranchRequestId,
                        principalTable: "WarehouseBranchRequests",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "WarehouseChatMessages",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    ConversationId = table.Column<Guid>(type: "uuid", nullable: false),
                    SenderUsername = table.Column<string>(type: "character varying(120)", maxLength: 120, nullable: false),
                    Body = table.Column<string>(type: "character varying(2000)", maxLength: 2000, nullable: false),
                    SentAtUtc = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_WarehouseChatMessages", x => x.Id);
                    table.ForeignKey(
                        name: "FK_WarehouseChatMessages_WarehouseChatConversations_Conversati~",
                        column: x => x.ConversationId,
                        principalTable: "WarehouseChatConversations",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "WarehouseShelfLocations",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    WarehouseCode = table.Column<string>(type: "character varying(32)", maxLength: 32, nullable: false),
                    LocationCode = table.Column<string>(type: "character varying(40)", maxLength: 40, nullable: false),
                    NormalizedLocationCode = table.Column<string>(type: "character varying(40)", maxLength: 40, nullable: false),
                    ZoneId = table.Column<Guid>(type: "uuid", nullable: false),
                    Rack = table.Column<string>(type: "character varying(32)", maxLength: 32, nullable: false),
                    Shelf = table.Column<string>(type: "character varying(32)", maxLength: 32, nullable: false),
                    Bin = table.Column<string>(type: "character varying(32)", maxLength: 32, nullable: false),
                    Status = table.Column<string>(type: "character varying(40)", maxLength: 40, nullable: false),
                    AssignedStaff = table.Column<string>(type: "character varying(120)", maxLength: 120, nullable: false),
                    Version = table.Column<int>(type: "integer", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_WarehouseShelfLocations", x => x.Id);
                    table.ForeignKey(
                        name: "FK_WarehouseShelfLocations_WarehouseZones_ZoneId",
                        column: x => x.ZoneId,
                        principalTable: "WarehouseZones",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "WarehouseStockItems",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    WarehouseCode = table.Column<string>(type: "character varying(32)", maxLength: 32, nullable: false),
                    Sku = table.Column<string>(type: "character varying(64)", maxLength: 64, nullable: false),
                    NormalizedSku = table.Column<string>(type: "character varying(64)", maxLength: 64, nullable: false),
                    Barcode = table.Column<string>(type: "character varying(64)", maxLength: 64, nullable: false),
                    Name = table.Column<string>(type: "character varying(200)", maxLength: 200, nullable: false),
                    Category = table.Column<string>(type: "character varying(120)", maxLength: 120, nullable: false),
                    Supplier = table.Column<string>(type: "character varying(160)", maxLength: 160, nullable: false),
                    ZoneId = table.Column<Guid>(type: "uuid", nullable: false),
                    ShelfLocationId = table.Column<Guid>(type: "uuid", nullable: true),
                    Rack = table.Column<string>(type: "character varying(32)", maxLength: 32, nullable: false),
                    Bin = table.Column<string>(type: "character varying(32)", maxLength: 32, nullable: false),
                    StockQty = table.Column<int>(type: "integer", nullable: false),
                    ReorderLevel = table.Column<int>(type: "integer", nullable: false),
                    BatchNumber = table.Column<string>(type: "character varying(64)", maxLength: 64, nullable: false),
                    ExpiryDate = table.Column<DateOnly>(type: "date", nullable: true),
                    UnitPriceLkr = table.Column<decimal>(type: "numeric(18,2)", precision: 18, scale: 2, nullable: false),
                    IsQuarantined = table.Column<bool>(type: "boolean", nullable: false),
                    StaffStorageStatus = table.Column<string>(type: "character varying(32)", maxLength: 32, nullable: false),
                    MasterProductId = table.Column<Guid>(type: "uuid", nullable: true),
                    MasterProductSkuId = table.Column<Guid>(type: "uuid", nullable: true),
                    UpdatedAtUtc = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    Version = table.Column<int>(type: "integer", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_WarehouseStockItems", x => x.Id);
                    table.CheckConstraint("CK_WarehouseStockItems_ReorderLevel_NonNegative", "\"ReorderLevel\" >= 0");
                    table.CheckConstraint("CK_WarehouseStockItems_StockQty_NonNegative", "\"StockQty\" >= 0");
                    table.ForeignKey(
                        name: "FK_WarehouseStockItems_WarehouseShelfLocations_ShelfLocationId",
                        column: x => x.ShelfLocationId,
                        principalTable: "WarehouseShelfLocations",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.SetNull);
                    table.ForeignKey(
                        name: "FK_WarehouseStockItems_WarehouseZones_ZoneId",
                        column: x => x.ZoneId,
                        principalTable: "WarehouseZones",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateIndex(
                name: "IX_WarehouseAuditLogs_WarehouseCode_CreatedAtUtc",
                table: "WarehouseAuditLogs",
                columns: new[] { "WarehouseCode", "CreatedAtUtc" });

            migrationBuilder.CreateIndex(
                name: "IX_WarehouseBranchRequestItems_BranchRequestId",
                table: "WarehouseBranchRequestItems",
                column: "BranchRequestId");

            migrationBuilder.CreateIndex(
                name: "IX_WarehouseBranchRequests_WarehouseCode_RequestCode",
                table: "WarehouseBranchRequests",
                columns: new[] { "WarehouseCode", "RequestCode" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_WarehouseChatConversations_WarehouseCode_Slug",
                table: "WarehouseChatConversations",
                columns: new[] { "WarehouseCode", "Slug" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_WarehouseChatMessages_ConversationId",
                table: "WarehouseChatMessages",
                column: "ConversationId");

            migrationBuilder.CreateIndex(
                name: "IX_WarehouseExceptionRecords_WarehouseCode_ExceptionCode",
                table: "WarehouseExceptionRecords",
                columns: new[] { "WarehouseCode", "ExceptionCode" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_WarehouseManagerInstructions_WarehouseCode_InstructionCode",
                table: "WarehouseManagerInstructions",
                columns: new[] { "WarehouseCode", "InstructionCode" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_WarehousePickingTasks_RequestCode",
                table: "WarehousePickingTasks",
                column: "RequestCode");

            migrationBuilder.CreateIndex(
                name: "IX_WarehousePickingTasks_WarehouseCode_TaskCode",
                table: "WarehousePickingTasks",
                columns: new[] { "WarehouseCode", "TaskCode" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_WarehouseRelocationTasks_WarehouseCode_TaskCode",
                table: "WarehouseRelocationTasks",
                columns: new[] { "WarehouseCode", "TaskCode" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_WarehouseShelfLocations_WarehouseCode_NormalizedLocationCode",
                table: "WarehouseShelfLocations",
                columns: new[] { "WarehouseCode", "NormalizedLocationCode" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_WarehouseShelfLocations_ZoneId",
                table: "WarehouseShelfLocations",
                column: "ZoneId");

            migrationBuilder.CreateIndex(
                name: "IX_WarehouseSopFindings_WarehouseCode_FindingCode",
                table: "WarehouseSopFindings",
                columns: new[] { "WarehouseCode", "FindingCode" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_WarehouseSopScorecards_WarehouseCode_Department",
                table: "WarehouseSopScorecards",
                columns: new[] { "WarehouseCode", "Department" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_WarehouseStaffMembers_WarehouseCode_EmployeeCode",
                table: "WarehouseStaffMembers",
                columns: new[] { "WarehouseCode", "EmployeeCode" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_WarehouseStaffTasks_WarehouseCode_TaskCode",
                table: "WarehouseStaffTasks",
                columns: new[] { "WarehouseCode", "TaskCode" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_WarehouseStockAdjustments_WarehouseCode_AdjustmentCode",
                table: "WarehouseStockAdjustments",
                columns: new[] { "WarehouseCode", "AdjustmentCode" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_WarehouseStockItems_ShelfLocationId",
                table: "WarehouseStockItems",
                column: "ShelfLocationId");

            migrationBuilder.CreateIndex(
                name: "IX_WarehouseStockItems_WarehouseCode_Barcode",
                table: "WarehouseStockItems",
                columns: new[] { "WarehouseCode", "Barcode" });

            migrationBuilder.CreateIndex(
                name: "IX_WarehouseStockItems_WarehouseCode_NormalizedSku",
                table: "WarehouseStockItems",
                columns: new[] { "WarehouseCode", "NormalizedSku" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_WarehouseStockItems_ZoneId",
                table: "WarehouseStockItems",
                column: "ZoneId");

            migrationBuilder.CreateIndex(
                name: "IX_WarehouseUserProfiles_Username",
                table: "WarehouseUserProfiles",
                column: "Username",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_WarehouseZones_WarehouseCode_NormalizedCode",
                table: "WarehouseZones",
                columns: new[] { "WarehouseCode", "NormalizedCode" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_WarehouseZones_WarehouseCode_SortOrder",
                table: "WarehouseZones",
                columns: new[] { "WarehouseCode", "SortOrder" });
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "WarehouseAuditLogs");

            migrationBuilder.DropTable(
                name: "WarehouseBranchRequestItems");

            migrationBuilder.DropTable(
                name: "WarehouseChatMessages");

            migrationBuilder.DropTable(
                name: "WarehouseExceptionRecords");

            migrationBuilder.DropTable(
                name: "WarehouseManagerInstructions");

            migrationBuilder.DropTable(
                name: "WarehouseNotifications");

            migrationBuilder.DropTable(
                name: "WarehousePickingTasks");

            migrationBuilder.DropTable(
                name: "WarehouseRelocationTasks");

            migrationBuilder.DropTable(
                name: "WarehouseSopFindings");

            migrationBuilder.DropTable(
                name: "WarehouseSopScorecards");

            migrationBuilder.DropTable(
                name: "WarehouseStaffMembers");

            migrationBuilder.DropTable(
                name: "WarehouseStaffTasks");

            migrationBuilder.DropTable(
                name: "WarehouseStockAdjustments");

            migrationBuilder.DropTable(
                name: "WarehouseStockItems");

            migrationBuilder.DropTable(
                name: "WarehouseUserProfiles");

            migrationBuilder.DropTable(
                name: "WarehouseBranchRequests");

            migrationBuilder.DropTable(
                name: "WarehouseChatConversations");

            migrationBuilder.DropTable(
                name: "WarehouseShelfLocations");

            migrationBuilder.DropTable(
                name: "WarehouseZones");
        }
    }
}
