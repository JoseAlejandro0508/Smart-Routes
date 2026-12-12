using System.ComponentModel.DataAnnotations.Schema;

namespace Domain.Entities;

/// <summary>
/// Revisión de una ruta por un supervisor (RF-10). Una ruta conserva el
/// historial completo; el estado se deriva de la última revisión.
/// </summary>
public class Revision : BaseEntity
{
    public DateTime FechaHoraRevision { get; set; }
    public DecisionRevision Decision { get; set; }
    public string Observaciones { get; set; } = string.Empty;

    public int SupervisorId { get; set; }
    public SupervisorOperaciones Supervisor { get; set; } = null!;

    public int RutaId { get; set; }
    public Ruta Ruta { get; set; } = null!;

    public ICollection<RevisionParametro> ParametrosIndicados { get; set; } = new List<RevisionParametro>();

    /// <summary>Una revisión rechazada solicita re-confección si indicó parámetros.</summary>
    [NotMapped]
    public bool SolicitaReconfeccion => ParametrosIndicados.Count > 0;
}

/// <summary>Constancia del intento de entrega de un pedido dentro de una ruta.</summary>
public class RegistroEntrega : BaseEntity
{
    public DateTime FechaHoraEntrega { get; set; }
    public ResultadoEntrega Resultado { get; set; }
    public string Observaciones { get; set; } = string.Empty;

    public int RutaId { get; set; }
    public Ruta Ruta { get; set; } = null!;

    public int PedidoId { get; set; }
    public Pedido Pedido { get; set; } = null!;
}

/// <summary>Solicitud y resolución manual de reprogramación (RF-14, RF-15).</summary>
public class Reprogramacion : BaseEntity
{
    public DateTime FechaSolicitud { get; set; }
    public string Motivo { get; set; } = string.Empty;
    public EstadoSolicitud EstadoSolicitud { get; set; } = EstadoSolicitud.Pendiente;
    public ResultadoManual? ResultadoManual { get; set; }
    public DateTime? FechaResolucion { get; set; }

    public int RutaId { get; set; }
    public Ruta Ruta { get; set; } = null!;

    public int PedidoId { get; set; }
    public Pedido Pedido { get; set; } = null!;

    public int CoordinadorResolutorId { get; set; }
    public CoordinadorLogistico CoordinadorResolutor { get; set; } = null!;
}
