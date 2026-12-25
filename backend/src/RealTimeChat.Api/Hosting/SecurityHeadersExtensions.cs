using System.Security.Cryptography;
using System.Text;
using System.Text.RegularExpressions;

namespace RealTimeChat.Api.Hosting;

/// <summary>Tells browsers what the application never does, so that an attack cannot do it either.</summary>
internal static partial class SecurityHeadersExtensions
{
    /// <summary>Must come first, so that every answer has the headers.</summary>
    public static void UseSecurityHeaders(this WebApplication app)
    {
        // Neither fits the tools that run during development, like the page about the API.
        var forDeployment = app.Environment.IsDevelopment()
            ? []
            : new Dictionary<string, string>
            {
                ["Content-Security-Policy"] = CreateContentSecurityPolicy(app.Environment),
                // Browsers ignore it without https, for example when somebody tries the image locally.
                ["Strict-Transport-Security"] = "max-age=31536000",
            };

        app.Use((context, next) =>
        {
            // At the last moment, because an error removes the headers that were set before.
            context.Response.OnStarting(() =>
            {
                SetHeaders(context, forDeployment);
                return Task.CompletedTask;
            });

            return next(context);
        });
    }

    private static void SetHeaders(HttpContext context, Dictionary<string, string> forDeployment)
    {
        var headers = context.Response.Headers;
        foreach (var (name, value) in forDeployment)
        {
            headers[name] = value;
        }

        headers.XContentTypeOptions = "nosniff";
        // For browsers that do not know frame-ancestors.
        headers.XFrameOptions = "DENY";
        // Addresses contain the ids of conversations, which other sites have no use for.
        headers["Referrer-Policy"] = "same-origin";
        headers["Cross-Origin-Opener-Policy"] = "same-origin";
        headers["Cross-Origin-Resource-Policy"] = "same-origin";
        headers["Permissions-Policy"] = "camera=(), geolocation=(), microphone=(), payment=(), usb=()";

        // Personal data must not stay in the browser, except where an endpoint has decided otherwise.
        if (context.Request.Path.StartsWithSegments("/api", StringComparison.OrdinalIgnoreCase))
        {
            headers.TryAdd("Cache-Control", "no-store");
        }
    }

    private static string CreateContentSecurityPolicy(IWebHostEnvironment environment)
    {
        var scripts = string.Concat(FindInlineScripts(environment).Select(script => $" '{Hash(script)}'"));

        return string.Join("; ",
            "default-src 'self'",
            $"script-src 'self'{scripts}",
            // Angular adds the styles of components to the page while it runs.
            "style-src 'self' 'unsafe-inline'",
            // Attachments are loaded with an access token, and shown from memory.
            "img-src 'self' blob:",
            "object-src 'none'",
            "base-uri 'self'",
            "form-action 'self'",
            "frame-ancestors 'none'",
            // Text can only become markup or code through the policy of Angular, which cleans it.
            "require-trusted-types-for 'script'",
            "trusted-types angular");
    }

    /// <summary>The build puts a few into the page. Only exactly these may run.</summary>
    private static IEnumerable<string> FindInlineScripts(IWebHostEnvironment environment)
    {
        var page = environment.FindClientPage();
        if (!page.Exists)
        {
            return [];
        }

        using var reader = new StreamReader(page.CreateReadStream());
        // Browsers do the same with line breaks before they compare the hash.
        var html = reader.ReadToEnd().ReplaceLineEndings("\n");

        return InlineScript().Matches(html).Select(match => match.Groups[1].Value);
    }

    private static string Hash(string script) =>
        $"sha256-{Convert.ToBase64String(SHA256.HashData(Encoding.UTF8.GetBytes(script)))}";

    [GeneratedRegex("""<script(?![^>]*\ssrc=)[^>]*>(.*?)</script>""", RegexOptions.Singleline | RegexOptions.IgnoreCase)]
    private static partial Regex InlineScript();
}
