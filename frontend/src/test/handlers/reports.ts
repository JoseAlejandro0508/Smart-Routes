import { http, HttpResponse } from 'msw'
import type { ReportData, ReportId } from '../../api/reports.api'
import { isAuthorized, notFound, unauthorized } from './shared'

/** Reportes de prueba con la forma tabular del contrato. */
export const testReports = {
  'generated-routes': {
    id: 'generated-routes',
    title: 'Rutas generadas',
    description: 'Rutas generadas por centro y fecha.',
    columns: ['Centro', 'Rutas'],
    rows: [{ Centro: 'Centro Habana', Rutas: 2 }],
  },
  'managed-orders': {
    id: 'managed-orders',
    title: 'Pedidos gestionados',
    description: 'Pedidos registrados por estado.',
    columns: ['Estado', 'Pedidos'],
    rows: [{ Estado: 'Pendiente', Pedidos: 2 }],
  },
  'validated-routes': {
    id: 'validated-routes',
    title: 'Rutas validadas',
    description: 'Rutas aprobadas por supervisor.',
    columns: ['Supervisor', 'Aprobadas'],
    rows: [{ Supervisor: 'Sofía Demo', Aprobadas: 1 }],
  },
  'delivery-performance': {
    id: 'delivery-performance',
    title: 'Desempeño por repartidor',
    description: 'Entregas exitosas y fallidas por repartidor.',
    columns: ['Repartidor', 'Entregas', 'Fallidas'],
    rows: [{ Repartidor: 'Marco Demo', Entregas: 6, Fallidas: 1 }],
  },
  'center-comparison': {
    id: 'center-comparison',
    title: 'Comparativa de centros',
    description: 'Entregas por centro de distribución.',
    columns: ['Centro', 'Exitosas', 'Pendientes'],
    rows: [{ Centro: 'Centro Habana', Exitosas: 6, Pendientes: 3 }],
  },
  'priority-correlation': {
    id: 'priority-correlation',
    title: 'Prioridad vs tiempo de entrega',
    description: 'Tiempo medio de entrega por prioridad.',
    columns: ['Prioridad', 'Tiempo medio (min)'],
    rows: [
      { Prioridad: 'Urgente', 'Tiempo medio (min)': 35 },
      { Prioridad: 'Media', 'Tiempo medio (min)': 62 },
    ],
  },
} satisfies Record<ReportId, ReportData>

/** Handlers de reportes fieles al contrato de `docs/endpoints.md`. */
export const reportsHandlers = [
  http.get('/api/reports/:reportId', ({ request, params }) => {
    if (!isAuthorized(request)) return unauthorized()
    const report = testReports[String(params.reportId) as ReportId]
    return report ? HttpResponse.json(report) : notFound('El reporte no existe.')
  }),
]
