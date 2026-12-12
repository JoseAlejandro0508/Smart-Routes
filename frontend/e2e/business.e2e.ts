import { expect, test } from '@playwright/test'
import { DEMO_USERS, login } from './support/auth'

// Business flows against the real backend, in order because later flows reuse the
// data created by earlier ones (a route to review, assigned stops to deliver).
// No retries: a retry would rerun the group against the database left by the failed
// attempt (the generated route has already consumed the pending orders), so it would
// fail for reasons unrelated to the original one. Rerun the CI job for a fresh database.
test.describe.configure({ mode: 'serial', retries: 0 })

const pad = (value: number) => String(value).padStart(2, '0')
const ymd = (date: Date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
const today = ymd(new Date())
const tomorrow = ymd(new Date(Date.now() + 24 * 60 * 60 * 1000))

test('coordinador registra un pedido', async ({ page }) => {
  await login(page, DEMO_USERS.coordinator)
  await page.goto('/pedidos')

  await page.getByRole('button', { name: 'Nuevo pedido' }).click()
  const form = page.locator('form').filter({ hasText: 'Registrar pedido' })

  await form.getByLabel('Descripción').fill(`Pedido E2E ${Date.now()}`)
  await form.getByLabel('Tipo de entrega').selectOption({ index: 1 })
  await form.getByLabel('Prioridad').selectOption({ index: 1 })
  await form.getByLabel('Peso (kg)').fill('2.5')
  await form.getByLabel('Fecha de entrada').fill(today)
  await form.getByLabel('Fecha límite').fill(`${tomorrow}T18:00`)
  await form.getByLabel('Centro de distribución').selectOption({ index: 1 })

  await form.getByRole('button', { name: 'Nueva dirección' }).click()
  await form.getByLabel('Dirección').fill(`Calle E2E ${Date.now()}`)
  await form.getByLabel('Zona').selectOption({ index: 1 })

  await form.getByRole('button', { name: 'Registrar pedido' }).click()

  await expect(page.getByText('Pedido registrado correctamente')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Nuevo pedido' })).toBeVisible()
})

test('coordinador genera una ruta', async ({ page }) => {
  // Geocoding the stops and asking for the road matrix can take a while on a cold run.
  test.setTimeout(240_000)
  await login(page, DEMO_USERS.coordinator)
  await page.goto('/rutas')

  await page.getByRole('button', { name: 'Generar ruta' }).click()
  const form = page.locator('form').filter({ hasText: 'Generar nueva ruta' })

  await form.getByLabel('Fecha programada').fill(`${today}T09:00`)

  // The seed assigns Marco to Centro Habana; a mismatched pair is a 409 by design.
  const center = form.getByLabel('Centro de distribución')
  const centerValue =
    (await center.locator('option', { hasText: 'Centro Habana' }).getAttribute('value')) ?? '1'
  await center.selectOption(centerValue)

  const deliveryPerson = form.getByLabel('Repartidor')
  const marcoValue = await deliveryPerson.locator('option', { hasText: 'Marco' }).getAttribute('value')
  await deliveryPerson.selectOption(marcoValue!)

  await form.getByLabel('Criterio de equilibrio').selectOption({ index: 1 })

  await form.getByRole('button', { name: 'Generar ruta' }).click()

  await expect(page.getByText('Ruta generada correctamente')).toBeVisible({ timeout: 90_000 })
})

test('supervisor aprueba una ruta pendiente', async ({ page }) => {
  await login(page, DEMO_USERS.supervisor)
  await page.goto('/rutas')

  await page.getByLabel('Estado').first().selectOption('PendingApproval')
  await expect(page.locator('tbody tr').first()).toBeVisible()

  // A delivery person cannot have two approved routes on the same date, so try the
  // pending routes until one is approvable. The outcome is read from the API response:
  // the conflict alert of one attempt stays on screen while the next one runs.
  let approved = false

  for (let index = 0; !approved; index++) {
    // The list refreshes after each review, so the rows are queried again every time.
    const rows = page.locator('tbody tr')
    if (index >= (await rows.count())) break

    await rows.nth(index).click()
    await expect(page.getByRole('heading', { name: 'Revisión de la ruta' })).toBeVisible()

    const review = page.waitForResponse(
      (response) => response.url().includes('/routes/add-review') && response.request().method() === 'POST',
    )
    await page.getByRole('button', { name: 'Aprobar' }).click()
    approved = (await review).ok()
  }

  expect(approved, 'no pending route could be approved').toBe(true)
})

test('repartidor registra una entrega', async ({ page }) => {
  await login(page, DEMO_USERS.delivery)
  await page.goto('/rutas')

  // The list is loaded asynchronously: wait for it before counting.
  const complete = page.getByRole('button', { name: 'Entrega completada' })
  await expect(complete.first()).toBeVisible()
  const before = await complete.count()

  await complete.first().click()

  await expect(complete).toHaveCount(before - 1)
})

test('repartidor registra una incidencia', async ({ page }) => {
  await login(page, DEMO_USERS.delivery)
  await page.goto('/rutas')

  const incident = page.getByRole('button', { name: 'Registrar incidencia' })
  await expect(incident.first()).toBeVisible()
  const total = await incident.count()

  // Some stops cannot take a failed attempt (e.g. an already resolved rescheduling),
  // so try stops until one is accepted.
  let saved = false
  for (let index = 0; index < total && !saved; index++) {
    await incident.nth(index).click()
    const dialog = page.getByRole('dialog')
    await dialog.locator('textarea').fill('Incidencia E2E: dirección no encontrada.')
    await dialog.getByRole('button', { name: 'Guardar incidencia' }).click()

    saved = await dialog
      .waitFor({ state: 'detached', timeout: 5_000 })
      .then(() => true)
      .catch(() => false)

    if (!saved) {
      await dialog.getByRole('button', { name: 'Cancelar' }).click()
    }
  }

  expect(saved, 'no stop accepted an incident').toBe(true)
})

test('reportes consultan y exportan', async ({ page }) => {
  test.setTimeout(240_000)
  await login(page, DEMO_USERS.coordinator)
  await page.goto('/reportes')

  await expect(page.locator('main').getByRole('heading', { name: 'Reportes' })).toBeVisible()

  const selector = page.getByLabel('Reporte a consultar')
  const options = await selector.locator('option').evaluateAll((nodes) =>
    nodes.map((node) => (node as HTMLOptionElement).value).filter(Boolean),
  )

  for (const option of options) {
    await selector.selectOption(option)
    await expect(page.getByText('No se pudo cargar el reporte.')).toHaveCount(0)
  }

  const download = page.waitForEvent('download', { timeout: 120_000 })
  await page.getByRole('button', { name: 'Exportar PDF' }).click()
  expect((await download).suggestedFilename()).toMatch(/\.pdf$/)
})

test('reprogramación: el repartidor solicita y el coordinador resuelve', async ({ page }) => {
  await login(page, DEMO_USERS.delivery)
  await page.goto('/reprogramaciones')

  const reason = `Reprogramación E2E ${Date.now()}`
  const form = page.locator('form').filter({ hasText: 'Solicitar reprogramación' })

  const coordinator = form.getByLabel('Coordinador resolutor')
  const anaValue = await coordinator.locator('option', { hasText: 'ana@demo.dev' }).getAttribute('value')
  const routeSelect = form.getByLabel('Ruta')
  const orderSelect = form.getByLabel('Pedido')

  // Not every order can be rescheduled (delivered ones cannot), so walk the routes
  // and orders until the API accepts one.
  let sent = false
  const routeCount = await routeSelect.locator('option').count()
  for (let route = 1; route < routeCount && !sent; route++) {
    await routeSelect.selectOption({ index: route })
    const orderCount = await orderSelect.locator('option').count()
    for (let order = 1; order < orderCount && !sent; order++) {
      await orderSelect.selectOption({ index: order })
      await coordinator.selectOption(anaValue!)
      await form.getByLabel('Motivo').fill(reason)

      const response = page.waitForResponse(
        (r) => r.url().includes('/reschedulings') && r.request().method() === 'POST',
      )
      await form.getByRole('button', { name: 'Enviar solicitud' }).click()
      sent = (await response).ok()
    }
  }

  expect(sent, 'no route/order could be rescheduled').toBe(true)
  await expect(page.getByText('Solicitud de reprogramación enviada')).toBeVisible()

  // The coordinator chosen in the form is the only one who can resolve it.
  await page.context().clearCookies()
  await page.evaluate(() => localStorage.clear())
  await login(page, DEMO_USERS.coordinator)
  await page.goto('/reprogramaciones')

  const request = page.locator('section div.divide-y > div').filter({ hasText: reason })
  await expect(request).toBeVisible()

  page.once('dialog', (dialog) => dialog.accept())
  await request.getByRole('button', { name: 'Reasignar' }).click()

  await expect(page.getByText('Solicitud resuelta correctamente')).toBeVisible()
})

test('administrador cambia y restaura un rol', async ({ page }) => {
  await login(page, DEMO_USERS.administrator)
  await page.goto('/admin')

  const row = page.locator('tbody tr').filter({ hasText: 'laura@demo.dev' })
  await expect(row).toBeVisible()

  await row.getByRole('combobox').selectOption('LogisticsCoordinator')
  await row.getByRole('button', { name: 'Guardar' }).click()
  await expect(row.locator('td').nth(1)).toContainText('Coordinador logístico')

  await row.getByRole('combobox').selectOption('DeliveryPerson')
  await row.getByRole('button', { name: 'Guardar' }).click()
  await expect(row.locator('td').nth(1)).toContainText('Repartidor')
})

test('supervisor rechaza una ruta con observación', async ({ page }) => {
  await login(page, DEMO_USERS.supervisor)
  await page.goto('/rutas')

  await page.getByLabel('Estado').first().selectOption('PendingApproval')
  const rows = page.locator('tbody tr')
  await rows.first().click()

  await expect(page.getByRole('heading', { name: 'Revisión de la ruta' })).toBeVisible()
  await page.locator('#route-review-observation').fill('Rechazo E2E: revisar la carga antes de salir.')
  await page.getByLabel('Criterio para re-confección (obligatorio al rechazar)').selectOption({ index: 1 })
  await page.getByRole('button', { name: 'Rechazar' }).click()

  // Rejecting reconfigures the route, so the backend regenerates it before answering.
  await expect(page.getByText('Revisión registrada correctamente')).toBeVisible({ timeout: 90_000 })
})

test('administrador crea un centro', async ({ page }) => {
  await login(page, DEMO_USERS.administrator)
  await page.goto('/centros')

  await page.getByRole('button', { name: 'Nuevo centro' }).click()
  const form = page.locator('form').filter({ hasText: 'Registrar centro' })

  const name = `Centro E2E ${Date.now()}`
  await form.getByLabel('Nombre').fill(name)
  await form.getByLabel('Programa logístico').fill('Programa E2E')
  await form.getByLabel('Latitud').fill('23.13')
  await form.getByLabel('Longitud').fill('-82.38')
  await form.locator('fieldset input[type="checkbox"]').first().check()
  await form.getByRole('button', { name: 'Registrar centro' }).click()

  await expect(page.getByText('Centro guardado correctamente')).toBeVisible()
  await expect(page.getByText(name)).toBeVisible()
})
