namespace Aurevix.Api.Tests;

/// <summary>A clock that moves only when the test moves it.</summary>
public sealed class FixedClock(DateTimeOffset now) : TimeProvider
{
    private DateTimeOffset current = now;

    public override DateTimeOffset GetUtcNow() => current;

    public void Advance(TimeSpan amount) => current = current.Add(amount);
}
