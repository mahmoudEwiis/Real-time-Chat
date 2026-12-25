using Microsoft.Extensions.FileProviders;

namespace RealTimeChat.Api.Hosting;

/// <summary>
/// Serves the built web application from wwwroot, so that it shares its origin with the API and
/// the strict refresh token cookie is sent. In development the folder does not exist: the
/// development server of the frontend serves the application there.
/// </summary>
internal static class ClientAppExtensions
{
    private const string Page = "index.html";

    private static readonly string[] ServerPaths = ["/api", "/hubs", "/health", "/openapi", "/scalar"];

    /// <summary>Must come before routing: files are skipped once an endpoint was chosen.</summary>
    public static void UseClientAppFiles(this WebApplication app)
    {
        if (!app.Environment.FindClientPage().Exists)
        {
            return;
        }

        app.UseStaticFiles(new StaticFileOptions
        {
            OnPrepareResponse = context =>
            {
                // The names of scripts and styles change with their content.
                var isHashed = Path.GetExtension(context.File.Name) is ".js" or ".css";
                context.Context.Response.Headers.CacheControl =
                    isHashed ? "public, max-age=31536000, immutable" : "no-cache";
            },
        });
    }

    /// <summary>
    /// Answers addresses that no other endpoint knows. Pages of the application only exist in the
    /// browser, so all of them get the same file; everything else is not found.
    /// </summary>
    public static void MapClientApp(this WebApplication app) =>
        app.MapFallback("{*path}", (HttpContext context, IWebHostEnvironment environment) =>
        {
            var page = environment.FindClientPage();
            if (!page.Exists || !IsPageRequest(context.Request))
            {
                return Results.NotFound();
            }

            // An old page would ask for scripts that a new version no longer has.
            context.Response.Headers.CacheControl = "no-cache";

            return Results.File(page.PhysicalPath!, "text/html; charset=utf-8");
        }).AllowAnonymous();

    private static bool IsPageRequest(HttpRequest request) =>
        (HttpMethods.IsGet(request.Method) || HttpMethods.IsHead(request.Method))
        && !Path.HasExtension(request.Path.Value)
        && !ServerPaths.Any(path => request.Path.StartsWithSegments(path, StringComparison.OrdinalIgnoreCase));

    /// <summary>The page that starts the application. It only exists in a deployment.</summary>
    public static IFileInfo FindClientPage(this IWebHostEnvironment environment) =>
        environment.WebRootFileProvider.GetFileInfo(Page);
}
