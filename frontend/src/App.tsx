// src/App.tsx
import { lazy, Suspense } from 'react'
import { BrowserRouter, Routes, Route } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { ToastProvider } from './components/ui/Toast'
import { ThemeProvider } from './features/theme/ThemeProvider'
import { LanguageProvider } from './features/i18n/LanguageProvider'
import { AuthProvider } from './features/auth/AuthProvider'
import { MusicProvider } from './features/music/MusicProvider'
import { MusicPlayer } from './features/music/MusicPlayer'
import { RequireAuth, RequireGuest, RequireRole } from './routes/guards'
import { AuthLayout } from './pages/auth/AuthLayout'
import { AppShell } from './components/layout/AppShell'
import { ErrorBoundary } from './components/ErrorBoundary'

const ProfilePage = lazy(() => import('./pages/ProfilePage').then((module) => ({ default: module.ProfilePage })))
const LoginPage = lazy(() => import('./pages/auth/LoginPage').then((module) => ({ default: module.LoginPage })))
const RegisterPage = lazy(() => import('./pages/auth/RegisterPage').then((module) => ({ default: module.RegisterPage })))
const VerifyAccountPage = lazy(() => import('./pages/auth/VerifyAccountPage').then((module) => ({ default: module.VerifyAccountPage })))
const ForgotPasswordPage = lazy(() => import('./pages/auth/ForgotPasswordPage').then((module) => ({ default: module.ForgotPasswordPage })))
const ResetPasswordPage = lazy(() => import('./pages/auth/ResetPasswordPage').then((module) => ({ default: module.ResetPasswordPage })))
const TwoFactorPage = lazy(() => import('./pages/auth/TwoFactorPage').then((module) => ({ default: module.TwoFactorPage })))
const DashboardPage = lazy(() => import('./pages/DashboardPage').then((module) => ({ default: module.DashboardPage })))
const PedidosPage = lazy(() => import('./pages/PedidosPage').then((module) => ({ default: module.PedidosPage })))
const ParadasPage = lazy(() => import('./pages/ParadasPage').then((module) => ({ default: module.ParadasPage })))
const RutasPage = lazy(() => import('./pages/RutasPage').then((module) => ({ default: module.RutasPage })))
const CriteriosPage = lazy(() => import('./pages/CriteriosPage').then((module) => ({ default: module.CriteriosPage })))
const CoordinadoresPage = lazy(() => import('./pages/CoordinadoresPage').then((module) => ({ default: module.CoordinadoresPage })))
const SupervisoresPage = lazy(() => import('./pages/SupervisoresPage').then((module) => ({ default: module.SupervisoresPage })))
const ReschedulingsPage = lazy(() => import('./pages/ReschedulingsPage').then((module) => ({ default: module.ReschedulingsPage })))
const ReportesPage = lazy(() => import('./pages/ReportesPage').then((module) => ({ default: module.ReportesPage })))
const RepartidoresPage = lazy(() => import('./pages/RepartidoresPage').then((module) => ({ default: module.RepartidoresPage })))
const CentrosPage = lazy(() => import('./pages/CentrosPage').then((module) => ({ default: module.CentrosPage })))
const AdminUsersPage = lazy(() => import('./pages/AdminUsersPage').then((module) => ({ default: module.AdminUsersPage })))
const NotFoundPage = lazy(() => import('./pages/NotFoundPage').then((module) => ({ default: module.NotFoundPage })))

// Singleton FUERA del componente: la instancia debe ser estable
const queryClient = new QueryClient({
  defaultOptions: {
    queries: { retry: 1, refetchOnWindowFocus: true },
  },
})

// Orden de los proveedores: cada uno consume el contexto del que está
// encima → QueryClient (useQuery) → Toast (global) → Router (useNavigate)
// → Auth (useAuth). Toast va afuera del Router para sobrevivir navegaciones.
// ErrorBoundary va ARRIBA DE TODO: es la última red, atrapa cualquier
// error de render de la app entera.
export default function App() {
  const { t } = useTranslation()
  return (
    <ErrorBoundary>
      <QueryClientProvider client={queryClient}>
        <ToastProvider>
          <ThemeProvider>
            <LanguageProvider>
              <BrowserRouter>
                <AuthProvider>
                <MusicProvider>
                <Suspense fallback={<div className="p-8 text-center text-sm text-neutral-500" role="status">{t('common.loadingPage')}</div>}>
                <Routes>
                  <Route element={<AuthLayout />}>
                    {/* Solo login y registro expulsan a quien ya tiene sesión. Los flujos de
                        verificación y recuperación deben sobrevivir a una recarga: si el
                        usuario sale a buscar el código, no puede volver a la página principal. */}
                    <Route element={<RequireGuest />}>
                      <Route path="/login" element={<LoginPage />} />
                      <Route path="/register" element={<RegisterPage />} />
                    </Route>
                    <Route path="/verify-account" element={<VerifyAccountPage />} />
                    <Route path="/forgot-password" element={<ForgotPasswordPage />} />
                    <Route path="/reset-password" element={<ResetPasswordPage />} />
                    <Route path="/two-factor" element={<TwoFactorPage />} />
                  </Route>

                  <Route element={<RequireAuth />}>
                    <Route element={<AppShell />}>
                      <Route path="/" element={<DashboardPage />} />
                      <Route element={<RequireRole roles={['LogisticsCoordinator']} />}>
                        <Route path="/pedidos" element={<PedidosPage />} />
                      </Route>
                      <Route element={<RequireRole roles={['LogisticsCoordinator', 'Administrator']} />}>
                        <Route path="/paradas" element={<ParadasPage />} />
                      </Route>
                      <Route path="/rutas" element={<RutasPage />} />
                      <Route element={<RequireRole roles={['LogisticsCoordinator', 'Administrator']} />}>
                        <Route path="/criterios" element={<CriteriosPage />} />
                      </Route>
                      <Route path="/reprogramaciones" element={<ReschedulingsPage />} />
                      <Route element={<RequireRole roles={['Administrator', 'LogisticsCoordinator', 'OperationsSupervisor']} />}>
                        <Route path="/reportes" element={<ReportesPage />} />
                      </Route>
                      <Route path="/perfil" element={<ProfilePage />} />
                      <Route element={<RequireRole roles={['Administrator']} />}>
                        <Route path="/repartidores" element={<RepartidoresPage />} />
                        <Route path="/coordinadores" element={<CoordinadoresPage />} />
                        <Route path="/supervisores" element={<SupervisoresPage />} />
                        <Route path="/centros" element={<CentrosPage />} />
                        <Route path="/admin" element={<AdminUsersPage />} />
                      </Route>
                      <Route path="*" element={<NotFoundPage />} />
                    </Route>
                  </Route>
                </Routes>
                </Suspense>
                <MusicPlayer />
                </MusicProvider>
                </AuthProvider>
              </BrowserRouter>
            </LanguageProvider>
          </ThemeProvider>
        </ToastProvider>
      </QueryClientProvider>
    </ErrorBoundary>
  )
}
