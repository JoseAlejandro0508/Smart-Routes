using System.Collections.Generic;

namespace Application.DTOs;

/// <summary>F5: Comparación de rutas entre centros.</summary>

public class ComparacionRutasDto
{

    public required string CentroId { get; set; }

    public required string RutaId { get; set; }

    public Dictionary<string, int> PedidosPorZona { get; set; } = new();

    public Dictionary<PriorityLevel, int> PedidosPorPrioridad { get; set; } = new();

    public bool CriteriosCumplidos { get; set; }

}