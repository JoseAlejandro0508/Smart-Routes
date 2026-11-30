namespace Smart_Routes.Domain.Graph;

    /// <summary>
    /// Nodo del grafo de zonas. Representa un punto de tránsito o zona.
    /// NO es una tabla relacional: se gestiona como estructura de grafo.
    /// </summary>
    public class NodoZona
{
    public required string Id { get; set; }
    public required string Nombre { get; set; }
    public required string? ZonaId { get; set; } // Vínculo opcional a zona
    public double Latitud { get; set; }
    public double Longitud { get; set; }
}
