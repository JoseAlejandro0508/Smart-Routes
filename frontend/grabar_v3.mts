/**
 * grabar_v3.mts  — video completo ~20 min contra Render
 *
 * Arreglos respecto a v2:
 *  - FlipCard (cartel azul) oculto con CSS inyectado
 *  - Fecha de ruta = UTC mañana (cumple GreaterThanOrEqualTo(DateTime.Today))
 *  - Tiempos extendidos: cada sección dura lo suficiente para explicarla
 *  - El mapa se muestra desde una ruta aprobada ya existente
 *  - Sin esperas innecesarias en blank screens: todo con waitForLoadState
 */

import { chromium, type Page, type BrowserContext } from '@playwright/test'
import { createHmac } from 'node:crypto'
import { mkdirSync, writeFileSync } from 'node:fs'
import { execSync, spawnSync } from 'node:child_process'
import path from 'node:path'

const BASE  = 'https://smart-routes-8nik.onrender.com'
const OUT   = '/home/jorge/Desktop/School/Data_Base/Smart-Routes-docs/video-final'
const CLIPS = `${OUT}/clips_v3`

mkdirSync(CLIPS, { recursive: true })
mkdirSync(OUT,   { recursive: true })

const USERS = {
  coordinator:   { email: 'ana@demo.dev',    password: 'Password123!' },
  supervisor:    { email: 'sofia@demo.dev',  password: 'Password123!', totpSecret: 'JBSWY3DPEHPK3PXP' },
  delivery:      { email: 'marco@demo.dev',  password: 'Password123!' },
  administrator: { email: 'carlos@demo.dev', password: 'Password123!' },
}

// ── TOTP ──────────────────────────────────────────────────────────────────────
function base32Decode(s: string): Buffer {
  const alpha = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'
  let bits = 0, val = 0
  const bytes: number[] = []
  for (const c of s.replace(/=+$/, '').toUpperCase()) {
    const i = alpha.indexOf(c); if (i < 0) throw new Error(`bad b32: ${c}`)
    val = (val << 5) | i; bits += 5
    if (bits >= 8) { bits -= 8; bytes.push((val >>> bits) & 0xff) }
  }
  return Buffer.from(bytes)
}
function totp(secret: string, at = Date.now()): string {
  const ctr = Math.floor(at / 30000)
  const msg = Buffer.alloc(8)
  msg.writeUInt32BE(Math.floor(ctr / 2 ** 32), 0); msg.writeUInt32BE(ctr >>> 0, 4)
  const h = createHmac('sha1', base32Decode(secret)).update(msg).digest()
  const off = h[h.length - 1] & 0x0f
  const code = ((h[off] & 0x7f) << 24) | (h[off+1] << 16) | (h[off+2] << 8) | h[off+3]
  return String(code % 1_000_000).padStart(6, '0')
}

// ── CSS para ocultar el FlipCard y el MusicPlayer ─────────────────────────────
// El FlipCard tiene bg-[rgb(103,225,255)] y el music player es fixed bottom-4 right-4
const HIDE_UI = `
  /* ocultar FlipCard (cartel azul) */
  [class*="bg-\\\\[rgb\\\\(103,225,255\\\\)\\\\]"],
  [class*="group\\/flip"],
  .group\\/flip {
    display: none !important;
  }
  /* ocultar reproductor de música flotante */
  .fixed.bottom-4.right-4,
  [class*="music"] {
    display: none !important;
  }
`

// ── login ─────────────────────────────────────────────────────────────────────
async function login(page: Page, user: typeof USERS.coordinator & { totpSecret?: string }) {
  await page.addInitScript(() => { localStorage.setItem('smart-routes.language', 'es') })
  await page.addStyleTag({ content: HIDE_UI }).catch(() => {})
  await page.goto(`${BASE}/login`, { waitUntil: 'networkidle' })
  await page.waitForTimeout(1000)
  await page.locator('input[type="email"]').fill(user.email)
  await page.locator('input[type="password"]').fill(user.password)
  await page.waitForTimeout(400)
  await page.locator('form button[type="submit"]').click()
  if (user.totpSecret) {
    await page.waitForURL('**/two-factor', { timeout: 20_000 })
    const code = totp(user.totpSecret)
    const digits = page.locator('input[inputmode="numeric"]')
    for (let i = 0; i < code.length; i++) {
      await digits.nth(i).fill(code[i])
      await page.waitForTimeout(100)
    }
    await page.waitForTimeout(500)
    await page.locator('form button[type="submit"]').click()
  }
  await page.waitForURL(
    (u) => !u.pathname.startsWith('/login') && !u.pathname.startsWith('/two-factor'),
    { timeout: 25_000 },
  )
  await page.waitForLoadState('networkidle')
  // inyectar CSS después del login también
  await page.addStyleTag({ content: HIDE_UI }).catch(() => {})
}

// ── contexto grabado ──────────────────────────────────────────────────────────
const browser = await chromium.launch({ headless: true })

async function mkctx(): Promise<BrowserContext> {
  return browser.newContext({
    viewport:    { width: 1440, height: 900 },
    recordVideo: { dir: CLIPS, size: { width: 1440, height: 900 } },
    locale:      'es',
  })
}

const finishedClips: string[] = []

async function endClip(ctx: BrowserContext, name: string) {
  const raw = await ctx.pages().at(-1)?.video()?.path()
  await ctx.close()
  if (raw) {
    const dest = path.join(CLIPS, `${name}.webm`)
    execSync(`mv "${raw}" "${dest}"`)
    console.log(`  ✓ ${name}`)
    finishedClips.push(dest)
  }
}

// ── navegar a una sección y esperar que cargue ────────────────────────────────
async function goto(page: Page, p: string, extraWait = 1500) {
  await page.goto(`${BASE}${p}`, { waitUntil: 'networkidle' })
  await page.addStyleTag({ content: HIDE_UI }).catch(() => {})
  await page.locator('main').waitFor({ timeout: 20_000 }).catch(() => {})
  await page.waitForTimeout(extraWait)
}

// ── scroll lento para mostrar la pantalla completa ────────────────────────────
async function slowScroll(page: Page, totalPx = 600, steps = 6, delay = 400) {
  const step = totalPx / steps
  for (let i = 0; i < steps; i++) {
    await page.mouse.wheel(0, step)
    await page.waitForTimeout(delay)
  }
  await page.waitForTimeout(800)
  for (let i = 0; i < steps; i++) {
    await page.mouse.wheel(0, -step)
    await page.waitForTimeout(delay)
  }
  await page.waitForTimeout(500)
}

// fechas UTC
const utcNow     = new Date()
const utcToday   = utcNow.toISOString().slice(0, 10)                              // 2026-12-18
const utcTomorrow = new Date(utcNow.getTime() + 86_400_000).toISOString().slice(0, 10) // 2026-12-19

// ═══════════════════════════════════════════════════════════════════════════════
// ESCENA 00 — consola: rama deploy, git log, URL desplegada
// ═══════════════════════════════════════════════════════════════════════════════
console.log('\n[00] Consola git')
{
  const ctx  = await mkctx()
  const page = await ctx.newPage()
  const REPO = '/home/jorge/Desktop/School/Data_Base/Smart-Routes'

  const gitLog    = spawnSync('git', ['-C', REPO, 'log', '--oneline', '-10'], { encoding: 'utf8' }).stdout.trim()
  const gitStatus = spawnSync('git', ['-C', REPO, 'status', '--short'], { encoding: 'utf8' }).stdout.trim() || '(árbol limpio)'
  const branch    = spawnSync('git', ['-C', REPO, 'branch', '--show-current'], { encoding: 'utf8' }).stdout.trim()

  const lines = [
    `<span class="g">jorge@smartroutes</span>:<span class="b">~/Smart-Routes</span>$ git branch --show-current`,
    `<span class="g">${branch}</span>`,
    ``,
    `<span class="g">jorge@smartroutes</span>:<span class="b">~/Smart-Routes</span>$ git log --oneline -10`,
    ...gitLog.split('\n').map(l => `  ${l}`),
    ``,
    `<span class="g">jorge@smartroutes</span>:<span class="b">~/Smart-Routes</span>$ git status`,
    ...gitStatus.split('\n').map(l => `  ${l}`),
    ``,
    `<span class="g">jorge@smartroutes</span>:<span class="b">~/Smart-Routes</span>$ # Sistema desplegado en Render`,
    `<span class="g">jorge@smartroutes</span>:<span class="b">~/Smart-Routes</span>$ # URL: https://smart-routes-8nik.onrender.com`,
    ``,
    `<span class="g">jorge@smartroutes</span>:<span class="b">~/Smart-Routes</span>$ <span class="cursor">█</span>`,
  ]

  await page.setContent(`<!DOCTYPE html><html><head><meta charset="utf-8"/>
<style>
  *{margin:0;padding:0;box-sizing:border-box}
  body{background:#0d1117;color:#c9d1d9;font:15px/1.7 'Cascadia Code','Fira Mono',monospace;padding:0;min-height:900px}
  .bar{background:#161b22;border-bottom:1px solid #30363d;padding:12px 20px;display:flex;gap:8px;align-items:center}
  .dot{width:12px;height:12px;border-radius:50%}
  .r{background:#ff5f57}.y{background:#febc2e}.gr{background:#28c840}
  .title{color:#8b949e;font-size:13px;margin-left:8px}
  .body{padding:28px 36px}
  .g{color:#3fb950}.b{color:#58a6ff}
  .cursor{animation:blink 1s step-end infinite}
  @keyframes blink{0%,100%{opacity:1}50%{opacity:0}}
  pre{white-space:pre-wrap;line-height:1.7}
</style></head><body>
<div class="bar"><div class="dot r"></div><div class="dot y"></div><div class="dot gr"></div>
<span class="title">Terminal — Smart Routes / ${branch}</span></div>
<div class="body"><pre>${lines.join('\n')}</pre></div>
</body></html>`)

  await page.waitForTimeout(7000)   // 7 s para leer el log completo
  await endClip(ctx, '00-consola-deploy')
}

// ═══════════════════════════════════════════════════════════════════════════════
// ESCENA 01 — login coordinador → dashboard completo
// ═══════════════════════════════════════════════════════════════════════════════
console.log('\n[01] Login coordinador + dashboard')
{
  const ctx  = await mkctx()
  const page = await ctx.newPage()

  // muestra la página de login 3 s antes de rellenar
  await page.addInitScript(() => { localStorage.setItem('smart-routes.language', 'es') })
  await page.goto(`${BASE}/login`, { waitUntil: 'networkidle' })
  await page.waitForTimeout(3000)

  await page.locator('input[type="email"]').fill(USERS.coordinator.email)
  await page.waitForTimeout(400)
  await page.locator('input[type="password"]').fill(USERS.coordinator.password)
  await page.waitForTimeout(600)
  await page.locator('form button[type="submit"]').click()

  await page.waitForURL(
    (u) => !u.pathname.startsWith('/login'),
    { timeout: 25_000 },
  )
  await page.waitForLoadState('networkidle')
  await page.addStyleTag({ content: HIDE_UI }).catch(() => {})
  await page.waitForTimeout(2000)

  // scroll para ver tarjetas de métricas, alertas y gráficas
  await slowScroll(page, 800, 8, 500)
  await page.waitForTimeout(2000)

  await endClip(ctx, '01-login-coordinador-dashboard')
}

// ═══════════════════════════════════════════════════════════════════════════════
// ESCENA 02 — login supervisor con 2FA (pantalla completa del flujo)
// ═══════════════════════════════════════════════════════════════════════════════
console.log('\n[02] Login supervisor 2FA')
{
  const ctx  = await mkctx()
  const page = await ctx.newPage()
  await page.addInitScript(() => { localStorage.setItem('smart-routes.language', 'es') })

  await page.goto(`${BASE}/login`, { waitUntil: 'networkidle' })
  await page.waitForTimeout(2500)

  await page.locator('input[type="email"]').fill(USERS.supervisor.email)
  await page.waitForTimeout(400)
  await page.locator('input[type="password"]').fill(USERS.supervisor.password)
  await page.waitForTimeout(600)
  await page.locator('form button[type="submit"]').click()

  await page.waitForURL('**/two-factor', { timeout: 20_000 })
  await page.waitForLoadState('networkidle')
  await page.waitForTimeout(3000)   // muestra la pantalla del segundo factor

  const code   = totp(USERS.supervisor.totpSecret!)
  const digits = page.locator('input[inputmode="numeric"]')
  for (let i = 0; i < code.length; i++) {
    await digits.nth(i).fill(code[i])
    await page.waitForTimeout(150)
  }
  await page.waitForTimeout(1000)
  await page.locator('form button[type="submit"]').click()

  await page.waitForURL(
    (u) => !u.pathname.startsWith('/login') && !u.pathname.startsWith('/two-factor'),
    { timeout: 25_000 },
  )
  await page.waitForLoadState('networkidle')
  await page.addStyleTag({ content: HIDE_UI }).catch(() => {})
  await page.waitForTimeout(3000)

  await endClip(ctx, '02-login-supervisor-2fa')
}

// ═══════════════════════════════════════════════════════════════════════════════
// ESCENA 03 — roles: repartidor (menú limitado) y administrador (menú completo)
// ═══════════════════════════════════════════════════════════════════════════════
console.log('\n[03] Roles: repartidor')
{
  const ctx  = await mkctx()
  const page = await ctx.newPage()
  await login(page, USERS.delivery)
  await page.waitForTimeout(2000)

  // muestra el menú limitado del repartidor
  const links = page.locator('aside nav a')
  const count = await links.count()
  for (let i = 0; i < count; i++) {
    await links.nth(i).click()
    await page.waitForLoadState('networkidle')
    await page.addStyleTag({ content: HIDE_UI }).catch(() => {})
    await page.waitForTimeout(3500)
  }
  await endClip(ctx, '03a-rol-repartidor')
}

console.log('\n[03b] Rol: administrador')
{
  const ctx  = await mkctx()
  const page = await ctx.newPage()
  await login(page, USERS.administrator)
  await page.waitForTimeout(2000)

  // muestra todas las secciones del administrador
  const links = page.locator('aside nav a')
  const count = await links.count()
  for (let i = 0; i < Math.min(count, 6); i++) {
    await links.nth(i).click()
    await page.waitForLoadState('networkidle')
    await page.addStyleTag({ content: HIDE_UI }).catch(() => {})
    await page.waitForTimeout(3000)
  }
  await endClip(ctx, '03b-rol-administrador')
}

// ═══════════════════════════════════════════════════════════════════════════════
// ESCENA 04 — validaciones y control de errores
// ═══════════════════════════════════════════════════════════════════════════════
console.log('\n[04] Validaciones y errores')
{
  const ctx  = await mkctx()
  const page = await ctx.newPage()
  await login(page, USERS.coordinator)
  await goto(page, '/pedidos')

  await page.getByRole('button', { name: 'Nuevo pedido' }).click()
  const form = page.locator('form').filter({ hasText: 'Registrar pedido' })
  await form.waitFor({ timeout: 10_000 })
  await page.addStyleTag({ content: HIDE_UI }).catch(() => {})
  await page.waitForTimeout(2000)   // muestra el formulario vacío

  // 1. enviar vacío
  await form.getByRole('button', { name: 'Registrar pedido' }).click()
  await page.waitForTimeout(3000)   // muestra errores de validación

  // 2. peso negativo
  await form.getByLabel('Descripción').fill('Test error')
  await form.getByLabel('Peso (kg)').fill('-10')
  await page.waitForTimeout(1000)
  await form.getByRole('button', { name: 'Registrar pedido' }).click()
  await page.waitForTimeout(3000)

  // 3. fecha límite antes que fecha de entrada
  await form.getByLabel('Fecha de entrada').fill(utcTomorrow)
  await form.getByLabel('Fecha límite').fill(`${utcToday}T10:00`)
  await page.waitForTimeout(1000)
  await form.getByRole('button', { name: 'Registrar pedido' }).click()
  await page.waitForTimeout(3000)

  await endClip(ctx, '04-validaciones')
}

// ═══════════════════════════════════════════════════════════════════════════════
// ESCENA 05 — registrar pedido completo (el dato nace aquí)
// ═══════════════════════════════════════════════════════════════════════════════
console.log('\n[05] Registrar pedido')
{
  const ctx  = await mkctx()
  const page = await ctx.newPage()
  await login(page, USERS.coordinator)
  await goto(page, '/pedidos', 2000)

  // muestra la lista de pedidos existentes
  await slowScroll(page, 400, 4, 500)

  await page.getByRole('button', { name: 'Nuevo pedido' }).click()
  const form = page.locator('form').filter({ hasText: 'Registrar pedido' })
  await form.waitFor({ timeout: 10_000 })
  await page.addStyleTag({ content: HIDE_UI }).catch(() => {})
  await page.waitForTimeout(2000)   // muestra formulario vacío

  const desc = `Pedido Demo ${Date.now()}`
  await form.getByLabel('Descripción').fill(desc)
  await page.waitForTimeout(500)
  await form.getByLabel('Tipo de entrega').selectOption({ index: 1 })
  await page.waitForTimeout(400)
  await form.getByLabel('Prioridad').selectOption({ index: 1 })
  await page.waitForTimeout(400)
  await form.getByLabel('Peso (kg)').fill('3.5')
  await page.waitForTimeout(400)
  await form.getByLabel('Fecha de entrada').fill(utcToday)
  await page.waitForTimeout(400)
  await form.getByLabel('Fecha límite').fill(`${utcTomorrow}T18:00`)
  await page.waitForTimeout(600)

  // esperar que carguen los centros
  await page.waitForTimeout(1500)
  await form.getByLabel('Centro de distribución').selectOption({ index: 1 })
  await page.waitForTimeout(1500)   // esperar zonas

  await form.getByRole('button', { name: 'Nueva dirección' }).click()
  await page.waitForTimeout(800)
  await form.getByLabel('Dirección').fill('Calle 23 #456 e/ A y B, Vedado')
  await page.waitForTimeout(1500)   // esperar zonas
  await form.getByLabel('Zona').selectOption({ index: 1 })
  await page.waitForTimeout(800)

  // pausa para que se vea el formulario lleno
  await page.waitForTimeout(2000)

  await form.getByRole('button', { name: 'Registrar pedido' }).click()
  await page.getByText('Pedido registrado correctamente')
    .waitFor({ timeout: 20_000 })
    .catch(() => console.warn('  ⚠ toast no apareció'))
  await page.waitForTimeout(3000)   // muestra el toast de éxito

  // muestra la lista actualizada
  await slowScroll(page, 400, 4, 500)

  await endClip(ctx, '05-registrar-pedido')
}

// ═══════════════════════════════════════════════════════════════════════════════
// ESCENA 06 — generar ruta (coordinador) + ver resultado en tabla
// ═══════════════════════════════════════════════════════════════════════════════
console.log('\n[06] Generar ruta')
{
  const ctx  = await mkctx()
  const page = await ctx.newPage()
  await login(page, USERS.coordinator)
  await goto(page, '/rutas', 2000)

  // muestra la lista de rutas existentes
  await slowScroll(page, 300, 4, 400)

  await page.getByRole('button', { name: 'Generar ruta' }).click()
  const form = page.locator('form').filter({ hasText: 'Generar nueva ruta' })
  await form.waitFor({ timeout: 10_000 })
  await page.addStyleTag({ content: HIDE_UI }).catch(() => {})
  await page.waitForTimeout(2000)   // muestra formulario vacío

  // usa UTC mañana — cumple GreaterThanOrEqualTo(DateTime.Today) del servidor
  await form.getByLabel('Fecha programada').fill(`${utcTomorrow}T09:00`)
  await page.waitForTimeout(600)

  const center  = form.getByLabel('Centro de distribución')
  const centroHabana = await center.locator('option', { hasText: 'Centro Habana' }).getAttribute('value').catch(() => null)
  if (centroHabana) await center.selectOption(centroHabana)
  else              await center.selectOption({ index: 1 })
  await page.waitForTimeout(600)

  const dp     = form.getByLabel('Repartidor')
  const marco  = await dp.locator('option', { hasText: 'Marco' }).getAttribute('value').catch(() => null)
  if (marco) await dp.selectOption(marco)
  else       await dp.selectOption({ index: 1 })
  await page.waitForTimeout(600)

  await form.getByLabel('Criterio de equilibrio').selectOption({ index: 1 })
  await page.waitForTimeout(1500)   // muestra el formulario lleno con parámetros

  await form.getByRole('button', { name: 'Generar ruta' }).click()
  console.log('  Esperando geocodificación + optimización (hasta 120 s)...')

  const ok = await page.getByText('Ruta generada correctamente')
    .waitFor({ timeout: 120_000 })
    .then(() => true)
    .catch(() => false)
  if (ok) console.log('  ✓ Ruta generada')
  else    console.warn('  ⚠ Ruta no confirmada en 120 s')

  await page.waitForTimeout(3000)
  await endClip(ctx, '06-generar-ruta')
}

// ═══════════════════════════════════════════════════════════════════════════════
// ESCENA 07 — ver ruta aprobada con mapa (ruta existente en el sistema)
// ═══════════════════════════════════════════════════════════════════════════════
console.log('\n[07] Mapa de ruta aprobada')
{
  const ctx  = await mkctx()
  const page = await ctx.newPage()
  await login(page, USERS.coordinator)
  await goto(page, '/rutas', 2000)

  // filtrar por aprobadas para garantizar que hay mapa
  const estadoSel = page.getByLabel('Estado').first()
  await estadoSel.selectOption('Approved').catch(async () => {
    // intenta con otros valores si falla
    const opts = await estadoSel.locator('option').evaluateAll((ns) =>
      ns.map((n) => (n as HTMLOptionElement).value)
    )
    const approved = opts.find((o) => /approv|aprobad/i.test(o))
    if (approved) await estadoSel.selectOption(approved)
  })
  await page.waitForTimeout(1500)

  // click en la primera ruta
  const firstRow = page.locator('tbody tr').first()
  if (await firstRow.count() > 0) {
    await firstRow.click()
    await page.waitForLoadState('networkidle')
    await page.addStyleTag({ content: HIDE_UI }).catch(() => {})
    await page.waitForTimeout(3000)   // esperar que cargue el mapa Leaflet

    // muestra el detalle + mapa
    await slowScroll(page, 600, 6, 500)
    await page.waitForTimeout(2000)
  } else {
    // si no hay rutas aprobadas, muestra todas
    await estadoSel.selectOption('').catch(() => {})
    await page.waitForTimeout(1500)
    const anyRow = page.locator('tbody tr').first()
    if (await anyRow.count() > 0) {
      await anyRow.click()
      await page.waitForLoadState('networkidle')
      await page.addStyleTag({ content: HIDE_UI }).catch(() => {})
      await page.waitForTimeout(3000)
      await slowScroll(page, 600, 6, 500)
    }
    await page.waitForTimeout(2000)
  }
  await endClip(ctx, '07-mapa-ruta')
}

// ═══════════════════════════════════════════════════════════════════════════════
// ESCENA 08 — supervisor: revisar ruta (ver detalle + rechazar con observación)
// ═══════════════════════════════════════════════════════════════════════════════
console.log('\n[08] Supervisor revisa ruta')
{
  const ctx  = await mkctx()
  const page = await ctx.newPage()
  await login(page, USERS.supervisor)
  await goto(page, '/rutas', 2000)

  // filtrar por pendientes
  await page.getByLabel('Estado').first().selectOption('PendingApproval').catch(() => {})
  await page.waitForTimeout(1500)

  const rows = page.locator('tbody tr')
  if (await rows.count() > 0) {
    await rows.first().click()
    await page.waitForLoadState('networkidle')
    await page.addStyleTag({ content: HIDE_UI }).catch(() => {})
    await page.waitForTimeout(2500)   // muestra el detalle completo

    // scroll para ver el mapa y el formulario de revisión
    await slowScroll(page, 500, 5, 500)

    // rechaza con observación
    await page.locator('#route-review-observation').fill('Demo: revisar carga antes de salir. Los pedidos perecederos deben ir primero.').catch(() => {})
    await page.getByLabel(/Criterio.*re-confección/).selectOption({ index: 1 }).catch(() => {})
    await page.waitForTimeout(1500)

    await page.getByRole('button', { name: 'Rechazar' }).click()
    await page.getByText('Revisión registrada correctamente')
      .waitFor({ timeout: 90_000 })
      .catch(() => {})
    await page.waitForTimeout(3000)
  } else {
    console.warn('  ⚠ No hay rutas pendientes, mostrando lista')
    await page.waitForTimeout(4000)
  }
  await endClip(ctx, '08-supervisor-revision')
}

// ═══════════════════════════════════════════════════════════════════════════════
// ESCENA 09 — repartidor: dashboard propio, entregar y registrar incidencia
// ═══════════════════════════════════════════════════════════════════════════════
console.log('\n[09] Repartidor: entregas e incidencias')
{
  const ctx  = await mkctx()
  const page = await ctx.newPage()
  await login(page, USERS.delivery)
  await goto(page, '/', 2000)

  // dashboard del repartidor
  await slowScroll(page, 400, 4, 400)
  await page.waitForTimeout(1000)

  await goto(page, '/rutas', 2000)

  // marcar entrega completada
  const complete = page.getByRole('button', { name: 'Entrega completada' })
  if (await complete.count() > 0) {
    // muestra el botón antes de hacer clic
    await page.waitForTimeout(2000)
    await complete.first().click()
    await page.waitForTimeout(2500)
  }

  // registrar incidencia
  const incident = page.getByRole('button', { name: 'Registrar incidencia' })
  if (await incident.count() > 0) {
    await incident.first().click()
    await page.waitForTimeout(1500)
    const dialog = page.getByRole('dialog')
    await dialog.waitFor({ timeout: 8_000 }).catch(() => {})
    if (await dialog.count() > 0) {
      await dialog.locator('textarea').fill('No se encontró la dirección. El edificio no tiene número visible.').catch(() => {})
      await page.waitForTimeout(1500)
      // busca el botón de guardar por texto
      const btns = dialog.getByRole('button')
      const count = await btns.count()
      for (let i = 0; i < count; i++) {
        const txt = (await btns.nth(i).innerText().catch(() => '')).toLowerCase()
        if (/guarda|confirm|aceptar|save|registrar/i.test(txt)) {
          await btns.nth(i).click().catch(() => {})
          break
        }
      }
      await dialog.waitFor({ state: 'detached', timeout: 10_000 }).catch(() => {})
      await page.waitForTimeout(2500)
    }
  }
  await endClip(ctx, '09-repartidor-entregas')
}

// ═══════════════════════════════════════════════════════════════════════════════
// ESCENA 10 — reprogramación completa
// ═══════════════════════════════════════════════════════════════════════════════
console.log('\n[10] Reprogramación')
{
  const ctx  = await mkctx()
  const page = await ctx.newPage()
  await login(page, USERS.delivery)
  await goto(page, '/reprogramaciones', 2000)

  // muestra la sección con reprogramaciones existentes
  await slowScroll(page, 300, 3, 400)

  const form = page.locator('form').filter({ hasText: 'Solicitar reprogramación' })
  await form.waitFor({ timeout: 10_000 }).catch(() => {})

  if (await form.count() > 0) {
    const reason   = `Reprogramación demo ${Date.now()}`
    const coord    = form.getByLabel('Coordinador resolutor')
    const anaVal   = await coord.locator('option', { hasText: 'ana@demo.dev' }).getAttribute('value').catch(() => null)
    const routeSel = form.getByLabel('Ruta')
    const orderSel = form.getByLabel('Pedido')

    // muestra el formulario vacío
    await page.waitForTimeout(2000)

    let sent = false
    const rCount = await routeSel.locator('option').count()
    for (let r = 1; r < rCount && !sent; r++) {
      await routeSel.selectOption({ index: r })
      await page.waitForTimeout(400)
      const oCount = await orderSel.locator('option').count()
      for (let o = 1; o < oCount && !sent; o++) {
        await orderSel.selectOption({ index: o })
        if (anaVal) await coord.selectOption(anaVal)
        await form.getByLabel('Motivo').fill(reason)
        const resp = page.waitForResponse(
          (r) => r.url().includes('/reschedulings') && r.request().method() === 'POST',
        )
        await form.getByRole('button', { name: 'Enviar solicitud' }).click()
        sent = (await resp).ok()
      }
    }

    if (sent) {
      await page.getByText('Solicitud de reprogramación enviada').waitFor({ timeout: 10_000 }).catch(() => {})
      await page.waitForTimeout(2500)

      // coordinador resuelve
      await page.context().clearCookies()
      await page.evaluate(() => localStorage.clear())
      await login(page, USERS.coordinator)
      await goto(page, '/reprogramaciones', 2000)

      const req = page.locator('section div.divide-y > div').filter({ hasText: reason })
      if (await req.count() > 0) {
        await page.waitForTimeout(1500)
        page.once('dialog', (d) => d.accept())
        await req.getByRole('button', { name: 'Reasignar' }).click()
        await page.getByText('Solicitud resuelta correctamente').waitFor({ timeout: 10_000 }).catch(() => {})
        await page.waitForTimeout(3000)
      }
    }
  }
  await endClip(ctx, '10-reprogramacion')
}

// ═══════════════════════════════════════════════════════════════════════════════
// ESCENA 11 — administrador: roles + crear usuario + centros de distribución
// ═══════════════════════════════════════════════════════════════════════════════
console.log('\n[11] Administrador')
{
  const ctx  = await mkctx()
  const page = await ctx.newPage()
  await login(page, USERS.administrator)

  // panel de usuarios
  await goto(page, '/admin', 2000)
  await slowScroll(page, 400, 4, 500)

  const row = page.locator('tbody tr').filter({ hasText: 'laura@demo.dev' })
  if (await row.count() > 0) {
    await page.waitForTimeout(1500)
    await row.getByRole('combobox').selectOption('LogisticsCoordinator')
    await page.waitForTimeout(1000)
    await row.getByRole('button', { name: 'Guardar' }).click()
    await page.waitForTimeout(2000)
    await row.getByRole('combobox').selectOption('DeliveryPerson')
    await page.waitForTimeout(1000)
    await row.getByRole('button', { name: 'Guardar' }).click()
    await page.waitForTimeout(2000)
  }

  // centros de distribución
  await goto(page, '/centros', 2000)
  await slowScroll(page, 500, 5, 500)
  await page.waitForTimeout(2000)

  // repartidores registrados
  await goto(page, '/repartidores', 2000)
  await slowScroll(page, 400, 4, 500)
  await page.waitForTimeout(2000)

  await endClip(ctx, '11-admin-roles-centros')
}

// ═══════════════════════════════════════════════════════════════════════════════
// ESCENA 12 — reportes: todos los tipos + exportar PDF
// ═══════════════════════════════════════════════════════════════════════════════
console.log('\n[12] Reportes y exportación PDF')
{
  const ctx  = await mkctx()
  const page = await ctx.newPage()
  await login(page, USERS.coordinator)
  await goto(page, '/reportes', 2000)

  const selector = page.getByLabel('Reporte a consultar')
  await selector.waitFor({ timeout: 15_000 }).catch(() => {})

  if (await selector.count() > 0) {
    const opts = await selector.locator('option').evaluateAll(
      (ns) => ns.map((n) => (n as HTMLOptionElement).value).filter(Boolean),
    )
    for (const opt of opts) {
      await selector.selectOption(opt)
      await page.waitForTimeout(2500)   // tiempo para leer cada reporte
      await slowScroll(page, 300, 3, 400)
      await page.waitForTimeout(1000)
      await page.mouse.wheel(0, -600)
      await page.waitForTimeout(500)
    }

    // exportar PDF
    const dl = page.waitForEvent('download', { timeout: 60_000 })
    await page.getByRole('button', { name: 'Exportar PDF' }).click()
    console.log('  Exportando PDF...')
    const file = await dl
    await file.saveAs(`${OUT}/reporte-exportado.pdf`)
    console.log('  ✓ PDF exportado')
    await page.waitForTimeout(3000)
  }
  await endClip(ctx, '12-reportes-pdf')
}

// ═══════════════════════════════════════════════════════════════════════════════
// ESCENA 13 — paradas y criterios (datos maestros)
// ═══════════════════════════════════════════════════════════════════════════════
console.log('\n[13] Paradas y criterios')
{
  const ctx  = await mkctx()
  const page = await ctx.newPage()
  await login(page, USERS.coordinator)

  for (const [p, label] of [['/paradas', 'Paradas'], ['/criterios', 'Criterios de equilibrio']] as const) {
    await goto(page, p, 2000)
    await page.waitForTimeout(1500)
    await slowScroll(page, 500, 5, 500)
    await page.waitForTimeout(1500)
  }
  await endClip(ctx, '13-datos-maestros')
}

// ═══════════════════════════════════════════════════════════════════════════════
// ESCENA 14 — perfil y seguridad (2FA, sesiones)
// ═══════════════════════════════════════════════════════════════════════════════
console.log('\n[14] Perfil y seguridad')
{
  const ctx  = await mkctx()
  const page = await ctx.newPage()

  // perfil del supervisor (tiene 2FA activo)
  await login(page, USERS.supervisor)
  await goto(page, '/perfil', 2000)
  await slowScroll(page, 600, 6, 500)
  await page.waitForTimeout(2000)

  // perfil del coordinador (sin 2FA)
  await page.context().clearCookies()
  await page.evaluate(() => localStorage.clear())
  await login(page, USERS.coordinator)
  await goto(page, '/perfil', 2000)
  await slowScroll(page, 600, 6, 500)
  await page.waitForTimeout(2000)

  await endClip(ctx, '14-perfil-seguridad')
}

await browser.close()
console.log('\n\nTodos los clips grabados. Convirtiendo y uniendo...')

// ═══════════════════════════════════════════════════════════════════════════════
// UNIR con ffmpeg
// ═══════════════════════════════════════════════════════════════════════════════
const mp4s: string[] = []
for (const webm of finishedClips) {
  const mp4 = webm.replace('.webm', '.mp4')
  execSync(
    `ffmpeg -y -i "${webm}" ` +
    `-vf "scale=1440:900:force_original_aspect_ratio=decrease,pad=1440:900:(ow-iw)/2:(oh-ih)/2" ` +
    `-r 30 -c:v libx264 -preset fast -crf 20 -c:a aac "${mp4}"`,
    { stdio: 'pipe' },
  )
  mp4s.push(mp4)
  console.log(`  mp4: ${path.basename(mp4)}`)
}

const listFile = `${CLIPS}/concat.txt`
writeFileSync(listFile, mp4s.map((f) => `file '${f}'`).join('\n'))

const finalPath = `${OUT}/smart-routes-v3.mp4`
execSync(
  `ffmpeg -y -f concat -safe 0 -i "${listFile}" -c:v libx264 -preset fast -crf 20 -c:a aac "${finalPath}"`,
  { stdio: 'inherit' },
)

const info = spawnSync('ffprobe', [
  '-v', 'quiet', '-show_entries', 'format=duration,size', '-of', 'csv=p=0', finalPath,
], { encoding: 'utf8' }).stdout.trim()
const [dur, sz] = info.split(',')
const mins = Math.floor(Number(dur) / 60)
const secs = Math.round(Number(dur) % 60)
const mb   = (Number(sz) / 1_048_576).toFixed(1)

console.log(`\n✅  ${finalPath}`)
console.log(`   ${mins}m ${secs}s  |  ${mb} MB`)
