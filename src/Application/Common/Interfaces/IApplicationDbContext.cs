using Domain.Entities;
using Microsoft.EntityFrameworkCore;

namespace Application.Common.Interfaces;

public interface IApplicationDbContext
{
    DbSet<CentroDistribucion> CentrosDistribucion { get; }
    DbSet<CoordinadorLogistico> Coordinadores { get; }
    DbSet<Repartidor> Repartidores { get; }
    DbSet<SupervisorOperaciones> Supervisores { get; }
    DbSet<Zona> Zonas { get; }
    DbSet<Parada> Paradas { get; }
    DbSet<Pedido> Pedidos { get; }
    DbSet<CriterioEquilibrio> CriteriosEquilibrio { get; }
    DbSet<Parametro> Parametros { get; }
    DbSet<Ruta> Rutas { get; }
    DbSet<Revision> Revisiones { get; }
    DbSet<RegistroEntrega> RegistrosEntrega { get; }
    DbSet<Reprogramacion> Reprogramaciones { get; }
    DbSet<RutaPedido> RutaPedidos { get; }
    DbSet<RutaParada> RutaParadas { get; }
    DbSet<RutaParametro> RutaParametros { get; }
    DbSet<RevisionParametro> RevisionParametros { get; }
    DbSet<CoordinadorCentro> CoordinadorCentros { get; }
    DbSet<RepartidorCentro> RepartidorCentros { get; }
    DbSet<CentroZona> CentroZonas { get; }

    DbSet<TodoList> TodoLists { get; }
    DbSet<TodoItem> TodoItems { get; }

    Task<int> SaveChangesAsync(CancellationToken cancellationToken);
}
