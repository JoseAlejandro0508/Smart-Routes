import { expect, test } from '@playwright/test'

// Full email/password flow against the real backend: the availability probe reacts
// as the user types, the registration creates the account, and the new user can
// sign in. The unique email keeps the test re-runnable on the same database.
test('registro con validación en vivo y login posterior', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('smart-routes.language', 'es'))

  const email = `nuevo-${Date.now()}@demo.dev`
  await page.goto('/register')

  const emailInput = page.locator('input[type="email"]')

  await emailInput.fill('ana@demo.dev')
  await expect(page.getByText('Este correo ya está registrado.')).toBeVisible()

  await emailInput.fill(email)
  await expect(page.getByText('Este correo está disponible.')).toBeVisible()

  await page.getByLabel('Nombre completo').fill('Persona Nueva')
  await page.getByLabel('Teléfono').fill('+52 55 1234 5678')
  await page.getByLabel('Contraseña', { exact: true }).fill('Password123!')
  await page.getByLabel('Confirmar contraseña').fill('Password123!')
  await page.getByLabel('Acepto los términos y condiciones').check()
  await page.getByRole('button', { name: 'Crear cuenta' }).click()

  // El registro no inicia sesión: pide confirmar el teléfono con un código SMS.
  // La URL lleva ?email= para que recargar no cierre el flujo, así que se compara la ruta.
  await expect(page).toHaveURL((url) => url.pathname === '/verify-account')
  const hint = await page.getByTestId('dev-code').textContent()
  const code = hint?.match(/(\d{6})/)?.[1]
  expect(code, 'the development hint must expose the code').toBeTruthy()

  await page.getByRole('textbox').first().fill(code!)
  await page.getByRole('button', { name: 'Verificar código' }).click()

  await expect(page).toHaveURL(/\/login$/)
  await expect(page.getByText(email)).toBeVisible()

  await page.locator('input[type="email"]').fill(email)
  await page.locator('input[type="password"]').fill('Password123!')
  await page.locator('form button[type="submit"]').click()

  // La cuenta nueva pide además un código SMS de un solo uso en cada login.
  await expect(page).toHaveURL(/\/two-factor$/)
  const loginHint = await page.getByTestId('dev-code').textContent()
  const loginCode = loginHint?.match(/(\d{6})/)?.[1]
  expect(loginCode, 'the login hint must expose the SMS code').toBeTruthy()

  await page.getByRole('textbox').first().fill(loginCode!)
  await page.getByRole('button', { name: 'Verificar código' }).click()

  await expect(page).toHaveURL((url) => url.pathname === '/')
})
