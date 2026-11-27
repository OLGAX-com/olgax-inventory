using Aurevix.Api.Auth;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace Aurevix.Api.Controllers;

// Access check only; no user management or grants to other modules' resources.
[ApiController]
[Route("api/admin/access")]
[Authorize(Policy = AuthenticationPolicies.AdminAccess)]
public class AdminAccessController : ControllerBase
{
    [HttpGet]
    public IActionResult Get() => NoContent();
}
