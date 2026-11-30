namespace Smart_Routes.Domain.Enums;

public enum EstadoRuta
{

   Generada = 1,

   EnValidacion = 2,

   Aprobada = 3,

   Rechazada = 4,

   EnEjecucion = 5,

   Finalizada = 6,

   Cancelada = 7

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