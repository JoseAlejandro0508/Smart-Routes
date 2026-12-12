using Domain.Entities;
using Domain.Enums;
using Infrastructure.Data;
using Microsoft.EntityFrameworkCore;

namespace Infrastructure.IntegrationTests;

/// <summary>
/// Comprueba que el modelo EF se construye con todas las tablas del informe
/// y sus restricciones, sin necesidad de abrir una conexión a SQL Server.
/// </summary>
public class ModelConfigurationTests
{
    private static ApplicationDbContext CrearContexto()
    {
        var options = new DbContextOptionsBuilder<ApplicationDbContext>()
            .UseSqlServer("Server=(local);Database=SmartRoutes;Trusted_Connection=True;TrustServerCertificate=True")
            .Options;
        return new ApplicationDbContext(options);
    }

    [Test]
    public void ElModeloContieneTodasLasTablasDelDiseno()
    {
        using var contexto = CrearContexto();

        var nombres = contexto.Model.GetEntityTypes()
            .Select(e => e.ClrType.Name)
            .ToList();

        string[] esperadas =
        [
            nameof(CentroDistribucion), nameof(CoordinadorLogistico), nameof(Repartidor),
            nameof(SupervisorOperaciones), nameof(Zona), nameof(Parada), nameof(Pedido),
            nameof(CriterioEquilibrio), nameof(Parametro), nameof(Ruta), nameof(Revision),
            nameof(RegistroEntrega), nameof(Reprogramacion), nameof(RutaPedido),
            nameof(RutaParada), nameof(RutaParametro), nameof(RevisionParametro),
            nameof(CoordinadorCentro), nameof(RepartidorCentro), nameof(CentroZona)
        ];

        Assert.That(nombres, Is.SupersetOf(esperadas));
    }

    [Test]
    public void LasRestriccionesDeUnicidadEstanConfiguradas()
    {
        using var contexto = CrearContexto();

        var indices = contexto.Model.GetEntityTypes()
            .SelectMany(e => e.GetIndexes())
            .Select(i => i.GetDatabaseName())
            .ToList();

        Assert.That(indices, Does.Contain("UQ_Pedido_Antiduplicado"));
        Assert.That(indices, Does.Contain("UQ_RegistroEntrega_PedidoEnRuta"));
        Assert.That(indices, Does.Contain("UQ_Reprogramacion_PedidoEnRuta"));
        Assert.That(indices, Does.Contain("UQ_Ruta_RevisionOrigen"));
    }

    [Test]
    public void ElEstadoDeLaRutaSeDerivaDeLaUltimaRevision()
    {
        Assert.That(EstadoRutaCalculator.Calcular([]), Is.EqualTo(EstadoRuta.PendienteAprobacion));

        var aprobada = new Revision { Decision = DecisionRevision.Aprobada, FechaHoraRevision = new DateTime(2026, 1, 2) };
        Assert.That(EstadoRutaCalculator.Calcular([aprobada]), Is.EqualTo(EstadoRuta.Aprobada));

        var rechazada = new Revision { Decision = DecisionRevision.Rechazada, FechaHoraRevision = new DateTime(2026, 1, 3) };
        Assert.That(EstadoRutaCalculator.Calcular([aprobada, rechazada]), Is.EqualTo(EstadoRuta.Rechazada));

        rechazada.ParametrosIndicados.Add(new RevisionParametro { ParametroId = 1, ValorIndicado = 5 });
        Assert.That(EstadoRutaCalculator.Calcular([aprobada, rechazada]), Is.EqualTo(EstadoRuta.EnModificacion));
    }
}
