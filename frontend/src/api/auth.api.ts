// src/api/auth.api.ts
import { http } from './http'

// Tipos del contrato del backend (ver docs/endpoints.md).

/** Roles del dominio soportados por el backend. */
export type UserRole =
  | 'Administrator'
  | 'LogisticsCoordinator'
  | 'OperationsSupervisor'
  | 'DeliveryPerson'

/** Usuario autenticado devuelto por la API de sesión. */
export interface User {
  id: string
  name: string
  email: string
  role: UserRole
}

/**
 * Comprueba en runtime que un valor tenga la forma esperada de `User`.
 * Evita tratar respuestas inválidas (p. ej. HTML del dev server) como sesión válida.
 */
export function isUser(value: unknown): value is User {
  if (typeof value !== 'object' || value === null) return false
  const candidate = value as Partial<User>
  return (
    typeof candidate.id === 'string' &&
    typeof candidate.name === 'string' &&
    typeof candidate.email === 'string' &&
    typeof candidate.role === 'string'
  )
}

/** Canal por el que viaja un código de verificación. */
export type VerificationChannel = 'email' | 'sms' | 'local'

interface LoginTokens {
  requiresTwoFactor?: false
  accessToken: string
  refreshToken: string
}

interface LoginRequiere2FA {
  requiresTwoFactor: true
  challengeToken: string
  /** `email`/`sms` for one-time codes, `local` without a real provider, `totp` for authenticator apps. */
  channel?: VerificationChannel | 'totp'
  /** Masked email that received the code. */
  email?: string
  /** Masked phone that received the SMS code. */
  phoneNumber?: string
  /** Local mode only: the code is shown on screen so no real delivery is needed. */
  devCode?: string | null
}

/** Respuesta del inicio de sesión: tokens directos o desafío de segundo factor. */
export type LoginResponse = LoginTokens | LoginRequiere2FA

/** Datos requeridos para registrar una nueva cuenta. */
export interface RegisterPayload {
  name: string
  email: string
  password: string
  /** Teléfono opcional en formato internacional; el código llega al correo. */
  phoneNumber?: string
}

/** Respuesta del registro: la cuenta queda pendiente de verificar el código. */
export interface RegisterResponse {
  id: string
  requiresVerification: boolean
  verificationChannel: VerificationChannel
  /** Correo parcialmente enmascarado para mostrar en la pantalla del código. */
  email?: string
  /** Teléfono parcialmente enmascarado, si se proporcionó. */
  phoneNumber?: string | null
  expiresInMinutes: number
  /** Sin proveedor real: permite probar el flujo sin coste. */
  devCode?: string | null
}

/** Respuesta del reenvío del código de registro. */
export interface ResendVerificationResponse {
  sent: boolean
  verificationChannel?: VerificationChannel
  email?: string
  phoneNumber?: string | null
  devCode?: string | null
}

/** Respuesta del reenvío del código de inicio de sesión. */
export interface ResendTwoFactorResponse {
  sent?: boolean
  channel?: VerificationChannel
  email?: string
  phoneNumber?: string
  devCode?: string | null
}

/** Respuesta de recuperación: enlace y/o código según la cuenta y el entorno. */
export interface ForgotResponse {
  sent: boolean
  /** Solo en desarrollo: correo y token del enlace para probar sin servidor de correo. */
  email?: string
  token?: string
  /** Canal usado para enviar el código. */
  verificationChannel?: VerificationChannel
  /** Correo enmascarado que recibió el código. */
  maskedEmail?: string
  /** Teléfono enmascarado que recibió el código SMS. */
  phoneNumber?: string
  /** Sin proveedor real: permite probar el flujo sin coste. */
  devCode?: string | null
}

/** Cliente de API para autenticación y gestión de sesión. */
export const authApi = {
  async login(email: string, password: string): Promise<LoginResponse> {
    const { data } = await http.post('/auth/login', { email, password })
    return data
  },
  async changePassword(payload: { currentPassword: string; newPassword: string }) {
    const { data } = await http.post('/auth/change-password', payload)
    return data
  },

  async verify2FA(challengeToken: string, code: string): Promise<LoginTokens> {
    const { data } = await http.post('/auth/2fa/verify', { challengeToken, code })
    return data
  },

  async resend2FA(challengeToken: string): Promise<ResendTwoFactorResponse> {
    const { data } = await http.post('/auth/2fa/resend', { challengeToken })
    return data
  },

  async register(payload: RegisterPayload): Promise<RegisterResponse> {
    const { data } = await http.post<RegisterResponse>('/auth/register', payload)
    return data
  },

  /** Confirma la cuenta con el código de 6 dígitos recibido por correo o SMS. */
  async verifyAccount(email: string, code: string) {
    const { data } = await http.post('/auth/register/verify', { email, code })
    return data
  },

  /** Reenvía un código de verificación nuevo por correo o SMS. */
  async resendVerificationCode(email: string): Promise<ResendVerificationResponse> {
    const { data } = await http.post('/auth/register/resend', { email })
    return data
  },

  /** Consulta en tiempo real si un correo sigue libre (validación del registro). */
  async emailAvailable(email: string): Promise<boolean> {
    const { data } = await http.get<{ available: boolean }>('/auth/email-available', {
      params: { email },
    })
    return data.available
  },

  async forgot(email: string): Promise<ForgotResponse> {
    const { data } = await http.post<ForgotResponse>('/auth/forgot', { email })
    return data
  },

  /**
   * Restablece la contraseña con el enlace (`token`) o con el código SMS (`email` + `code`).
   * El backend mantiene ambos caminos.
   */
  async reset(payload: {
    token?: string
    email?: string
    code?: string
    newPassword: string
  }) {
    const { data } = await http.post('/auth/reset', payload)
    return data
  },
  async me(): Promise<User> {
    const { data } = await http.get('/auth/me')
    return data
  },
  async logout() {
    const { data } = await http.post('/auth/logout', {})
    return data
  },
}