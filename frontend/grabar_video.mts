/**
 * grabar_video.ts
 * Graba todas las escenas del sistema Smart Routes con Playwright.
 * Genera clips individuales en /tmp/sr-clips/ y luego los une en un mp4 final.
 *
 * Uso:
 *   npx ts-node --esm grabar_video.ts
 *   o ejecutado desde el runner (ver grabar_video.sh)
 */

import { chromium, type Page, type BrowserContext } from '@playwright/test'
import { createHmac } from 'node:crypto'
import { mkdirSync } from 'node:fs'
import { execSync } from 'node:child_process'
import path from 'node:path'

const BASE_URL = process.env.E2E_BASE_URL ?? 'http://localhost:5174'
const CLIPS_DIR = process.env.CLIPS_DIR ?? '/tmp/sr-clips'
const FINAL_DIR = process.env.FINAL_DIR ?? '/home/jorge/Desktop/School/Data_Base/Smart-Routes-docs/video-final'

mkdirSync(CLIPS_DIR, { recursive: true })
mkdirSync(FINAL_DIR, { recursive: true })

// ── credenciales demo ─────────────────────────────────────────────────────────
const USERS = {
  coordinator:  { email: 'ana@demo.dev',    password: 'Password123!' },
  supervisor:   { email: 'sofia@demo.dev',  password: 'Password123!', totpSecret: 'JBSWY3DPEHPK3PXP' },
  delivery:     { email: 'marco@demo.dev',  password: 'Password123!' },
  administrator:{ email: 'carlos@demo.dev', password: 'Password123!' },
}

// ── TOTP ──────────────────────────────────────────────────────────────────────
function base32Decode(input: string): Buffer {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'
  let bits = 0, value = 0
  const bytes: number[] = []
  for (const char of input.replace(/=+$/, '').toUpperCase()) {
    const index = alphabet.indexOf(char)
    if (index === -1) throw new Error(`Invalid base32 char: ${char}`)
    value = (value << 5) | index
    bits += 5
    if (bits >= 8) { bits -= 8; bytes.push((value >>> bits) & 0xff) }
  }
  return Buffer.from(bytes)
}
function totp(secret: string, at = Date.now()): string {
  const counter = Math.floor(at / 1000 / 30)
  const message = Buffer.alloc(8)
  message.writeUInt32BE(Math.floor(counter / 2 ** 32), 0)
  message.writeUInt32BE(counter >>> 0, 4)
  const hmac = createHmac('sha1', base32Decode(secret)).update(message).digest()
  const offset = hmac[hmac.length - 1] & 0x0f
  const code = ((hmac[offset] & 0x7f) << 24) | (hmac[offset + 1] << 16) |
               (hmac[offset + 2] << 8) | hmac[offset + 3]
  return String(code % 1_000_000).padStart(6, '0')
}

// ── login ─────────────────────────────────────────────────────────────────────
async function login(page: Page, user: typeof USERS.coordinator & { totpSecret?: string }) {
  await page.addInitScript(() => localStorage.setItem('smart-routes.language', 'es'))
  await page.goto(`${BASE_URL}/login`)
  await page.waitForLoadState('networkidle')
  await page.locator('input[type="email"]').fill(user.email)
  await page.locator('input[type="password"]').fill(user.password)
  await page.locator('form button[type="submit"]').click()
  if (user.totpSecret) {
    await page.waitForURL('**/two-factor', { timeout: 10_000 })
    const code = totp(user.totpSecret)
    const digits = page.locator('input[inputmode="numeric"]')
    for (let i = 0; i < code.length; i++) await digits.nth(i).fill(code[i])
    await page.locator('form button[type="submit"]').click()
  }
  // After login the app may redirect to '/' or another protected route
  await page.waitForURL((url) => !url.pathname.startsWith('/login') && !url.pathname.startsWith('/two-factor'), { timeout: 20_000 })
  await page.waitForLoadState('networkidle')
}

// ── grabador de clip ──────────────────────────────────────────────────────────
async function newContext(browser: Awaited<ReturnType<typeof chromium.launch>>) {
  return browser.newContext({
    viewport: { width: 1440, height: 900 },
    recordVideo: { dir: CLIPS_DIR, size: { width: 1440, height: 900 } },
    locale: 'es',
  })
}

async function saveClip(context: BrowserContext, name: string) {
  const pages = context.pages()
  const clip = await pages[pages.length - 1].video()?.path()
  await context.close()   // flushed after close
  if (clip) {
    const dest = path.join(CLIPS_DIR, `${name}.webm`)
    execSync(`mv "${clip}" "${dest}"`)
    console.log(`  ✓ ${name}.webm`)
    return dest
  }
  return null
}

// ═══════════════════════════════════════════════════════════════════════════════
// ESCENAS
// ═══════════════════════════════════════════════════════════════════════════════
const browser = await chromium.launch({ headless: true })
const clips: string[] = []

// ── 1. ARRANQUE: consola → login → dashboard ──────────────────────────────────
console.log('\n[1/10] Pantalla de login y dashboard coordinador')
{
  const ctx = await newContext(browser)
  const page = await ctx.newPage()
  await login(page, USERS.coordinator)
  await page.waitForTimeout(2500)
  // recorre el dashboard despacio
  await page.mouse.move(720, 450)
  await page.waitForTimeout(1500)
  const clip = await saveClip(ctx, '01-login-dashboard-coordinador')
  if (clip) clips.push(clip)
}

// ── 2. ROLES: 4 contextos independientes, se muestra un clip por rol ──────────
console.log('\n[2/10] Roles en paralelo (4 contextos separados)')
{
  // Usamos 4 contextos independientes para evitar conflictos de sesión
  const roles = [
    { label: 'coordinador', user: USERS.coordinator },
    { label: 'supervisor',  user: USERS.supervisor },
    { label: 'repartidor',  user: USERS.delivery },
    { label: 'admin',       user: USERS.administrator },
  ]
  for (const { label, user } of roles) {
    const ctx = await newContext(browser)
    const page = await ctx.newPage()
    await login(page, user)
    await page.waitForTimeout(1500)
    // navega al primer elemento del menú lateral
    const firstLink = page.locator('aside nav a').first()
    if (await firstLink.count() > 0) {
      await firstLink.click()
      await page.waitForLoadState('networkidle')
      await page.waitForTimeout(1000)
    }
    const clip = await saveClip(ctx, `02-rol-${label}`)
    if (clip) clips.push(clip)
  }
}

// ── 3. FLUJO COORDINADOR: registrar pedido ────────────────────────────────────
console.log('\n[3/10] Registrar pedido (coordinador)')
{
  const ctx = await newContext(browser)
  const page = await ctx.newPage()
  await login(page, USERS.coordinator)
  await page.goto(`${BASE_URL}/pedidos`)
  await page.waitForLoadState('networkidle')
  await page.waitForTimeout(800)

  await page.getByRole('button', { name: 'Nuevo pedido' }).click()
  const form = page.locator('form').filter({ hasText: 'Registrar pedido' })
  await form.waitFor({ timeout: 8_000 })

  const now = Date.now()
  const today = new Date().toISOString().slice(0, 10)
  const tom   = new Date(Date.now() + 86_400_000).toISOString().slice(0, 10)

  await form.getByLabel('Descripción').fill(`Demo Video ${now}`)
  await page.waitForTimeout(400)
  await form.getByLabel('Tipo de entrega').selectOption({ index: 1 })
  await form.getByLabel('Prioridad').selectOption({ index: 1 })
  await form.getByLabel('Peso (kg)').fill('3.0')
  await form.getByLabel('Fecha de entrada').fill(today)
  await form.getByLabel('Fecha límite').fill(`${tom}T18:00`)
  // wait for centers to load before selecting
  await page.waitForTimeout(1000)
  await form.getByLabel('Centro de distribución').selectOption({ index: 1 })
  await page.waitForTimeout(600)

  await form.getByRole('button', { name: 'Nueva dirección' }).click()
  await page.waitForTimeout(500)
  await form.getByLabel('Dirección').fill(`Calle Video ${now}`)
  // wait for zones to load
  await page.waitForTimeout(1000)
  await form.getByLabel('Zona').selectOption({ index: 1 })
  await page.waitForTimeout(500)

  await form.getByRole('button', { name: 'Registrar pedido' }).click()
  await page.getByText('Pedido registrado correctamente').waitFor({ timeout: 30_000 }).catch((e) => console.warn('  ⚠ Toast no apareció:', e.message.split('\n')[0]))
  await page.waitForTimeout(1500)
  const clip = await saveClip(ctx, '03-registrar-pedido')
  if (clip) clips.push(clip)
}

// ── 4. VALIDACIONES / CONTROL DE ERRORES ──────────────────────────────────────
console.log('\n[4/10] Validaciones y control de errores')
{
  const ctx = await newContext(browser)
  const page = await ctx.newPage()
  await login(page, USERS.coordinator)
  await page.goto(`${BASE_URL}/pedidos`)
  await page.waitForLoadState('networkidle')

  await page.getByRole('button', { name: 'Nuevo pedido' }).click()
  const form = page.locator('form').filter({ hasText: 'Registrar pedido' })

  // intentar enviar vacío → mostrar errores de validación HTML5
  await form.getByRole('button', { name: 'Registrar pedido' }).click()
  await page.waitForTimeout(1500)

  // poner un peso inválido
  await form.getByLabel('Peso (kg)').fill('-5')
  await page.waitForTimeout(600)
  await form.getByRole('button', { name: 'Registrar pedido' }).click()
  await page.waitForTimeout(1500)

  // correcto para cerrar el formulario limpiamente
  const today = new Date().toISOString().slice(0, 10)
  const tom   = new Date(Date.now() + 86_400_000).toISOString().slice(0, 10)
  await form.getByLabel('Descripción').fill('Pedido validación')
  await form.getByLabel('Tipo de entrega').selectOption({ index: 1 })
  await form.getByLabel('Prioridad').selectOption({ index: 1 })
  await form.getByLabel('Peso (kg)').fill('1')
  await form.getByLabel('Fecha de entrada').fill(today)
  await form.getByLabel('Fecha límite').fill(`${tom}T18:00`)
  await form.getByLabel('Centro de distribución').selectOption({ index: 1 })
  await form.getByRole('button', { name: 'Nueva dirección' }).click()
  await form.getByLabel('Dirección').fill('Calle Validación 1')
  await form.getByLabel('Zona').selectOption({ index: 1 })
  await form.getByRole('button', { name: 'Registrar pedido' }).click()
  await page.getByText('Pedido registrado correctamente').waitFor({ timeout: 30_000 }).catch((e) => console.warn('  ⚠ Toast validación no apareció:', e.message.split('\n')[0]))
  await page.waitForTimeout(1000)
  const clip = await saveClip(ctx, '04-validaciones')
  if (clip) clips.push(clip)
}

// ── 5. GENERAR RUTA ───────────────────────────────────────────────────────────
console.log('\n[5/10] Generar ruta (puede tardar ~90s por geocodificación)')
{
  const ctx = await newContext(browser)
  const page = await ctx.newPage()
  await login(page, USERS.coordinator)
  await page.goto(`${BASE_URL}/rutas`)
  await page.waitForLoadState('networkidle')
  await page.waitForTimeout(800)

  await page.getByRole('button', { name: 'Generar ruta' }).click()
  const form = page.locator('form').filter({ hasText: 'Generar nueva ruta' })
  const today = new Date().toISOString().slice(0, 10)

  await form.getByLabel('Fecha programada').fill(`${today}T09:00`)
  const center = form.getByLabel('Centro de distribución')
  const centerVal = await center.locator('option', { hasText: 'Centro Habana' }).getAttribute('value').catch(() => null)
  if (centerVal) await center.selectOption(centerVal)
  else await center.selectOption({ index: 1 })

  const dp = form.getByLabel('Repartidor')
  const marcoVal = await dp.locator('option', { hasText: 'Marco' }).getAttribute('value').catch(() => null)
  if (marcoVal) await dp.selectOption(marcoVal)
  else await dp.selectOption({ index: 1 })

  await form.getByLabel('Criterio de equilibrio').selectOption({ index: 1 })
  await page.waitForTimeout(500)
  await form.getByRole('button', { name: 'Generar ruta' }).click()

  // Espera hasta 90 s (geocodificación + OSRM)
  try {
    await page.getByText('Ruta generada correctamente').waitFor({ timeout: 90_000 })
    await page.waitForTimeout(1500)
  } catch {
    console.warn('  ⚠ Ruta no confirmada en 90s, continuando...')
    await page.waitForTimeout(2000)
  }
  const clip = await saveClip(ctx, '05-generar-ruta')
  if (clip) clips.push(clip)
}

// ── 6. SUPERVISOR: aprobar y rechazar ruta ────────────────────────────────────
console.log('\n[6/10] Supervisor aprueba / rechaza ruta')
{
  const ctx = await newContext(browser)
  const page = await ctx.newPage()
  await login(page, USERS.supervisor)
  await page.goto(`${BASE_URL}/rutas`)
  await page.waitForLoadState('networkidle')
  await page.waitForTimeout(800)

  // filtrar por pendientes
  const estadoSel = page.getByLabel('Estado').first()
  await estadoSel.selectOption('PendingApproval').catch(() => {})
  await page.waitForTimeout(800)

  const rows = page.locator('tbody tr')
  const count = await rows.count()
  if (count > 0) {
    await rows.first().click()
    await page.getByRole('heading', { name: 'Revisión de la ruta' }).waitFor({ timeout: 10_000 })
    await page.waitForTimeout(1000)
    // rechazo con observación
    await page.locator('#route-review-observation').fill('Demo: revisar carga antes de salir.').catch(() => {})
    const criterio = page.getByLabel('Criterio para re-confección (obligatorio al rechazar)')
    await criterio.selectOption({ index: 1 }).catch(() => {})
    await page.waitForTimeout(500)
    await page.getByRole('button', { name: 'Rechazar' }).click()
    await page.getByText('Revisión registrada correctamente').waitFor({ timeout: 90_000 }).catch(() => {})
    await page.waitForTimeout(1500)
  }
  const clip = await saveClip(ctx, '06-supervisor-revision')
  if (clip) clips.push(clip)
}

// ── 7. REPARTIDOR: entrega e incidencia ───────────────────────────────────────
console.log('\n[7/10] Repartidor registra entrega e incidencia')
{
  const ctx = await newContext(browser)
  const page = await ctx.newPage()
  await login(page, USERS.delivery)
  await page.goto(`${BASE_URL}/rutas`)
  await page.waitForLoadState('networkidle')
  await page.waitForTimeout(1000)

  const complete = page.getByRole('button', { name: 'Entrega completada' })
  const incident = page.getByRole('button', { name: 'Registrar incidencia' })

  if (await complete.count() > 0) {
    await complete.first().click()
    await page.waitForTimeout(1500)
  }
  if (await incident.count() > 0) {
    await incident.first().click()
    const dialog = page.getByRole('dialog')
    await dialog.locator('textarea').fill('Incidencia demo: dirección no encontrada.')
    await page.waitForTimeout(500)
    await dialog.getByRole('button', { name: 'Guardar incidencia' }).click()
    await dialog.waitFor({ state: 'detached', timeout: 8_000 }).catch(() => {})
    await page.waitForTimeout(1000)
  }
  const clip = await saveClip(ctx, '07-repartidor-entregas')
  if (clip) clips.push(clip)
}

// ── 8. REPORTES Y EXPORTACIÓN ─────────────────────────────────────────────────
console.log('\n[8/10] Reportes y exportación a PDF')
{
  const ctx = await newContext(browser)
  const page = await ctx.newPage()
  await login(page, USERS.coordinator)
  await page.goto(`${BASE_URL}/reportes`)
  await page.waitForLoadState('networkidle')
  await page.waitForTimeout(1000)

  const selector = page.getByLabel('Reporte a consultar')
  const options = await selector.locator('option').evaluateAll((nodes) =>
    nodes.map((n) => (n as HTMLOptionElement).value).filter(Boolean),
  )

  for (const opt of options.slice(0, 3)) {
    await selector.selectOption(opt)
    await page.waitForTimeout(1200)
  }

  // exportar PDF
  const download = page.waitForEvent('download', { timeout: 60_000 })
  await page.getByRole('button', { name: 'Exportar PDF' }).click()
  const dl = await download
  const pdfPath = `${FINAL_DIR}/reporte-exportado-demo.pdf`
  await dl.saveAs(pdfPath)
  console.log(`  ✓ PDF guardado en ${pdfPath}`)
  await page.waitForTimeout(1500)
  const clip = await saveClip(ctx, '08-reportes-exportacion')
  if (clip) clips.push(clip)
}

// ── 9. REPROGRAMACIÓN ─────────────────────────────────────────────────────────
console.log('\n[9/10] Reprogramación: repartidor solicita, coordinador resuelve')
{
  const ctx = await newContext(browser)
  const page = await ctx.newPage()
  await login(page, USERS.delivery)
  await page.goto(`${BASE_URL}/reprogramaciones`)
  await page.waitForLoadState('networkidle')
  await page.waitForTimeout(800)

  const reason = `Reprogramación Demo ${Date.now()}`
  const form = page.locator('form').filter({ hasText: 'Solicitar reprogramación' })
  const coordinator = form.getByLabel('Coordinador resolutor')
  const anaVal = await coordinator.locator('option', { hasText: 'ana@demo.dev' }).getAttribute('value').catch(() => null)
  const routeSelect = form.getByLabel('Ruta')
  const orderSelect = form.getByLabel('Pedido')

  let sent = false
  const routeCount = await routeSelect.locator('option').count()
  for (let r = 1; r < routeCount && !sent; r++) {
    await routeSelect.selectOption({ index: r })
    const orderCount = await orderSelect.locator('option').count()
    for (let o = 1; o < orderCount && !sent; o++) {
      await orderSelect.selectOption({ index: o })
      if (anaVal) await coordinator.selectOption(anaVal)
      await form.getByLabel('Motivo').fill(reason)
      const resp = page.waitForResponse((r) => r.url().includes('/reschedulings') && r.request().method() === 'POST')
      await form.getByRole('button', { name: 'Enviar solicitud' }).click()
      sent = (await resp).ok()
    }
  }

  if (sent) {
    await page.getByText('Solicitud de reprogramación enviada').waitFor({ timeout: 10_000 }).catch(() => {})
    await page.waitForTimeout(1000)
    // coordinador resuelve
    await page.context().clearCookies()
    await page.evaluate(() => localStorage.clear())
    await login(page, USERS.coordinator)
    await page.goto(`${BASE_URL}/reprogramaciones`)
    await page.waitForLoadState('networkidle')
    await page.waitForTimeout(800)
    const request = page.locator('section div.divide-y > div').filter({ hasText: reason })
    if (await request.count() > 0) {
      page.once('dialog', (d) => d.accept())
      await request.getByRole('button', { name: 'Reasignar' }).click()
      await page.getByText('Solicitud resuelta correctamente').waitFor({ timeout: 10_000 }).catch(() => {})
      await page.waitForTimeout(1500)
    }
  }
  const clip = await saveClip(ctx, '09-reprogramacion')
  if (clip) clips.push(clip)
}

// ── 10. ADMINISTRADOR + SEGURIDAD (2FA) ───────────────────────────────────────
console.log('\n[10/10] Administrador gestiona roles + login 2FA del supervisor')
{
  const ctx = await newContext(browser)
  const page = await ctx.newPage()
  await login(page, USERS.administrator)
  await page.goto(`${BASE_URL}/admin`)
  await page.waitForLoadState('networkidle')
  await page.waitForTimeout(1000)

  const row = page.locator('tbody tr').filter({ hasText: 'laura@demo.dev' })
  if (await row.count() > 0) {
    await row.getByRole('combobox').selectOption('LogisticsCoordinator')
    await row.getByRole('button', { name: 'Guardar' }).click()
    await page.waitForTimeout(1000)
    await row.getByRole('combobox').selectOption('DeliveryPerson')
    await row.getByRole('button', { name: 'Guardar' }).click()
    await page.waitForTimeout(1000)
  }

  // muestra perfil de supervisor con 2FA activo
  await page.context().clearCookies()
  await page.evaluate(() => localStorage.clear())
  await login(page, USERS.supervisor)
  await page.goto(`${BASE_URL}/perfil`)
  await page.waitForLoadState('networkidle')
  await page.waitForTimeout(2000)
  const clip = await saveClip(ctx, '10-admin-seguridad')
  if (clip) clips.push(clip)
}

await browser.close()

// ═══════════════════════════════════════════════════════════════════════════════
// UNIR CLIPS CON FFMPEG
// ═══════════════════════════════════════════════════════════════════════════════
console.log('\n\nUniendo clips con ffmpeg...')
console.log('Clips encontrados:', clips)

const listFile = `${CLIPS_DIR}/lista.txt`
import { writeFileSync } from 'node:fs'

// convertir webm → mp4 y normalizar resolución/fps
const mp4Clips: string[] = []
for (const clip of clips) {
  const mp4 = clip.replace('.webm', '.mp4')
  execSync(
    `ffmpeg -y -i "${clip}" -vf "scale=1440:900:force_original_aspect_ratio=decrease,pad=1440:900:(ow-iw)/2:(oh-ih)/2" -r 30 -c:v libx264 -preset fast -crf 22 -c:a aac "${mp4}"`,
    { stdio: 'inherit' },
  )
  mp4Clips.push(mp4)
}

writeFileSync(listFile, mp4Clips.map((f) => `file '${f}'`).join('\n'))

const finalPath = `${FINAL_DIR}/smart-routes-completo.mp4`
execSync(
  `ffmpeg -y -f concat -safe 0 -i "${listFile}" -c:v libx264 -preset fast -crf 22 -c:a aac "${finalPath}"`,
  { stdio: 'inherit' },
)

console.log(`\n✅ Video final: ${finalPath}`)
