using System.Buffers.Text;
using System.Diagnostics.CodeAnalysis;
using System.Security.Cryptography;

namespace RealTimeChat.Infrastructure.Authentication;

/// <summary>A session id followed by a random secret. Only the hash of the whole token is stored.</summary>
internal sealed class RefreshToken
{
    private const int IdLength = 16;
    private const int SecretLength = 32;

    private RefreshToken(Guid sessionId, byte[] bytes)
    {
        SessionId = sessionId;
        Value = Base64Url.EncodeToString(bytes);
        Hash = Convert.ToHexString(SHA256.HashData(bytes));
    }

    public Guid SessionId { get; }

    public string Value { get; }

    public string Hash { get; }

    public static RefreshToken Create(Guid sessionId) =>
        new(sessionId, [.. sessionId.ToByteArray(), .. RandomNumberGenerator.GetBytes(SecretLength)]);

    public static bool TryParse(string? value, [NotNullWhen(true)] out RefreshToken? token)
    {
        token = null;
        var bytes = new byte[IdLength + SecretLength];

        if (value is null
            || value.Length != Base64Url.GetEncodedLength(bytes.Length)
            || !Base64Url.TryDecodeFromChars(value, bytes, out var written)
            || written != bytes.Length)
        {
            return false;
        }

        token = new RefreshToken(new Guid(bytes.AsSpan(0, IdLength)), bytes);
        return true;
    }
}
