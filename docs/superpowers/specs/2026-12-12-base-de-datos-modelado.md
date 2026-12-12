# Diseño: modelo de datos de Smart Routes (rama `test` / `database`)

> **Nota de integración:** este documento describe el modelo propuesto en el PR #90 sobre la rama `test`.
> En `develop` se conserva el modelo existente (nombres en inglés); de este diseño solo se portaron las
> restricciones que faltaban, los tests del modelo EF y la documentación.

## Intención
Dejar la base de datos "completamente modelada" según `informes/Planificacion/informe_corregido.tex` (MERX, FD, FNBC, PPDF y PLJ) y que el proyecto compile y pueda crear el esquema.

## Enfoques considerados
1. **Relacional con EF Core / SQL Server (elegido).** Coincide con el `AppHost` (Azure SQL en contenedor) y con el informe (21 esquemas, clavesForáneas, 3FN). Las entidades originales de la rama (`string Id`, listas embebidas, JSON en columnas) eran un enfoque documental que rompía 1FN y la verificabilidad de RI-05.
2. **Documental (Mongo/JSON) para todo.** Descartado: contradice el informe y el `AppHost`; obligaría a rehacer el MERX.
3. **Híbrido con motor de grafos externo.** Se mantiene solo para la red de vías: `JsonGraphZonesRepository` + Dijkstra, registrado en la app principal. No se crea un motor NoSQL nuevo (JSON cumple el requisito de "modelo independiente").

## Decisiones tomadas (call del implementador)
- `Id` entero (`BaseEntity`) en todas las entidades, acorde a las claves sustitutas del informe.
- **No se crea `R_K`** (Lema de Ullman): es un artefacto de la demostración sin interpretación de dominio; la PLJ se obtiene reconstruyendo con joins de las FKs reales. El informe mismo lo admite.
- `Prioridad` se mantiene como `PriorityLevel` (Low/Medium/High = Baja/Media/Urgente) para no romper la plantilla; se documenta la correspondencia.
- Estado de ruta **derivado**, no almacenado: `EstadoRutaCalculator.Calcular(revisiones)`.
- Borrado restringido por defecto; cascada solo en las 7 tablas de unión.
- Se conservan `TodoList`/`TodoItem` (legado de la plantilla) para no romper endpoints y tests existentes.
- Se elimina `EnsureDeletedAsync()` del inicializador: borrar la BD en cada arranque era pérdida de datos.

## Lo implementado
- 20 entidades/tablas del esquema relacional (13 de entidad + 7 de unión).
- Restricciones: PK compuestas, claves alternativas, índices únicos (anti-duplicados, pedido-en-ruta, revisión de origen) y CHECK de dominio/temporal.
- Validación en capa de servicios (declarada con `shortcut:`): capacidad de vehículo, coherencia ruta–parada, `INDICA_PARAMETRO` solo en rechazos, pedido vigente único, dos rutas aprobadas por repartidor/jornada.

## Verificación
- `dotnet build` de `Domain`, `Application`, `Infrastructure` y `Web`: 0 errores.

## No cubierto
- Migration física: `dotnet-ef` no está instalado y hay 2,19 GB libres (restore falla por espacio). El esquema se crea con `EnsureCreatedAsync`.
- Tests de integración con SQL Server (Docker no instalado en la máquina).
