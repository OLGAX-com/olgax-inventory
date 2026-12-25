using Aurevix.Api.Auth;
using Aurevix.Api.Shared.Email;
using Xunit;

namespace Aurevix.Api.Tests;

public sealed class AuthenticationEmailTemplateBuilderTests
{
    [Fact]
    public void Verification_email_contains_branding_code_expiry_and_security_guidance()
    {
        var content = AuthenticationEmailTemplateBuilder.GenerateVerificationEmailContent(
            "042681",
            10,
            "Sandeepa",
            "email verification"
        );

        Assert.Contains("cid:aurevix-logo", content.HtmlBody, StringComparison.Ordinal);
        Assert.Contains("Verify your email address", content.HtmlBody, StringComparison.Ordinal);
        Assert.Contains("042681", content.HtmlBody, StringComparison.Ordinal);
        Assert.Contains("expires in 10 minutes", content.HtmlBody, StringComparison.OrdinalIgnoreCase);
        Assert.Contains("never share this code", content.HtmlBody, StringComparison.OrdinalIgnoreCase);
        Assert.Contains("If you did not request this code", content.HtmlBody, StringComparison.Ordinal);
        Assert.Contains("042681", content.TextBody, StringComparison.Ordinal);
        Assert.Contains("This code expires in 10 minutes.", content.TextBody, StringComparison.Ordinal);
        Assert.Contains("Never share this code", content.TextBody, StringComparison.Ordinal);
    }

    [Fact]
    public void Recovery_email_uses_password_recovery_copy()
    {
        var content = AuthenticationEmailTemplateBuilder.GenerateVerificationEmailContent(
            "123456",
            10,
            "Account Owner",
            "password recovery"
        );

        Assert.Contains("Reset your password", content.HtmlBody, StringComparison.Ordinal);
        Assert.Contains("reset the password", content.HtmlBody, StringComparison.OrdinalIgnoreCase);
        Assert.Contains("Reset your password", content.TextBody, StringComparison.Ordinal);
    }

    [Fact]
    public void Dynamic_recipient_name_is_html_encoded()
    {
        var content = AuthenticationEmailTemplateBuilder.GenerateVerificationEmailContent(
            "123456",
            10,
            "<img src=x onerror=alert(1)>",
            "email verification"
        );

        Assert.Contains("&lt;img src=x onerror=alert(1)&gt;", content.HtmlBody, StringComparison.Ordinal);
        Assert.DoesNotContain("<img src=x onerror=alert(1)>", content.HtmlBody, StringComparison.Ordinal);
    }

    [Fact]
    public void AUREVIX_logo_is_embedded_in_the_backend_assembly()
    {
        Assert.Contains(
            "Aurevix.Api.Resources.aurevix-logo.png",
            typeof(SmtpEmailSender).Assembly.GetManifestResourceNames()
        );
    }
}
