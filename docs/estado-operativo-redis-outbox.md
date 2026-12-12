# Estado operativo transitorio: Redis, scripts Lua y outbox

Issue #19. La disponibilidad de los repartidores y el estado de las paradas en curso no se guardan en
el modelo relacional: son estado transitorio en un almacén clave-valor. `DeliveryPerson` y `Stop`
solo conservan los datos permanentes.

## Puerto y adaptadores

`IOperationalStateStore` (`src/Application/Common/Interfaces`) define las operaciones:

- disponibilidad por repartidor y búsqueda de repartidores disponibles en un radio;
- estado de una parada;
- distancia entre un repartidor y una parada;
- `ApplyAsync`, que aplica disponibilidad y parada juntas de forma atómica e idempotente. La parada es opcional: `POST /api/delivery/availability` puede cambiar solo la disponibilidad.

Hay dos adaptadores en `src/Infrastructure/Operations`:

| Adaptador | Cuándo se usa |
|---|---|
| `RedisOperationalStateStore` | Hay cadena de conexión `redis` (Aspire la inyecta con `WithReference`). |
| `InMemoryOperationalStateStore` | No hay Redis configurado; mismo contrato con un candado y el mismo comportamiento. |

## Redis: claves y comandos

Todas las claves comparten el prefijo `OperationalState:KeyPrefix` (`smart-routes:ops` por defecto):

| Clave | Tipo | Contenido |
|---|---|---|
| `...:geo` | conjunto ordenado geoespacial | `dp:{id}` y `stop:{id}` con sus coordenadas |
| `...:availability` | hash | id del repartidor → JSON de `DeliveryAvailability` |
| `...:stops` | hash | id de la parada → JSON de `StopOperationalState` |
| `...:operations` | conjunto | ids de operaciones ya aplicadas |

Repartidores y paradas están en el **mismo** conjunto geoespacial para que `GEODIST` pueda medir
entre dos miembros. `GEOADD` escribe una ubicación, `GEOSEARCH` busca por radio (ASC) y `GEODIST`
responde la distancia en metros.

## Scripts Lua (EVALSHA + NOSCRIPT)

Cada mutación es un script Lua que cambia el hash y el conjunto geoespacial en un solo paso atómico:

- `SetAvailabilityScript`: `HSET` + `GEOADD`/`ZREM` del repartidor.
- `SetStopScript`: `HSET` + `GEOADD`/`ZREM` de la parada.
- `ApplyScript`: comprueba `SISMEMBER` del id de operación; si ya está, no hace nada. Si no,
  registra el id y aplica la disponibilidad y la parada. Evita condiciones de carrera entre
  mensajes repetidos o concurrentes.

Los scripts se envían con `EVALSHA`. Si Redis perdió la caché (reinicio, `SCRIPT FLUSH`) responde
`NOSCRIPT`: el adaptador recarga con `SCRIPT LOAD`, actualiza el SHA y reintenta una vez.

## Transactional Outbox

El cambio de negocio y el mensaje operativo se guardan en la **misma transacción** de SQL Server:

1. `RecordDeliveryCommandHandler` registra la entrega y calcula el estado de la parada
   (`Pending`/`InProgress`/`Completed`/`Failed` según las entregas de los pedidos consolidados).
2. `IOutboxWriter` añade una fila a `OutboxMessages` en el mismo `SaveChanges`.
3. `OutboxProcessor` (servicio en segundo plano) llama a `OutboxDispatcher`, que toma un lote con
   `UPDLOCK, ROWLOCK, READPAST`, lo aplica al almacén y marca `ProcessedOn` en la misma transacción.
4. Si el almacén falla, sube `Attempts`, guarda `Error` y lo reintenta en el siguiente ciclo; tras
   `MaxAttempts` se abandona con el error conservado.

El idempotency key es el id del mensaje del outbox, así que reaplicar un mensaje no duplica efectos.
La tabla se creó con la migración `AddOutboxMessages`.

## Clases `NewStop`, `RouteStatus` y `RouteOrderStatus`

Están en `src/Domain/Entities`, no están mapeadas y nada las referencia. Duplican nombres de
entidades mapeadas (`Stop`, `RouteOrder`) y de un enumerado (`Domain.Enums.RouteStatus`). El estado
operativo que parecían anticipar ya está modelado con `StopOperationalState`,
`DeliveryAvailability` y `OperationalUpdate` en `src/Domain/Operations`; se recomienda eliminarlas
para no confundirlas con el modelo relacional.

## Configuración y pruebas

- `ConnectionStrings:redis` vacío → adaptador en memoria. Con Aspire, `AddRedis` + `WithReference`
  lo configuran automáticamente.
- `Outbox:Enabled`, `Outbox:PollIntervalSeconds`, `Outbox:BatchSize`, `Outbox:MaxAttempts`.
- Las pruebas de Redis se saltan salvo que exista `REDIS_CONNECTION`:
  `docker run --rm -p 6379:6379 redis:7-alpine` y `REDIS_CONNECTION=localhost:6379 dotnet test`.
