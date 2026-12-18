// src/features/dashboard/DashboardWidgets.tsx
// Barril de los widgets del inicio. Cada tarjeta vive en ./widgets agrupada por
// dominio, y se re-exporta aquí para conservar los imports existentes.
export { ActivityTimelineWidget } from './widgets/ActivityWidgets'
export { AlertsWidget, NotificationsBell } from './widgets/AlertsWidgets'
export { CenterReportsWidget, ReschedulingsWidget, SuccessRateCard } from './widgets/OperationsWidgets'
export { DeadlineRiskWidget, DeliveryTypesWidget, OrdersStatusWidget, UrgentOrdersWidget } from './widgets/OrdersWidgets'
export { DeliveryPerformanceWidget, PriorityCorrelationWidget } from './widgets/ReportWidgets'
export { RoutesOverviewWidget, TodayRouteWidget, WeeklyRoutesWidget } from './widgets/RoutesWidgets'
export { SessionCard } from './widgets/SessionCard'
