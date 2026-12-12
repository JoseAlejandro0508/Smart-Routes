using Domain.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Infrastructure.Data.Configurations;

public class CentroDistribucionConfiguration : IEntityTypeConfiguration<CentroDistribucion>
{
    public void Configure(EntityTypeBuilder<CentroDistribucion> builder)
    {
        builder.Property(x => x.Nombre).HasMaxLength(200).IsRequired();
        builder.Property(x => x.ProgramaLogistico).HasMaxLength(200).IsRequired();
    }
}

public class CoordinadorLogisticoConfiguration : IEntityTypeConfiguration<CoordinadorLogistico>
{
    public void Configure(EntityTypeBuilder<CoordinadorLogistico> builder)
    {
        builder.Property(x => x.Nombre).HasMaxLength(200).IsRequired();
        builder.Property(x => x.Especialidad).HasMaxLength(200).IsRequired();
    }
}

public class RepartidorConfiguration : IEntityTypeConfiguration<Repartidor>
{
    public void Configure(EntityTypeBuilder<Repartidor> builder)
    {
        builder.Property(x => x.Nombre).HasMaxLength(200).IsRequired();
        builder.Property(x => x.Flota).HasMaxLength(100).IsRequired();
        builder.ToTable(t => t.HasCheckConstraint("CK_Repartidor_Edad", "[Edad] >= 18"));
    }
}

public class SupervisorOperacionesConfiguration : IEntityTypeConfiguration<SupervisorOperaciones>
{
    public void Configure(EntityTypeBuilder<SupervisorOperaciones> builder)
    {
        builder.Property(x => x.Nombre).HasMaxLength(200).IsRequired();
        builder.Property(x => x.AreaControl).HasMaxLength(200).IsRequired();
    }
}

public class ZonaConfiguration : IEntityTypeConfiguration<Zona>
{
    public void Configure(EntityTypeBuilder<Zona> builder) =>
        builder.Property(x => x.Nombre).HasMaxLength(200).IsRequired();
}

public class ParadaConfiguration : IEntityTypeConfiguration<Parada>
{
    public void Configure(EntityTypeBuilder<Parada> builder) =>
        builder.Property(x => x.Direccion).HasMaxLength(500).IsRequired();
}

public class PedidoConfiguration : IEntityTypeConfiguration<Pedido>
{
    public void Configure(EntityTypeBuilder<Pedido> builder)
    {
        builder.Property(x => x.Descripcion).HasMaxLength(500).IsRequired();
        builder.Property(x => x.PesoKg).HasPrecision(18, 2);
        builder.ToTable(t =>
        {
            t.HasCheckConstraint("CK_Pedido_Peso", "[PesoKg] > 0");
            t.HasCheckConstraint("CK_Pedido_FechaLimite", "[FechaHoraLimite] >= CAST([FechaIngreso] AS datetime2)");
        });

        // RF-17: anti-duplicados por centro, parada, tipo, descripción y día de ingreso.
        builder.HasIndex(x => new { x.CentroPedidoId, x.ParadaId, x.TipoEntrega, x.Descripcion, x.FechaIngreso })
            .IsUnique()
            .HasDatabaseName("UQ_Pedido_Antiduplicado");
    }
}

public class CriterioEquilibrioConfiguration : IEntityTypeConfiguration<CriterioEquilibrio>
{
    public void Configure(EntityTypeBuilder<CriterioEquilibrio> builder)
    {
        builder.Property(x => x.Nombre).HasMaxLength(200).IsRequired();
        builder.Property(x => x.Descripcion).HasMaxLength(500);
    }
}

public class ParametroConfiguration : IEntityTypeConfiguration<Parametro>
{
    public void Configure(EntityTypeBuilder<Parametro> builder)
    {
        builder.Property(x => x.Nombre).HasMaxLength(200).IsRequired();

        // tipo_entrega_objetivo != nulo iff metrica = PROPORCION_TIPO (= 1).
        builder.ToTable(t => t.HasCheckConstraint(
            "CK_Parametro_TipoObjetivo",
            "([Metrica] <> 1 AND [TipoEntregaObjetivo] IS NULL) OR ([Metrica] = 1 AND [TipoEntregaObjetivo] IS NOT NULL)"));
    }
}

public class RutaConfiguration : IEntityTypeConfiguration<Ruta>
{
    public void Configure(EntityTypeBuilder<Ruta> builder)
    {
        builder.Property(x => x.CapacidadVehiculoKg).HasPrecision(18, 2);
        builder.ToTable(t =>
        {
            t.HasCheckConstraint("CK_Ruta_Capacidad", "[CapacidadVehiculoKg] > 0");
            t.HasCheckConstraint("CK_Ruta_FechaProgramada", "[FechaProgramada] >= [FechaCreacion]");
        });

        // RECONFECCIONA: Ruta -> Revisión de origen (distinta de Revision.Ruta).
        builder.HasOne(x => x.RevisionOrigen)
            .WithMany()
            .HasForeignKey(x => x.RevisionOrigenId)
            .OnDelete(DeleteBehavior.Restrict);

        // RECONFECCIONA: una revisión origina como máximo una ruta nueva.
        builder.HasIndex(x => x.RevisionOrigenId)
            .IsUnique()
            .HasFilter("[RevisionOrigenId] IS NOT NULL")
            .HasDatabaseName("UQ_Ruta_RevisionOrigen");
    }
}

public class RevisionConfiguration : IEntityTypeConfiguration<Revision>
{
    public void Configure(EntityTypeBuilder<Revision> builder)
    {
        builder.Property(x => x.Observaciones).HasMaxLength(1000).IsRequired();

        // EVALUA: Revisión -> Ruta (historial).
        builder.HasOne(x => x.Ruta)
            .WithMany(r => r.Revisiones)
            .HasForeignKey(x => x.RutaId)
            .OnDelete(DeleteBehavior.Restrict);

        // Rechazada (= 1) exige observaciones.
        builder.ToTable(t => t.HasCheckConstraint(
            "CK_Revision_Observaciones", "[Decision] <> 1 OR LEN([Observaciones]) > 0"));

        // shortcut: INDICA_PARAMETRO solo en revisiones rechazadas se valida en servicios.
    }
}

public class RegistroEntregaConfiguration : IEntityTypeConfiguration<RegistroEntrega>
{
    public void Configure(EntityTypeBuilder<RegistroEntrega> builder)
    {
        builder.Property(x => x.Observaciones).HasMaxLength(1000).IsRequired();
        builder.HasIndex(x => new { x.RutaId, x.PedidoId })
            .IsUnique()
            .HasDatabaseName("UQ_RegistroEntrega_PedidoEnRuta");
    }
}

public class ReprogramacionConfiguration : IEntityTypeConfiguration<Reprogramacion>
{
    public void Configure(EntityTypeBuilder<Reprogramacion> builder)
    {
        builder.Property(x => x.Motivo).HasMaxLength(1000).IsRequired();
        builder.ToTable(t => t.HasCheckConstraint(
            "CK_Reprogramacion_Resolucion",
            "([EstadoSolicitud] <> 2 AND [ResultadoManual] IS NULL AND [FechaResolucion] IS NULL) OR " +
            "([EstadoSolicitud] = 2 AND [ResultadoManual] IS NOT NULL AND [FechaResolucion] IS NOT NULL)"));

        builder.HasIndex(x => new { x.RutaId, x.PedidoId })
            .IsUnique()
            .HasDatabaseName("UQ_Reprogramacion_PedidoEnRuta");
    }
}

public class RutaPedidoConfiguration : IEntityTypeConfiguration<RutaPedido>
{
    public void Configure(EntityTypeBuilder<RutaPedido> builder) =>
        builder.HasKey(x => new { x.RutaId, x.PedidoId });
}

public class RutaParadaConfiguration : IEntityTypeConfiguration<RutaParada>
{
    public void Configure(EntityTypeBuilder<RutaParada> builder)
    {
        builder.HasKey(x => new { x.RutaId, x.ParadaId });
        builder.HasAlternateKey(x => new { x.RutaId, x.OrdenVisita });
        builder.ToTable(t => t.HasCheckConstraint("CK_RutaParada_Orden", "[OrdenVisita] >= 1"));

        // shortcut: coherencia ruta-parada se valida en servicios.
    }
}

public class RutaParametroConfiguration : IEntityTypeConfiguration<RutaParametro>
{
    public void Configure(EntityTypeBuilder<RutaParametro> builder)
    {
        builder.HasKey(x => new { x.RutaId, x.ParametroId });
        builder.Property(x => x.ValorAplicado).HasPrecision(18, 4);
    }
}

public class RevisionParametroConfiguration : IEntityTypeConfiguration<RevisionParametro>
{
    public void Configure(EntityTypeBuilder<RevisionParametro> builder)
    {
        builder.HasKey(x => new { x.RevisionId, x.ParametroId });
        builder.Property(x => x.ValorIndicado).HasPrecision(18, 4);
    }
}

public class CoordinadorCentroConfiguration : IEntityTypeConfiguration<CoordinadorCentro>
{
    public void Configure(EntityTypeBuilder<CoordinadorCentro> builder) =>
        builder.HasKey(x => new { x.CoordinadorId, x.CentroId });
}

public class RepartidorCentroConfiguration : IEntityTypeConfiguration<RepartidorCentro>
{
    public void Configure(EntityTypeBuilder<RepartidorCentro> builder) =>
        builder.HasKey(x => new { x.RepartidorId, x.CentroId });
}

public class CentroZonaConfiguration : IEntityTypeConfiguration<CentroZona>
{
    public void Configure(EntityTypeBuilder<CentroZona> builder) =>
        builder.HasKey(x => new { x.CentroId, x.ZonaId });
}
