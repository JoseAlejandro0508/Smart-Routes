# Backend fixes (PR #73)

- 3.1: Agregado endpoint `GET /api/distribution-center/get-by-filter` (filtros opcionales por id/nombre/programa/zona/coordinador/repartidor/ruta/pedido). `GET /api/admin/zones/get-all` ahora requiere autenticación (ya no solo admin).
- 3.2: `RouteDto.Status` y filtro `Status`/`SupervisorId` en `GetRouteByFilter` ya existen en la base; este PR solo normaliza el namespace de `GetRouteByFilter` a Queries.
- 3.3: Pendiente en frontend (adaptar consumo del contrato).
- 3.4: `POST /api/admin/distribution-centers/create` ahora devuelve `200 OK` con el `id` (int) del centro creado.
- 3.5: Filtro `supervisorId` en rutas ya existente en la base (verificado en `GetRouteByFilter`).
- 3.6: Aplicada visibilidad automática por token/rol en `get-by-filter` (admin: todos; coordinador: centros autorizados; repartidor: centros asignados; otros roles: sin resultados).
- 3.8: `DeliveryPersonDto` incluye `assignedCenterIds`.
