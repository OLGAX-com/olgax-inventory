namespace Aurevix.Api.Modules.Admin.MasterData;

public static class MasterDataText
{
    /// <summary>Removes outer spaces and joins repeated spaces into one.</summary>
    public static string Clean(string? value) =>
        string.Join(" ", (value ?? "").Split((char[]?)null, StringSplitOptions.RemoveEmptyEntries));

    /// <summary>The form used to find duplicates: "rice  5KG" and "Rice 5kg" are the same value.</summary>
    public static string Normalize(string? value) => Clean(value).ToUpperInvariant();

    public static bool HasLineBreak(string? value) => value is not null && value.AsSpan().ContainsAny('\r', '\n');
}
