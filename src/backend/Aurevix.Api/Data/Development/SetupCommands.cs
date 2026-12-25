using Aurevix.Api.Modules.Branch;

namespace Aurevix.Api.Data;

/// <summary>
/// One-time commands that prepare accounts or sample data and then stop, instead of starting the API.
/// Some are chosen by a command line option and some by an environment variable.
/// </summary>
public static class SetupCommands
{
    private const string SeedBranchData = "--seed-branch-sample-data";
    private const string ResetBranchData = "--reset-branch-sample-data";

    private static readonly (string Variable, string Title, Func<IServiceProvider, Task> Run)[] AccountCommands =
    [
        ("AUREVIX_SEED_ADMIN", "Admin bootstrap", AdminSeeder.SeedAsync),
        ("AUREVIX_SEED_USER", "User bootstrap", DevUserSeeder.SeedAsync),
        ("AUREVIX_RESET_PASSWORD", "Password reset bootstrap", DevPasswordReset.ResetAsync),
        ("AUREVIX_RESET_ADMIN_PASSWORD", "Admin password reset bootstrap", DevAdminPasswordReset.ResetAsync),
        (
            "AUREVIX_RESET_EXISTING_USER",
            "Existing-user password reset bootstrap",
            DevExistingUserPasswordReset.ResetAsync
        ),
    ];

    public static bool UsesBranchSampleData(string[] args) =>
        args.Contains(SeedBranchData) || args.Contains(ResetBranchData);

    /// <summary>Runs a command that was chosen on the command line. Returns true when the program must stop.</summary>
    public static async Task<bool> TryRunFromArgumentsAsync(WebApplication app, string[] args, string connectionString)
    {
        if (args.Contains("--provision-supplier"))
        {
            await SupplierBootstrap.RunAsync(app, connectionString);
            return true;
        }
        if (args.Contains("--branch-locations") || args.Contains("--provision-branch-tests"))
        {
            await BranchDevAccounts.Run(app, args.Contains("--branch-locations"));
            return true;
        }
        if (UsesBranchSampleData(args))
        {
            await RunBranchSampleDataAsync(app, args, connectionString);
            return true;
        }
        return false;
    }

    /// <summary>Runs an account command that was chosen by an environment variable. The roles must exist first.</summary>
    public static async Task<bool> TryRunFromEnvironmentAsync(WebApplication app)
    {
        var command = AccountCommands.FirstOrDefault(item => Environment.GetEnvironmentVariable(item.Variable) == "1");
        if (command.Run is null)
            return false;
        if (!app.Environment.IsDevelopment())
            throw new InvalidOperationException($"{command.Title} is allowed only in Development.");
        await command.Run(app.Services);
        return true;
    }

    private static async Task RunBranchSampleDataAsync(WebApplication app, string[] args, string connectionString)
    {
        var reset = args.Contains(ResetBranchData);
        if (reset && args.Contains(SeedBranchData))
            throw new InvalidOperationException("Choose either seed or reset, not both.");

        var branchCode = ReadBranchCode(args);
        var dryRun = args.Contains("--dry-run");
        if (!reset && dryRun)
            throw new InvalidOperationException("--dry-run is supported only with --reset-branch-sample-data.");
        // A reset deletes rows, so the user must say whether it is a trial or the real run.
        if (reset && dryRun == args.Contains("--confirm-reset"))
            throw new InvalidOperationException("Run reset with exactly one of --dry-run or --confirm-reset.");
        await BranchSampleData.Run(app, reset, branchCode, dryRun, connectionString);
    }

    private static string ReadBranchCode(string[] args)
    {
        const string option = "--branch-code";
        var valueIndex = Array.IndexOf(args, option) + 1;
        if (
            args.Count(value => value == option) != 1
            || valueIndex >= args.Length
            || args[valueIndex].StartsWith("--", StringComparison.Ordinal)
        )
            throw new InvalidOperationException("Provide exactly one --branch-code BR-TEST-01|BR-TEST-02 selector.");
        return args[valueIndex];
    }
}
