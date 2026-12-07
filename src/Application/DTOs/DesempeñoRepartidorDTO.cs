using System.Collections.Generic;
using Domain.Entities;
using Domain.Enums;


namespace Application.DTOs;

/// <summary>F4: Desempeño de repartidores en una ruta.</summary>

public class DesempenoRepartidorDto
    {

    
    public required string RepartidorId { get; set; }
    
    public required string RutaId { get; set; }
    
    public PriorityLevel Prioridad { get; set; }
    
    public int TotalPedidos { get; set; }
    
    public int EntregadosATiempo { get; set; }
    
    public double TasaEntregaATiempo => TotalPedidos == 0 ? 0 : (double)EntregadosATiempo / TotalPedidos;
    
    }