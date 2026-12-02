// src/components/layout/navConfig.ts
// La navegación es DATA-DRIVEN: cada ítem declara a qué ruta lleva, su
// icono y a qué ROLES se muestra. El menú se auto-filtra según el usuario
// de la sesión → agregar una sección nueva es añadir UNA LÍNEA aquí,
// no tocar el componente del menú.
//
// User['role'] es un "indexed access type": extrae del interface User la
// unión con los roles REALES del backend (Roles.cs). Una sola fuente de
// verdad: si el backend añade un rol y actualizamos User, este archivo
// se actualiza solo.
import {
  BarChart3,
  Gauge,
  ClipboardCheck,
  Home,
  Package,
  Route,
  RefreshCw,
  Truck,
  UserCog,
  Users,
  Warehouse,
  MapPin,
} from 'lucide-react'
import type { User } from '../../api/auth.api'

export interface NavItem {
  to: string
  label: string
  icon: typeof Home // tipo de un icono lucide (todos comparten firma)
  roles: User['role'][]
}

// Etiquetas legibles para los roles del contrato (UI en español)
export const ROLE_LABELS: Record<User['role'], string> = {
  Administrator: 'Administrador',
  LogisticsCoordinator: 'Coordinador logístico',
  OperationsSupervisor: 'Supervisor de operaciones',
  DeliveryPerson: 'Repartidor',
}

// Matriz de permisos del enunciado:
//  - Pedidos/Rutas/Reportes: todos los roles los ven (quién EDITA se
//    decidirá dentro de cada sección)
//  - Repartidores/Centros/Administración: gestión del administrador
const TODOS: User['role'][] = [
  'Administrator',
  'LogisticsCoordinator',
  'OperationsSupervisor',
  'DeliveryPerson',
]
const SOLO_ADMIN: User['role'][] = ['Administrator']

export const NAV_ITEMS: NavItem[] = [
  { to: '/', label: 'Inicio', icon: Home, roles: TODOS },
  { to: '/pedidos', label: 'Pedidos', icon: Package, roles: ['LogisticsCoordinator'] },
  { to: '/paradas', label: 'Paradas', icon: MapPin, roles: ['LogisticsCoordinator', 'Administrator'] },
  { to: '/rutas', label: 'Rutas', icon: Route, roles: TODOS },
  { to: '/criterios', label: 'Criterios', icon: Gauge, roles: ['LogisticsCoordinator', 'Administrator'] },
  { to: '/reprogramaciones', label: 'Reprogramaciones', icon: RefreshCw, roles: TODOS },
  { to: '/reportes', label: 'Reportes', icon: BarChart3, roles: ['Administrator', 'LogisticsCoordinator', 'OperationsSupervisor'] },
  { to: '/repartidores', label: 'Repartidores', icon: Truck, roles: SOLO_ADMIN },
  { to: '/coordinadores', label: 'Coordinadores', icon: Users, roles: SOLO_ADMIN },
  { to: '/supervisores', label: 'Supervisores', icon: ClipboardCheck, roles: SOLO_ADMIN },
  { to: '/centros', label: 'Centros', icon: Warehouse, roles: SOLO_ADMIN },
  { to: '/admin', label: 'Administración', icon: UserCog, roles: SOLO_ADMIN },
]
