using System.Collections;
using System.ComponentModel.DataAnnotations;

namespace Aurevix.Api.Common.Validation;

/// <summary>
/// Refuses a list that contains null. ASP.NET Core checks the fields of each item but accepts
/// "lines": [null], and the code that reads the lines would then fail with a server error.
/// </summary>
[AttributeUsage(AttributeTargets.Property | AttributeTargets.Parameter)]
public sealed class NoEmptyItemsAttribute() : ValidationAttribute("Remove the empty items from {0}.")
{
    public override bool IsValid(object? value) =>
        value is not IEnumerable items || items.Cast<object?>().All(item => item is not null);
}
