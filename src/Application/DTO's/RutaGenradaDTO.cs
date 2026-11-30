using System;
using System.Collections.Generic;
using Smart_Routes.Domain.Entities;

namespace Smart_Routes.Application.DTOs;

/// <summary>F1: Listado de rutas generadas para un centro.</summary>

public class RutaGeneradaDto
{

    public required string RutaId { get; set; }

    public required string NombreCreador { get; set; }

    public DateTime FechaCreacion { get; set; }

    public List<ParametroCriterio> Parametros { get; set; } = new();

}
