using RealTimeChat.Domain.Common;

namespace RealTimeChat.Application.Conversations;

public static class AttachmentErrors
{
    public static readonly Error InvalidFile =
        Error.Validation("attachments.invalid_file", "Upload a file that is not empty, of up to 20 MB.");

    public static readonly Error InvalidImage =
        Error.Validation("attachments.invalid_image", "The image is damaged, or has more than 50 megapixels.");

    /// <summary>Also used for attachments that the user may not see, or that were already sent.</summary>
    public static readonly Error NotFound =
        Error.NotFound("attachments.not_found", "The attachment does not exist.");
}
