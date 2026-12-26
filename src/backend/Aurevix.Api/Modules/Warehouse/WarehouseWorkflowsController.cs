using System.Security.Claims;
using Aurevix.Api.Modules.Warehouse.Contracts;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace Aurevix.Api.Modules.Warehouse;

/// <summary>
/// Exposes Central Warehouse HTTP endpoints for Manager and Staff workflows.
/// Input models are validated via DataAnnotations and domain exceptions map cleanly via <see cref="WarehouseWorkflowErrorsAttribute"/>.
/// </summary>
[ApiController]
[WarehouseWorkflowErrors]
[Route("api/warehouse")]
[Authorize(Roles = "WarehouseManager,WarehouseStaff")]
public sealed class WarehouseWorkflowsController(WarehouseWorkflowService service) : ControllerBase
{
    /// <summary>Returns the full role-scoped warehouse workspace snapshot.</summary>
    [HttpGet("workspace")]
    public async Task<ActionResult<WarehouseFullWorkspaceDto>> GetFullWorkspace(CancellationToken ct)
    {
        var role = CurrentRole;
        return Ok(await service.GetFullWorkspaceAsync(CurrentUsername(), role, ct));
    }

    [HttpGet("reports")]
    [Authorize(Roles = "WarehouseManager")]
    public async Task<ActionResult<WarehouseReportsDto>> GetReports(
        [FromQuery] string? period,
        [FromQuery] string? reportType,
        [FromQuery] string? category,
        CancellationToken ct) =>
        Ok(await service.GetReportsAsync(period, reportType, category, ct));

    [HttpPost("replenishment-requests")]
    [Authorize(Roles = "WarehouseManager")]
    public async Task<ActionResult<ReplenishmentRequestDto>> CreateReplenishmentRequest(
        [FromBody] CreateReplenishmentRequestInput input, CancellationToken ct) =>
        Ok(await service.CreateReplenishmentRequestAsync(input, CurrentUsername(), ct));

    [HttpPost("regular-purchases")]
    [Authorize(Roles = "WarehouseManager")]
    public async Task<ActionResult<RegularPurchaseScheduleDto>> CreateRegularPurchase(
        [FromBody] UpsertRegularPurchaseInput input, CancellationToken ct) =>
        Ok(await service.CreateRegularPurchaseAsync(input, CurrentUsername(), ct));

    [HttpPut("regular-purchases/{scheduleCode}")]
    [Authorize(Roles = "WarehouseManager")]
    public async Task<ActionResult<RegularPurchaseScheduleDto>> UpdateRegularPurchase(
        string scheduleCode, [FromBody] UpsertRegularPurchaseInput input, CancellationToken ct) =>
        Ok(await service.UpdateRegularPurchaseAsync(scheduleCode, input, CurrentUsername(), ct));

    [HttpDelete("regular-purchases/{scheduleCode}")]
    [Authorize(Roles = "WarehouseManager")]
    public async Task<IActionResult> DeleteRegularPurchase(string scheduleCode, CancellationToken ct) =>
        await RunAction(() => service.DeleteRegularPurchaseAsync(scheduleCode, CurrentUsername(), ct));

    [HttpPost("inbound-orders/receive")]
    public async Task<ActionResult<GoodsReceiptDto>> ReceiveInboundGoods(
        [FromBody] ReceiveInboundGoodsInput input, [FromServices] Supplier.SupplierPortalService suppliers, CancellationToken ct)
    {
        try
        {
            var site = await suppliers.ReceivingSiteAsync(input, User.FindFirstValue(ClaimTypes.NameIdentifier)!, ct);
            return Ok(await service.ReceiveInboundGoodsAsync(input, CurrentUsername(), ct, site));
        }
        catch (UnauthorizedAccessException) { return Forbid(); }
        catch (WarehouseValidationException ex) { return BadRequest(new { message = ex.Message }); }
        catch (Microsoft.EntityFrameworkCore.DbUpdateConcurrencyException)
        {
            return Conflict(new { message = "The receipt or order changed. Please refresh." });
        }
    }

    [HttpPost("kpi/revision-requests")]
    [Authorize(Roles = "WarehouseManager")]
    public async Task<ActionResult<KpiRevisionRequestDto>> CreateKpiRevisionRequest(
        [FromBody] CreateKpiRevisionRequestInput input, CancellationToken ct) =>
        Ok(await service.CreateKpiRevisionRequestAsync(input, CurrentUsername(), ct));

    // --- Phase 2: Branch Requests, Picking/Packing, Relocations & Staff Tasks ---

    [HttpPost("requests/{requestCode}/approve")]
    [Authorize(Roles = "WarehouseManager")]
    public async Task<IActionResult> ApproveRequest(string requestCode, CancellationToken ct)
    {
        string? assignedStaff = Request.Query["assignedStaff"].FirstOrDefault();
        if (string.IsNullOrWhiteSpace(assignedStaff) && Request.HasJsonContentType() && (Request.ContentLength is null or > 0))
        {
            var body = await Request.ReadFromJsonAsync<ApproveBranchRequestInput>(ct);
            assignedStaff = body?.AssignedStaff;
        }
        return await RunAction(() => service.ApproveBranchRequestAsync(requestCode, CurrentUsername(), ct, assignedStaff));
    }

    [HttpPost("requests/{requestCode}/reject")]
    [Authorize(Roles = "WarehouseManager")]
    public async Task<IActionResult> RejectRequest(
        string requestCode, [FromBody] RejectBranchRequestInput input, CancellationToken ct) =>
        await RunAction(() => service.RejectBranchRequestAsync(requestCode, input.Reason, CurrentUsername(), ct));

    [HttpPost("requests/{requestCode}/adjust-quantity")]
    [Authorize(Roles = "WarehouseManager")]
    public async Task<IActionResult> AdjustRequestQuantity(
        string requestCode, [FromBody] AdjustBranchRequestQuantityInput input, CancellationToken ct) =>
        await RunAction(() => service.AdjustBranchRequestQuantityAsync(requestCode, input, CurrentUsername(), ct));

    [HttpPost("requests/{requestCode}/picking-list")]
    [Authorize(Roles = "WarehouseManager")]
    public async Task<IActionResult> CreatePickingList(
        string requestCode, [FromBody] CreatePickingListInput? input, CancellationToken ct) =>
        await RunAction(() => service.CreatePickingListAsync(requestCode, input?.AssignedStaff, CurrentUsername(), ct));

    [HttpPost("picking-tasks/{taskCode}/assign")]
    [Authorize(Roles = "WarehouseManager")]
    public async Task<IActionResult> AssignPickingStaff(
        string taskCode, [FromBody] AssignPickingStaffInput input, CancellationToken ct) =>
        await RunAction(() => service.UpdatePickingTaskAsync(taskCode, "assign", input.StaffName, null, null, CurrentUsername(), ct, CurrentRole));

    [HttpPost("picking-tasks/{taskCode}/start")]
    public async Task<IActionResult> StartPickingTask(string taskCode, CancellationToken ct) =>
        await RunAction(() => service.UpdatePickingTaskAsync(taskCode, "start", null, null, null, CurrentUsername(), ct, CurrentRole));

    [HttpPost("picking-tasks/{taskCode}/confirm-qty")]
    public async Task<IActionResult> ConfirmPickedQty(
        string taskCode, [FromBody] ConfirmPickedQtyInput input, CancellationToken ct) =>
        await RunAction(() => service.UpdatePickingTaskAsync(taskCode, "confirm_qty", null, input.PickedQty, null, CurrentUsername(), ct, CurrentRole, input.Barcode));

    [HttpPost("picking-tasks/{taskCode}/discrepancy")]
    public async Task<IActionResult> ReportPickingDiscrepancy(
        string taskCode, [FromBody] ReportPickingDiscrepancyInput input, CancellationToken ct) =>
        await RunAction(() => service.UpdatePickingTaskAsync(taskCode, "discrepancy", null, null, input.Note, CurrentUsername(), ct, CurrentRole));

    [HttpPost("picking-tasks/{taskCode}/verify")]
    [Authorize(Roles = "WarehouseManager")]
    public async Task<IActionResult> VerifyPickingTask(string taskCode, CancellationToken ct) =>
        await RunAction(() => service.UpdatePickingTaskAsync(taskCode, "verify", null, null, null, CurrentUsername(), ct, CurrentRole));

    [HttpPost("picking-tasks/{taskCode}/start-packing")]
    public async Task<IActionResult> StartPacking(string taskCode, CancellationToken ct) =>
        await RunAction(() => service.UpdatePickingTaskAsync(taskCode, "start_packing", null, null, null, CurrentUsername(), ct, CurrentRole));

    [HttpPost("picking-tasks/{taskCode}/complete-packing")]
    public async Task<IActionResult> CompletePacking(string taskCode, CancellationToken ct) =>
        await RunAction(() => service.UpdatePickingTaskAsync(taskCode, "complete_packing", null, null, null, CurrentUsername(), ct, CurrentRole));

    [HttpPost("picking-tasks/{taskCode}/reopen-packing")]
    public async Task<IActionResult> ReopenPacking(string taskCode, CancellationToken ct) =>
        await RunAction(() => service.UpdatePickingTaskAsync(taskCode, "reopen_packing", null, null, null, CurrentUsername(), ct, CurrentRole));

    [HttpPost("picking-tasks/{taskCode}/submit-dispatch")]
    public async Task<IActionResult> SubmitDispatch(string taskCode, CancellationToken ct) =>
        await RunAction(() => service.UpdatePickingTaskAsync(taskCode, "submit_dispatch", null, null, null, CurrentUsername(), ct, CurrentRole));

    [HttpPost("picking-tasks/{taskCode}/ready-dispatch")]
    [Authorize(Roles = "WarehouseManager")]
    public async Task<IActionResult> ReadyDispatch(string taskCode, CancellationToken ct) =>
        await RunAction(() => service.UpdatePickingTaskAsync(taskCode, "ready_dispatch", null, null, null, CurrentUsername(), ct, CurrentRole));

    [HttpPost("picking-tasks/{taskCode}/hold-dispatch")]
    [Authorize(Roles = "WarehouseManager")]
    public async Task<IActionResult> HoldDispatch(
        string taskCode, [FromBody] DispatchDecisionInput? input, CancellationToken ct) =>
        await RunAction(() => service.UpdatePickingTaskAsync(taskCode, "hold_dispatch", null, null, input?.Reason, CurrentUsername(), ct, CurrentRole));

    [HttpPost("picking-tasks/{taskCode}/reject-dispatch")]
    [Authorize(Roles = "WarehouseManager")]
    public async Task<IActionResult> RejectDispatch(
        string taskCode, [FromBody] DispatchDecisionInput? input, CancellationToken ct) =>
        await RunAction(() => service.UpdatePickingTaskAsync(taskCode, "reject_dispatch", null, null, input?.Reason, CurrentUsername(), ct, CurrentRole));

    [HttpPost("picking-tasks/{taskCode}/complete")]
    [Authorize(Roles = "WarehouseManager")]
    public async Task<IActionResult> CompleteFulfillment(string taskCode, CancellationToken ct) =>
        await RunAction(() => service.UpdatePickingTaskAsync(taskCode, "complete", null, null, null, CurrentUsername(), ct, CurrentRole));

    [HttpPost("relocations")]
    [Authorize(Roles = "WarehouseManager")]
    public async Task<ActionResult<RelocationTaskDto>> CreateRelocationTask(
        [FromBody] CreateRelocationTaskInput input, CancellationToken ct) =>
        Created("/api/warehouse/relocations", await service.CreateRelocationTaskAsync(input, CurrentUsername(), ct));

    [HttpPost("relocations/{taskCode}/confirm")]
    public async Task<IActionResult> ConfirmRelocation(string taskCode, CancellationToken ct) =>
        await RunAction(() => service.ConfirmRelocationAsync(taskCode, CurrentUsername(), ct, CurrentRole));

    [HttpPost("staff-tasks")]
    [Authorize(Roles = "WarehouseManager")]
    public async Task<ActionResult<StaffTaskDto>> CreateStaffTask(
        [FromBody] CreateStaffTaskInput input, CancellationToken ct) =>
        Created("/api/warehouse/staff-tasks", await service.CreateStaffTaskAsync(input, CurrentUsername(), ct));

    [HttpPost("staff-tasks/{taskCode}/toggle")]
    public async Task<IActionResult> ToggleStaffTask(string taskCode, CancellationToken ct) =>
        await RunAction(() => service.ToggleStaffTaskAsync(taskCode, CurrentUsername(), ct, CurrentRole));

    /// <summary>Updates a Warehouse Staff member's working hours, weekly working days, and assigned duties.</summary>
    [HttpPut("staff/{username}/duty-schedule")]
    [Authorize(Roles = "WarehouseManager")]
    public async Task<ActionResult<StaffDutyScheduleDto>> UpsertStaffDutySchedule(
        string username, [FromBody] UpdateStaffDutyScheduleInput input, CancellationToken ct) =>
        Ok(await service.UpsertStaffDutyScheduleAsync(username, input, CurrentUsername(), ct));

    // --- Phase 3: Adjustments, Exceptions, Instructions & SOP ---

    /// <summary>Submits a new physical-count stock adjustment request.</summary>
    [HttpPost("adjustments")]
    public async Task<ActionResult<StockAdjustmentDto>> CreateAdjustment(
        [FromBody] CreateStockAdjustmentInput input, CancellationToken ct) =>
        Ok(await service.CreateAdjustmentAsync(input, CurrentUsername(), ct));

    [HttpPost("supply-adjustments")]
    [Authorize(Roles = "WarehouseManager")]
    public async Task<ActionResult<SupplyAdjustmentRequestDto>> CreateSupplyAdjustment(
        [FromBody] CreateSupplyAdjustmentInput input, CancellationToken ct) =>
        Ok(await service.CreateSupplyAdjustmentAsync(input, CurrentUsername(), ct));

    /// <summary>Approves a pending stock adjustment and reconciles inventory balances.</summary>
    [HttpPost("adjustments/{adjustmentCode}/approve")]
    [Authorize(Roles = "WarehouseManager")]
    public async Task<IActionResult> ApproveAdjustment(string adjustmentCode, CancellationToken ct) =>
        await RunAction(() => service.ApproveAdjustmentAsync(adjustmentCode, CurrentUsername(), ct));

    /// <summary>Rejects a pending stock adjustment without modifying inventory quantities.</summary>
    [HttpPost("adjustments/{adjustmentCode}/reject")]
    [Authorize(Roles = "WarehouseManager")]
    public async Task<IActionResult> RejectAdjustment(string adjustmentCode, CancellationToken ct) =>
        await RunAction(() => service.RejectAdjustmentAsync(adjustmentCode, CurrentUsername(), ct));

    /// <summary>Edits and resubmits a rejected stock correction request back into manager review.</summary>
    [HttpPut("adjustments/{adjustmentCode}/resubmit")]
    public async Task<ActionResult<StockAdjustmentDto>> ResubmitRejectedAdjustment(
        string adjustmentCode,
        [FromBody] CreateStockAdjustmentInput input,
        CancellationToken ct) =>
        Ok(await service.ResubmitRejectedAdjustmentAsync(
            adjustmentCode, input, CurrentUsername(), User.IsInRole("WarehouseManager"), ct));

    /// <summary>Deletes a rejected stock correction request after archiving an audit history row.</summary>
    [HttpDelete("adjustments/{adjustmentCode}")]
    public async Task<IActionResult> DeleteRejectedAdjustment(string adjustmentCode, CancellationToken ct) =>
        await RunAction(() => service.DeleteRejectedAdjustmentAsync(
            adjustmentCode, CurrentUsername(), User.IsInRole("WarehouseManager"), ct));

    /// <summary>Logs a damaged or expired exception report from warehouse staff or manager review.</summary>
    [HttpPost("exceptions")]
    public async Task<ActionResult<ExceptionRecordDto>> CreateException(
        [FromBody] CreateWarehouseExceptionInput input, CancellationToken ct) =>
        Created("/api/warehouse/exceptions", await service.CreateExceptionAsync(input, CurrentUsername(), ct));

    [HttpPost("exceptions/{code}/notes")]
    [Authorize(Roles = "WarehouseManager")]
    public async Task<IActionResult> AddExceptionNote(
        string code, [FromBody] ExceptionTextInput input, CancellationToken ct) =>
        await RunAction(() => service.AddExceptionNoteAsync(code, input.Text, CurrentUsername(), ct, input.Status, input.ActionRequired));

    [HttpPost("exceptions/{code}/resolve")]
    [Authorize(Roles = "WarehouseManager")]
    public async Task<IActionResult> ResolveException(
        string code, [FromBody] ExceptionTextInput input, CancellationToken ct) =>
        await RunAction(() => service.ResolveExceptionAsync(code, input.Text, CurrentUsername(), ct));

    [HttpPost("exceptions/{code}/approve")]
    [Authorize(Roles = "WarehouseManager")]
    public async Task<IActionResult> ApproveException(
        string code, [FromBody] ExceptionDecisionInput? input, CancellationToken ct) =>
        await RunAction(() => service.ApproveExceptionAsync(code, CurrentUsername(), input?.Note, ct));

    /// <summary>Rejects a pending damaged or expired exception report without altering shelf stock.</summary>
    [HttpPost("exceptions/{code}/reject")]
    [Authorize(Roles = "WarehouseManager")]
    public async Task<IActionResult> RejectException(
        string code, [FromBody] ExceptionDecisionInput? input, CancellationToken ct) =>
        await RunAction(() => service.RejectExceptionAsync(code, CurrentUsername(), input?.Note, ct));

    /// <summary>Approves or rejects an automated expiry-monitor item, writing to decision history and inventory ledger.</summary>
    [HttpPost("exceptions/writeoff-expired")]
    [Authorize(Roles = "WarehouseManager")]
    public async Task<ActionResult<ExceptionRecordDto>> WriteOffExpiredException(
        [FromBody] WriteOffExpiredExceptionInput input, CancellationToken ct) =>
        Ok(await service.WriteOffOrRejectMonitorExpiredAsync(input, CurrentUsername(), ct));

    /// <summary>Creates or updates the per-SKU near-expiry monitoring threshold window.</summary>
    [HttpPut("expiry-rules/{sku}")]
    [Authorize(Roles = "WarehouseManager")]
    public async Task<ActionResult<ProductExpiryRuleDto>> UpsertProductExpiryRule(
        string sku, [FromBody] UpsertProductExpiryRuleInput input, CancellationToken ct) =>
        Ok(await service.UpsertProductExpiryRuleAsync(sku, input, CurrentUsername(), ct));

    /// <summary>Records a Quick Deal, Disposal, Purchasing Return, or Charity disposition and routes handled items to history.</summary>
    [HttpPost("exception-dispositions")]
    [Authorize(Roles = "WarehouseManager")]
    public async Task<ActionResult<ExceptionDispositionDto>> CreateExceptionDisposition(
        [FromBody] CreateExceptionDispositionInput input, CancellationToken ct) =>
        Ok(await service.CreateExceptionDispositionAsync(input, CurrentUsername(), ct));

    [HttpPost("instructions")]
    [Authorize(Roles = "WarehouseManager")]
    public async Task<ActionResult<ManagerInstructionDto>> CreateInstruction(
        [FromBody] CreateManagerInstructionInput input, CancellationToken ct) =>
        Created("/api/warehouse/instructions", await service.CreateManagerInstructionAsync(input, CurrentUsername(), ct));

    [HttpPost("instructions/{code}/acknowledge")]
    public async Task<IActionResult> AcknowledgeInstruction(string code, CancellationToken ct) =>
        await RunAction(() => service.AcknowledgeInstructionAsync(code, CurrentUsername(), ct));

    [HttpPost("sop/findings/{findingCode}/evidence")]
    public async Task<IActionResult> SubmitSopEvidence(
        string findingCode, [FromBody] SubmitSopEvidenceInput input, CancellationToken ct) =>
        await RunAction(() => service.SubmitSopEvidenceAsync(findingCode, input.EvidenceNote, CurrentUsername(), ct, CurrentRole));

    [HttpPost("sop/findings/{findingCode}/acknowledge")]
    public async Task<IActionResult> AcknowledgeSopFinding(string findingCode, CancellationToken ct) =>
        await RunAction(() => service.AcknowledgeSopFindingAsync(findingCode, CurrentUsername(), ct, CurrentRole));

    [HttpPost("sop/findings/{findingCode}/sign-off")]
    [Authorize(Roles = "WarehouseManager")]
    public async Task<IActionResult> SignOffSop(string findingCode, CancellationToken ct) =>
        await RunAction(() => service.SignOffSopRestorationAsync(findingCode, CurrentUsername(), ct));

    [HttpPost("sop/initialize")]
    [Authorize(Roles = "WarehouseManager")]
    public async Task<IActionResult> InitializeSopAudit(CancellationToken ct)
    {
        await service.InitializeSopAuditAsync(CurrentUsername(), ct);
        return NoContent();
    }

    [HttpPost("sop/follow-up")]
    [Authorize(Roles = "WarehouseManager")]
    public async Task<IActionResult> RequestSopFollowUp(CancellationToken ct) =>
        await RunAction(() => service.RequestSopFollowUpAsync(CurrentUsername(), ct));

    [HttpPost("sop/checklist/{code}/toggle")]
    public async Task<ActionResult<SopChecklistItemDto>> ToggleSopChecklist(string code, CancellationToken ct)
    {
        try
        {
            return Ok(await service.ToggleSopChecklistAsync(code, CurrentUsername(), ct));
        }
        catch (WarehouseNotFoundException ex)
        {
            return NotFound(new { message = ex.Message });
        }
    }

    // --- Phase 4: Notifications, Chat & Profile ---

    /// <summary>Marks all unread warehouse notifications as read for the active role.</summary>
    [HttpPost("notifications/read-all")]
    public async Task<IActionResult> ReadAllNotifications(CancellationToken ct)
    {
        await service.MarkAllNotificationsReadAsync(CurrentRole, ct);
        return NoContent();
    }

    /// <summary>Dismisses a single notification so it no longer appears in the role's feed.</summary>
    [HttpDelete("notifications/{id:guid}")]
    public async Task<IActionResult> DismissNotification(Guid id, CancellationToken ct)
    {
        await service.DismissNotificationAsync(id, CurrentRole, ct);
        return NoContent();
    }

    [HttpPost("chat/start")]
    public async Task<ActionResult<object>> StartChat([FromBody] StartChatInput input, CancellationToken ct)
    {
        var slug = await service.StartNewChatAsync(CurrentUsername(), input, ct);
        return Ok(new { id = slug });
    }

    [HttpPost("chat/{slug}/messages")]
    public async Task<IActionResult> SendChatMessage(
        string slug, [FromBody] SendChatMessageInput input, CancellationToken ct) =>
        await RunAction(() => service.SendChatMessageAsync(slug, CurrentUsername(), input.Body, ct));

    [HttpPut("profile")]
    [RequestSizeLimit(7_500_000)]
    public async Task<ActionResult<UserProfileDto>> UpdateProfile(
        [FromBody] UpdateUserProfileInput input, CancellationToken ct)
    {
        try
        {
            var role = CurrentRole;
            return Ok(await service.UpdateProfileAsync(CurrentUsername(), role, input, ct));
        }
        catch (UnauthorizedAccessException)
        {
            return Forbid();
        }
        catch (WarehouseValidationException ex)
        {
            ModelState.AddModelError(ex.Field, ex.Message);
            return BadRequest(new ValidationProblemDetails(ModelState));
        }
    }

    [HttpPut("preferences")]
    public async Task<ActionResult<UserProfileDto>> UpdatePreferences(
        [FromBody] UpdateWarehousePreferencesInput input, CancellationToken ct)
    {
        try
        {
            var role = CurrentRole;
            return Ok(await service.UpdatePreferencesAsync(CurrentUsername(), role, input, ct));
        }
        catch (UnauthorizedAccessException)
        {
            return Forbid();
        }
        catch (WarehouseValidationException ex)
        {
            ModelState.AddModelError(ex.Field, ex.Message);
            return BadRequest(new ValidationProblemDetails(ModelState));
        }
    }

    private async Task<IActionResult> RunAction(Func<Task> action)
    {
        try
        {
            await action();
            return NoContent();
        }
        catch (WarehouseNotFoundException ex)
        {
            return NotFound(new ProblemDetails { Status = 404, Title = ex.Message });
        }
        catch (UnauthorizedAccessException)
        {
            return Forbid();
        }
        catch (WarehouseValidationException ex)
        {
            ModelState.AddModelError(ex.Field, ex.Message);
            return BadRequest(new ValidationProblemDetails(ModelState));
        }
    }

    private string CurrentRole => User.IsInRole("WarehouseManager") ? "WarehouseManager" : "WarehouseStaff";

    private string CurrentUsername() =>
        User.FindFirstValue(ClaimTypes.Name)
        ?? throw new WarehouseNotFoundException("Account unavailable.");
}


// Use the same safe response shape for commands that return a DTO and those returning 204.
internal sealed class WarehouseWorkflowErrorsAttribute : Microsoft.AspNetCore.Mvc.Filters.ExceptionFilterAttribute
{
    public override void OnException(Microsoft.AspNetCore.Mvc.Filters.ExceptionContext context)
    {
        context.Result = context.Exception switch
        {
            WarehouseNotFoundException e => new NotFoundObjectResult(new { message = e.Message }),
            WarehouseValidationException e => new BadRequestObjectResult(new { message = e.Message }),
            UnauthorizedAccessException => new ForbidResult(),
            Microsoft.EntityFrameworkCore.DbUpdateConcurrencyException =>
                new ConflictObjectResult(new { message = "The record changed. Refresh and review it before retrying." }),
            Microsoft.EntityFrameworkCore.DbUpdateException { InnerException: Npgsql.PostgresException { SqlState: "23505" } } =>
                new ConflictObjectResult(new { message = "This record already exists. Refresh before retrying." }),
            _ => context.Result,
        };
    }
}
