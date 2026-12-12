import { test } from '@playwright/test'
import { DEMO_USERS, login } from './support/auth'

// Screenshots of every section each demo role can open, for the defense.
// They land in e2e-report/captures (ignored by git).
const CAPTURE_DIR = 'e2e-report/captures'

for (const [role, user] of Object.entries(DEMO_USERS)) {
  test(`capturas de ${role}`, async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 })
    await login(page, user)

    // The sidebar is data-driven and already filtered by role.
    await page.locator('aside nav a').first().waitFor()
    const paths = await page
      .locator('aside nav a')
      .evaluateAll((links) => links.map((link) => (link as HTMLAnchorElement).getAttribute('href') ?? '/'))
    paths.push('/perfil')

    for (const path of paths) {
      await page.goto(path)
      await page.locator('main h1').first().waitFor({ timeout: 15_000 })
      await page.waitForTimeout(400)
      const name = path === '/' ? 'inicio' : path.slice(1).replaceAll('/', '-')
      await page.screenshot({ path: `${CAPTURE_DIR}/${role}-${name}.png`, fullPage: true })
    }
  })
}
