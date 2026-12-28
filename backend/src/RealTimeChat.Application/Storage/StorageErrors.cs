using RealTimeChat.Domain.Common;

namespace RealTimeChat.Application.Storage;

public static class StorageErrors
{
    public static readonly Error Full =
        Error.Conflict("storage.full", "There is no space for more files.");
}
