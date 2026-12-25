using System.Text.Json;
using FluentValidation;
using FluentValidation.Results;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Filters;
using Microsoft.AspNetCore.Mvc.Infrastructure;

namespace RealTimeChat.Api.Validation;

/// <summary>Runs the registered validators for every action argument before the action executes.</summary>
internal sealed class RequestValidationFilter(ProblemDetailsFactory problemDetailsFactory) : IAsyncActionFilter
{
    public async Task OnActionExecutionAsync(ActionExecutingContext context, ActionExecutionDelegate next)
    {
        var httpContext = context.HttpContext;

        foreach (var argument in context.ActionArguments.Values.OfType<object>())
        {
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

    // Report fields the way clients send them, for example "address.city".
    private static string ToJsonPath(string propertyName) =>
        string.Join('.', propertyName.Split('.').Select(JsonNamingPolicy.CamelCase.ConvertName));
}
