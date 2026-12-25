using System.Security.Claims;
using Aurevix.Api.Auth;
using Aurevix.Api.Data;
using Aurevix.Api.Shared.Chat.Contracts;
using Aurevix.Api.Shared.Chat.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;

namespace Aurevix.Api.Shared.Chat.Controllers;

[ApiController]
[Route("api/chat")]
[Authorize]
[EnableRateLimiting(ChatRateLimitPolicy.Api)]
[ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
public sealed class ChatController(ChatService chatService) : ControllerBase
{
    [HttpGet("contacts")]
    [EnableRateLimiting(ChatRateLimitPolicy.ContactSearch)]
    public async Task<ActionResult<SharedChatContactPageDto>> SearchContacts(
        [FromQuery] string? username,
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 20,
        [FromQuery] string? role = null,
        CancellationToken cancellationToken = default
    )
    {
        if (
            page < 1
            || (long)(page - 1) * pageSize > int.MaxValue
            || pageSize is < 1 or > ChatLimits.MaximumContactPageSize
        )
            return BadRequest(
                new
                {
                    message = $"Page must be positive and page size must be between 1 and {ChatLimits.MaximumContactPageSize}.",
                }
            );
        var roleFilter = role?.Trim();
        var canonicalRole = string.IsNullOrEmpty(roleFilter)
            ? null
            : SystemRoles.All.FirstOrDefault(item =>
                string.Equals(item, roleFilter, StringComparison.OrdinalIgnoreCase)
            );
        if (!string.IsNullOrEmpty(roleFilter) && canonicalRole is null)
            return BadRequest(new { message = "The requested chat contact role is not supported." });
        return Ok(
            await chatService.SearchContactsAsync(
                CurrentUserId(),
                username,
                page,
                pageSize,
                canonicalRole,
                cancellationToken
            )
        );
    }

    [HttpGet("conversations")]
    public async Task<ActionResult<IReadOnlyList<SharedChatConversationDto>>> GetConversations(
        CancellationToken cancellationToken
    ) => Ok(await chatService.GetConversationsAsync(CurrentUserId(), cancellationToken));

    [HttpPost("conversations")]
    public async Task<IActionResult> StartDirectConversation(
        SharedChatStartDirectConversationInput input,
        CancellationToken cancellationToken
    )
    {
        var (conversation, created) = await chatService.StartDirectConversationAsync(
            CurrentUserId(),
            input.ContactId,
            cancellationToken
        );
        if (conversation is null)
            return NotFound(new { message = "An eligible chat contact was not found." });
        if (!created)
            return Ok(conversation);
        return CreatedAtAction(nameof(GetMessages), new { conversationId = conversation.Id }, conversation);
    }

    [HttpGet("conversations/{conversationId:guid}/messages")]
    public async Task<IActionResult> GetMessages(
        Guid conversationId,
        [FromQuery] long? afterSequence,
        [FromQuery] long? beforeSequence,
        [FromQuery] int pageSize = ChatLimits.DefaultMessagePageSize,
        CancellationToken cancellationToken = default
    )
    {
        if (
            pageSize is < 1 or > ChatLimits.MaximumMessagePageSize
            || (afterSequence.HasValue && beforeSequence.HasValue)
            || afterSequence < 0
            || beforeSequence < 1
        )
            return BadRequest(
                new
                {
                    message = $"Use a page size from 1 to {ChatLimits.MaximumMessagePageSize} and one valid message cursor.",
                }
            );

        var page = await chatService.GetMessagesAsync(
            CurrentUserId(),
            conversationId,
            afterSequence,
            beforeSequence,
            pageSize,
            cancellationToken
        );
        return page is null ? NotFound() : Ok(page);
    }

    [HttpPost("conversations/{conversationId:guid}/messages")]
    public async Task<IActionResult> SendMessage(
        Guid conversationId,
        SharedChatSendMessageInput input,
        CancellationToken cancellationToken
    )
    {
        try
        {
            var (message, created) = await chatService.SendMessageAsync(
                CurrentUserId(),
                conversationId,
                input.ClientMessageId,
                input.Body,
                cancellationToken
            );
            if (message is null)
                return NotFound();
            return created ? StatusCode(StatusCodes.Status201Created, message) : Ok(message);
        }
        catch (ArgumentException exception)
        {
            return BadRequest(new { message = exception.Message });
        }
        catch (InvalidOperationException exception)
        {
            return Conflict(new { message = exception.Message });
        }
    }

    [HttpPost("conversations/{conversationId:guid}/read")]
    public async Task<IActionResult> MarkRead(
        Guid conversationId,
        SharedChatMarkReadInput input,
        CancellationToken cancellationToken
    )
    {
        try
        {
            return await chatService.MarkReadAsync(
                CurrentUserId(),
                conversationId,
                input.ThroughSequence,
                cancellationToken
            )
                ? NoContent()
                : NotFound();
        }
        catch (ArgumentOutOfRangeException)
        {
            return BadRequest(new { message = "The read cursor is outside the conversation history." });
        }
    }

    [HttpPost("conversations/{conversationId:guid}/clear")]
    public async Task<IActionResult> ClearConversation(Guid conversationId, CancellationToken cancellationToken)
    {
        var result = await chatService.ClearConversationAsync(CurrentUserId(), conversationId, cancellationToken);
        return result is null ? NotFound() : Ok(result);
    }

    private string CurrentUserId() =>
        User.FindFirstValue(ClaimTypes.NameIdentifier)
        ?? throw new InvalidOperationException("The authenticated user identifier is missing.");
}
