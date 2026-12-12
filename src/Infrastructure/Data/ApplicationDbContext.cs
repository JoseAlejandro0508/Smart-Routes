using System.Reflection;
using Application.Common.Interfaces;
using Domain.Entities;
using Infrastructure.Identity;
using Microsoft.AspNetCore.Identity.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore;

namespace Infrastructure.Data;

public class ApplicationDbContext : IdentityDbContext<ApplicationUser>, IApplicationDbContext
{
    public ApplicationDbContext(DbContextOptions<ApplicationDbContext> options) : base(options) { }

    // Dominio (esquema del informe de diseño)
    public DbSet<CentroDistribucion> CentrosDistribucion => Set<CentroDistribucion>();
    public DbSet<CoordinadorLogistico> Coordinadores => Set<CoordinadorLogistico>();
    public DbSet<Repartidor> Repartidores => Set<Repartidor>();
    public DbSet<SupervisorOperaciones> Supervisores => Set<SupervisorOperaciones>();
    public DbSet<Zona> Zonas => Set<Zona>();
    public DbSet<Parada> Paradas => Set<Parada>();
    public DbSet<Pedido> Pedidos => Set<Pedido>();
    public DbSet<CriterioEquilibrio> CriteriosEquilibrio => Set<CriterioEquilibrio>();
    public DbSet<Parametro> Parametros => Set<Parametro>();
    public DbSet<Ruta> Rutas => Set<Ruta>();
    public DbSet<Revision> Revisiones => Set<Revision>();
    public DbSet<RegistroEntrega> RegistrosEntrega => Set<RegistroEntrega>();
    public DbSet<Reprogramacion> Reprogramaciones => Set<Reprogramacion>();

    public DbSet<RutaPedido> RutaPedidos => Set<RutaPedido>();
    public DbSet<RutaParada> RutaParadas => Set<RutaParada>();
    public DbSet<RutaParametro> RutaParametros => Set<RutaParametro>();
    public DbSet<RevisionParametro> RevisionParametros => Set<RevisionParametro>();
    public DbSet<CoordinadorCentro> CoordinadorCentros => Set<CoordinadorCentro>();
    public DbSet<RepartidorCentro> RepartidorCentros => Set<RepartidorCentro>();
    public DbSet<CentroZona> CentroZonas => Set<CentroZona>();

    // Legado de la plantilla (sin uso en el modelo de reparto).
    public DbSet<TodoList> TodoLists => Set<TodoList>();
    public DbSet<TodoItem> TodoItems => Set<TodoItem>();

    protected override void OnModelCreating(ModelBuilder builder)
    {
        base.OnModelCreating(builder);
        builder.ApplyConfigurationsFromAssembly(Assembly.GetExecutingAssembly());

        // Integridad referencial: borrado restringido salvo en las tablas de unión.
        string[] union = ["RutaPedido", "RutaParada", "RutaParametro", "RevisionParametro",
                          "CoordinadorCentro", "RepartidorCentro", "CentroZona"];
        foreach (var fk in builder.Model.GetEntityTypes().SelectMany(e => e.GetForeignKeys()))
        {
            fk.DeleteBehavior = union.Contains(fk.DeclaringEntityType.ClrType.Name)
                ? DeleteBehavior.Cascade
                : DeleteBehavior.Restrict;
        }
    }
}
