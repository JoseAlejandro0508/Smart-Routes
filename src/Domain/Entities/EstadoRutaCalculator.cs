namespace Domain.Entities;

/// <summary>
/// Estado de la ruta derivado de la última revisión (RF-12). No se persiste:
/// se calcula para evitar inconsistencias entre estado e historial.
/// </summary>
public static class EstadoRutaCalculator
{
    public static EstadoRuta Calcular(IEnumerable<Revision> revisiones)
    {
        var lista = revisiones.ToList();
        if (lista.Count == 0) return EstadoRuta.PendienteAprobacion;

        var ultima = lista.OrderBy(r => r.FechaHoraRevision).Last();

        return ultima.Decision switch
        {
            DecisionRevision.Aprobada => EstadoRuta.Aprobada,
            _ when ultima.SolicitaReconfeccion => EstadoRuta.EnModificacion,
            _ => EstadoRuta.Rechazada
        };
    }
}
