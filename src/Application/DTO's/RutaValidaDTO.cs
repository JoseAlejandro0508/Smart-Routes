using System.Collections.Generic;
using Smart_Routes.Domain.Entities;

namespace Smart_Routes.Application.DTOs;

    /// <summary>F3: Ruta validada por un revisor.</summary>

    public class RutaValidadaDto
    {

        public required string RutaId { get; set; }

        public required string RevisorId { get; set; }

        public DateTime FechaValidacion { get; set; }

        public required string Observaciones { get; set; }
    }