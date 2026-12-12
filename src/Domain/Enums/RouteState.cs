namespace Domain.Enums;

/// <summary>Estado derivado de la última revisión (RF-12). No se almacena.</summary>
public enum EstadoRuta
{
    PendienteAprobacion = 1,
    Aprobada = 2,
    Rechazada = 3,
    EnModificacion = 4
}

public enum EstadoReprogramacion
{

   Solicitada = 1,

   EnProceso = 2,

   Aprobada = 3,

   Rechazada = 4,

   Completada = 5

}
public enum EstadoParada
{
   Pendiente = 1,// aún no se ha llegado a la parada

   EnCamino = 2, // repartidor va hacia ella

   Entregada = 3, // entrega exitosa

   Fallida = 4,// no se pudo entregar (ausente, dirección mal, etc.)

   Reprogramada = 5// se solicitó reprogramación

}