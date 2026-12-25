namespace Aurevix.Api.Modules.Admin.MasterData;

/// <summary>Largest values the Admin forms accept. None may be larger than its database column.</summary>
public static class MasterDataLimits
{
    public const int NameLength = 120;

    public const int LocationAddressLength = 300;
    public const int LocationDescriptionLength = 500;
    public const string LocationCodePattern = "^[A-Za-z0-9-]{1,24}$";

    public const int PackagingLength = 80;
    public const int VariantSizeLength = 80;
    public const int VariantBarcodeLength = 64;
    public const int VariantsPerProduct = 100;
    public const int SkuLength = 64;
    public const string SkuPattern = "^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$";

    public const int ReferenceDescriptionLength = 300;
    public const int UnitConversionLength = 160;
    public const string ReferenceCodePattern = "^[A-Za-z0-9][A-Za-z0-9._-]{0,31}$";
}
