/**
 * grabar_resto.mts
 * Graba las escenas 08-13 que faltaron, y las une con los clips ya hechos.
 */

import { chromium, type Page, type BrowserContext } from '@playwright/test'
import { createHmac } from 'node:crypto'
import { mkdirSync, writeFileSync, readdirSync } from 'node:fs'
import { execSync, spawnSync } from 'node:child_process'
import path from 'node:path'

const BASE  = 'https://smart-routes-8nik.onrender.com'
const OUT   = '/home/jorge/Desktop/School/Data_Base/Smart-Routes-docs/video-final'
const CLIPS = `${OUT}/clips`

mkdirSync(CLIPS, { recursive: true })

const USERS = {
  coordinator:   { email: 'ana@demo.dev',    password: 'Password123!' },
  supervisor:    { email: 'sofia@demo.dev',  password: 'Password123!', totpSecret: 'JBSWY3DPEHPK3PXP' },
  delivery:      { email: 'marco@demo.dev',  password: 'Password123!' },
  administrator: { email: 'carlos@demo.dev', password: 'Password123!' },
}

function base32Decode(s: string): Buffer {
  const alpha = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'
  let bits = 0, val = 0
  const bytes: number[] = []
  for (const c of s.replace(/=+$/, '').toUpperCase()) {
    const i = alpha.indexOf(c); if (i < 0) throw new Error(`bad base32: ${c}`)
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

async function login(page: Page, user: typeof USERS.coordinator & { totpSecret?: string }) {
  await page.addInitScript(() => localStorage.setItem('smart-routes.language', 'es'))
  await page.goto(`${BASE}/login`, { waitUntil: 'networkidle' })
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
    { timeout: 20_000 },
  )
  await page.waitForLoadState('networkidle')
}

const browser = await chromium.launch({ headless: true, args: ['--window-size=1440,900'] })

async function mkctx(): Promise<BrowserContext> {
  return browser.newContext({
    viewport: { width: 1440, height: 900 },
    recordVideo: { dir: CLIPS, size: { width: 1440, height: 900 } },
    locale: 'es',
  })
}

const newClips: string[] = []

async function endClip(ctx: BrowserContext, name: string) {
  const raw = await ctx.pages().at(-1)?.video()?.path()
  await ctx.close()
  if (raw) {
    const dest = path.join(CLIPS, `${name}.webm`)
    execSync(`mv "${raw}" "${dest}"`)
    console.log(`  ✓ ${name}`)
    newClips.push(dest)
  }
}

async function goto(page: Page, p: string) {
  await page.goto(`${BASE}${p}`, { waitUntil: 'networkidle' })
  await page.locator('main').waitFor({ timeout: 15_000 })
  await page.waitForTimeout(600)
}

// ── 08 ──
console.log('\n[08] Repartidor: entregas e incidencias')
{
  const ctx  = await mkctx()
  const page = await ctx.newPage()
  await login(page, USERS.delivery)
  await goto(page, '/rutas')
  await page.waitForTimeout(1000)

  const complete = page.getByRole('button', { name: 'Entrega completada' })
  if (await complete.count() > 0) {
    await complete.first().click()
    await page.waitForTimeout(1500)
  }

  const incident = page.getByRole('button', { name: 'Registrar incidencia' })
  if (await incident.count() > 0) {
    await incident.first().click()
    await page.waitForTimeout(800)
    const dialog = page.getByRole('dialog')
    await dialog.waitFor({ timeout: 8_000 }).catch(() => {})
    if (await dialog.count() > 0) {
      // muestra el diálogo aunque no podamos llenarlo todo
      await dialog.locator('textarea').fill('Incidencia demo: dirección no encontrada.').catch(() => {})
      await page.waitForTimeout(600)
      // busca cualquier botón de guardar/confirmar
      const btns = dialog.getByRole('button')
      const count = await btns.count()
      for (let i = 0; i < count; i++) {
        const txt = await btns.nth(i).innerText().catch(() => '')
        if (/guarda|confirm|aceptar|save/i.test(txt)) {
          await btns.nth(i).click().catch(() => {})
          break
        }
      }
      await dialog.waitFor({ state: 'detached', timeout: 10_000 }).catch(() => {})
      await page.waitForTimeout(1200)
    }
  }
  await endClip(ctx, '08-repartidor-entregas')
}

// ── 09 ──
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
      await page.waitForTimeout(800)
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

// ── 10 ──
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
  await goto(page, '/centros')
  await page.waitForTimeout(1500)
  await endClip(ctx, '10-admin-roles-centros')
}

// ── 11 ──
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
    const dl = page.waitForEvent('download', { timeout: 60_000 })
    await page.getByRole('button', { name: 'Exportar PDF' }).click()
    const file = await dl
    await file.saveAs(`${OUT}/reporte-exportado.pdf`)
    console.log('  ✓ PDF exportado')
    await page.waitForTimeout(1500)
  }
  await endClip(ctx, '11-reportes-pdf')
}

// ── 12 ──
console.log('\n[12] Paradas y criterios')
{
  const ctx  = await mkctx()
  const page = await ctx.newPage()
  await login(page, USERS.coordinator)
  for (const p of ['/paradas', '/criterios']) {
    await goto(page, p)
    await page.mouse.wheel(0, 300); await page.waitForTimeout(1500)
    await page.mouse.wheel(0, -300); await page.waitForTimeout(800)
  }
  await endClip(ctx, '12-datos-maestros')
}

// ── 13 ──
console.log('\n[13] Perfil y seguridad (2FA)')
{
  const ctx  = await mkctx()
  const page = await ctx.newPage()
  await login(page, USERS.supervisor)
  await goto(page, '/perfil')
  await page.mouse.wheel(0, 400); await page.waitForTimeout(2000)
  await page.mouse.wheel(0, -400); await page.waitForTimeout(1500)
  await endClip(ctx, '13-perfil-seguridad')
}

await browser.close()
console.log('\nClips nuevos grabados. Convirtiendo y uniendo todo...')

// recolectar TODOS los webm en orden
const allWebm = readdirSync(CLIPS)
  .filter((f) => f.endsWith('.webm'))
  .sort()
  .map((f) => path.join(CLIPS, f))

console.log('Clips a unir:', allWebm.map((f) => path.basename(f)))

const mp4s: string[] = []
for (const webm of allWebm) {
  const mp4 = webm.replace('.webm', '.mp4')
  execSync(
    `ffmpeg -y -i "${webm}" ` +
    `-vf "scale=1440:900:force_original_aspect_ratio=decrease,pad=1440:900:(ow-iw)/2:(oh-ih)/2" ` +
    `-r 30 -c:v libx264 -preset fast -crf 20 -c:a aac "${mp4}"`,
    { stdio: 'pipe' },
  )
  mp4s.push(mp4)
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

console.log(`\n✅  ${finalPath}`)
console.log(`   ${mins}m ${secs}s  |  ${mb} MB`)
