using System;
using System.Collections.Generic;
using Smart_Routes.Domain.Entities;
using Smart_Routes.Domain.Graph;

namespace Smart_Routes.Application.DTOs;

/// <summary>
/// DTO para persistir el grafo sin los índices en memoria.
/// Evita serializar campos privados de GrafoZonas.
/// </summary>
public class GrafoZonasDto
{

    public required string Id { get; set; } = string.Empty;

    public required string Nombre { get; set; } = string.Empty;

    public List<NodoZona> Nodos { get; set; } = new();

    public List<ConexionZona> Conexiones { get; set; } = new();

    /// <summary>Convierte el DTO a la entidad de dominio.</summary>
    public GrafoZonas ToDomain() => new()
    {

        Id = Id,

        Nombre = Nombre,

        Nodos = Nodos,

        Conexiones = Conexiones
        
    };

    /// <summary>Convierte la entidad de dominio a DTO.</summary>
    public static GrafoZonasDto FromDomain(GrafoZonas g) => new()
    {

        Id = g.Id,

        Nombre = g.Nombre,

        Nodos = g.Nodos,

        Conexiones = g.Conexiones

    };
}