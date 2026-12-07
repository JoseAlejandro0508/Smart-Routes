using System.Collections.Generic;
using System.Threading.Tasks;
using Domain.Graph;

namespaceApplication.Interfaces;

/// <summary>
/// Repositorio del grafo de zonas. Modelo independiente del relacional.
/// </summary>
public interface IGraphZonesRepository
{

    /// <summary>Obtiene un grafo por su identificador.</summary>
    Task<GraphZones?> ObtenerAsync(string grafoId);

    /// <summary>Guarda o actualiza un grafo.</summary>
    Task GuardarAsync(GraphZones grafo);

    /// <summary>Lista todos los grafos disponibles.</summary>
    Task<List<GraphZones>> ListarAsync();

}