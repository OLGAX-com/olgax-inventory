namespace Aurevix.Api.Auth;

public static class AuthenticationPolicies
{
    public const string AdminAccess = "AdminAccess";
    public const string LoginRateLimit = "AuthenticationLogin";
    public const string PasswordChangeRateLimit = "AuthenticationPasswordChange";
}
