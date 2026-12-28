using System.ComponentModel.DataAnnotations;

namespace RealTimeChat.Infrastructure.Storage;

public enum StorageProvider
{
    Folder,
    Database,
}

public sealed class StorageOptions
{
    public const string SectionName = "Storage";

    /// <summary>Where uploads are kept. Changing it does not move the ones that exist.</summary>
    [EnumDataType(typeof(StorageProvider))]
    public StorageProvider Provider { get; init; } = StorageProvider.Folder;

    /// <summary>How much all files together may take in the database. The rest is left for messages.</summary>
    [Range(1, 1_000_000)]
    public int DatabaseLimitMegabytes { get; init; } = 500;

    /// <summary>The folder for uploads. Relative paths start at the application's content root.</summary>
    [Required]
    public string RootPath { get; init; } = "uploads";
}
