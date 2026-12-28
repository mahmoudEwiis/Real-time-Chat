using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Options;
using RealTimeChat.Application.Administration;
using RealTimeChat.Application.Authentication;
using RealTimeChat.Application.Conversations;
using RealTimeChat.Application.Presence;
using RealTimeChat.Application.Reports;
using RealTimeChat.Application.Storage;
using RealTimeChat.Application.Users;
using RealTimeChat.Infrastructure.Administration;
using RealTimeChat.Infrastructure.Authentication;
using RealTimeChat.Infrastructure.Conversations;
using RealTimeChat.Infrastructure.Identity;
using RealTimeChat.Infrastructure.Persistence;
using RealTimeChat.Infrastructure.Persistence.Interceptors;
using RealTimeChat.Infrastructure.Presence;
using RealTimeChat.Infrastructure.Reports;
using RealTimeChat.Infrastructure.Storage;

namespace RealTimeChat.Infrastructure;

public static class DependencyInjection
{
    public static IServiceCollection AddInfrastructure(this IServiceCollection services, IConfiguration configuration)
    {
        var connectionString = configuration.GetConnectionString("Database")
            ?? throw new InvalidOperationException("Connection string 'Database' is not configured.");

        services.AddSingleton<AuditInterceptor>();
        services.AddDbContext<ApplicationDbContext>((provider, options) => options
            // One query sees everything at the same moment. Several could return a message with the
            // number of one change and the reactions of another.
            .UseNpgsql(connectionString, npgsql => npgsql.UseQuerySplittingBehavior(QuerySplittingBehavior.SingleQuery))
            .UseSnakeCaseNamingConvention()
            .AddInterceptors(provider.GetRequiredService<AuditInterceptor>()));

        services
            .AddIdentityCore<ApplicationUser>(options =>
            {
                options.User.RequireUniqueEmail = true;

                // Length protects better than composition rules, which push people to predictable patterns.
                options.Password.RequiredLength = UserRules.PasswordMinLength;
                options.Password.RequireDigit = false;
                options.Password.RequireLowercase = false;
                options.Password.RequireUppercase = false;
                options.Password.RequireNonAlphanumeric = false;

                options.Lockout.MaxFailedAccessAttempts = 5;
                options.Lockout.DefaultLockoutTimeSpan = TimeSpan.FromMinutes(5);
            })
            .AddRoles<IdentityRole<Guid>>()
            .AddEntityFrameworkStores<ApplicationDbContext>();

        services.AddScoped<IAuthService, AuthService>();
        services.AddScoped<IUserService, UserService>();
        services.AddScoped<IAvatarService, AvatarService>();
        services.AddScoped<IBlockService, BlockService>();
        services.AddScoped<IConversationService, ConversationService>();
        services.AddScoped<IGroupService, GroupService>();
        services.AddScoped<IMessageService, MessageService>();
        services.AddScoped<IMessageSearchService, MessageSearchService>();
        services.AddScoped<IAttachmentService, AttachmentService>();
        services.AddScoped<AttachmentCleaner>();
        services.AddHostedService<AttachmentCleanupWorker>();
        services.AddScoped<IReceiptService, ReceiptService>();
        services.AddScoped<ITypingService, TypingService>();
        services.AddScoped<IReportService, ReportService>();

        services.AddOptions<AdministrationOptions>().BindConfiguration(AdministrationOptions.SectionName);
        services.AddScoped<IAdministrationService, AdministrationService>();
        services.AddScoped<AdministratorSetup>();

        services.AddOptions<PresenceOptions>()
            .BindConfiguration(PresenceOptions.SectionName)
            .ValidateDataAnnotations()
            .ValidateOnStart();
        services.AddSingleton<PresenceTracker>();
        services.AddSingleton<IPresenceTracker>(provider => provider.GetRequiredService<PresenceTracker>());
        services.AddHostedService<PresenceWorker>();

        services.AddOptions<StorageOptions>()
            .BindConfiguration(StorageOptions.SectionName)
            .ValidateDataAnnotations()
            .ValidateOnStart();
        services.AddSingleton<LocalFileStorage>();
        services.AddScoped<DatabaseFileStorage>();
        services.AddScoped<IFileStorage>(provider =>
            provider.GetRequiredService<IOptions<StorageOptions>>().Value.Provider is StorageProvider.Database
                ? provider.GetRequiredService<DatabaseFileStorage>()
                : provider.GetRequiredService<LocalFileStorage>());
        services.AddScoped<SessionService>();
        services.AddScoped<ISessionService>(provider => provider.GetRequiredService<SessionService>());

        services.AddOptions<JwtOptions>()
            .BindConfiguration(JwtOptions.SectionName)
            .ValidateDataAnnotations()
            .ValidateOnStart();
        services.AddSingleton<IAccessTokenIssuer, JwtAccessTokenIssuer>();
        services.ConfigureOptions<ConfigureJwtBearerOptions>();
        services.AddAuthentication(JwtBearerDefaults.AuthenticationScheme).AddJwtBearer();

        services.AddHealthChecks().AddDbContextCheck<ApplicationDbContext>("database");

        return services;
    }
}
