namespace Aurevix.Api.Modules.Supplier;

/// <summary>
/// The next steps a supplier can choose for an order. After the warehouse receives goods, the
/// supplier can no longer change the response or the shipment.
/// </summary>
public static class SupplierOrderRules
{
    public const string Accepted = "Accepted";
    public const string UnableToFulfil = "Unable to fulfil";

    private static readonly string[] AllResponses = [Accepted, "Needs clarification", "On hold", UnableToFulfil];

    /// <summary>"Accepted" and "Unable to fulfil" are final answers. The other answers can change.</summary>
    public static string[] NextResponses(string response, string? shipment, bool hasReceipt) =>
        hasReceipt || shipment != null || response is UnableToFulfil or Accepted
            ? []
            : AllResponses.Where(next => next != response).ToArray();

    public static string[] NextShipments(string response, string? shipment, bool hasReceipt)
    {
        if (hasReceipt || response != Accepted)
            return [];
        return shipment switch
        {
            null => ["Dispatched"],
            "Dispatched" => ["In Transit", "Delayed", "Arrived at Warehouse"],
            "In Transit" => ["Out for Delivery", "Delivery Attempted", "Delayed", "Arrived at Warehouse"],
            "Out for Delivery" => ["Delivery Attempted", "Delayed", "Arrived at Warehouse"],
            "Delayed" or "Delivery Attempted" => ["In Transit", "Out for Delivery", "Arrived at Warehouse"],
            _ => [],
        };
    }

    /// <summary>One invoice for each accepted order, after everything arrived and nothing was returned.</summary>
    public static bool CanInvoice(string response, bool fullyReceived, int returns, DateTimeOffset? invoicedAt) =>
        fullyReceived && response == Accepted && returns == 0 && invoicedAt == null;
}
