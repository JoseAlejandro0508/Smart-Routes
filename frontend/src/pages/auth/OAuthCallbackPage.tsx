// src/pages/auth/OAuthCallbackPage.tsx
// Punto de retorno del flujo OAuth: el backend redirige aquí con los tokens
// (o con un error). Guardamos los tokens y recargamos para que AuthProvider
// restaure la sesión con GET /auth/me.
import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { tokenStore } from '../../api/http'

export function OAuthCallbackPage() {
  const { t } = useTranslation()
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()

  useEffect(() => {
    const accessToken = searchParams.get('accessToken')
    const error = searchParams.get('error')

    // El refresh token ya no llega al JavaScript: el backend lo deja en una cookie httpOnly.
    if (accessToken) {
      tokenStore.set(accessToken)
      // Recarga completa: la query de sesión nació deshabilitada sin token y
      // no observa localStorage. Al recargar, AuthProvider consulta /auth/me.
      window.location.replace('/')
      return
    }

    navigate('/login', {
      replace: true,
      state: { oauthError: error ? t('oauth.error', { provider: error }) : t('oauth.cancelled') },
    })
  }, [navigate, searchParams, t])

  return (
    <div className="flex min-h-screen items-center justify-center bg-neutral-100 p-6">
      <p role="status" className="text-sm text-neutral-500">
        {t('common.loading')}
      </p>
    </div>
  )
}
