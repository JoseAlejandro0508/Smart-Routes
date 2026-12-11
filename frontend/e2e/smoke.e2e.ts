import { expect, test } from '@playwright/test'
import { DEMO_USERS, login, type DemoUser } from './support/auth'
import { SECTIONS } from './support/sections'

// Matrix of the permissions declared in frontend/src/App.tsx and navConfig.ts.
// Every authenticated section is visited with every demo role: allowed ones must
// render, the rest must show the "no permission" state instead of a silent redirect.
const CASES: { name: string; user: DemoUser; allowed: readonly string[] }[] = [
  {
    name: 'coordinador',
    user: DEMO_USERS.coordinator,
    allowed: ['/', '/pedidos', '/paradas', '/rutas', '/criterios', '/reprogramaciones', '/reportes', '/perfil'],
  },
  {
    name: 'administrador',
    user: DEMO_USERS.administrator,
    allowed: [
      '/',
      '/paradas',
      '/rutas',
      '/criterios',
      '/reprogramaciones',
      '/reportes',
      '/repartidores',
      '/coordinadores',
      '/supervisores',
      '/centros',
      '/admin',
      '/perfil',
    ],
  },
  {
    name: 'supervisor',
    user: DEMO_USERS.supervisor,
    allowed: ['/', '/rutas', '/reprogramaciones', '/reportes', '/perfil'],
  },
  {
    name: 'repartidor',
    user: DEMO_USERS.delivery,
    allowed: ['/', '/rutas', '/reprogramaciones', '/perfil'],
  },
]

for (const { name, user, allowed } of CASES) {
  test(`${name} only reaches its sections`, async ({ page }) => {
    await login(page, user)

    const noPermission = page.getByRole('heading', { name: /No tienes permiso/ })

    for (const path of SECTIONS) {
      await page.goto(path)

      if (allowed.includes(path)) {
        await expect(noPermission, `${name} should open ${path}`).toHaveCount(0)
        await expect(page.locator('main'), `${name} should see ${path}`).toBeVisible()
      } else {
        await expect(noPermission, `${name} should not open ${path}`).toBeVisible()
      }
    }
  })
}
