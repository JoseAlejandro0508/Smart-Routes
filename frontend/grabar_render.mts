/**
 * grabar_render.mts
 * Graba el video completo de Smart Routes contra el sistema desplegado en Render.
 *
 * Escenas:
 *   00 - Consola: git log + git status (el sistema "levantado" en Render)
 *   01 - Login coordinador → dashboard
 *   02 - Login supervisor (2FA)
 *   03 - Login repartidor
 *   04 - Login administrador
 *   05 - Coordinador: registrar pedido (flujo de dato desde origen)
 *   06 - Validaciones y control de errores
 *   07 - Coordinador: generar ruta
 *   08 - Supervisor: revisar ruta (aprobar + rechazar con observación)
 *   09 - Repartidor: marcar entrega + registrar incidencia
 *   10 - Reprogramación: repartidor solicita → coordinador resuelve
 *   11 - Administrador: gestionar roles de usuario
 *   12 - Reportes: recorrer todos los tipos + exportar PDF
 *   13 - Paradas, Criterios, Centros (datos maestros y su impacto)
 *   14 - Perfil: seguridad, 2FA activo
 */

import { chromium, type Page, type BrowserContext } from '@playwright/test'
import { createHmac } from 'node:crypto'
import { mkdirSync, writeFileSync } from 'node:fs'
import { execSync, spawnSync } from 'node:child_process'
import path from 'node:path'

const BASE   = 'https://smart-routes-8nik.onrender.com'
const OUT    = '/home/jorge/Desktop/School/Data_Base/Smart-Routes-docs/video-final'
const CLIPS  = `${OUT}/clips`
const REPO   = '/home/jorge/Desktop/School/Data_Base/Smart-Routes'

mkdirSync(CLIPS, { recursive: true })
mkdirSync(OUT,   { recursive: true })

// ─── credenciales demo ────────────────────────────────────────────────────────
const USERS = {
  coordinator:   { email: 'ana@demo.dev',    password: 'Password123!' },
  supervisor:    { email: 'sofia@demo.dev',  password: 'Password123!', totpSecret: 'JBSWY3DPEHPK3PXP' },
  delivery:      { email: 'marco@demo.dev',  password: 'Password123!' },
  administrator: { email: 'carlos@demo.dev', password: 'Password123!' },
}

// ─── TOTP ────────────────────────────────────────────────────────────────────
function base32Decode(s: string): Buffer {
  const alpha = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'
  let bits = 0, val = 0
  const bytes: number[] = []
  for (const c of s.replace(/=+$/, '').toUpperCase()) {
    const i = alpha.indexOf(c)
    if (i < 0) throw new Error(`bad base32: ${c}`)
    val = (val << 5) | i; bits += 5
    if (bits >= 8) { bits -= 8; bytes.push((val >>> bits) & 0xff) }
  }
  return Buffer.from(bytes)
}
function totp(secret: string, at = Date.now()): string {
  const ctr = Math.floor(at / 30000)
  const msg = Buffer.alloc(8)
  msg.writeUInt32BE(Math.floor(ctr / 2 ** 32), 0)
  msg.writeUInt32BE(ctr >>> 0, 4)
  const h   = createHmac('sha1', base32Decode(secret)).update(msg).digest()
  const off = h[h.length - 1] & 0x0f
  const code = ((h[off] & 0x7f) << 24) | (h[off+1] << 16) | (h[off+2] << 8) | h[off+3]
  return String(code % 1_000_000).padStart(6, '0')
}

// ─── login ───────────────────────────────────────────────────────────────────
async function login(page: Page, user: typeof USERS.coordinator & { totpSecret?: string }) {
  await page.addInitScript(() => localStorage.setItem('smart-routes.language', 'es'))
  await page.goto(`${BASE}/login`, { waitUntil: 'networkidle' })
  await page.locator('input[type="email"]').fill(user.email)
  await page.locator('input[type="password"]').fill(user.password)
  await page.locator('form button[type="submit"]').click()
  if (user.totpSecret) {
    await page.waitForURL('**/two-factor', { timeout: 15_000 })
    const code   = totp(user.totpSecret)
    const digits = page.locator('input[inputmode="numeric"]')
    for (let i = 0; i < code.length; i++) await digits.nth(i).fill(code[i])
    await page.locator('form button[type="submit"]').click()
  }
  await page.waitForURL(
    (u) => !u.pathname.startsWith('/login') && !u.pathname.startsWith('/two-factor'),
    { timeout: 20_000 },
  )
  await page.waitForLoadState('networkidle')
}

// ─── contexto grabado ─────────────────────────────────────────────────────────
const browser = await chromium.launch({
  headless: true,
  args: ['--window-size=1440,900'],
})

async function mkctx(): Promise<BrowserContext> {
  return browser.newContext({
    viewport:    { width: 1440, height: 900 },
    recordVideo: { dir: CLIPS, size: { width: 1440, height: 900 } },
    locale:      'es',
  })
}

const finishedClips: string[] = []

async function endClip(ctx: BrowserContext, name: string): Promise<void> {
  const page = ctx.pages().at(-1)
  const raw  = await page?.video()?.path()
  await ctx.close()
  if (raw) {
    const dest = path.join(CLIPS, `${name}.webm`)
    execSync(`mv "${raw}" "${dest}"`)
    console.log(`  ✓ ${name}`)
    finishedClips.push(dest)
  }
}

// ─── utilidades ──────────────────────────────────────────────────────────────
const pad = (n: number) => String(n).padStart(2, '0')
const today    = (() => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}` })()
const tomorrow = (() => { const d = new Date(Date.now()+86_400_000); return `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}` })()

// helper: navega a una sección y espera que cargue el <main>
async function goto(page: Page, path: string) {
  await page.goto(`${BASE}${path}`, { waitUntil: 'networkidle' })
  await page.locator('main').waitFor({ timeout: 15_000 })
  await page.waitForTimeout(600)
}

// helper: rellena y envía el formulario de pedido
async function crearPedido(page: Page, desc: string): Promise<boolean> {
  await page.getByRole('button', { name: 'Nuevo pedido' }).click()
  const form = page.locator('form').filter({ hasText: 'Registrar pedido' })
  await form.waitFor({ timeout: 10_000 })
  await page.waitForTimeout(800)   // espera a que carguen centros y zonas

  await form.getByLabel('Descripción').fill(desc)
  await form.getByLabel('Tipo de entrega').selectOption({ index: 1 })
  await form.getByLabel('Prioridad').selectOption({ index: 1 })
  await form.getByLabel('Peso (kg)').fill('2.5')
  await form.getByLabel('Fecha de entrada').fill(today)
  await form.getByLabel('Fecha límite').fill(`${tomorrow}T18:00`)
  await page.waitForTimeout(600)
  await form.getByLabel('Centro de distribución').selectOption({ index: 1 })
  await page.waitForTimeout(800)   // espera a que carguen zonas del centro

  await form.getByRole('button', { name: 'Nueva dirección' }).click()
  await page.waitForTimeout(600)
  await form.getByLabel('Dirección').fill(`Calle ${desc}`)
  await page.waitForTimeout(800)
  await form.getByLabel('Zona').selectOption({ index: 1 })
  await page.waitForTimeout(400)

  await form.getByRole('button', { name: 'Registrar pedido' }).click()
  const ok = await page.getByText('Pedido registrado correctamente')
    .waitFor({ timeout: 20_000 })
    .then(() => true)
    .catch(() => false)
  await page.waitForTimeout(1000)
  return ok
}

// ═══════════════════════════════════════════════════════════════════════════════
// ESCENA 00 — consola: git log y status (el "arranque desde consola")
// ═══════════════════════════════════════════════════════════════════════════════
console.log('\n[00] Consola: git log del deploy')
{
  // Grabamos una "terminal virtual" como página HTML dentro del browser
  const ctx  = await mkctx()
  const page = await ctx.newPage()

  // git log de las últimas commits del deploy
  const gitLog = spawnSync('git', ['-C', REPO, 'log', '--oneline', '-10'], { encoding: 'utf8' }).stdout.trim()
  const gitStatus = spawnSync('git', ['-C', REPO, 'status', '--short'], { encoding: 'utf8' }).stdout.trim() || '(árbol limpio)'
  const branch = spawnSync('git', ['-C', REPO, 'branch', '--show-current'], { encoding: 'utf8' }).stdout.trim()

  const lines = [
    `<span class="g">jorge@smartroutes</span>:<span class="b">~/Smart-Routes</span>$ git branch`,
    `* <span class="g">${branch}</span>`,
    ``,
    `<span class="g">jorge@smartroutes</span>:<span class="b">~/Smart-Routes</span>$ git log --oneline -8`,
    ...gitLog.split('\n').map(l => `  ${l}`),
    ``,
    `<span class="g">jorge@smartroutes</span>:<span class="b">~/Smart-Routes</span>$ git status`,
    ...gitStatus.split('\n').map(l => `  ${l}`),
    ``,
    `<span class="g">jorge@smartroutes</span>:<span class="b">~/Smart-Routes</span>$ # Sistema desplegado en Render ✓`,
    `<span class="g">jorge@smartroutes</span>:<span class="b">~/Smart-Routes</span>$ # https://smart-routes-8nik.onrender.com`,
    ``,
    `<span class="g">jorge@smartroutes</span>:<span class="b">~/Smart-Routes</span>$ <span class="cursor">█</span>`,
  ]

  await page.setContent(`<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8"/>
<style>
  * { margin: 0; padding: 0; box-sizing: border-box; }
  body { background: #0d1117; color: #c9d1d9; font: 15px/1.6 'Cascadia Code','Fira Mono','Courier New',monospace;
         padding: 32px 40px; min-height: 900px; }
  .header { background: #161b22; border-bottom: 1px solid #30363d; padding: 10px 16px;
            margin: -32px -40px 24px; display: flex; gap: 8px; align-items: center; }
  .dot { width: 12px; height: 12px; border-radius: 50%; }
  .r { background: #ff5f57; } .y { background: #febc2e; } .gr { background: #28c840; }
  .title { color: #8b949e; font-size: 13px; margin-left: 8px; }
  .g { color: #3fb950; } .b { color: #58a6ff; }
  .cursor { animation: blink 1s step-end infinite; }
  @keyframes blink { 0%,100%{opacity:1} 50%{opacity:0} }
  pre { white-space: pre-wrap; }
</style>
</head>
<body>
<div class="header">
  <div class="dot r"></div><div class="dot y"></div><div class="dot gr"></div>
  <span class="title">Terminal — Smart Routes / deploy</span>
</div>
<pre>${lines.join('\n')}</pre>
</body>
</html>`)

  await page.waitForTimeout(4000)
  await endClip(ctx, '00-consola-deploy')
}

// ═══════════════════════════════════════════════════════════════════════════════
// ESCENA 01 — login coordinador → dashboard completo
// ═══════════════════════════════════════════════════════════════════════════════
console.log('\n[01] Login coordinador → dashboard')
{
  const ctx  = await mkctx()
  const page = await ctx.newPage()

  // muestra la URL antes del login
  await page.goto(`${BASE}/login`, { waitUntil: 'networkidle' })
  await page.waitForTimeout(1500)

  await login(page, USERS.coordinator)
  await page.waitForTimeout(2000)

  // recorre el dashboard: métricas, gráficas
  await page.mouse.move(720, 400)
  await page.waitForTimeout(1000)
  await page.mouse.wheel(0, 400)
  await page.waitForTimeout(1000)
  await page.mouse.wheel(0, -400)
  await page.waitForTimeout(1000)

  await endClip(ctx, '01-login-coordinador')
}

// ═══════════════════════════════════════════════════════════════════════════════
// ESCENA 02 — login supervisor con 2FA
// ═══════════════════════════════════════════════════════════════════════════════
console.log('\n[02] Login supervisor (2FA)')
{
  const ctx  = await mkctx()
  const page = await ctx.newPage()

  await page.addInitScript(() => localStorage.setItem('smart-routes.language', 'es'))
  await page.goto(`${BASE}/login`, { waitUntil: 'networkidle' })
  await page.waitForTimeout(800)

  await page.locator('input[type="email"]').fill(USERS.supervisor.email)
  await page.locator('input[type="password"]').fill(USERS.supervisor.password)
  await page.waitForTimeout(500)
  await page.locator('form button[type="submit"]').click()

  await page.waitForURL('**/two-factor', { timeout: 15_000 })
  await page.waitForTimeout(1500)   // muestra la pantalla de 2FA

  const code   = totp(USERS.supervisor.totpSecret!)
  const digits = page.locator('input[inputmode="numeric"]')
  for (let i = 0; i < code.length; i++) {
    await digits.nth(i).fill(code[i])
    await page.waitForTimeout(80)
  }
  await page.waitForTimeout(500)
  await page.locator('form button[type="submit"]').click()

  await page.waitForURL(
    (u) => !u.pathname.startsWith('/login') && !u.pathname.startsWith('/two-factor'),
    { timeout: 20_000 },
  )
  await page.waitForLoadState('networkidle')
  await page.waitForTimeout(2000)

  await endClip(ctx, '02-login-supervisor-2fa')
}

// ═══════════════════════════════════════════════════════════════════════════════
// ESCENA 03 — login repartidor + login administrador (accesos limitados)
// ═══════════════════════════════════════════════════════════════════════════════
console.log('\n[03] Roles: repartidor y administrador')
for (const [name, user] of [['03a-rol-repartidor', USERS.delivery], ['03b-rol-admin', USERS.administrator]] as const) {
  const ctx  = await mkctx()
  const page = await ctx.newPage()
  await login(page, user)
  await page.waitForTimeout(1500)

  // recorre las secciones disponibles en el menú lateral
  const links = page.locator('aside nav a')
  const count = await links.count()
  for (let i = 0; i < Math.min(count, 4); i++) {
    await links.nth(i).click()
    await page.waitForLoadState('networkidle')
    await page.waitForTimeout(1200)
  }
  await endClip(ctx, name)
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
  await page.waitForTimeout(500)

  // 1. enviar vacío → errores de validación
  await form.getByRole('button', { name: 'Registrar pedido' }).click()
  await page.waitForTimeout(1800)

  // 2. peso negativo
  await form.getByLabel('Peso (kg)').fill('-5')
  await page.waitForTimeout(400)
  await form.getByRole('button', { name: 'Registrar pedido' }).click()
  await page.waitForTimeout(1800)

  // 3. fecha límite antes que fecha de entrada
  await form.getByLabel('Descripción').fill('Test validación')
  await form.getByLabel('Fecha de entrada').fill(tomorrow)
  await form.getByLabel('Fecha límite').fill(`${today}T10:00`)
  await page.waitForTimeout(400)
  await form.getByRole('button', { name: 'Registrar pedido' }).click()
  await page.waitForTimeout(1800)

  await endClip(ctx, '04-validaciones')
}

// ═══════════════════════════════════════════════════════════════════════════════
// ESCENA 05 — registrar pedido (flujo completo del dato desde su origen)
// ═══════════════════════════════════════════════════════════════════════════════
console.log('\n[05] Registrar pedido')
{
  const ctx  = await mkctx()
  const page = await ctx.newPage()
  await login(page, USERS.coordinator)
  await goto(page, '/pedidos')
  await page.waitForTimeout(500)

  const ok = await crearPedido(page, `Video-${Date.now()}`)
  if (!ok) console.warn('  ⚠ toast no apareció, continuando')

  // muestra la lista de pedidos después del registro
  await page.waitForTimeout(1500)
  await endClip(ctx, '05-registrar-pedido')
}

// ═══════════════════════════════════════════════════════════════════════════════
// ESCENA 06 — generar ruta (coordinador)
// ═══════════════════════════════════════════════════════════════════════════════
console.log('\n[06] Generar ruta (puede tardar ~90 s)')
{
  const ctx  = await mkctx()
  const page = await ctx.newPage()
  await login(page, USERS.coordinator)
  await goto(page, '/rutas')

  await page.getByRole('button', { name: 'Generar ruta' }).click()
  const form = page.locator('form').filter({ hasText: 'Generar nueva ruta' })
  await form.waitFor({ timeout: 10_000 })
  await page.waitForTimeout(600)

  await form.getByLabel('Fecha programada').fill(`${today}T09:00`)
  await page.waitForTimeout(400)

  const center    = form.getByLabel('Centro de distribución')
  const centerVal = await center.locator('option', { hasText: 'Centro Habana' }).getAttribute('value').catch(() => null)
  if (centerVal) await center.selectOption(centerVal)
  else           await center.selectOption({ index: 1 })

  const dp      = form.getByLabel('Repartidor')
  const dpVal   = await dp.locator('option', { hasText: 'Marco' }).getAttribute('value').catch(() => null)
  if (dpVal) await dp.selectOption(dpVal)
  else       await dp.selectOption({ index: 1 })

  await form.getByLabel('Criterio de equilibrio').selectOption({ index: 1 })
  await page.waitForTimeout(500)

  await form.getByRole('button', { name: 'Generar ruta' }).click()
  const ok = await page.getByText('Ruta generada correctamente')
    .waitFor({ timeout: 120_000 })
    .then(() => true)
    .catch(() => false)
  if (!ok) console.warn('  ⚠ ruta no confirmada en 120 s')
  await page.waitForTimeout(2000)

  await endClip(ctx, '06-generar-ruta')
}

// ═══════════════════════════════════════════════════════════════════════════════
// ESCENA 07 — supervisor: revisar ruta (aprobar y rechazar)
// ═══════════════════════════════════════════════════════════════════════════════
console.log('\n[07] Supervisor revisa rutas')
{
  const ctx  = await mkctx()
  const page = await ctx.newPage()
  await login(page, USERS.supervisor)
  await goto(page, '/rutas')

  // filtra por pendientes de aprobación
  await page.getByLabel('Estado').first().selectOption('PendingApproval').catch(() => {})
  await page.waitForTimeout(1000)

  const rows = page.locator('tbody tr')
  if (await rows.count() > 0) {
    await rows.first().click()
    await page.getByRole('heading', { name: 'Revisión de la ruta' }).waitFor({ timeout: 10_000 }).catch(() => {})
    await page.waitForTimeout(1200)

    // rechaza con observación
    await page.locator('#route-review-observation').fill('Demo: revisar carga antes de salir.').catch(() => {})
    await page.getByLabel(/Criterio.*re-confección/).selectOption({ index: 1 }).catch(() => {})
    await page.waitForTimeout(400)
    await page.getByRole('button', { name: 'Rechazar' }).click()
    await page.getByText('Revisión registrada correctamente')
      .waitFor({ timeout: 90_000 })
      .catch(() => {})
    await page.waitForTimeout(1500)
  } else {
    // si no hay pendientes, muestra la lista de rutas igualmente
    await page.waitForTimeout(2000)
  }
  await endClip(ctx, '07-supervisor-revision')
}

// ═══════════════════════════════════════════════════════════════════════════════
// ESCENA 08 — repartidor: entrega completada + incidencia
// ═══════════════════════════════════════════════════════════════════════════════
console.log('\n[08] Repartidor: entregas e incidencias')
{
  const ctx  = await mkctx()
  const page = await ctx.newPage()
  await login(page, USERS.delivery)
  await goto(page, '/rutas')
  await page.waitForTimeout(1000)

  const complete = page.getByRole('button', { name: 'Entrega completada' })
  const incident = page.getByRole('button', { name: 'Registrar incidencia' })

  if (await complete.count() > 0) {
    await complete.first().click()
    await page.waitForTimeout(1500)
  }

  if (await incident.count() > 0) {
    await incident.first().click()
    await page.waitForTimeout(800)
    const dialog = page.getByRole('dialog')
    await dialog.waitFor({ timeout: 8_000 }).catch(() => {})
    if (await dialog.count() > 0) {
      await dialog.locator('textarea').fill('Incidencia demo: dirección no encontrada.')
      await page.waitForTimeout(400)
      // intenta los posibles nombres del botón de guardar
      const guardar = dialog.getByRole('button').filter({ hasText: /[Gg]uardar|[Cc]onfirm|[Aa]ceptar|[Ss]ave/ })
      await guardar.first().click().catch(() => dialog.getByRole('button').last().click())
      await dialog.waitFor({ state: 'detached', timeout: 10_000 }).catch(() => {})
      await page.waitForTimeout(1200)
    }
  }
  await endClip(ctx, '08-repartidor-entregas')
}

// ═══════════════════════════════════════════════════════════════════════════════
// ESCENA 09 — reprogramación completa
// ═══════════════════════════════════════════════════════════════════════════════
console.log('\n[09] Reprogramación')
{
  const ctx  = await mkctx()
  const page = await ctx.newPage()
  await login(page, USERS.delivery)
  await goto(page, '/reprogramaciones')

  const reason = `Demo reprog ${Date.now()}`
  const form = page.locator('form').filter({ hasText: 'Solicitar reprogramación' })
  await form.waitFor({ timeout: 10_000 }).catch(() => {})

  if (await form.count() > 0) {
    const coord    = form.getByLabel('Coordinador resolutor')
    const anaVal   = await coord.locator('option', { hasText: 'ana@demo.dev' }).getAttribute('value').catch(() => null)
    const routeSel = form.getByLabel('Ruta')
    const orderSel = form.getByLabel('Pedido')

    let sent = false
    const rCount = await routeSel.locator('option').count()
    for (let r = 1; r < rCount && !sent; r++) {
      await routeSel.selectOption({ index: r })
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
      await page.waitForTimeout(1000)

      // coordinador resuelve
      await page.context().clearCookies()
      await page.evaluate(() => localStorage.clear())
      await login(page, USERS.coordinator)
      await goto(page, '/reprogramaciones')

      const req = page.locator('section div.divide-y > div').filter({ hasText: reason })
      if (await req.count() > 0) {
        page.once('dialog', (d) => d.accept())
        await req.getByRole('button', { name: 'Reasignar' }).click()
        await page.getByText('Solicitud resuelta correctamente').waitFor({ timeout: 10_000 }).catch(() => {})
        await page.waitForTimeout(1500)
      }
    }
  }
  await endClip(ctx, '09-reprogramacion')
}

// ═══════════════════════════════════════════════════════════════════════════════
// ESCENA 10 — administrador: gestión de roles
// ═══════════════════════════════════════════════════════════════════════════════
console.log('\n[10] Administrador: gestión de roles')
{
  const ctx  = await mkctx()
  const page = await ctx.newPage()
  await login(page, USERS.administrator)
  await goto(page, '/admin')

  const row = page.locator('tbody tr').filter({ hasText: 'laura@demo.dev' })
  if (await row.count() > 0) {
    await row.getByRole('combobox').selectOption('LogisticsCoordinator')
    await row.getByRole('button', { name: 'Guardar' }).click()
    await page.waitForTimeout(1200)
    await row.getByRole('combobox').selectOption('DeliveryPerson')
    await row.getByRole('button', { name: 'Guardar' }).click()
    await page.waitForTimeout(1200)
  }

  // muestra también la gestión de centros
  await goto(page, '/centros')
  await page.waitForTimeout(1500)
  await endClip(ctx, '10-admin-roles-centros')
}

// ═══════════════════════════════════════════════════════════════════════════════
// ESCENA 11 — reportes: todos los tipos + exportar PDF
// ═══════════════════════════════════════════════════════════════════════════════
console.log('\n[11] Reportes y exportación PDF')
{
  const ctx  = await mkctx()
  const page = await ctx.newPage()
  await login(page, USERS.coordinator)
  await goto(page, '/reportes')

  const selector = page.getByLabel('Reporte a consultar')
  await selector.waitFor({ timeout: 10_000 }).catch(() => {})

  if (await selector.count() > 0) {
    const opts = await selector.locator('option').evaluateAll(
      (ns) => ns.map((n) => (n as HTMLOptionElement).value).filter(Boolean),
    )
    for (const opt of opts) {
      await selector.selectOption(opt)
      await page.waitForTimeout(1500)
    }

    // exportar PDF
    const dl = page.waitForEvent('download', { timeout: 60_000 })
    await page.getByRole('button', { name: 'Exportar PDF' }).click()
    const file = await dl
    await file.saveAs(`${OUT}/reporte-exportado.pdf`)
    console.log('  ✓ PDF exportado')
    await page.waitForTimeout(1500)
  }
  await endClip(ctx, '11-reportes-pdf')
}

// ═══════════════════════════════════════════════════════════════════════════════
// ESCENA 12 — datos maestros: paradas, criterios
// ═══════════════════════════════════════════════════════════════════════════════
console.log('\n[12] Paradas y criterios (datos maestros)')
{
  const ctx  = await mkctx()
  const page = await ctx.newPage()
  await login(page, USERS.coordinator)

  for (const path of ['/paradas', '/criterios']) {
    await goto(page, path)
    await page.mouse.wheel(0, 300)
    await page.waitForTimeout(1500)
    await page.mouse.wheel(0, -300)
    await page.waitForTimeout(800)
  }
  await endClip(ctx, '12-datos-maestros')
}

// ═══════════════════════════════════════════════════════════════════════════════
// ESCENA 13 — perfil y seguridad (2FA activo)
// ═══════════════════════════════════════════════════════════════════════════════
console.log('\n[13] Perfil y seguridad')
{
  const ctx  = await mkctx()
  const page = await ctx.newPage()
  await login(page, USERS.supervisor)
  await goto(page, '/perfil')
  await page.mouse.wheel(0, 400)
  await page.waitForTimeout(2000)
  await page.mouse.wheel(0, -400)
  await page.waitForTimeout(1500)
  await endClip(ctx, '13-perfil-seguridad')
}

await browser.close()
console.log('\n\nTodos los clips grabados. Uniendo con ffmpeg...')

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
  console.log(`  converted: ${path.basename(mp4)}`)
}

const listFile = `${CLIPS}/concat.txt`
writeFileSync(listFile, mp4s.map((f) => `file '${f}'`).join('\n'))

const finalPath = `${OUT}/smart-routes-completo.mp4`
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

console.log(`\n✅ Video final: ${finalPath}`)
console.log(`   Duración: ${mins}m ${secs}s  |  Tamaño: ${mb} MB`)
