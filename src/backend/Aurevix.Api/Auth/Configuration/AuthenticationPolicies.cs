namespace Aurevix.Api.Auth;

public static class AuthenticationPolicies
{
    public const string AdminAccess = "AdminAccess";
    public const string LoginRateLimit = "AuthenticationLogin";
    public const string VerificationRateLimit = "VerificationCodes";
    public const string PasswordChangeRateLimit = "AuthenticationPasswordChange";
    public const string AuditReadRateLimit = "AuthenticationAuditRead";
    public const string ProfileUpdateRateLimit = "AdminProfileUpdate";
    public const string AdminMasterDataWriteRateLimit = "AdminMasterDataWrite";
}
