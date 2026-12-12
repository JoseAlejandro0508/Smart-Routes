// src/components/layout/navConfig.ts
// La navegación es DATA-DRIVEN: cada ítem declara a qué ruta lleva, su
// icono y a qué ROLES se muestra. El menú se auto-filtra según el usuario
// de la sesión → agregar una sección nueva es añadir UNA LÍNEA aquí,
// no tocar el componente del menú.
//
// Los textos NO se guardan aquí: se guarda la CLAVE de traducción
// (`labelKey`) y el componente la resuelve con i18next. Así el menú
// cambia de idioma en caliente.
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
  labelKey: string
  icon: typeof Home // tipo de un icono lucide (todos comparten firma)
  roles: User['role'][]
}

// Claves de traducción para los roles del contrato.
export const ROLE_LABEL_KEYS: Record<User['role'], string> = {
  Administrator: 'roles.Administrator',
  LogisticsCoordinator: 'roles.LogisticsCoordinator',
  OperationsSupervisor: 'roles.OperationsSupervisor',
  DeliveryPerson: 'roles.DeliveryPerson',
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

/** Secciones del menú con los roles que pueden abrirlas. */
export const NAV_ITEMS: NavItem[] = [
  { to: '/', labelKey: 'nav.home', icon: Home, roles: TODOS },
  { to: '/pedidos', labelKey: 'nav.orders', icon: Package, roles: ['LogisticsCoordinator'] },
  { to: '/paradas', labelKey: 'nav.stops', icon: MapPin, roles: ['LogisticsCoordinator', 'Administrator'] },
  { to: '/rutas', labelKey: 'nav.routes', icon: Route, roles: TODOS },
  { to: '/criterios', labelKey: 'nav.criteria', icon: Gauge, roles: ['LogisticsCoordinator', 'Administrator'] },
  { to: '/reprogramaciones', labelKey: 'nav.reschedulings', icon: RefreshCw, roles: TODOS },
  { to: '/reportes', labelKey: 'nav.reports', icon: BarChart3, roles: ['Administrator', 'LogisticsCoordinator', 'OperationsSupervisor'] },
  { to: '/repartidores', labelKey: 'nav.deliveryPersons', icon: Truck, roles: SOLO_ADMIN },
  { to: '/coordinadores', labelKey: 'nav.coordinators', icon: Users, roles: SOLO_ADMIN },
  { to: '/supervisores', labelKey: 'nav.supervisors', icon: ClipboardCheck, roles: SOLO_ADMIN },
  { to: '/centros', labelKey: 'nav.centers', icon: Warehouse, roles: SOLO_ADMIN },
  { to: '/admin', labelKey: 'nav.admin', icon: UserCog, roles: SOLO_ADMIN },
]
