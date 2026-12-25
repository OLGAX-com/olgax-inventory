using Aurevix.Api.Modules.Admin.Access;
using Aurevix.Api.Modules.Admin.MasterData;
using Aurevix.Api.Modules.Admin.Users;
using Xunit;

namespace Aurevix.Api.Tests;

public sealed class AdminRulesTests
{
    private const string Password = "Temporary-1";

    private static CreateAdminUserRequest Account(Action<CreateAdminUserRequest>? change = null)
    {
        var request = new CreateAdminUserRequest
        {
            FullName = "Nimal Perera",
            Username = "nimal",
            WorkEmail = "nimal@example.test",
            PhoneNumber = "+94 77 123 4567",
            Role = "BranchStaff",
            TemporaryPassword = Password,
            ConfirmTemporaryPassword = Password,
            AccountStatus = "Active",
        };
        change?.Invoke(request);
        return request;
    }

    [Fact]
    public void A_complete_account_is_valid() => Assert.Null(AdminUserValidator.FindError(Account()));

    [Fact]
    public void The_first_wrong_field_is_named()
    {
        var problems = new (string Expected, Action<CreateAdminUserRequest> Change)[]
        {
            ("full name", x => x.FullName = " "),
            ("Username", x => x.Username = "ab"),
            ("work email", x => x.WorkEmail = "nimal"),
            ("phone number", x => x.PhoneNumber = "call me"),
            ("role", x => x.Role = "SuperUser"),
            ("passwords", x => x.ConfirmTemporaryPassword = "Different-1"),
            ("account status", x => x.AccountStatus = "Paused"),
        };

        foreach (var (expected, change) in problems)
            Assert.Contains(expected, AdminUserValidator.FindError(Account(change)));
    }

    [Theory]
    [InlineData(null, true)]
    [InlineData("011 234 5678", true)]
    [InlineData("12345", false)]
    [InlineData("0771234567x", false)]
    public void Phone_numbers_are_optional_but_must_look_real(string? phone, bool valid) =>
        Assert.Equal(valid, AdminUserValidator.IsValidPhone(phone));

    [Fact]
    public void A_role_needs_every_permission_exactly_once()
    {
        var complete = RolePermissionRules
            .Keys.Select(key => new SaveRolePermissionRequest { Key = key, Level = "View Only" })
            .ToList();

        Assert.True(RolePermissionRules.IsComplete(complete));
        Assert.False(RolePermissionRules.IsComplete(complete.Skip(1).ToList()));
        Assert.False(RolePermissionRules.IsComplete([.. complete.Skip(1), complete[1]]));
        Assert.False(RolePermissionRules.IsComplete([.. complete.Skip(1), null]));

        complete[0].Level = "Everything";
        Assert.False(RolePermissionRules.IsComplete(complete));
    }

    private static ProductRequest Product(params ProductVariantRequest?[] variants) =>
        new("Tea", "TEA-01", Guid.NewGuid(), null, Guid.NewGuid(), null, "Active", variants);

    [Fact]
    public void Product_fields_are_checked()
    {
        Assert.Null(ProductValidator.FindFieldError(Product()));
        Assert.NotNull(ProductValidator.FindFieldError(Product() with { Name = " " }));
        Assert.NotNull(ProductValidator.FindFieldError(Product() with { Sku = "TEA 01!" }));
        Assert.NotNull(ProductValidator.FindFieldError(Product() with { Status = "Paused" }));
    }

    [Fact]
    public void Variants_need_their_own_size_and_sku()
    {
        var small = new ProductVariantRequest("Small", "TEA-S", null);

        Assert.Null(ProductValidator.FindVariantError(Product(small, new("Large", "TEA-L", null))));
        Assert.Equal("Check the product variants.", ProductValidator.FindVariantError(Product(small, null)));
        Assert.Equal(
            "Check the product variants.",
            ProductValidator.FindVariantError(Product(small, new("small", "TEA-L", null)))
        );
        Assert.Equal(
            "Product and variant SKUs must be unique.",
            ProductValidator.FindVariantError(Product(new ProductVariantRequest("Small", "tea-01", null)))
        );
    }
}
