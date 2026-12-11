import { expect, test } from '@playwright/test'
import { DEMO_USERS, login } from './support/auth'
import { SECTIONS } from './support/sections'

// Visual verification of the authenticated app at the three target widths
// (tasklist #33 and ui-ux-tasks "Responsive"): no page may overflow horizontally.
const VIEWPORTS = [
  { name: 'móvil', width: 390, height: 844 },
  { name: 'tablet', width: 768, height: 1024 },
  { name: 'escritorio', width: 1440, height: 900 },
]

for (const viewport of VIEWPORTS) {
  test(`sin desbordes horizontales en ${viewport.name} (${viewport.width}px)`, async ({ page }) => {
    await page.setViewportSize({ width: viewport.width, height: viewport.height })
    await login(page, DEMO_USERS.administrator)

    for (const path of SECTIONS) {
      await page.goto(path)
      await expect(page.locator('main'), `${path} should render`).toBeVisible()

      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      )
      expect(overflow, `${path} overflows at ${viewport.width}px`).toBeLessThanOrEqual(1)
    }
  })
}

test('el drawer y el menú de usuario funcionan en móvil', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await login(page, DEMO_USERS.coordinator)

  const header = page.locator('header')

  // Hamburger: opens the drawer; a nav link closes it.
  await header.locator('button.lg\\:hidden').click()
  const drawer = page.locator('div.fixed.inset-0.z-50')
  await expect(drawer).toBeVisible()
  await drawer.locator('aside a[href="/"]').first().click()
  await expect(drawer).toHaveCount(0)

  // User menu: profile link and logout action are reachable.
  await header.locator('button[aria-expanded]').click()
  await expect(page.locator('#user-actions')).toBeVisible()
  await expect(page.locator('#user-actions a[href="/perfil"]')).toBeVisible()
})

test('el mapa de una ruta se muestra en móvil', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await login(page, DEMO_USERS.administrator)
  await page.goto('/rutas')

  await page.locator('tbody tr').first().click()

  const map = page.locator('.leaflet-container')
  await expect(map).toBeVisible({ timeout: 30_000 })

  const box = await map.boundingBox()
  expect(box?.width ?? 0).toBeGreaterThan(200)
})
