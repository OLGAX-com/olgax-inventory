using System.Text.Encodings.Web;

namespace Aurevix.Api.Shared.Email;

public sealed record AuthenticationEmailContent(string HtmlBody, string TextBody);

public static class AuthenticationEmailTemplateBuilder
{
    public static AuthenticationEmailContent GenerateVerificationEmailContent(
        string code,
        int expiryMinutes,
        string? recipientName,
        string purpose
    )
    {
        var isPasswordRecovery =
            purpose.Contains("recovery", StringComparison.OrdinalIgnoreCase)
            || purpose.Contains("password", StringComparison.OrdinalIgnoreCase);
        var title = isPasswordRecovery ? "Reset your password" : "Verify your email address";
        var intro = isPasswordRecovery
            ? "We received a request to reset the password for your AUREVIX IMS account. Use the secure code below to continue."
            : "Thank you for using AUREVIX IMS. Use the secure code below to verify your email address.";
        var greeting = string.IsNullOrWhiteSpace(recipientName) ? "there" : recipientName.Trim();
        var safeGreeting = HtmlEncoder.Default.Encode(greeting);
        var safeTitle = HtmlEncoder.Default.Encode(title);
        var safeIntro = HtmlEncoder.Default.Encode(intro);
        var safeCode = HtmlEncoder.Default.Encode(code);
        var expiry = Math.Max(1, expiryMinutes);

        var textBody = $"""
            AUREVIX IMS
            {title}

            Hello {greeting},

            {intro}

            YOUR SECURITY CODE: {code}

            This code expires in {expiry} minutes.
            Never share this code with anyone. AUREVIX staff will never ask you for it.

            If you did not request this, you can safely ignore this email.

            AUREVIX IMS
            Secure Inventory Management
            Automated security notification. Please do not reply.
            """;

        var htmlBody = $"""
            <!doctype html>
            <html lang="en">
            <head>
              <meta charset="utf-8">
              <meta name="viewport" content="width=device-width, initial-scale=1">
              <meta name="color-scheme" content="light">
              <title>{safeTitle} | AUREVIX IMS</title>
            </head>
            <body style="margin:0; padding:0; background-color:#f3f6fb; font-family:Arial,Helvetica,sans-serif; color:#243247;">
              <div style="display:none; max-height:0; overflow:hidden; opacity:0; color:transparent;">Your AUREVIX IMS security code is {safeCode}.</div>
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%; background-color:#f3f6fb; margin:0; padding:28px 12px;">
                <tr>
                  <td align="center" style="padding:0;">
                    <table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="width:100%; max-width:600px; border-collapse:separate; border-spacing:0; background-color:#ffffff; border-radius:16px; overflow:hidden;">
                      <tr>
                        <td align="center" style="padding:32px 24px 28px; background-color:#142b50;">
                          <table role="presentation" cellpadding="0" cellspacing="0" border="0">
                            <tr>
                              <td align="center" style="padding:11px 18px; background-color:#ffffff; border-radius:10px;">
                                <img src="cid:aurevix-logo" alt="AUREVIX IMS" width="164" style="display:block; width:164px; max-width:100%; height:auto; border:0; outline:none; text-decoration:none;">
                              </td>
                            </tr>
                          </table>
                          <p style="margin:22px 0 6px; color:#ffffff; font-size:23px; line-height:30px; font-weight:700;">{safeTitle}</p>
                          <p style="margin:0; color:#d7e2f1; font-size:12px; line-height:18px; letter-spacing:1.5px;">INVENTORY MANAGEMENT SYSTEM</p>
                        </td>
                      </tr>
                      <tr>
                        <td style="padding:34px 36px 28px;">
                          <p style="margin:0 0 14px; color:#18283f; font-size:16px; line-height:24px;">Hello {safeGreeting},</p>
                          <p style="margin:0 0 26px; color:#526176; font-size:15px; line-height:24px;">{safeIntro}</p>
                          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%; background-color:#f1f5fb; border:1px solid #e1e9f4; border-radius:12px;">
                            <tr>
                              <td align="center" style="padding:22px 16px 20px;">
                                <p style="margin:0 0 12px; color:#526176; font-size:11px; line-height:16px; font-weight:700; letter-spacing:1.6px;">YOUR VERIFICATION CODE</p>
                                <p style="margin:0; color:#173d72; font-family:'Courier New',Courier,monospace; font-size:34px; line-height:42px; font-weight:700; letter-spacing:8px;">{safeCode}</p>
                                <p style="margin:12px 0 0; color:#64748b; font-size:12px; line-height:18px;">Enter this code in your AUREVIX account.</p>
                              </td>
                            </tr>
                          </table>
                          <p style="margin:22px 0 8px; color:#34445a; font-size:14px; line-height:22px;">
                            <strong style="color:#173d72;">This code expires in {expiry} minutes.</strong>
                          </p>
                          <p style="margin:0 0 20px; color:#526176; font-size:13px; line-height:21px;">For your security, never share this code with anyone. AUREVIX staff will never ask you for it.</p>
                          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%; border-top:1px solid #e8edf4;">
                            <tr>
                              <td style="padding:18px 0 0; color:#718096; font-size:13px; line-height:21px;">
                                If you did not request this code, you can safely ignore this email. No changes will be made to your account.
                              </td>
                            </tr>
                          </table>
                        </td>
                      </tr>
                      <tr>
                        <td align="center" style="padding:22px 24px 26px; background-color:#f8fafc; border-top:1px solid #edf1f6;">
                          <p style="margin:0 0 5px; color:#34445a; font-size:12px; line-height:18px; font-weight:700; letter-spacing:1px;">AUREVIX IMS</p>
                          <p style="margin:0 0 7px; color:#718096; font-size:11px; line-height:17px;">Secure Inventory Management</p>
                          <p style="margin:0; color:#94a3b8; font-size:10px; line-height:16px;">Automated security notification. Please do not reply.</p>
                        </td>
                      </tr>
                    </table>
                  </td>
                </tr>
              </table>
            </body>
            </html>
            """;

        return new AuthenticationEmailContent(htmlBody, textBody);
    }
}
