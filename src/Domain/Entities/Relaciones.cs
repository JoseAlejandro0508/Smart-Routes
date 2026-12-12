namespace Domain.Entities;

/// <summary>CONTIENE_PEDIDO (N:M). Un pedido puede figurar en varias rutas.</summary>
public class RutaPedido
{
    public int RutaId { get; set; }
    public Ruta Ruta { get; set; } = null!;

    public int PedidoId { get; set; }
    public Pedido Pedido { get; set; } = null!;
}

/// <summary>RECORRE_PARADA (N:M) con el orden de visita.</summary>
public class RutaParada
{
    public int RutaId { get; set; }
    public Ruta Ruta { get; set; } = null!;

    public int ParadaId { get; set; }
    public Parada Parada { get; set; } = null!;

    public int OrdenVisita { get; set; }
}

/// <summary>APLICA_PARAMETRO: configuración congelada al generar la ruta.</summary>
public class RutaParametro
{
    public int RutaId { get; set; }
    public Ruta Ruta { get; set; } = null!;

    public int ParametroId { get; set; }
    public Parametro Parametro { get; set; } = null!;

    public decimal ValorAplicado { get; set; }
}

/// <summary>INDICA_PARAMETRO: valores indicados al rechazar una ruta.</summary>
public class RevisionParametro
{
    public int RevisionId { get; set; }
    public Revision Revision { get; set; } = null!;

    public int ParametroId { get; set; }
    public Parametro Parametro { get; set; } = null!;

    public decimal ValorIndicado { get; set; }
}

/// <summary>AUTORIZADO_EN.</summary>
public class CoordinadorCentro
{
    public int CoordinadorId { get; set; }
    public CoordinadorLogistico Coordinador { get; set; } = null!;

    public int CentroId { get; set; }
    public CentroDistribucion Centro { get; set; } = null!;
}

/// <summary>ASIGNADO_A (centros en los que el repartidor puede recibir rutas).</summary>
public class RepartidorCentro
{
    public int RepartidorId { get; set; }
    public Repartidor Repartidor { get; set; } = null!;

    public int CentroId { get; set; }
    public CentroDistribucion Centro { get; set; } = null!;
}

/// <summary>CUBRE.</summary>
public class CentroZona
{
    public int CentroId { get; set; }
    public CentroDistribucion Centro { get; set; } = null!;

    public int ZonaId { get; set; }
    public Zona Zona { get; set; } = null!;
}
