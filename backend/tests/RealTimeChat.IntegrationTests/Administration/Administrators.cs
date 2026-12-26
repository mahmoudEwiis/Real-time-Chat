using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Extensions.DependencyInjection;
using RealTimeChat.Application.Administration;
using RealTimeChat.Infrastructure.Identity;
using RealTimeChat.IntegrationTests.Auth;

namespace RealTimeChat.IntegrationTests.Administration;

internal static class Administrators
{
    /// <summary>
    /// Gives the role directly. The setting would take it from the administrators of other tests.
    /// </summary>
    public static async Task<SignedInClient> CreateAsync(WebApplicationFactory<Program> factory)
    {
        using var http = factory.CreateClient();
        var user = await TestUser.RegisterAsync(http);
        await using (var scope = factory.Services.CreateAsyncScope())
        {
            var users = scope.ServiceProvider.GetRequiredService<UserManager<ApplicationUser>>();
            var result = await users.AddToRoleAsync(
                (await users.FindByNameAsync(user.UserName))!, Roles.Administrator);
            Assert.True(result.Succeeded);
        }

        return await SignedInClient.CreateAsync(factory, user);
    }
}
