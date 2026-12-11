import { createHmac } from 'node:crypto'
import { expect, type Page } from '@playwright/test'

export interface DemoUser {
  email: string
  password: string
  /** Only the supervisor has the second factor enabled in the seed. */
  totpSecret?: string
}

/** Users created by the demo seed (ApplicationDbContextInitialiser). */
export const DEMO_USERS = {
  coordinator: { email: 'ana@demo.dev', password: 'Password123!' },
  administrator: { email: 'carlos@demo.dev', password: 'Password123!' },
  supervisor: { email: 'sofia@demo.dev', password: 'Password123!', totpSecret: 'JBSWY3DPEHPK3PXP' },
  delivery: { email: 'marco@demo.dev', password: 'Password123!' },
} satisfies Record<string, DemoUser>

function base32Decode(input: string): Buffer {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'
  let bits = 0
  let value = 0
  const bytes: number[] = []

  for (const char of input.replace(/=+$/, '').toUpperCase()) {
    const index = alphabet.indexOf(char)
    if (index === -1) throw new Error(`Invalid base32 character: ${char}`)
    value = (value << 5) | index
    bits += 5
    if (bits >= 8) {
      bits -= 8
      bytes.push((value >>> bits) & 0xff)
    }
  }

  return Buffer.from(bytes)
}

/** RFC 6238 TOTP (SHA-1, 6 digits, 30 s), enough to answer the demo 2FA challenge. */
export function totp(secret: string, at: number = Date.now()): string {
  const counter = Math.floor(at / 1000 / 30)
  const message = Buffer.alloc(8)
  message.writeUInt32BE(Math.floor(counter / 2 ** 32), 0)
  message.writeUInt32BE(counter >>> 0, 4)

  const hmac = createHmac('sha1', base32Decode(secret)).update(message).digest()
  const offset = hmac[hmac.length - 1] & 0x0f
  const code =
    ((hmac[offset] & 0x7f) << 24) |
    (hmac[offset + 1] << 16) |
    (hmac[offset + 2] << 8) |
    hmac[offset + 3]

  return String(code % 1_000_000).padStart(6, '0')
}

/**
 * Logs a demo user in through the real login form (and the 2FA form when needed).
 * Selectors are language-agnostic on purpose: the app detects the browser language.
 */
export async function login(page: Page, user: DemoUser): Promise<void> {
  // Fix the interface language so specs that need visible text are deterministic.
  await page.addInitScript(() => localStorage.setItem('smart-routes.language', 'es'))
  await page.goto('/login')
  await page.locator('input[type="email"]').fill(user.email)
  await page.locator('input[type="password"]').fill(user.password)
  await page.locator('form button[type="submit"]').click()

  if (user.totpSecret) {
    await page.waitForURL('**/two-factor')
    const code = totp(user.totpSecret)
    const digits = page.locator('input[inputmode="numeric"]')
    for (let index = 0; index < code.length; index++) {
      await digits.nth(index).fill(code[index])
    }
    await page.locator('form button[type="submit"]').click()
  }

  await expect(page).toHaveURL((url) => url.pathname === '/')
}
