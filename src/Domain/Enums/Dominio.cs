namespace Domain.Enums;

/// <summary>Estado del pedido (RF-05, RI-04).</summary>
public enum EstadoPedido
{
    Pendiente,
    EnRuta,
    Entregado,
    Devuelto
}

/// <summary>Decisión de una revisión de ruta (RF-10).</summary>
public enum DecisionRevision
{
    Aprobada,
    Rechazada
}

/// <summary>Resultado del intento de entrega (RF-13).</summary>
public enum ResultadoEntrega
{
    Exitoso,
    Fallido
}

/// <summary>Catálogo cerrado de métricas verificables (RI-05).</summary>
public enum Metrica
{
    CantidadPedidos,
    ProporcionTipo,
    CantidadZonas,
    PesoTotal,
    CantidadParadas
}

/// <summary>Operadores de comparación de los parámetros.</summary>
public enum OperadorComparacion
{
    MenorIgual,
    MayorIgual,
    Igual
}

/// <summary>Estado de una solicitud de reprogramación.</summary>
public enum EstadoSolicitud
{
    Pendiente,
    EnProceso,
    Resuelta
}

/// <summary>Resultado de la resolución manual (RF-15).</summary>
public enum ResultadoManual
{
    Reasignado,
    Reprogramado,
    DevueltoAlmacen
}
