namespace RealTimeChat.Infrastructure.Persistence;

internal static class BlockQueries
{
    /// <summary>
    /// The people whom the user has blocked, and those who have blocked the user. Keep it in a
    /// variable to use it inside of another query.
    /// </summary>
    public static IQueryable<Guid> BlockedEitherWay(this ApplicationDbContext dbContext, Guid userId) =>
        dbContext.UserBlocks
            .Where(block => block.BlockerId == userId || block.BlockedId == userId)
            .Select(block => block.BlockerId == userId ? block.BlockedId : block.BlockerId);
}
