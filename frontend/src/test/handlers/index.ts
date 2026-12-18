import { authHandlers } from './auth'
import { catalogHandlers } from './catalog'
import { deliveriesHandlers } from './deliveries'
import { ordersHandlers } from './orders'
import { reportsHandlers } from './reports'
import { reschedulingsHandlers } from './reschedulings'
import { routesHandlers } from './routes'
import { stopsHandlers } from './stops'

/** Handlers MSW de prueba; reflejan los endpoints documentados en `docs/endpoints.md`. */
export const testHandlers = [
  ...authHandlers,
  ...ordersHandlers,
  ...stopsHandlers,
  ...routesHandlers,
  ...catalogHandlers,
  ...reschedulingsHandlers,
  ...deliveriesHandlers,
  ...reportsHandlers,
]
