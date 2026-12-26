using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Diagnostics.HealthChecks;
using Microsoft.AspNetCore.Mvc.ModelBinding.Metadata;
using RealTimeChat.Api.Authentication;
using RealTimeChat.Api.Configuration;
using RealTimeChat.Api.Errors;
using RealTimeChat.Api.Hosting;
using RealTimeChat.Api.RateLimiting;
using RealTimeChat.Api.RealTime;
using RealTimeChat.Api.Validation;
using RealTimeChat.Application;
using RealTimeChat.Infrastructure;
using RealTimeChat.Infrastructure.Administration;
using RealTimeChat.Infrastructure.Persistence;
using Scalar.AspNetCore;

DotEnvFile.LoadForDevelopment();

var builder = WebApplication.CreateBuilder(args);
builder.WebHost.ConfigureKestrel(options => options.AddServerHeader = false);

builder.Services.AddApplication();
builder.Services.AddInfrastructure(builder.Configuration);
builder.Services.AddControllers(options =>
{
    options.Filters.Add<RequestValidationFilter>();
    options.ModelMetadataDetailsProviders.Add(new SystemTextJsonValidationMetadataProvider());
});
builder.Services.AddProblemDetails();
builder.Services.AddExceptionHandler<GlobalExceptionHandler>();
// Endpoints require a signed-in user unless they opt out with AllowAnonymous.
builder.Services.AddAuthorizationBuilder()
    .SetFallbackPolicy(new AuthorizationPolicyBuilder().RequireAuthenticatedUser().Build());
builder.Services.AddAccessTokenEvents();
builder.Services.AddApiRateLimiting();
builder.Services.AddRealTime();
builder.Services.AddOpenApi();

var app = builder.Build();

app.UseSecurityHeaders();
app.UseClientAddressFromProxy();
app.UseExceptionHandler();
app.UseStatusCodePages();
app.UseClientAppFiles();
app.UseRouting();
app.UseAuthentication();
// Most limits are per user, so they need to know who it is.
app.UseRateLimiter();
app.UseAuthorization();

if (app.Environment.IsDevelopment())
{
    app.MapOpenApi().AllowAnonymous();
    app.MapScalarApiReference().AllowAnonymous();
}

app.MapControllers();
app.MapRealTime();

// Live: the process responds. Ready: its dependencies respond too.
app.MapHealthChecks("/health/live", new HealthCheckOptions { Predicate = _ => false }).AllowAnonymous();
app.MapHealthChecks("/health/ready").AllowAnonymous();

// Without this, the authorization fallback would answer unknown routes with 401.
app.MapClientApp();

await app.Services.MigrateDatabaseIfConfiguredAsync();
await app.Services.SetUpAdministratorsAsync();
await app.RunAsync();
