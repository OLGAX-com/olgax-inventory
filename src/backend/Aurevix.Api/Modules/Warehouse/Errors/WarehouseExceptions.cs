namespace Aurevix.Api.Modules.Warehouse;

public sealed class WarehouseValidationException(string field, string message) : Exception(message)
{
    public string Field { get; } = field;
}

public sealed class WarehouseConflictException(string message) : Exception(message);

public sealed class WarehouseNotFoundException(string message) : Exception(message);
