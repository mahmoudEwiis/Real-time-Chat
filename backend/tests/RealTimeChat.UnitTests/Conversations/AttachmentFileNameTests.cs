using RealTimeChat.Application.Conversations;
using RealTimeChat.Domain.Conversations;

namespace RealTimeChat.UnitTests.Conversations;

public class AttachmentFileNameTests
{
    [Theory]
    [InlineData("تقرير ٢٠٢٦.pdf", "تقرير ٢٠٢٦.pdf")]
    [InlineData("../../etc/passwd", "passwd")]
    [InlineData("C:\\Users\\sara\\cv.docx", "cv.docx")]
    [InlineData("photo\u202Egnp.exe", "photognp.exe")]
    [InlineData("a\r\nb\0.txt", "ab.txt")]
    [InlineData("setup.exe. . ", "setup.exe")]
    [InlineData(".gitignore", ".gitignore")]
    [InlineData("\u200F", "file")]
    [InlineData("folder/", "file")]
    [InlineData("", "file")]
    [InlineData(null, "file")]
    public void Name_is_safe_to_show_and_save(string? name, string expected) =>
        Assert.Equal(expected, AttachmentFileName.Clean(name));

    [Fact]
    public void Long_name_keeps_its_extension()
    {
        var name = AttachmentFileName.Clean(string.Concat(Enumerable.Repeat("😀", 200)) + ".pdf");

        Assert.InRange(name.Length, Attachment.FileNameMaxLength - 1, Attachment.FileNameMaxLength);
        Assert.EndsWith("😀.pdf", name, StringComparison.Ordinal);
    }
}
