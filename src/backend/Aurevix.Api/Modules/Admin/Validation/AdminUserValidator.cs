using System.ComponentModel.DataAnnotations;
using System.Text.RegularExpressions;
using Aurevix.Api.Auth;

namespace Aurevix.Api.Modules.Admin.Users;

/// <summary>Field rules for creating and editing an account. Each method returns the first problem.</summary>
public static class AdminUserValidator
{
    public const int FullNameLength = 120;
    public const int MinimumUsernameLength = 3;
    public const int MaximumUsernameLength = 256;
    public const int EmailLength = 254;
    public const int PhoneLength = 32;

    private const string PhonePattern = @"^\+?[0-9 ()-]{7,24}$";

    public static string? FindError(CreateAdminUserRequest request)
    {
        var profileError = FindProfileError(
            request.FullName,
            request.Username,
            request.WorkEmail,
            request.PhoneNumber,
            request.Role
        );
        if (profileError is not null)
            return profileError;
        if (
            string.IsNullOrWhiteSpace(request.TemporaryPassword)
            || request.TemporaryPassword.Length
                is < AccountLimits.MinimumPasswordLength
                    or > AccountLimits.MaximumPasswordLength
            || request.TemporaryPassword != request.ConfirmTemporaryPassword
        )
            return "The temporary passwords must match and meet the account password policy.";
        if (!AccountStatus.IsKnown(request.AccountStatus))
            return "Choose a valid account status.";
        return SystemRoles.Assignable.Contains(request.Role)
            ? null
            : "The assigned role is not permitted for user provisioning.";
    }

    /// <summary>The user name cannot be edited, so it comes from the saved account.</summary>
    public static string? FindError(UpdateAdminUserRequest request, string username) =>
        FindProfileError(request.FullName, username, request.WorkEmail, request.PhoneNumber, request.Role);

    /// <summary>Checked after the permission check, so a protected account answers 403 first.</summary>
    public static string? FindAssignmentError(UpdateAdminUserRequest request)
    {
        if (!AccountStatus.IsKnown(request.AccountStatus))
            return "Choose a valid account status.";
        return SystemRoles.Assignable.Contains(request.Role) ? null : "The assigned role is not permitted.";
    }

    private static string? FindProfileError(
        string fullName,
        string username,
        string email,
        string? phoneNumber,
        string role
    )
    {
        if (fullName.Trim().Length is < 1 or > FullNameLength)
            return "A valid full name is required.";
        if (username.Trim().Length is < MinimumUsernameLength or > MaximumUsernameLength)
            return $"Username must be {MinimumUsernameLength} to {MaximumUsernameLength} characters.";
        if (!new EmailAddressAttribute().IsValid(email.Trim()) || email.Trim().Length > EmailLength)
            return "A valid work email is required.";
        if (!IsValidPhone(phoneNumber))
            return "Enter a valid phone number.";
        return string.IsNullOrWhiteSpace(role) ? "A role is required." : null;
    }

    public static bool IsValidPhone(string? phone) =>
        string.IsNullOrWhiteSpace(phone)
        || phone.Length <= PhoneLength && Regex.IsMatch(phone, PhonePattern, RegexOptions.CultureInvariant);

    public static string? CleanPhone(string? phone) => string.IsNullOrWhiteSpace(phone) ? null : phone.Trim();
}
