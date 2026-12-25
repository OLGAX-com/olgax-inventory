using Aurevix.Api.Auth;
using Aurevix.Api.Data;
using Aurevix.Api.Modules.Purchasing.Orders;
using Microsoft.EntityFrameworkCore;

namespace Aurevix.Api.Modules.Supplier;

public sealed class SupplierDirectory(ApplicationDbContext db)
{
    public IQueryable<ApplicationUser> Users(string role) =>
        from u in db.Users.AsNoTracking()
        join ur in db.UserRoles on u.Id equals ur.UserId
        join r in db.Roles on ur.RoleId equals r.Id
        where r.Name == role && u.IsActive && u.AccountSetup == AccountSetupState.Complete
        select u;

    public IQueryable<SupplierChoice> Suppliers =>
        Users(SystemRoles.Supplier).Select(u => new SupplierChoice(u.Id, u.UserName!, true));

    public IQueryable<WarehouseChoice> Warehouses =>
        db
            .Locations.AsNoTracking()
            .Where(l => l.Type == "Warehouse" && l.Status == "Active")
            .Select(l => new WarehouseChoice(l.Id.ToString().ToLower(), l.Name, true));

    public IQueryable<ProductChoice> Products =>
        from sku in db.ProductSkus.AsNoTracking()
        join p in db.Products on sku.ProductId equals p.Id
        where p.Status == "Active" && p.BaseUnit.Status == "Active"
        select new ProductChoice(sku.Id.ToString().ToLower(), sku.Sku, p.Name, p.BaseUnit.Name, true);
}

public sealed class SupplierPurchasingCatalog(SupplierDirectory directory, IHostEnvironment environment)
    : IPurchasingReferenceCatalog
{
    private PurchasingReferenceChoices? choices;
    public bool IsAvailable => true;

    public PurchasingReferenceChoices GetChoices()
    {
        if (choices is not null)
            return choices;
        if (!environment.IsEnvironment("Testing"))
            return choices = new([.. directory.Suppliers], [.. directory.Warehouses], [.. directory.Products], false);

        var pilot = new DevelopmentPurchasingReferenceCatalog().GetChoices();
        return choices = new(
            [.. directory.Suppliers, .. pilot.Suppliers],
            [.. directory.Warehouses, .. pilot.Warehouses],
            [.. directory.Products, .. pilot.Products],
            true
        );
    }

    public bool TryGetSupplier(string id, out SupplierChoice value) =>
        (value = GetChoices().Suppliers.FirstOrDefault(x => x.Id == id)!) != null;

    public bool TryGetWarehouse(string id, out WarehouseChoice value) =>
        (value = GetChoices().Warehouses.FirstOrDefault(x => x.Id == id)!) != null;

    public bool TryGetProduct(string id, out ProductChoice value) =>
        (value = GetChoices().Products.FirstOrDefault(x => x.Id == id)!) != null;
}
