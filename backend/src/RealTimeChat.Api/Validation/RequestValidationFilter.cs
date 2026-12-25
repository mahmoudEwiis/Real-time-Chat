using System.Text.Json;
using FluentValidation;
using FluentValidation.Results;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Filters;
using Microsoft.AspNetCore.Mvc.Infrastructure;

namespace RealTimeChat.Api.Validation;

/// <summary>Checks every action argument with its registered validators before the action executes.</summary>
internal sealed class RequestValidationFilter(ProblemDetailsFactory problemDetailsFactory) : IAsyncActionFilter
{
    public async Task OnActionExecutionAsync(ActionExecutingContext context, ActionExecutionDelegate next)
    {
        var httpContext = context.HttpContext;

        foreach (var (name, argument) in context.ActionArguments)
        {
            if (argument is null)
            {
                continue;
            }

            foreach (var field in FindNullCharacters(name, argument))
            {
                context.ModelState.AddModelError(ToJsonPath(field), "Remove the invalid characters.");
            }

            var validatorType = typeof(IValidator<>).MakeGenericType(argument.GetType());

            foreach (var validator in httpContext.RequestServices.GetServices(validatorType).Cast<IValidator>())
            {
                var result = await validator.ValidateAsync(
                    new ValidationContext<object>(argument),
                    httpContext.RequestAborted);

                foreach (ValidationFailure failure in result.Errors)
                {
                    context.ModelState.AddModelError(ToJsonPath(failure.PropertyName), failure.ErrorMessage);
                }
            }
        }

        if (!context.ModelState.IsValid)
        {
            context.Result = new BadRequestObjectResult(
                problemDetailsFactory.CreateValidationProblemDetails(httpContext, context.ModelState));
            return;
        }

        await next();
    }

    /// <summary>
    /// Finds texts with the character U+0000. It is valid in JSON and in queries, but PostgreSQL cannot
    /// store or compare it, so it would end in a server error. Looks at the argument and its own
    /// properties, not at objects inside them.
    /// </summary>
    private static IEnumerable<string> FindNullCharacters(string name, object argument)
    {
        if (argument is string text)
        {
            return HasNullCharacter(text) ? [name] : [];
        }

        return argument.GetType().GetProperties()
            .Where(property => property.PropertyType == typeof(string)
                && property.GetValue(argument) is string value
                && HasNullCharacter(value))
            .Select(property => property.Name);
    }

    private static bool HasNullCharacter(string text) => text.Contains('\0', StringComparison.Ordinal);

    // Report fields the way clients send them, for example "address.city".
    private static string ToJsonPath(string propertyName) =>
        string.Join('.', propertyName.Split('.').Select(JsonNamingPolicy.CamelCase.ConvertName));
}
