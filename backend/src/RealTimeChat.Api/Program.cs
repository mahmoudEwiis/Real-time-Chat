using Microsoft.AspNetCore.Mvc.ModelBinding.Metadata;
using RealTimeChat.Api.Validation;
using RealTimeChat.Application;

var builder = WebApplication.CreateBuilder(args);

builder.Services.AddApplication();
builder.Services.AddControllers(options =>
{
    options.Filters.Add<RequestValidationFilter>();
    options.ModelMetadataDetailsProviders.Add(new SystemTextJsonValidationMetadataProvider());
});

var app = builder.Build();

app.MapControllers();

app.Run();
