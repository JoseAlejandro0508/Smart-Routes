import { http, HttpResponse } from 'msw'
import type { LoginResponse } from '../../api/auth.api'
import { TEST_ACCESS_TOKEN, TEST_REFRESH_TOKEN, badRequest } from './shared'

const USER: { id: string; name: string; email: string; role: string } = {
  id: 'u-1',
  name: 'Ana Demo',
  email: 'ana@demo.dev',
  role: 'LogisticsCoordinator',
}

/** Handlers de autenticación fieles al contrato de `docs/endpoints.md`. */
export const authHandlers = [
  http.post('/api/auth/login', async ({ request }) => {
    const body = (await request.json()) as { email: string; password: string }

    if (!body.email || !body.password) {
      return badRequest('Credenciales inválidas.', {
        Email: ['El correo es obligatorio.'],
        Password: ['La contraseña es obligatoria.'],
      })
    }

    // 2FA simulado para un correo concreto
    if (body.email === 'sofia@demo.dev') {
      const res: LoginResponse = {
        requiresTwoFactor: true,
        challengeToken: 'challenge-test-token',
      }
      return HttpResponse.json(res, { status: 200 })
    }

    const res: LoginResponse = {
      accessToken: TEST_ACCESS_TOKEN,
      refreshToken: TEST_REFRESH_TOKEN,
    }
    return HttpResponse.json(res, { status: 200 })
  }),

  http.post('/api/auth/2fa/verify', async ({ request }) => {
    const body = (await request.json()) as { challengeToken: string; code: string }

    if (!body.challengeToken || !body.code) {
      return badRequest('Challenge y código son obligatorios.')
    }

    return HttpResponse.json(
      {
        accessToken: TEST_ACCESS_TOKEN,
        refreshToken: TEST_REFRESH_TOKEN,
      },
      { status: 200 },
    )
  }),

  http.post('/api/auth/2fa/resend', async ({ request }) => {
    const body = (await request.json()) as { challengeToken: string }

    if (!body.challengeToken) {
      return badRequest('Challenge token es obligatorio.')
    }

    return new HttpResponse(null, { status: 204 })
  }),

  http.post('/api/auth/register', async ({ request }) => {
    const body = (await request.json()) as {
      name: string
      email: string
      password: string
      phoneNumber?: string
    }

    if (!body.name || !body.email || !body.password) {
      return badRequest('Todos los campos son obligatorios.')
    }

    if (body.email === 'ana@demo.dev') {
      return badRequest('El correo ya está registrado.', {
        Email: ['El correo ya está registrado.'],
      })
    }

    return HttpResponse.json(
      {
        id: 'u-new',
        requiresVerification: true,
        verificationChannel: 'local',
        email: 'nu***@demo.dev',
        phoneNumber: body.phoneNumber ? '+52••••5678' : null,
        expiresInMinutes: 10,
        devCode: '123456',
      },
      { status: 201 },
    )
  }),

  http.post('/api/auth/register/verify', async ({ request }) => {
    const body = (await request.json()) as { email: string; code: string }

    if (body.code !== '123456') {
      return HttpResponse.json(
        { title: 'Código inválido o expirado', status: 400 },
        { status: 400 },
      )
    }

    return HttpResponse.json({ id: 'u-new' }, { status: 200 })
  }),

  http.post('/api/auth/register/resend', async ({ request }) => {
    const body = (await request.json()) as { email: string }

    if (!body.email) {
      return badRequest('Escribe un correo válido.')
    }

    return HttpResponse.json(
      { sent: true, verificationChannel: 'local', email: 'nu***@demo.dev', devCode: '123456' },
      { status: 200 },
    )
  }),

  http.get('/api/auth/email-available', ({ request }) => {
    const email = new URL(request.url).searchParams.get('email')?.trim() ?? ''

    if (!email) {
      return badRequest('Escribe un correo válido.', {
        Email: ['Escribe un correo válido.'],
      })
    }

    return HttpResponse.json({ available: email !== 'ana@demo.dev' }, { status: 200 })
  }),

  http.post('/api/auth/forgot', async ({ request }) => {
    const body = (await request.json()) as { email: string }

    if (!body.email) {
      return badRequest('El correo es obligatorio.')
    }

    // Siempre 200 genérico para no enumerar usuarios
    return HttpResponse.json(
      { message: 'Si el correo existe, recibirás un enlace de restablecimiento.' },
      { status: 200 },
    )
  }),

  http.post('/api/auth/reset', async ({ request }) => {
    const body = (await request.json()) as { token: string; newPassword: string }

    if (!body.token || !body.newPassword) {
      return badRequest('Token y nueva contraseña son obligatorios.')
    }

    return new HttpResponse(null, { status: 200 })
  }),

  http.get('/api/auth/me', ({ request }) => {
    const auth = request.headers.get('Authorization')
    if (auth !== `Bearer ${TEST_ACCESS_TOKEN}`) {
      return new HttpResponse(null, { status: 401 })
    }
    return HttpResponse.json(USER, { status: 200 })
  }),

  http.post('/api/auth/logout', ({ request }) => {
    const auth = request.headers.get('Authorization')
    if (auth !== `Bearer ${TEST_ACCESS_TOKEN}`) {
      return new HttpResponse(null, { status: 401 })
    }
    return new HttpResponse(null, { status: 200 })
  }),

  http.post('/api/auth/refresh', ({ request }) => {
    const auth = request.headers.get('Authorization')
    if (auth !== `Bearer ${TEST_REFRESH_TOKEN}`) {
      return new HttpResponse(null, { status: 401 })
    }
    return HttpResponse.json({
      accessToken: TEST_ACCESS_TOKEN,
      refreshToken: TEST_REFRESH_TOKEN,
    }, { status: 200 })
  }),

  http.post('/api/auth/change-password', async ({ request }) => {
    const body = (await request.json()) as { currentPassword: string; newPassword: string }

    if (!body.currentPassword || !body.newPassword) {
      return badRequest('Ambas contraseñas son obligatorias.')
    }

    return new HttpResponse(null, { status: 200 })
  }),
]

