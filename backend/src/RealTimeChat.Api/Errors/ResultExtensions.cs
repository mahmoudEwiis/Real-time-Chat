using Microsoft.AspNetCore.Mvc;
using RealTimeChat.Domain.Common;

namespace RealTimeChat.Api.Errors;

public static class ResultExtensions
{
    /// <summary>Converts an expected failure to a ProblemDetails response with a translatable code.</summary>
    public static ObjectResult ToProblem(this ControllerBase controller, Error error) =>
        controller.Problem(
            detail: error.Description,
            statusCode: ToStatusCode(error.Type),
            extensions: new Dictionary<string, object?> { ["code"] = error.Code });

    private static int ToStatusCode(ErrorType type) => type switch
    {
        ErrorType.Validation => StatusCodes.Status400BadRequest,
        ErrorType.Unauthorized => StatusCodes.Status401Unauthorized,
        ErrorType.Forbidden => StatusCodes.Status403Forbidden,
        ErrorType.NotFound => StatusCodes.Status404NotFound,
        ErrorType.Conflict => StatusCodes.Status409Conflict,
        _ => throw new ArgumentOutOfRangeException(nameof(type), type, "Unknown error type."),
    };
}
