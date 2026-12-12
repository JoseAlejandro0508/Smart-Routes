using Smart_Routes.Application.Common.Models;

namespace Smart_Routes.Application.Common.Interfaces;

public interface IIdentityService
{
    Task<string?> GetUserNameAsync(string userId);

    /// <summary>Full name of each user by id, or the user name if it has none. Unknown ids are left out.</summary>
    Task<IReadOnlyDictionary<string, string>> GetFullNamesAsync(IReadOnlyCollection<string> userIds, CancellationToken cancellationToken);

    Task<bool> IsInRoleAsync(string userId, string role);

    Task<bool> AuthorizeAsync(string userId, string policyName);

    Task<(Result Result, string UserId)> CreateUserAsync(string userName, string password);

    Task<Result> DeleteUserAsync(string userId);
}
