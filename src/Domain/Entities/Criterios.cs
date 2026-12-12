namespace Domain.Entities;

/// <summary>
/// Regla de balanceo (RF-08). Sin autor, el criterio es preestablecido.
/// </summary>
public class CriterioEquilibrio : BaseEntity
{
    public string Nombre { get; set; } = string.Empty;
    public string? Descripcion { get; set; }

    public int? CoordinadorAutorId { get; set; }
    public CoordinadorLogistico? CoordinadorAutor { get; set; }

    public ICollection<Parametro> Parametros { get; set; } = new List<Parametro>();
}

/// <summary>
/// Condición atómica de un criterio (RF-08, RI-05). La unidad se deriva de
/// la métrica, por lo que no se almacena (evita metrica -&gt; unidad).
/// </summary>
public class Parametro : BaseEntity
{
    public string Nombre { get; set; } = string.Empty;
    public Metrica Metrica { get; set; }
    public OperadorComparacion Operador { get; set; }
    public TipoEntrega? TipoEntregaObjetivo { get; set; }

    public int CriterioId { get; set; }
    public CriterioEquilibrio Criterio { get; set; } = null!;
}
