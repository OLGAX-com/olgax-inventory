namespace Aurevix.Api.Modules.Purchasing.Orders;

/// <summary>Business dates follow Sri Lankan time, because all branches and warehouses are in Sri Lanka.</summary>
public static class BusinessCalendar
{
    private static readonly TimeZoneInfo BusinessTimeZone = TimeZoneInfo.FindSystemTimeZoneById("Asia/Colombo");

    // Between 00:00 and 05:30 in Sri Lanka the UTC date is still yesterday, so UTC cannot be used here.
    public static DateOnly Today(TimeProvider clock) =>
        DateOnly.FromDateTime(TimeZoneInfo.ConvertTime(clock.GetUtcNow(), BusinessTimeZone).DateTime);
}
