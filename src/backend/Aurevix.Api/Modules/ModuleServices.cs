using Aurevix.Api.Modules.Admin.Dashboard;
using Aurevix.Api.Modules.Admin.MasterData;
using Aurevix.Api.Modules.Admin.Users;
using Aurevix.Api.Modules.Branch;
using Aurevix.Api.Modules.Purchasing.Notifications;
using Aurevix.Api.Modules.Purchasing.Opportunities;
using Aurevix.Api.Modules.Purchasing.Orders;
using Aurevix.Api.Modules.Purchasing.Preferences;
using Aurevix.Api.Modules.Purchasing.Quotations;
using Aurevix.Api.Modules.Supplier;
using Aurevix.Api.Modules.Warehouse;
using Aurevix.Api.Modules.Warehouse.Kpi;
using Aurevix.Api.Shared.Chat.Services;
using Aurevix.Api.Shared.Email;

namespace Aurevix.Api.Modules;

/// <summary>Registers the services of each module. Add a new service to the list of its module.</summary>
public static class ModuleServices
{
    public static void AddAurevixModules(this WebApplicationBuilder builder)
    {
        AddAdmin(builder.Services);
        AddBranch(builder.Services);
        AddPurchasing(builder.Services);
        AddSupplier(builder.Services);
        AddWarehouse(builder.Services);
        AddShared(builder);
    }

    private static void AddAdmin(IServiceCollection services)
    {
        services.AddScoped<AdminDashboardService>();
        services.AddScoped<AdminUserDirectory>();
        services.AddScoped<UserLocationService>();
        services.AddScoped<LocationValidator>();
        services.AddScoped<ProductValidator>();
        services.AddScoped<ProductVariantService>();
    }

    private static void AddBranch(IServiceCollection services) => services.AddScoped<BranchWorkspaceService>();

    private static void AddPurchasing(IServiceCollection services)
    {
        services.AddScoped<PurchaseOrderService>();
        services.AddScoped<PurchasingDemandService>();
        services.AddScoped<PurchasingLowStockOpportunityService>();
        services.AddScoped<PurchasingQuotationService>();
        services.AddScoped<PurchasingPreferenceService>();
        services.AddScoped<PurchasingWarehouseReceiptService>();
        services.AddScoped<PurchasingEmailOutboxService>();
        services.AddScoped<IPurchasingReferenceCatalog, SupplierPurchasingCatalog>();
    }

    private static void AddSupplier(IServiceCollection services)
    {
        services.AddScoped<SupplierDirectory>();
        services.AddScoped<SupplierPortalService>();
        services.AddScoped<SupplierOfferService>();
    }

    private static void AddWarehouse(IServiceCollection services)
    {
        // One shared instance: it keeps the KPI definitions in memory.
        services.AddSingleton<WarehouseKpiCalculationService>();
        services.AddScoped<WarehouseWorkspaceService>();
        services.AddScoped<WarehouseReplenishment>();
        services.AddScoped<WarehouseWorkflowService>();
        services.AddScoped<WarehouseLiveKpiService>();
    }

    private static void AddShared(WebApplicationBuilder builder)
    {
        builder.Services.AddScoped<ChatService>();
        builder.Services.AddScoped<EmailOutboxDeliveryService>();
        // Tests send the waiting emails themselves, so no background worker may take them first.
        if (!builder.Environment.IsEnvironment("Testing"))
            builder.Services.AddHostedService<EmailOutboxDeliveryWorker>();
    }
}
