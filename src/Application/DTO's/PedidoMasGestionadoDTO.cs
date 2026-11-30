using System;
using System.Collections.Generic;
using Smart_Routes.Domain.Entities;
using Smart_Routes.Domain.Enums;

namespace Smart_Routes.Application.DTOs;

/// <summary>F2: Pedido más gestionado clasificado por prioridad y zona.</summary>

public class PedidoMasGestionadoDto
{
    
    public required string PedidoId { get; set; }
    
    public required string ZonaId { get; set; }
    
    public PriorityLevel Prioridad { get; set; }
    
    public int VecesGestionado { get; set; }

}