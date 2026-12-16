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
    /// Each trigger raises an exception with an "SR" SQLSTATE (SR100 to SR112); the API translates
    /// those errors into a 409 Conflict with the message of the trigger. The rules are also checked
    /// by the command handlers with row locks, so concurrent requests get a clear conflict instead
    /// of a database error; the triggers protect the data from any other path, including direct SQL.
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
                CREATE OR REPLACE FUNCTION fn_tr_routeorders_activeorderunique() RETURNS trigger
                LANGUAGE plpgsql AS $$
                BEGIN
                    IF EXISTS (
                        SELECT 1
                        FROM "RouteOrders" other
                        LEFT JOIN LATERAL (
                            SELECT rv."Decision"
                            FROM "Reviews" rv
                            WHERE rv."RouteId" = other."RouteId"
                            ORDER BY rv."Created" DESC, rv."Id" DESC
                            LIMIT 1
                        ) latest ON TRUE
                        WHERE other."OrderId" = NEW."OrderId"
                          AND other."RouteId" <> NEW."RouteId"
                          AND NOT EXISTS (
                              SELECT 1 FROM "DeliveryRecords" d
                              WHERE d."RouteId" = other."RouteId" AND d."OrderId" = other."OrderId")
                          AND NOT EXISTS (
                              SELECT 1 FROM "Reschedulings" rs
                              WHERE rs."RouteId" = other."RouteId" AND rs."OrderId" = other."OrderId" AND rs."Status" = 2)
                          AND (latest."Decision" IS NULL OR latest."Decision" <> 1)
                    ) THEN
                        RAISE EXCEPTION 'El pedido ya está vigente en otra ruta pendiente o aprobada sin registro de entrega (regla 3.2).'
                            USING ERRCODE = 'SR100';
                    END IF;
                    RETURN NULL;
                END;
                $$;

                DROP TRIGGER IF EXISTS "TR_RouteOrders_ActiveOrderUnique" ON "RouteOrders";
                CREATE TRIGGER "TR_RouteOrders_ActiveOrderUnique"
                    AFTER INSERT OR UPDATE ON "RouteOrders"
                    FOR EACH ROW EXECUTE FUNCTION fn_tr_routeorders_activeorderunique();
                """);

            // #11: a route stop must be in a zone covered by the route's center, and (when the route
            // already has orders) it must be the stop of one of them (route-stop coherence, 3.2).
            migrationBuilder.Sql("""
                CREATE OR REPLACE FUNCTION fn_tr_routestops_routecoherence() RETURNS trigger
                LANGUAGE plpgsql AS $$
                BEGIN
                    IF EXISTS (
                        SELECT 1
                        FROM "Routes" r
                        JOIN "Stops" s ON s."Id" = NEW."StopId"
                        WHERE r."Id" = NEW."RouteId"
                          AND NOT EXISTS (
                              SELECT 1 FROM "CenterZones" cz
                              WHERE cz."DistributionCenterId" = r."DistributionCenterId" AND cz."ZoneId" = s."ZoneId")
                    ) THEN
                        RAISE EXCEPTION 'La parada de la ruta no pertenece a una zona cubierta por el centro de la ruta (regla 3.2).'
                            USING ERRCODE = 'SR101';
                    END IF;

                    IF EXISTS (SELECT 1 FROM "RouteOrders" ro WHERE ro."RouteId" = NEW."RouteId")
                       AND NOT EXISTS (
                           SELECT 1
                           FROM "RouteOrders" ro
                           JOIN "Orders" o ON o."Id" = ro."OrderId"
                           WHERE ro."RouteId" = NEW."RouteId" AND o."StopId" = NEW."StopId")
                    THEN
                        RAISE EXCEPTION 'La parada de la ruta no corresponde a ningún pedido de la ruta (regla 3.2).'
                            USING ERRCODE = 'SR102';
                    END IF;
                    RETURN NULL;
                END;
                $$;

                DROP TRIGGER IF EXISTS "TR_RouteStops_RouteCoherence" ON "RouteStops";
                CREATE TRIGGER "TR_RouteStops_RouteCoherence"
                    AFTER INSERT OR UPDATE ON "RouteStops"
                    FOR EACH ROW EXECUTE FUNCTION fn_tr_routestops_routecoherence();
                """);

            // #15: a reconfigured route must be of the same center as the reviewed one and apply the
            // criterion indicated in its originating review (3.1).
            migrationBuilder.Sql("""
                CREATE OR REPLACE FUNCTION fn_tr_routes_reconfiguredfromreview() RETURNS trigger
                LANGUAGE plpgsql AS $$
                BEGIN
                    IF NEW."OriginReviewId" IS NOT NULL AND EXISTS (
                        SELECT 1
                        FROM "Reviews" rv
                        JOIN "Routes" reviewed ON reviewed."Id" = rv."RouteId"
                        WHERE rv."Id" = NEW."OriginReviewId"
                          AND (NEW."DistributionCenterId" <> reviewed."DistributionCenterId"
                               OR rv."BalanceCriterioId" IS NULL
                               OR NEW."BalanceCriterionId" <> rv."BalanceCriterioId")
                    ) THEN
                        RAISE EXCEPTION 'La ruta reconfeccionada debe ser del mismo centro que la ruta revisada y usar el criterio indicado en la revisión (regla 3.1).'
                            USING ERRCODE = 'SR103';
                    END IF;
                    RETURN NULL;
                END;
                $$;

                DROP TRIGGER IF EXISTS "TR_Routes_ReconfiguredFromReview" ON "Routes";
                CREATE TRIGGER "TR_Routes_ReconfiguredFromReview"
                    AFTER INSERT OR UPDATE ON "Routes"
                    FOR EACH ROW EXECUTE FUNCTION fn_tr_routes_reconfiguredfromreview();
                """);

            // #16: an approval assigns the delivery person for the day, so the route must have a
            // delivery person assigned to its center and cannot give them a second approved route
            // on the same scheduled date (3.1, 3.2).
            migrationBuilder.Sql("""
                CREATE OR REPLACE FUNCTION fn_tr_reviews_deliverypersonday() RETURNS trigger
                LANGUAGE plpgsql AS $$
                BEGIN
                    IF NEW."Decision" <> 0 THEN
                        RETURN NULL;
                    END IF;

                    IF EXISTS (
                        SELECT 1 FROM "Routes" r
                        WHERE r."Id" = NEW."RouteId" AND r."DeliveryPersonId" IS NULL
                    ) THEN
                        RAISE EXCEPTION 'La ruta aprobada debe tener un repartidor asignado (regla 3.2).'
                            USING ERRCODE = 'SR104';
                    END IF;

                    IF EXISTS (
                        SELECT 1 FROM "Routes" r
                        WHERE r."Id" = NEW."RouteId"
                          AND NOT EXISTS (
                              SELECT 1 FROM "DeliveryPersonCenters" dpc
                              WHERE dpc."DeliveryPersonId" = r."DeliveryPersonId"
                                AND dpc."DistributionCenterId" = r."DistributionCenterId")
                    ) THEN
                        RAISE EXCEPTION 'El repartidor de la ruta no está asignado al centro de distribución (regla 3.2).'
                            USING ERRCODE = 'SR105';
                    END IF;

                    IF EXISTS (
                        SELECT 1
                        FROM "Routes" r
                        JOIN "Routes" other
                          ON other."DeliveryPersonId" = r."DeliveryPersonId"
                         AND other."Id" <> r."Id"
                         AND other."ScheduledDate"::date = r."ScheduledDate"::date
                        LEFT JOIN LATERAL (
                            SELECT rv."Decision"
                            FROM "Reviews" rv
                            WHERE rv."RouteId" = other."Id"
                            ORDER BY rv."Created" DESC, rv."Id" DESC
                            LIMIT 1
                        ) latest ON TRUE
                        WHERE r."Id" = NEW."RouteId" AND latest."Decision" = 0
                    ) THEN
                        RAISE EXCEPTION 'El repartidor ya tiene otra ruta aprobada para la misma fecha programada (regla 3.2).'
                            USING ERRCODE = 'SR106';
                    END IF;
                    RETURN NULL;
                END;
                $$;

                DROP TRIGGER IF EXISTS "TR_Reviews_DeliveryPersonDay" ON "Reviews";
                CREATE TRIGGER "TR_Reviews_DeliveryPersonDay"
                    AFTER INSERT OR UPDATE ON "Reviews"
                    FOR EACH ROW EXECUTE FUNCTION fn_tr_reviews_deliverypersonday();
                """);

            // #14: a review must be later than the creation of its route and than the previous
            // reviews of the same route (3.3).
            migrationBuilder.Sql("""
                CREATE OR REPLACE FUNCTION fn_tr_reviews_temporalcoherence() RETURNS trigger
                LANGUAGE plpgsql AS $$
                BEGIN
                    IF EXISTS (
                        SELECT 1 FROM "Routes" r
                        WHERE r."Id" = NEW."RouteId" AND NEW."Created" < r."Created"
                    ) THEN
                        RAISE EXCEPTION 'La revisión no puede ser anterior a la creación de la ruta (regla 3.3).'
                            USING ERRCODE = 'SR107';
                    END IF;

                    IF EXISTS (
                        SELECT 1 FROM "Reviews" previous
                        WHERE previous."RouteId" = NEW."RouteId"
                          AND previous."Id" <> NEW."Id"
                          AND previous."Created" >= NEW."Created"
                    ) THEN
                        RAISE EXCEPTION 'La revisión debe ser posterior a las revisiones anteriores de la misma ruta (regla 3.3).'
                            USING ERRCODE = 'SR108';
                    END IF;
                    RETURN NULL;
                END;
                $$;

                DROP TRIGGER IF EXISTS "TR_Reviews_TemporalCoherence" ON "Reviews";
                CREATE TRIGGER "TR_Reviews_TemporalCoherence"
                    AFTER INSERT OR UPDATE ON "Reviews"
                    FOR EACH ROW EXECUTE FUNCTION fn_tr_reviews_temporalcoherence();
                """);

            // #17: a delivery attempt cannot be earlier than the approval of its route nor later
            // than the rescheduling request of its order (3.3).
            migrationBuilder.Sql("""
                CREATE OR REPLACE FUNCTION fn_tr_deliveryrecords_temporalcoherence() RETURNS trigger
                LANGUAGE plpgsql AS $$
                BEGIN
                    IF EXISTS (
                        SELECT 1
                        FROM LATERAL (
                            SELECT MAX(rv."Created") AS "ApprovedAt"
                            FROM "Reviews" rv
                            WHERE rv."RouteId" = NEW."RouteId" AND rv."Decision" = 0
                        ) approval
                        WHERE approval."ApprovedAt" IS NOT NULL AND NEW."DeliveredAt" < approval."ApprovedAt"
                    ) THEN
                        RAISE EXCEPTION 'La entrega no puede ser anterior a la aprobación de la ruta (regla 3.3).'
                            USING ERRCODE = 'SR109';
                    END IF;

                    IF EXISTS (
                        SELECT 1 FROM "Reschedulings" rs
                        WHERE rs."RouteId" = NEW."RouteId" AND rs."OrderId" = NEW."OrderId"
                          AND NEW."DeliveredAt" > rs."RequestDate"
                    ) THEN
                        RAISE EXCEPTION 'El intento de entrega no puede ser posterior a la solicitud de reprogramación del pedido (regla 3.3).'
                            USING ERRCODE = 'SR110';
                    END IF;
                    RETURN NULL;
                END;
                $$;

                DROP TRIGGER IF EXISTS "TR_DeliveryRecords_TemporalCoherence" ON "DeliveryRecords";
                CREATE TRIGGER "TR_DeliveryRecords_TemporalCoherence"
                    AFTER INSERT OR UPDATE ON "DeliveryRecords"
                    FOR EACH ROW EXECUTE FUNCTION fn_tr_deliveryrecords_temporalcoherence();
                """);

            // #18: a rescheduling cannot be requested before the route approval nor before the
            // delivery attempt of its order (3.3). The CHECK constraints already cover the
            // resolution fields and that the resolution date is after the request date.
            migrationBuilder.Sql("""
                CREATE OR REPLACE FUNCTION fn_tr_reschedulings_temporalcoherence() RETURNS trigger
                LANGUAGE plpgsql AS $$
                BEGIN
                    IF EXISTS (
                        SELECT 1
                        FROM LATERAL (
                            SELECT MAX(rv."Created") AS "ApprovedAt"
                            FROM "Reviews" rv
                            WHERE rv."RouteId" = NEW."RouteId" AND rv."Decision" = 0
                        ) approval
                        WHERE approval."ApprovedAt" IS NOT NULL AND NEW."RequestDate" < approval."ApprovedAt"
                    ) THEN
                        RAISE EXCEPTION 'La solicitud de reprogramación no puede ser anterior a la aprobación de la ruta (regla 3.3).'
                            USING ERRCODE = 'SR111';
                    END IF;

                    IF EXISTS (
                        SELECT 1 FROM "DeliveryRecords" d
                        WHERE d."RouteId" = NEW."RouteId" AND d."OrderId" = NEW."OrderId"
                          AND NEW."RequestDate" < d."DeliveredAt"
                    ) THEN
                        RAISE EXCEPTION 'La solicitud de reprogramación no puede ser anterior al intento de entrega del pedido (regla 3.3).'
                            USING ERRCODE = 'SR112';
                    END IF;
                    RETURN NULL;
                END;
                $$;

                DROP TRIGGER IF EXISTS "TR_Reschedulings_TemporalCoherence" ON "Reschedulings";
                CREATE TRIGGER "TR_Reschedulings_TemporalCoherence"
                    AFTER INSERT OR UPDATE ON "Reschedulings"
                    FOR EACH ROW EXECUTE FUNCTION fn_tr_reschedulings_temporalcoherence();
                """);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            foreach (var (trigger, table) in new[]
            {
                ("TR_Reschedulings_TemporalCoherence", "Reschedulings"),
                ("TR_DeliveryRecords_TemporalCoherence", "DeliveryRecords"),
                ("TR_Reviews_TemporalCoherence", "Reviews"),
                ("TR_Reviews_DeliveryPersonDay", "Reviews"),
                ("TR_Routes_ReconfiguredFromReview", "Routes"),
                ("TR_RouteStops_RouteCoherence", "RouteStops"),
                ("TR_RouteOrders_ActiveOrderUnique", "RouteOrders")
            })
            {
                migrationBuilder.Sql($"DROP TRIGGER IF EXISTS \"{trigger}\" ON \"{table}\";");
            }

            foreach (var function in new[]
            {
                "fn_tr_reschedulings_temporalcoherence",
                "fn_tr_deliveryrecords_temporalcoherence",
                "fn_tr_reviews_temporalcoherence",
                "fn_tr_reviews_deliverypersonday",
                "fn_tr_routes_reconfiguredfromreview",
                "fn_tr_routestops_routecoherence",
                "fn_tr_routeorders_activeorderunique"
            })
            {
                migrationBuilder.Sql($"DROP FUNCTION IF EXISTS {function}();");
            }
        }
    }
}
