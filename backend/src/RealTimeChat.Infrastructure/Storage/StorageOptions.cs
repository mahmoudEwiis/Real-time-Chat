using System.ComponentModel.DataAnnotations;

namespace RealTimeChat.Infrastructure.Storage;

public sealed class StorageOptions
{
    public const string SectionName = "Storage";

    /// <summary>The folder for uploads. Relative paths start at the application's content root.</summary>
    [Required]
    public string RootPath { get; init; } = "uploads";
}
