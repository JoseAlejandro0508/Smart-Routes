using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Smart_Routes.Infrastructure.Data.Migrations
{
    /// <summary>
    /// Multi-table integrity rules of the report (sections 3.1-3.3) that cannot be expressed with
    /// keys or CHECK constraints, because they span several tables: single current order in
    /// pending/approved routes (#9), route-stop coherence (#11), reconfigured route linked to its
    /// review (#15), one approved route per delivery person and day (#16), and the temporal order
    /// between reviews, deliveries and reschedulings (#14, #17, #18).
    /// </summary>
    /// <remarks>
    /// Each trigger raises an error with a number from 50000 up; the API translates those errors
    /// into a 409 Conflict with the message of the trigger. The rules are also checked by the
    /// command handlers with row locks, so concurrent requests get a clear conflict instead of a
    /// database error; the triggers protect the data from any other path, including direct SQL.
    /// </remarks>
    public partial class MultiTableIntegrityTriggers : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            // #9: an order cannot be in two pending or approved routes without a delivery record
            // (single current order, 3.2). A route is pending or approved when it has no reviews or
            // its latest review is not a rejection; a resolved rescheduling frees the order too.
            migrationBuilder.Sql("""
                CREATE OR ALTER TRIGGER [TR_RouteOrders_ActiveOrderUnique]
                ON [RouteOrders]
                AFTER INSERT, UPDATE
                AS
                BEGIN
                    SET NOCOUNT ON;

                    IF EXISTS (
                        SELECT 1
                        FROM inserted i
                        JOIN RouteOrders other
                          ON other.OrderId = i.OrderId
                         AND other.RouteId <> i.RouteId
                        OUTER APPLY (
                            SELECT TOP (1) rv.Decision
                            FROM Reviews rv
                            WHERE rv.RouteId = other.RouteId
                            ORDER BY rv.Created DESC, rv.Id DESC
                        ) latest
                        WHERE NOT EXISTS (
                                SELECT 1 FROM DeliveryRecords d
                                WHERE d.RouteId = other.RouteId AND d.OrderId = other.OrderId)
                          AND NOT EXISTS (
                                SELECT 1 FROM Reschedulings rs
                                WHERE rs.RouteId = other.RouteId AND rs.OrderId = other.OrderId AND rs.Status = 2)
                          AND (latest.Decision IS NULL OR latest.Decision <> 1)
                    )
                    BEGIN
                        THROW 50100, 'El pedido ya está vigente en otra ruta pendiente o aprobada sin registro de entrega (regla 3.2).', 1;
                    END
                END;
                """);

            // #11: a route stop must be in a zone covered by the route's center, and (when the route
            // already has orders) it must be the stop of one of them (route-stop coherence, 3.2).
            migrationBuilder.Sql("""
                CREATE OR ALTER TRIGGER [TR_RouteStops_RouteCoherence]
                ON [RouteStops]
                AFTER INSERT, UPDATE
                AS
                BEGIN
                    SET NOCOUNT ON;

                    IF EXISTS (
                        SELECT 1
                        FROM inserted i
                        JOIN Routes r ON r.Id = i.RouteId
                        JOIN Stops s ON s.Id = i.StopId
                        WHERE NOT EXISTS (
                            SELECT 1 FROM CenterZones cz
                            WHERE cz.DistributionCenterId = r.DistributionCenterId AND cz.ZoneId = s.ZoneId)
                    )
                    BEGIN
                        THROW 50101, 'La parada de la ruta no pertenece a una zona cubierta por el centro de la ruta (regla 3.2).', 1;
                    END

                    IF EXISTS (
                        SELECT 1
                        FROM inserted i
                        WHERE EXISTS (SELECT 1 FROM RouteOrders ro WHERE ro.RouteId = i.RouteId)
                          AND NOT EXISTS (
                              SELECT 1
                              FROM RouteOrders ro
                              JOIN Orders o ON o.Id = ro.OrderId
                              WHERE ro.RouteId = i.RouteId AND o.StopId = i.StopId)
                    )
                    BEGIN
                        THROW 50102, 'La parada de la ruta no corresponde a ningún pedido de la ruta (regla 3.2).', 1;
                    END
                END;
                """);

            // #15: a reconfigured route must be of the same center as the reviewed one and apply the
            // criterion indicated in its originating review (3.1).
            migrationBuilder.Sql("""
                CREATE OR ALTER TRIGGER [TR_Routes_ReconfiguredFromReview]
                ON [Routes]
                AFTER INSERT, UPDATE
                AS
                BEGIN
                    SET NOCOUNT ON;

                    IF EXISTS (
                        SELECT 1
                        FROM inserted i
                        JOIN Reviews rv ON rv.Id = i.OriginReviewId
                        JOIN Routes reviewed ON reviewed.Id = rv.RouteId
                        WHERE i.OriginReviewId IS NOT NULL
                          AND (i.DistributionCenterId <> reviewed.DistributionCenterId
                               OR rv.BalanceCriterioId IS NULL
                               OR i.BalanceCriterionId <> rv.BalanceCriterioId)
                    )
                    BEGIN
                        THROW 50103, 'La ruta reconfeccionada debe ser del mismo centro que la ruta revisada y usar el criterio indicado en la revisión (regla 3.1).', 1;
                    END
                END;
                """);

            // #16: an approval assigns the delivery person for the day, so the route must have a
            // delivery person assigned to its center and cannot give them a second approved route
            // on the same scheduled date (3.1, 3.2).
            migrationBuilder.Sql("""
                CREATE OR ALTER TRIGGER [TR_Reviews_DeliveryPersonDay]
                ON [Reviews]
                AFTER INSERT, UPDATE
                AS
                BEGIN
                    SET NOCOUNT ON;

                    IF NOT EXISTS (SELECT 1 FROM inserted WHERE Decision = 0)
                        RETURN;

                    IF EXISTS (
                        SELECT 1
                        FROM inserted i
                        JOIN Routes r ON r.Id = i.RouteId
                        WHERE i.Decision = 0 AND r.DeliveryPersonId IS NULL
                    )
                    BEGIN
                        THROW 50104, 'La ruta aprobada debe tener un repartidor asignado (regla 3.2).', 1;
                    END

                    IF EXISTS (
                        SELECT 1
                        FROM inserted i
                        JOIN Routes r ON r.Id = i.RouteId
                        WHERE i.Decision = 0
                          AND NOT EXISTS (
                              SELECT 1 FROM DeliveryPersonCenters dpc
                              WHERE dpc.DeliveryPersonId = r.DeliveryPersonId
                                AND dpc.DistributionCenterId = r.DistributionCenterId)
                    )
                    BEGIN
                        THROW 50105, 'El repartidor de la ruta no está asignado al centro de distribución (regla 3.2).', 1;
                    END

                    IF EXISTS (
                        SELECT 1
                        FROM inserted i
                        JOIN Routes r ON r.Id = i.RouteId
                        JOIN Routes other
                          ON other.DeliveryPersonId = r.DeliveryPersonId
                         AND other.Id <> r.Id
                         AND CAST(other.ScheduledDate AS date) = CAST(r.ScheduledDate AS date)
                        OUTER APPLY (
                            SELECT TOP (1) rv.Decision
                            FROM Reviews rv
                            WHERE rv.RouteId = other.Id
                            ORDER BY rv.Created DESC, rv.Id DESC
                        ) latest
                        WHERE i.Decision = 0 AND latest.Decision = 0
                    )
                    BEGIN
                        THROW 50106, 'El repartidor ya tiene otra ruta aprobada para la misma fecha programada (regla 3.2).', 1;
                    END
                END;
                """);

            // #14: a review must be later than the creation of its route and than the previous
            // reviews of the same route (3.3).
            migrationBuilder.Sql("""
                CREATE OR ALTER TRIGGER [TR_Reviews_TemporalCoherence]
                ON [Reviews]
                AFTER INSERT, UPDATE
                AS
                BEGIN
                    SET NOCOUNT ON;

                    IF EXISTS (
                        SELECT 1
                        FROM inserted i
                        JOIN Routes r ON r.Id = i.RouteId
                        WHERE i.Created < r.Created
                    )
                    BEGIN
                        THROW 50107, 'La revisión no puede ser anterior a la creación de la ruta (regla 3.3).', 1;
                    END

                    IF EXISTS (
                        SELECT 1
                        FROM inserted i
                        JOIN Reviews previous ON previous.RouteId = i.RouteId AND previous.Id <> i.Id
                        WHERE previous.Created >= i.Created
                    )
                    BEGIN
                        THROW 50108, 'La revisión debe ser posterior a las revisiones anteriores de la misma ruta (regla 3.3).', 1;
                    END
                END;
                """);

            // #17: a delivery attempt cannot be earlier than the approval of its route nor later
            // than the rescheduling request of its order (3.3).
            migrationBuilder.Sql("""
                CREATE OR ALTER TRIGGER [TR_DeliveryRecords_TemporalCoherence]
                ON [DeliveryRecords]
                AFTER INSERT, UPDATE
                AS
                BEGIN
                    SET NOCOUNT ON;

                    IF EXISTS (
                        SELECT 1
                        FROM inserted i
                        OUTER APPLY (
                            SELECT MAX(rv.Created) AS ApprovedAt
                            FROM Reviews rv
                            WHERE rv.RouteId = i.RouteId AND rv.Decision = 0
                        ) approval
                        WHERE approval.ApprovedAt IS NOT NULL AND i.DeliveredAt < approval.ApprovedAt
                    )
                    BEGIN
                        THROW 50109, 'La entrega no puede ser anterior a la aprobación de la ruta (regla 3.3).', 1;
                    END

                    IF EXISTS (
                        SELECT 1
                        FROM inserted i
                        JOIN Reschedulings rs ON rs.RouteId = i.RouteId AND rs.OrderId = i.OrderId
                        WHERE i.DeliveredAt > rs.RequestDate
                    )
                    BEGIN
                        THROW 50110, 'El intento de entrega no puede ser posterior a la solicitud de reprogramación del pedido (regla 3.3).', 1;
                    END
                END;
                """);

            // #18: a rescheduling cannot be requested before the route approval nor before the
            // delivery attempt of its order (3.3). The CHECK constraints already cover the
            // resolution fields and that the resolution date is after the request date.
            migrationBuilder.Sql("""
                CREATE OR ALTER TRIGGER [TR_Reschedulings_TemporalCoherence]
                ON [Reschedulings]
                AFTER INSERT, UPDATE
                AS
                BEGIN
                    SET NOCOUNT ON;

                    IF EXISTS (
                        SELECT 1
                        FROM inserted i
                        OUTER APPLY (
                            SELECT MAX(rv.Created) AS ApprovedAt
                            FROM Reviews rv
                            WHERE rv.RouteId = i.RouteId AND rv.Decision = 0
                        ) approval
                        WHERE approval.ApprovedAt IS NOT NULL AND i.RequestDate < approval.ApprovedAt
                    )
                    BEGIN
                        THROW 50111, 'La solicitud de reprogramación no puede ser anterior a la aprobación de la ruta (regla 3.3).', 1;
                    END

                    IF EXISTS (
                        SELECT 1
                        FROM inserted i
                        JOIN DeliveryRecords d ON d.RouteId = i.RouteId AND d.OrderId = i.OrderId
                        WHERE i.RequestDate < d.DeliveredAt
                    )
                    BEGIN
                        THROW 50112, 'La solicitud de reprogramación no puede ser anterior al intento de entrega del pedido (regla 3.3).', 1;
                    END
                END;
                """);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            foreach (var trigger in new[]
            {
                "TR_Reschedulings_TemporalCoherence",
                "TR_DeliveryRecords_TemporalCoherence",
                "TR_Reviews_TemporalCoherence",
                "TR_Reviews_DeliveryPersonDay",
                "TR_Routes_ReconfiguredFromReview",
                "TR_RouteStops_RouteCoherence",
                "TR_RouteOrders_ActiveOrderUnique"
            })
            {
                migrationBuilder.Sql($"DROP TRIGGER IF EXISTS [{trigger}];");
            }
        }
    }
}
