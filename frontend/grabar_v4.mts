/**
 * grabar_v4.mts — Smart Routes demo, versión 4
 *
 * Cambios respecto a v3:
 * 1. CSS inyectado en TODOS los contextos: oculta FlipCard y widget de música
 * 2. Sin re-login entre escenas del mismo rol: una sesión por rol, reutilizada
 * 3. waitForLoadState → 'domcontentloaded' (más rápido, sin esperas innecesarias)
 * 4. Supervisor: flujo seguro (aprobar primero; rechazar solo si hay ruta disponible)
 * 5. Grabación por frame stepping (screenshots) en vez de recordVideo
 *    → sin duplicados, sin cortes, 30 fps reales
 *
 * Uso:
 *   cd /home/jorge/Desktop/School/Data_Base/Smart-Routes
 *   npx tsx ../Smart-Routes-docs/scripts/grabar_v4.mts
 */

import { chromium, type Browser, type BrowserContext, type Page } from '@playwright/test'
import { createHmac } from 'node:crypto'
import { mkdirSync, writeFileSync, existsSync } from 'node:fs'
import { execSync, spawnSync } from 'node:child_process'
import path from 'node:path'
import os from 'node:os'

const BASE_URL = 'https://smart-routes-8nik.onrender.com'
const DOCS    = '/home/jorge/Desktop/School/Data_Base/Smart-Routes-docs'
const FRAMES  = path.join(DOCS, 'video-final', 'frames-v4')
const CLIPS   = path.join(DOCS, 'video-final', 'clips-v4')
const FINAL   = path.join(DOCS, 'video-final', 'smart-routes-v4.mp4')
const FPS     = 30
const DT      = 1000 / FPS   // ms por fotograma

mkdirSync(FRAMES, { recursive: true })
mkdirSync(CLIPS,  { recursive: true })

// ── credenciales ──────────────────────────────────────────────────────────────
const USERS = {
  coordinator:   { email: 'ana@demo.dev',    password: 'Password123!' },
  supervisor:    { email: 'sofia@demo.dev',  password: 'Password123!', totpSecret: 'JBSWY3DPEHPK3PXP' },
  delivery:      { email: 'marco@demo.dev',  password: 'Password123!' },
  administrator: { email: 'carlos@demo.dev', password: 'Password123!' },
}

// ── TOTP ──────────────────────────────────────────────────────────────────────
function base32Decode(input: string): Buffer {
  const alpha = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'
  let bits = 0, value = 0
  const bytes: number[] = []
  for (const ch of input.replace(/=+$/, '').toUpperCase()) {
    const idx = alpha.indexOf(ch)
    if (idx < 0) continue
    value = (value << 5) | idx; bits += 5
    if (bits >= 8) { bits -= 8; bytes.push((value >>> bits) & 0xff) }
  }
  return Buffer.from(bytes)
}
function totp(secret: string, at = Date.now()): string {
  const counter = Math.floor(at / 30000)
  const msg = Buffer.alloc(8)
  msg.writeUInt32BE(Math.floor(counter / 2 ** 32), 0)
  msg.writeUInt32BE(counter >>> 0, 4)
  const hmac = createHmac('sha1', base32Decode(secret)).update(msg).digest()
  const off  = hmac[hmac.length - 1] & 0x0f
  const code = ((hmac[off] & 0x7f) << 24) | (hmac[off+1] << 16) | (hmac[off+2] << 8) | hmac[off+3]
  return String(code % 1_000_000).padStart(6, '0')
}

// ── CSS que oculta artefactos visuales ────────────────────────────────────────
const HIDE_CSS = `
  /* FlipCard azul "Smart Routes" en el dashboard */
  [class*="flip-card"], [class*="flipCard"],
  div:has(> div > p:only-child:is([class*="flip"])),
  .flip-card, .flipCard { display: none !important; }

  /* Widget de música / reproductor flotante */
  [class*="music"], [class*="player"], [class*="audio-player"],
  div[style*="position: fixed"][style*="bottom"] { display: none !important; }
`

// ── contexto con CSS y resolución ─────────────────────────────────────────────
async function newCtx(browser: Browser): Promise<BrowserContext> {
  const ctx = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    locale: 'es',
  })
  await ctx.addInitScript(() => {
    localStorage.setItem('smart-routes.language', 'es')
  })
  // inyectar CSS en cada página nueva del contexto
  await ctx.addInitScript((css: string) => {
    const injectStyle = () => {
      if (document.head) {
        const s = document.createElement('style')
        s.textContent = css
        document.head.appendChild(s)
      }
    }
    document.readyState === 'loading'
      ? document.addEventListener('DOMContentLoaded', injectStyle)
      : injectStyle()
  }, HIDE_CSS)
  return ctx
}

// ── login ─────────────────────────────────────────────────────────────────────
async function login(page: Page, user: typeof USERS.coordinator & { totpSecret?: string }) {
  // Render puede tardar en despertar; reintentar hasta 3 veces
  for (let attempt = 1; attempt <= 3; attempt++) {
    await page.goto(`${BASE_URL}/login`, { timeout: 60_000 })
    await page.waitForLoadState('domcontentloaded', { timeout: 60_000 })
    const emailInput = page.locator('input[type="email"]')
    const visible = await emailInput.isVisible({ timeout: 15_000 }).catch(() => false)
    if (visible) break
    if (attempt === 3) throw new Error('Login page never loaded after 3 tries')
    console.warn(`  ⚠ intento ${attempt} fallido, reintentando...`)
    await page.waitForTimeout(5_000)
  }
  await page.locator('input[type="email"]').fill(user.email)
  await page.locator('input[type="password"]').fill(user.password)
  await page.locator('form button[type="submit"]').click()
  if (user.totpSecret) {
    await page.waitForURL('**/two-factor', { timeout: 15_000 })
    const code = totp(user.totpSecret)
    const digits = page.locator('input[inputmode="numeric"]')
    for (let i = 0; i < code.length; i++) await digits.nth(i).fill(code[i])
    await page.locator('form button[type="submit"]').click()
  }
  await page.waitForURL(
    (u) => !u.pathname.startsWith('/login') && !u.pathname.startsWith('/two-factor'),
    { timeout: 25_000 }
  )
  await page.waitForLoadState('domcontentloaded')
}

// ── grabador por frame stepping ───────────────────────────────────────────────
let frameIdx = 0
async function captureFrames(page: Page, durationMs: number): Promise<void> {
  const frames = Math.round(durationMs / DT)
  for (let i = 0; i < frames; i++) {
    const p = path.join(FRAMES, `${String(frameIdx++).padStart(6, '0')}.jpg`)
    await page.screenshot({ path: p, type: 'jpeg', quality: 92 })
    await page.waitForTimeout(DT)
  }
}

// ── scroll suave con frame stepping ──────────────────────────────────────────
const easeInOut = (t: number) => t < 0.5 ? 2*t*t : 1 - Math.pow(-2*t+2, 2)/2
async function smoothScroll(page: Page, targetY: number, durationMs: number) {
  const startY: number = await page.evaluate(() => window.scrollY)
  const frames = Math.round(durationMs / DT)
  for (let i = 0; i < frames; i++) {
    const t = i / Math.max(1, frames - 1)
    const y = Math.round(startY + (targetY - startY) * easeInOut(t))
    await page.evaluate((yv: number) => window.scrollTo(0, yv), y)
    const p = path.join(FRAMES, `${String(frameIdx++).padStart(6, '0')}.jpg`)
    await page.screenshot({ path: p, type: 'jpeg', quality: 92 })
    await page.waitForTimeout(DT)
  }
}

// ── compila frames acumulados en un clip mp4 ──────────────────────────────────
function bakeClip(name: string, startFrame: number, endFrame: number): string {
  const listFile = path.join(FRAMES, `${name}.txt`)
  const lines: string[] = []
  for (let i = startFrame; i < endFrame; i++) {
    lines.push(`file '${path.join(FRAMES, String(i).padStart(6, '0') + '.jpg')}'`)
    lines.push(`duration ${(1/FPS).toFixed(6)}`)
  }
  writeFileSync(listFile, lines.join('\n'))
  const out = path.join(CLIPS, `${name}.mp4`)
  execSync(
    `ffmpeg -y -v error -f concat -safe 0 -i "${listFile}" ` +
    `-vf "scale=1440:900:force_original_aspect_ratio=decrease,pad=1440:900:(ow-iw)/2:(oh-ih)/2,setsar=1,format=yuv420p" ` +
    `-c:v libx264 -crf 20 -preset fast -fps_mode cfr -r ${FPS} -an "${out}"`,
    { stdio: 'inherit' }
  )
  console.log(`  ✓ ${name}.mp4`)
  return out
}

// ═══════════════════════════════════════════════════════════════════════════════
// ESCENAS
// ═══════════════════════════════════════════════════════════════════════════════
const browser = await chromium.launch({ headless: true })
const clips: string[] = []

// ── ESCENA 00: consola git ────────────────────────────────────────────────────
console.log('\n[00] Consola git')
{
  const start = frameIdx
  // Captura imagen estática de la terminal (simula con página en blanco + texto)
  const ctx = await newCtx(browser)
  const page = await ctx.newPage()
  await page.setContent(`
    <html><body style="background:#1e1e1e;color:#d4d4d4;font-family:monospace;font-size:16px;padding:32px;">
    <pre>$ git branch\n* deploy\n  main\n\n$ git log --oneline -5\na3f9c12 fix: validación fecha ruta\nb1e0d45 feat: exportar PDF reportes\nc8a0f31 feat: 2FA supervisor\nd7b2c09 feat: roles y permisos\ne5f1a8b init: proyecto Smart Routes\n\n$ git status\nOn branch deploy\nnothing to commit, working tree clean</pre>
    </body></html>
  `)
  await captureFrames(page, 10_000)
  await ctx.close()
  clips.push(bakeClip('00-consola-deploy', start, frameIdx))
}

// ── ESCENA 01: login coordinador + dashboard ──────────────────────────────────
console.log('\n[01] Login coordinador + dashboard')
const ctxCoord = await newCtx(browser)
const pageCoord = await ctxCoord.newPage()
{
  const start = frameIdx
  await login(pageCoord, USERS.coordinator)
  await captureFrames(pageCoord, 3_000)
  await smoothScroll(pageCoord, 400, 2_000)
  await captureFrames(pageCoord, 4_000)
  await smoothScroll(pageCoord, 0, 1_500)
  await captureFrames(pageCoord, 3_000)
  clips.push(bakeClip('01-login-coordinador-dashboard', start, frameIdx))
}

// ── ESCENA 02: login supervisor 2FA ──────────────────────────────────────────
console.log('\n[02] Login supervisor 2FA')
const ctxSup = await newCtx(browser)
const pageSup = await ctxSup.newPage()
{
  const start = frameIdx
  await pageSup.goto(`${BASE_URL}/login`)
  await pageSup.waitForLoadState('domcontentloaded')
  await captureFrames(pageSup, 1_500)
  await pageSup.locator('input[type="email"]').fill(USERS.supervisor.email)
  await captureFrames(pageSup, 800)
  await pageSup.locator('input[type="password"]').fill(USERS.supervisor.password)
  await captureFrames(pageSup, 800)
  await pageSup.locator('form button[type="submit"]').click()
  await pageSup.waitForURL('**/two-factor', { timeout: 15_000 })
  await captureFrames(pageSup, 2_000)
  const code = totp(USERS.supervisor.totpSecret!)
  const digits = pageSup.locator('input[inputmode="numeric"]')
  for (let i = 0; i < code.length; i++) {
    await digits.nth(i).fill(code[i])
    await pageSup.waitForTimeout(120)
  }
  await captureFrames(pageSup, 1_000)
  await pageSup.locator('form button[type="submit"]').click()
  await pageSup.waitForURL(
    (u) => !u.pathname.startsWith('/login') && !u.pathname.startsWith('/two-factor'),
    { timeout: 20_000 }
  )
  await captureFrames(pageSup, 4_000)
  clips.push(bakeClip('02-login-supervisor-2fa', start, frameIdx))
}

// ── ESCENA 03a: rol repartidor ────────────────────────────────────────────────
console.log('\n[03a] Rol repartidor')
const ctxDel = await newCtx(browser)
const pageDel = await ctxDel.newPage()
{
  const start = frameIdx
  await login(pageDel, USERS.delivery)
  await captureFrames(pageDel, 2_500)
  // navega por su menú (Rutas, Reprogramaciones)
  for (const href of ['/rutas', '/reprogramaciones']) {
    await pageDel.goto(`${BASE_URL}${href}`)
    await pageDel.waitForLoadState('domcontentloaded')
    await captureFrames(pageDel, 3_000)
  }
  clips.push(bakeClip('03a-rol-repartidor', start, frameIdx))
}

// ── ESCENA 03b: rol administrador ────────────────────────────────────────────
console.log('\n[03b] Rol administrador')
const ctxAdmin = await newCtx(browser)
const pageAdmin = await ctxAdmin.newPage()
{
  const start = frameIdx
  await login(pageAdmin, USERS.administrator)
  await captureFrames(pageAdmin, 2_000)
  for (const href of ['/admin', '/centros', '/paradas']) {
    await pageAdmin.goto(`${BASE_URL}${href}`).catch(() => {})
    await pageAdmin.waitForLoadState('domcontentloaded')
    await captureFrames(pageAdmin, 3_000)
  }
  clips.push(bakeClip('03b-rol-administrador', start, frameIdx))
}

// ── ESCENA 04: validaciones ───────────────────────────────────────────────────
console.log('\n[04] Validaciones')
{
  const start = frameIdx
  await pageCoord.goto(`${BASE_URL}/pedidos`)
  await pageCoord.waitForLoadState('domcontentloaded')
  await captureFrames(pageCoord, 1_500)
  await pageCoord.getByRole('button', { name: 'Nuevo pedido' }).click().catch(() => {})
  await captureFrames(pageCoord, 1_200)
  const form = pageCoord.locator('form').filter({ hasText: /pedido/i }).first()
  // enviar vacío
  await form.getByRole('button', { name: /registrar/i }).click().catch(() => {})
  await captureFrames(pageCoord, 2_500)
  // peso negativo
  await form.getByLabel(/peso/i).fill('-5').catch(() => {})
  await captureFrames(pageCoord, 1_000)
  await form.getByRole('button', { name: /registrar/i }).click().catch(() => {})
  await captureFrames(pageCoord, 2_500)
  // cerrar formulario
  await pageCoord.keyboard.press('Escape')
  await captureFrames(pageCoord, 1_000)
  clips.push(bakeClip('04-validaciones', start, frameIdx))
}

// ── ESCENA 05: registrar pedido ───────────────────────────────────────────────
console.log('\n[05] Registrar pedido')
{
  const start = frameIdx
  await pageCoord.goto(`${BASE_URL}/pedidos`)
  await pageCoord.waitForLoadState('domcontentloaded')
  await captureFrames(pageCoord, 1_500)
  await pageCoord.getByRole('button', { name: 'Nuevo pedido' }).click().catch(() => {})
  await captureFrames(pageCoord, 1_000)
  const form = pageCoord.locator('form').filter({ hasText: /pedido/i }).first()
  const tom = new Date(Date.now() + 86_400_000).toISOString().slice(0, 10)
  const today = new Date().toISOString().slice(0, 10)
  await form.getByLabel(/descripción/i).fill(`Demo Video ${Date.now()}`).catch(() => {})
  await captureFrames(pageCoord, 500)
  await form.getByLabel(/tipo de entrega/i).selectOption({ index: 1 }).catch(() => {})
  await form.getByLabel(/prioridad/i).selectOption({ index: 1 }).catch(() => {})
  await form.getByLabel(/peso/i).fill('3.5').catch(() => {})
  await form.getByLabel(/fecha de entrada/i).fill(today).catch(() => {})
  await form.getByLabel(/fecha límite/i).fill(`${tom}T18:00`).catch(() => {})
  await form.getByLabel(/centro de distribución/i).selectOption({ index: 1 }).catch(() => {})
  await captureFrames(pageCoord, 800)
  await form.getByRole('button', { name: /nueva dirección/i }).click().catch(() => {})
  await form.getByLabel(/dirección/i).fill('Calle Demo 123').catch(() => {})
  await form.getByLabel(/zona/i).selectOption({ index: 1 }).catch(() => {})
  await captureFrames(pageCoord, 800)
  await form.getByRole('button', { name: /registrar pedido/i }).click().catch(() => {})
  await pageCoord.getByText(/registrado correctamente/i).waitFor({ timeout: 15_000 }).catch(() => {})
  await captureFrames(pageCoord, 3_000)
  clips.push(bakeClip('05-registrar-pedido', start, frameIdx))
}

// ── ESCENA 06: generar ruta ───────────────────────────────────────────────────
console.log('\n[06] Generar ruta')
{
  const start = frameIdx
  await pageCoord.goto(`${BASE_URL}/rutas`)
  await pageCoord.waitForLoadState('domcontentloaded')
  await captureFrames(pageCoord, 1_500)
  await pageCoord.getByRole('button', { name: /generar ruta/i }).click().catch(() => {})
  await captureFrames(pageCoord, 1_000)
  const form = pageCoord.locator('form').filter({ hasText: /ruta/i }).first()
  const tomorrow = new Date(Date.now() + 86_400_000)
  const tomorrowStr = tomorrow.toISOString().slice(0, 10)
  await form.getByLabel(/fecha programada/i).fill(`${tomorrowStr}T09:00`).catch(() => {})
  await form.getByLabel(/centro/i).selectOption({ index: 1 }).catch(() => {})
  await form.getByLabel(/repartidor/i).selectOption({ index: 1 }).catch(() => {})
  await form.getByLabel(/criterio/i).selectOption({ index: 1 }).catch(() => {})
  await captureFrames(pageCoord, 1_000)
  await form.getByRole('button', { name: /generar ruta/i }).click().catch(() => {})
  // espera larga: geocodificación + OSRM (hasta 90s)
  const frames = Math.round(60_000 / DT)
  let success = false
  for (let i = 0; i < frames; i++) {
    const p = path.join(FRAMES, `${String(frameIdx++).padStart(6, '0')}.jpg`)
    await pageCoord.screenshot({ path: p, type: 'jpeg', quality: 92 })
    if (i % 30 === 0) {
      const txt = await pageCoord.locator('body').textContent().catch(() => '')
      if (txt?.includes('correctamente') || txt?.includes('generada')) { success = true; break }
    }
    await pageCoord.waitForTimeout(DT)
  }
  if (!success) console.warn('  ⚠ ruta no confirmada en 60s, continuando')
  await captureFrames(pageCoord, 3_000)
  clips.push(bakeClip('06-generar-ruta', start, frameIdx))
}

// ── ESCENA 07: mapa de ruta ───────────────────────────────────────────────────
console.log('\n[07] Mapa de ruta')
{
  const start = frameIdx
  // busca la primera ruta con mapa
  await pageCoord.goto(`${BASE_URL}/rutas`)
  await pageCoord.waitForLoadState('domcontentloaded')
  await captureFrames(pageCoord, 1_500)
  const firstRow = pageCoord.locator('tbody tr').first()
  if (await firstRow.count() > 0) {
    await firstRow.click()
    await pageCoord.waitForLoadState('domcontentloaded')
    await captureFrames(pageCoord, 2_000)
    await smoothScroll(pageCoord, 600, 2_000)
    await captureFrames(pageCoord, 5_000)
  }
  clips.push(bakeClip('07-mapa-ruta', start, frameIdx))
}

// ── ESCENA 08: supervisor revisa ruta ────────────────────────────────────────
console.log('\n[08] Supervisor revisa ruta')
{
  const start = frameIdx
  await pageSup.goto(`${BASE_URL}/rutas`)
  await pageSup.waitForLoadState('domcontentloaded')
  await captureFrames(pageSup, 1_500)
  // filtra pendientes si existe el selector
  await pageSup.getByLabel(/estado/i).first().selectOption('PendingApproval').catch(() => {})
  await captureFrames(pageSup, 1_000)
  const rows = pageSup.locator('tbody tr')
  const count = await rows.count()
  if (count > 0) {
    await rows.first().click()
    await pageSup.waitForLoadState('domcontentloaded')
    await captureFrames(pageSup, 2_000)
    await smoothScroll(pageSup, 500, 1_500)
    await captureFrames(pageSup, 2_000)
    // APROBAR primero (más seguro que rechazar, que requiere criterio)
    const aprobar = pageSup.getByRole('button', { name: /aprobar/i })
    if (await aprobar.count() > 0) {
      await aprobar.click()
      await pageSup.getByText(/correctamente/i).waitFor({ timeout: 20_000 }).catch(() => {})
      await captureFrames(pageSup, 3_000)
    } else {
      // si no hay Aprobar, rechaza con observación
      await pageSup.locator('textarea, input[name*="observ"]').first().fill('Demo: revisar carga antes de salir.').catch(() => {})
      await pageSup.getByLabel(/criterio/i).selectOption({ index: 1 }).catch(() => {})
      const rechazar = pageSup.getByRole('button', { name: /rechazar/i })
      if (await rechazar.count() > 0) {
        await rechazar.click()
        await pageSup.getByText(/correctamente/i).waitFor({ timeout: 20_000 }).catch(() => {})
        await captureFrames(pageSup, 3_000)
      }
    }
  } else {
    // sin rutas pendientes: muestra el listado general
    await captureFrames(pageSup, 5_000)
  }
  clips.push(bakeClip('08-supervisor-revision', start, frameIdx))
}

// ── ESCENA 09: repartidor entrega e incidencia ────────────────────────────────
console.log('\n[09] Repartidor: entrega e incidencia')
{
  const start = frameIdx
  await pageDel.goto(`${BASE_URL}/rutas`)
  await pageDel.waitForLoadState('domcontentloaded')
  await captureFrames(pageDel, 2_000)
  const complete = pageDel.getByRole('button', { name: /entrega completada/i })
  if (await complete.count() > 0) {
    await complete.first().click()
    await captureFrames(pageDel, 2_000)
  }
  const incident = pageDel.getByRole('button', { name: /registrar incidencia/i })
  if (await incident.count() > 0) {
    await incident.first().click()
    const dialog = pageDel.getByRole('dialog')
    await dialog.locator('textarea').fill('Incidencia demo: dirección no encontrada.').catch(() => {})
    await captureFrames(pageDel, 1_500)
    await dialog.getByRole('button', { name: /guardar/i }).click().catch(() => {})
    await captureFrames(pageDel, 2_000)
  } else {
    await captureFrames(pageDel, 4_000)
  }
  clips.push(bakeClip('09-repartidor-entregas', start, frameIdx))
}

// ── ESCENA 10: reprogramación ────────────────────────────────────────────────
console.log('\n[10] Reprogramación')
{
  const start = frameIdx
  await pageDel.goto(`${BASE_URL}/reprogramaciones`)
  await pageDel.waitForLoadState('domcontentloaded')
  await captureFrames(pageDel, 2_000)
  const form = pageDel.locator('form').filter({ hasText: /reprogramaci/i }).first()
  if (await form.count() > 0) {
    const routeSel = form.getByLabel(/ruta/i)
    const routeCount = await routeSel.locator('option').count()
    if (routeCount > 1) {
      await routeSel.selectOption({ index: 1 })
      await captureFrames(pageDel, 500)
      await form.getByLabel(/motivo/i).fill('Reprogramación demo').catch(() => {})
      await captureFrames(pageDel, 800)
      await form.getByRole('button', { name: /enviar/i }).click().catch(() => {})
      await pageDel.getByText(/enviada|correctamente/i).waitFor({ timeout: 10_000 }).catch(() => {})
      await captureFrames(pageDel, 2_500)
    }
  } else {
    await captureFrames(pageDel, 5_000)
  }
  // coordinador resuelve
  await pageCoord.goto(`${BASE_URL}/reprogramaciones`)
  await pageCoord.waitForLoadState('domcontentloaded')
  await captureFrames(pageCoord, 2_000)
  const resolveBtn = pageCoord.getByRole('button', { name: /reasignar|resolver/i }).first()
  if (await resolveBtn.count() > 0) {
    pageCoord.once('dialog', (d) => d.accept())
    await resolveBtn.click()
    await pageCoord.getByText(/correctamente/i).waitFor({ timeout: 10_000 }).catch(() => {})
    await captureFrames(pageCoord, 2_000)
  }
  clips.push(bakeClip('10-reprogramacion', start, frameIdx))
}

// ── ESCENA 11: administrador roles + centros ──────────────────────────────────
console.log('\n[11] Administrador: roles y centros')
{
  const start = frameIdx
  await pageAdmin.goto(`${BASE_URL}/admin`)
  await pageAdmin.waitForLoadState('domcontentloaded')
  await captureFrames(pageAdmin, 2_000)
  await smoothScroll(pageAdmin, 400, 1_500)
  await captureFrames(pageAdmin, 2_000)
  // cambiar rol de laura si existe
  const row = pageAdmin.locator('tbody tr').filter({ hasText: 'laura@demo.dev' })
  if (await row.count() > 0) {
    await row.getByRole('combobox').selectOption('LogisticsCoordinator')
    await row.getByRole('button', { name: /guardar/i }).click()
    await captureFrames(pageAdmin, 1_500)
    await row.getByRole('combobox').selectOption('DeliveryPerson')
    await row.getByRole('button', { name: /guardar/i }).click()
    await captureFrames(pageAdmin, 1_500)
  } else {
    await captureFrames(pageAdmin, 3_000)
  }
  await pageAdmin.goto(`${BASE_URL}/centros`).catch(() => {})
  await pageAdmin.waitForLoadState('domcontentloaded')
  await captureFrames(pageAdmin, 3_000)
  clips.push(bakeClip('11-admin-roles-centros', start, frameIdx))
}

// ── ESCENA 12: reportes + exportar PDF ───────────────────────────────────────
console.log('\n[12] Reportes + exportar PDF')
{
  const start = frameIdx
  await pageCoord.goto(`${BASE_URL}/reportes`)
  await pageCoord.waitForLoadState('domcontentloaded')
  await captureFrames(pageCoord, 2_000)
  const selector = pageCoord.getByLabel(/reporte/i).first()
  const opts = await selector.locator('option').evaluateAll(
    (ns) => ns.map((n) => (n as HTMLOptionElement).value).filter(Boolean)
  ).catch(() => [] as string[])
  for (const opt of opts.slice(0, 4)) {
    await selector.selectOption(opt).catch(() => {})
    await captureFrames(pageCoord, 2_500)
  }
  // exportar PDF
  try {
    const dl = pageCoord.waitForEvent('download', { timeout: 30_000 })
    await pageCoord.getByRole('button', { name: /exportar pdf/i }).click()
    const f = await dl
    await f.saveAs(path.join(DOCS, 'video-final', 'reporte-exportado-demo.pdf'))
    console.log('  ✓ PDF guardado')
  } catch { console.warn('  ⚠ PDF no descargado') }
  await captureFrames(pageCoord, 2_000)
  clips.push(bakeClip('12-reportes-pdf', start, frameIdx))
}

// ── ESCENA 13: datos maestros ─────────────────────────────────────────────────
console.log('\n[13] Datos maestros')
{
  const start = frameIdx
  for (const href of ['/paradas', '/criterios']) {
    await pageCoord.goto(`${BASE_URL}${href}`).catch(() => {})
    await pageCoord.waitForLoadState('domcontentloaded')
    await captureFrames(pageCoord, 4_000)
  }
  clips.push(bakeClip('13-datos-maestros', start, frameIdx))
}

// ── ESCENA 14: perfil + 2FA ───────────────────────────────────────────────────
console.log('\n[14] Perfil supervisor 2FA')
{
  const start = frameIdx
  await pageSup.goto(`${BASE_URL}/perfil`)
  await pageSup.waitForLoadState('domcontentloaded')
  await captureFrames(pageSup, 3_000)
  await smoothScroll(pageSup, 400, 1_500)
  await captureFrames(pageSup, 4_000)
  clips.push(bakeClip('14-perfil-seguridad', start, frameIdx))
}

// ── cierre ────────────────────────────────────────────────────────────────────
await ctxCoord.close()
await ctxSup.close()
await ctxDel.close()
await ctxAdmin.close()
await browser.close()

// ═══════════════════════════════════════════════════════════════════════════════
// UNIR CLIPS
// ═══════════════════════════════════════════════════════════════════════════════
console.log('\nUniendo clips...')
console.log('Clips:', clips)
const listFile = path.join(CLIPS, 'list.txt')
writeFileSync(listFile, clips.map((c) => `file '${c}'`).join('\n'))
execSync(
  `ffmpeg -y -v error -f concat -safe 0 -i "${listFile}" ` +
  `-c copy -movflags +faststart "${FINAL}"`,
  { stdio: 'inherit' }
)
const dur = execSync(
  `ffprobe -v error -show_entries format=duration -of csv=p=0 "${FINAL}"`
).toString().trim()
console.log(`\n✅ smart-routes-v4.mp4  duración: ${Math.round(parseFloat(dur))}s  → ${FINAL}`)
