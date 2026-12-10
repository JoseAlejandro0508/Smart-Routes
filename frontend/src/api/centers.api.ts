import { http } from './http'

/** Zona geográfica administrable. */
export interface Zone {
  id: number
  name: string
}

/** Centro de distribución con su cobertura. */
export interface DistributionCenter {
  id: number
  name: string
  logisticsProgram: string
  latitude?: number | null
  longitude?: number | null
  coveredZoneIds: number[]
}

/** Centro tal como lo devuelve `GET /distribution-center/get-by-filter`. */
interface DistributionCenterDetail {
  id: number
  name: string | null
  logisticsProgram: string | null
  latitude: number | null
  longitude: number | null
  coveredZones: number[] | null
}

/** Datos para crear o actualizar un centro. */
export interface CenterPayload {
  name: string
  logisticsProgram: string
  latitude?: number
  longitude?: number
  coveredZoneIds: number[]
}

/** Datos para crear o actualizar una zona. */
export interface ZonePayload {
  name: string
}

/** Cliente de API para centros de distribución y zonas. */
export const centersApi = {
  /** Lista los centros con sus zonas cubiertas. */
  async list(): Promise<DistributionCenter[]> {
    const { data } = await http.get<DistributionCenter[]>('/admin/distribution-center/get-all')
    return data
  },

  /**
   * Lista los centros que puede ver el usuario actual: todos para el administrador, los autorizados
   * para el coordinador y los asignados para el repartidor. Sirve para cualquier rol.
   */
  async listMine(): Promise<DistributionCenter[]> {
    const { data } = await http.get<DistributionCenterDetail[]>('/distribution-center/get-by-filter')
    return data.map((center) => ({
      id: center.id,
      name: center.name ?? '',
      logisticsProgram: center.logisticsProgram ?? '',
      latitude: center.latitude,
      longitude: center.longitude,
      coveredZoneIds: center.coveredZones ?? [],
    }))
  },

  /** Crea un centro de distribución y devuelve su id. */
  async create(payload: CenterPayload): Promise<number> {
    const { data } = await http.post<number>('/admin/distribution-center/create-distribution-center', payload)
    return data
  },

  /** Asocia zonas cubiertas a un centro ya creado (CTR-06). */
  async addCoveredZones(distributionCenterId: number, zoneIds: number[]): Promise<void> {
    await http.post('/admin/distribution-center/add-covered-zone', { distributionCenterId, zoneIds })
  },

  /** Actualiza los datos y la cobertura de un centro. */
  async update(id: number, payload: CenterPayload): Promise<void> {
    await http.put(`/admin/distribution-center/${id}`, payload)
  },

  /** Elimina un centro sin pedidos ni rutas. */
  async remove(id: number): Promise<void> {
    await http.delete(`/admin/distribution-center/${id}`)
  },

  /** Lista todas las zonas. */
  async listZones(): Promise<Zone[]> {
    const { data } = await http.get<Zone[]>('/admin/zones/get-all')
    return data
  },

  /** Crea una zona. */
  async createZone(payload: ZonePayload): Promise<void> {
    await http.post('/admin/zones/create-zone', payload)
  },

  /** Renombra una zona. */
  async updateZone(id: number, payload: ZonePayload): Promise<void> {
    await http.put(`/admin/zones/${id}`, payload)
  },

  /** Elimina una zona sin paradas ni centros asociados. */
  async removeZone(id: number): Promise<void> {
    await http.delete(`/admin/zones/${id}`)
  },
}
