using Microsoft.Extensions.FileProviders;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Options;
using RealTimeChat.Infrastructure.Storage;

namespace RealTimeChat.UnitTests.Infrastructure;

public sealed class LocalFileStorageTests : IDisposable
{
    private readonly DirectoryInfo _folder = Directory.CreateTempSubdirectory("realtimechat-storage-");

    private static CancellationToken Token => TestContext.Current.CancellationToken;

    [Fact]
    public async Task Saved_file_can_be_read_and_deleted()
    {
        var storage = CreateStorage();
        using var content = new MemoryStream([1, 2, 3]);

        await storage.SaveAsync("a/b.bin", content, Token);

        await using (var saved = await storage.OpenReadAsync("a/b.bin", Token))
        {
            Assert.Equal(3, saved!.Length);
        }

        await storage.DeleteAsync("a/b.bin", Token);
        Assert.Null(await storage.OpenReadAsync("a/b.bin", Token));
    }

    [Theory]
    [InlineData("../outside.txt")]
    [InlineData("a/../../outside.txt")]
    [InlineData("/outside.txt")]
    public async Task Keys_cannot_leave_the_storage_folder(string key)
    {
        await Assert.ThrowsAsync<ArgumentException>(() => CreateStorage().OpenReadAsync(key, Token));
    }

    public void Dispose() => _folder.Delete(recursive: true);

    private LocalFileStorage CreateStorage() =>
        new(Options.Create(new StorageOptions { RootPath = "files" }), new TestEnvironment(_folder.FullName));

    private sealed class TestEnvironment(string contentRoot) : IHostEnvironment
    {
        public string EnvironmentName { get; set; } = "Testing";

        public string ApplicationName { get; set; } = "Tests";

        public string ContentRootPath { get; set; } = contentRoot;

        public IFileProvider ContentRootFileProvider { get; set; } = new NullFileProvider();
    }
}
