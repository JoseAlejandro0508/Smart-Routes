using System;
using System.Collections.Generic;
using Domain.Entities;
using Domain.Enums;

namespace Application.DTOs;

/// <summary>F2: Pedido más gestionado clasificado por prioridad y zona.</summary>

public class PedidoMasGestionadoDto
{
    
    public required string PedidoId { get; set; }
    
    public required string ZonaId { get; set; }
    
    public PriorityLevel Prioridad { get; set; }
    
    public int VecesGestionado { get; set; }

}