using Microsoft.AspNetCore.Mvc.ModelBinding.Metadata;
using RealTimeChat.Api.Errors;
using RealTimeChat.Api.Validation;
using RealTimeChat.Application;

var builder = WebApplication.CreateBuilder(args);

builder.Services.AddApplication();
builder.Services.AddControllers(options =>
{
    options.Filters.Add<RequestValidationFilter>();
    options.ModelMetadataDetailsProviders.Add(new SystemTextJsonValidationMetadataProvider());
});
builder.Services.AddProblemDetails();
builder.Services.AddExceptionHandler<GlobalExceptionHandler>();

var app = builder.Build();

app.UseExceptionHandler();
app.UseStatusCodePages();

app.MapControllers();

app.Run();
