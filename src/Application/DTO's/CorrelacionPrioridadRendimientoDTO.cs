using System;
using System.Collections.Generic;
using Smart_Routes.Domain.Entities;

namespace Smart_Routes.Application.DTOs;
    
    /// <summary>F6: Correlación prioridad / rendimiento y top 10 incumplimiento.</summary>
     
    public class CorrelacionPrioridadRendimientoDto
    {
        
        public required string CentroId { get; set; }
        
        public double CoeficienteCorrelacion { get; set; }
        
        public List<PedidoIncumplimientoDto> Top10Incumplimiento { get; set; } = new();
        
        public List<ComparacionReprogramacionDto> ComparacionReprogramaciones { get; set; } = new();
    }

    public class PedidoIncumplimientoDto
    {
        
        public required string PedidoId { get; set; }
        
        public double TasaIncumplimiento { get; set; }
        
        public required string CoordinadorCreadorId { get; set; }
        
        public required string CentroDistribucionId { get; set; }
    }

    public class ComparacionReprogramacionDto
    {
        
        public required string RepartidorId { get; set; }
        
        public double TasaEntregaATiempoRepartidor { get; set; }
        
        public double PromedioFlota { get; set; }
    }