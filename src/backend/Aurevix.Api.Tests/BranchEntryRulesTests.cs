using Aurevix.Api.Modules.Branch;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Abstractions;
using Microsoft.AspNetCore.Mvc.Filters;
using Microsoft.AspNetCore.Routing;
using Microsoft.EntityFrameworkCore;
using Xunit;

namespace Aurevix.Api.Tests;

public sealed class BranchEntryRulesTests
{
    [Theory]
    [InlineData("Request", "Approved", true)]
    [InlineData("Request", "Rejected", true)]
    [InlineData("Request", "Resolved", false)]
    [InlineData("Damage", "Removed", true)]
    [InlineData("Expiry", "Resolved", true)]
    [InlineData("Expiry", "Approved", false)]
    [InlineData("Near expiry", "Resolved", true)]
    [InlineData("Near expiry", "Removed", false)]
    [InlineData("Task", "Acknowledged", true)]
    [InlineData("Task", "Approved", false)]
    [InlineData("Message", "Resolved", false)]
    [InlineData("Warehouse request", "Approved", false)]
    public void Each_kind_has_its_own_decisions(string kind, string decision, bool allowed) =>
        Assert.Equal(allowed, BranchEntryRules.IsDecisionAllowed(kind, decision));

    [Theory]
    [InlineData("Request", "Pending", "Approved", true)]
    [InlineData("Request", "Approved", "Rejected", false)]
    [InlineData("Task", "Acknowledged", "Completed", true)]
    [InlineData("Task", "Acknowledged", "Acknowledged", false)]
    [InlineData("Task", "Completed", "Completed", false)]
    public void A_record_is_decided_once_but_a_task_has_two_steps(
        string kind,
        string status,
        string decision,
        bool allowed
    ) => Assert.Equal(allowed, BranchEntryRules.CanStillDecide(kind, status, decision));

    [Theory]
    [InlineData("Message", "Sent")]
    [InlineData("Scan", "Recorded")]
    [InlineData("Request", "Pending")]
    [InlineData("Damage", "Pending")]
    public void First_status_depends_on_the_kind(string kind, string status) =>
        Assert.Equal(status, BranchEntryRules.FirstStatus(kind));

    [Fact]
    public void A_change_by_another_request_becomes_a_conflict_answer()
    {
        var context = new ExceptionContext(
            new ActionContext(new DefaultHttpContext(), new RouteData(), new ActionDescriptor()),
            []
        )
        {
            Exception = new DbUpdateConcurrencyException("changed"),
        };

        var filter = Assert.Single(
            typeof(BranchProfileController)
                .GetCustomAttributes(inherit: true)
                .Concat(typeof(BranchController).GetCustomAttributes(inherit: true))
                .OfType<ExceptionFilterAttribute>()
                .Distinct()
        );
        filter.OnException(context);

        var answer = Assert.IsType<ConflictObjectResult>(context.Result);
        Assert.Equal("This record changed. Reload before retrying.", answer.Value);
    }
}
