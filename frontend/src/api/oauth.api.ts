// src/api/oauth.api.ts
// Cliente del flujo OAuth social. El backend expone:
//   GET /auth/external/providers            → qué proveedores están configurados
//   GET /auth/external/{provider}/start     → redirige al proveedor
//   GET /auth/external/{provider}/callback  → vuelve al frontend con tokens
import { http } from './http'

export type OAuthProvider = 'google' | 'facebook' | 'apple'

export type OAuthProviderStatus = Record<OAuthProvider, boolean>

const API_BASE = import.meta.env.VITE_API_URL ?? '/api'

/** Cliente de API para el inicio de sesión con proveedores externos. */
export const oauthApi = {
  /** Devuelve qué proveedores tienen credenciales configuradas en el backend. */
  async providers(): Promise<OAuthProviderStatus> {
    const { data } = await http.get<OAuthProviderStatus>('/auth/external/providers')
    return data
  },

  /** Inicia el flujo: navega al backend, que redirige al proveedor. */
  start(provider: OAuthProvider, returnUrl: string) {
    const url = `${API_BASE}/auth/external/${provider}/start?returnUrl=${encodeURIComponent(returnUrl)}`
    window.location.assign(url)
  },
}
