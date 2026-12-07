using System.Collections.Concurrent;
using System.Security.Cryptography;

namespace Smart_Routes.Web.Auth;

/// <summary>Solicitud OAuth en curso, ligada al proveedor y a la URL de retorno.</summary>
public sealed record OAuthStateEntry(string Provider, string ReturnUrl, DateTimeOffset ExpiresAt);

/// <summary>
/// Almacén en memoria de estados OAuth de un solo uso. El estado evita CSRF en el
/// callback y transporta la URL a la que debe volver el frontend.
/// </summary>
public sealed class OAuthStateStore
{
    private readonly ConcurrentDictionary<string, OAuthStateEntry> _states = new(StringComparer.Ordinal);

    /// <summary>Crea un estado aleatorio válido durante diez minutos.</summary>
    public string Create(string provider, string returnUrl)
    {
        var state = Convert.ToBase64String(RandomNumberGenerator.GetBytes(32))
            .Replace('+', '-')
            .Replace('/', '_')
            .TrimEnd('=');
        _states[state] = new OAuthStateEntry(
            provider.ToLowerInvariant(),
            returnUrl,
            DateTimeOffset.UtcNow.AddMinutes(10));
        return state;
    }

    /// <summary>Canjea el estado una sola vez y comprueba que pertenece al proveedor.</summary>
    public bool TryRedeem(string state, string provider, out string returnUrl)
    {
        returnUrl = string.Empty;
        if (!_states.TryRemove(state, out var entry))
        {
            return false;
        }

        if (entry.ExpiresAt <= DateTimeOffset.UtcNow ||
            !string.Equals(entry.Provider, provider, StringComparison.OrdinalIgnoreCase))
        {
            return false;
        }

        returnUrl = entry.ReturnUrl;
        return true;
    }
}
