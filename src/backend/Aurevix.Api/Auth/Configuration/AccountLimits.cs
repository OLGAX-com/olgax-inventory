namespace Aurevix.Api.Auth;

/// <summary>The security limits of sign-in, sessions and email codes. Change a limit only here.</summary>
public static class AccountLimits
{
    public const int MinimumPasswordLength = 8;
    public const int MaximumPasswordLength = 1024;

    /// <summary>After this many wrong passwords the account is locked for a while.</summary>
    public const int FailedSignIns = 5;
    public static readonly TimeSpan LockoutTime = TimeSpan.FromMinutes(15);

    public static readonly TimeSpan SessionLifetime = TimeSpan.FromMinutes(30);

    public const int CodeLifetimeMinutes = 10;
    public const int CodeAttempts = 5;
}
