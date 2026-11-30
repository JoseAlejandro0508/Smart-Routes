using System.Collections.Generic;
using System.Threading.Tasks;
using Smart_Routes.Domain.Graph;

namespace Smart_Routes.Application.Interfaces;

/// <summary>
/// Repositorio del grafo de zonas. Modelo independiente del relacional.
/// </summary>
public interface IGrafoZonasRepository
{

    /// <summary>Obtiene un grafo por su identificador.</summary>
    Task<GrafoZonas?> ObtenerAsync(string grafoId);

    /// <summary>Guarda o actualiza un grafo.</summary>
    Task GuardarAsync(GrafoZonas grafo);

    /// <summary>Lista todos los grafos disponibles.</summary>
    Task<List<GrafoZonas>> ListarAsync();

}