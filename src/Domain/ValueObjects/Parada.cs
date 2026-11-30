using Smart_Routes.Domain.Enums;

namespace Parada;
    
    /// <summary>
    /// Parada dentro de una ruta. Contiene el pedido asociado y su estado
    /// de ejecución. Se modela embebida dentro de la ruta.
    /// </summary>
    public class Parada
    {
        public required string Id { get; set; }
        public required string PedidoId { get; set; }                // Referencia al pedido
        public int Orden { get; set; }                      // Orden dentro de la ruta
        public EstadoParada Estado { get; set; }
        public DateTime? FechaHoraEstimada { get; set; }
        public DateTime? FechaHoraReal { get; set; }
        public required string? Observaciones { get; set; }
    }
