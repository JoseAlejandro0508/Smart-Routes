// src/features/auth/schemas.ts
import { z } from 'zod'
import type { TFunction } from 'i18next'

// ── Reglas de contraseña: compartidas entre esquema y UI ────
// En Zod 4 los formatos de string viven en el nivel superior
// (z.email(), no z.string().email() como en v3).
/** Indica si un texto ya tiene forma de correo (para consultar disponibilidad en vivo). */
export const isValidEmail = (value: string) => z.email().safeParse(value).success

/** Indica si un teléfono tiene formato E.164 (lada internacional y 8-15 dígitos). */
export const isValidPhone = (value: string) =>
  /^\+[1-9]\d{7,14}$/.test(value.trim().replace(/[\s().-]/g, ''))

/** Esquema de validación para el formulario de inicio de sesión. */
export const loginSchema = z.object({
  email: z.email('Escribe un correo válido'),
  password: z.string().min(1, 'La contraseña es obligatoria'),
  remember: z.boolean(),
})

/** Valores inferidos del formulario de inicio de sesión. */
export type LoginValues = z.infer<typeof loginSchema>

// ── Chequeos de fortaleza (los usará el medidor y el registro) ──
/** Calcula los indicadores de fortaleza para una contraseña. */
export const passwordChecks = (pw: string) => ({
  minLength: pw.length >= 8,
  hasUppercase: /[A-Z]/.test(pw),
  hasNumber: /\d/.test(pw),
  hasSymbol: /[^A-Za-z0-9]/.test(pw),
})

/** Etiquetas visibles para cada indicador de fortaleza de contraseña. */
export const PASSWORD_CHECK_LABELS = {
  minLength: '8+ caracteres',
  hasUppercase: 'Una mayúscula',
  hasNumber: 'Un número',
  hasSymbol: 'Un símbolo',
} as const

/** Claves de los indicadores de fortaleza de contraseña. */
export type PasswordCheckKey = keyof typeof PASSWORD_CHECK_LABELS

// Esquema de registro ya preparado (lo usaremos en el Paso 6):
// superRefine ejecuta las reglas COMPLEJAS tras validar las simples.
/** Esquema de validación para el formulario de registro. */
export const registerSchema = z
  .object({
    name: z.string().min(2, 'Cuéntanos tu nombre (mín. 2 letras)'),
    email: z.email('Escribe un correo válido'),
    phoneNumber: z
      .string()
      .trim()
      .refine(
        (value) => value === '' || isValidPhone(value),
        'Escribe un teléfono con lada internacional, p. ej. +52 55 1234 5678',
      ),
    password: z.string().min(8, 'Mínimo 8 caracteres'),
    confirmPassword: z.string().min(1, 'Confirma tu contraseña'),
    acceptTerms: z.boolean().refine((v) => v, 'Debes aceptar los términos'),
  })
  .superRefine((values, ctx) => {
    if (values.password !== values.confirmPassword) {
      // Un error de esquema puede apuntar a CUALQUIER campo
      ctx.addIssue({
        code: 'custom',
        path: ['confirmPassword'],
        message: 'Las contraseñas no coinciden',
      })
    }
  })

/** Valores inferidos del formulario de registro. */
export type RegisterValues = z.infer<typeof registerSchema>

/** Esquema de validación para solicitar recuperación de contraseña. */
export const forgotSchema = z.object({
  email: z.email('Escribe un correo válido'),
})
/** Valores inferidos del formulario de recuperación de contraseña. */
export type ForgotValues = z.infer<typeof forgotSchema>

/** Esquema de validación para restablecer la contraseña con un token. */
export const resetSchema = z
  .object({
    password: z.string().min(8, 'Mínimo 8 caracteres'),
    confirmPassword: z.string().min(1, 'Confirma tu contraseña'),
  })
  .superRefine((v, ctx) => {
    if (v.password !== v.confirmPassword) {
      ctx.addIssue({
        code: 'custom',
        path: ['confirmPassword'],
        message: 'Las contraseñas no coinciden',
      })
    }
  })

/** Esquema de validación para cambiar la contraseña desde el perfil. */
export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, 'Escribe tu contraseña actual'),
    password: z.string().min(8, 'Mínimo 8 caracteres'),
    confirmPassword: z.string().min(1, 'Confirma la nueva contraseña'),
  })
  .superRefine((v, ctx) => {
    if (v.password === v.currentPassword) {
      ctx.addIssue({
        code: 'custom',
        path: ['password'],
        message: 'La nueva debe ser distinta de la actual',
      })
    }
    if (v.password !== v.confirmPassword) {
      ctx.addIssue({
        code: 'custom',
        path: ['confirmPassword'],
        message: 'Las contraseñas no coinciden',
      })
    }
  })
/** Valores inferidos del formulario de cambio de contraseña. */
export type ChangePasswordValues = z.infer<typeof changePasswordSchema>
/** Valores inferidos del formulario de restablecimiento de contraseña. */
export type ResetValues = z.infer<typeof resetSchema>

/** Esquema de restablecimiento con código SMS (modo sin enlace). */
export const resetSmsSchema = z
  .object({
    code: z.string().regex(/^\d{6}$/, 'Escribe el código de 6 dígitos'),
    password: z.string().min(8, 'Mínimo 8 caracteres'),
    confirmPassword: z.string().min(1, 'Confirma tu contraseña'),
  })
  .superRefine((v, ctx) => {
    if (v.password !== v.confirmPassword) {
      ctx.addIssue({
        code: 'custom',
        path: ['confirmPassword'],
        message: 'Las contraseñas no coinciden',
      })
    }
  })

/** Valores inferidos del restablecimiento con código SMS. */
export type ResetSmsValues = z.infer<typeof resetSmsSchema>

// ── Fábricas i18n ───────────────────────────────────────────────
// Los esquemas de arriba conservan los mensajes en español (los usan las
// pruebas). Las pantallas usan estas fábricas para que los mensajes de
// validación sigan el idioma activo.

/** Crea el esquema de login con mensajes en el idioma activo. */
export function createLoginSchema(t: TFunction) {
  return z.object({
    email: z.email(t('auth.validation.invalidEmail')),
    password: z.string().min(1, t('auth.validation.passwordRequired')),
    remember: z.boolean(),
  })
}

/** Crea el esquema de registro con mensajes en el idioma activo. */
export function createRegisterSchema(t: TFunction) {
  return z
    .object({
      name: z.string().min(2, t('auth.validation.required')),
      email: z.email(t('auth.validation.invalidEmail')),
      phoneNumber: z
        .string()
        .trim()
        .refine((value) => value === '' || isValidPhone(value), t('auth.validation.invalidPhone')),
      password: z.string().min(8, t('auth.validation.passwordMin', { count: 8 })),
      confirmPassword: z.string().min(1, t('auth.validation.required')),
      acceptTerms: z.boolean().refine((v) => v, t('auth.validation.required')),
    })
    .superRefine((values, ctx) => {
      if (values.password !== values.confirmPassword) {
        ctx.addIssue({
          code: 'custom',
          path: ['confirmPassword'],
          message: t('auth.validation.passwordsMismatch'),
        })
      }
    })
}

/** Crea el esquema de recuperación con mensajes en el idioma activo. */
export function createForgotSchema(t: TFunction) {
  return z.object({
    email: z.email(t('auth.validation.invalidEmail')),
  })
}

/** Crea el esquema de restablecimiento con mensajes en el idioma activo. */
export function createResetSchema(t: TFunction) {
  return z
    .object({
      password: z.string().min(8, t('auth.validation.passwordMin', { count: 8 })),
      confirmPassword: z.string().min(1, t('auth.validation.required')),
    })
    .superRefine((v, ctx) => {
      if (v.password !== v.confirmPassword) {
        ctx.addIssue({
          code: 'custom',
          path: ['confirmPassword'],
          message: t('auth.validation.passwordsMismatch'),
        })
      }
    })
}

/** Crea el esquema de restablecimiento con código SMS en el idioma activo. */
export function createResetSmsSchema(t: TFunction) {
  return z
    .object({
      code: z.string().regex(/^\d{6}$/, t('auth.validation.codeLength', { count: 6 })),
      password: z.string().min(8, t('auth.validation.passwordMin', { count: 8 })),
      confirmPassword: z.string().min(1, t('auth.validation.required')),
    })
    .superRefine((v, ctx) => {
      if (v.password !== v.confirmPassword) {
        ctx.addIssue({
          code: 'custom',
          path: ['confirmPassword'],
          message: t('auth.validation.passwordsMismatch'),
        })
      }
    })
}

/** Crea el esquema de cambio de contraseña con mensajes en el idioma activo. */
export function createChangePasswordSchema(t: TFunction) {
  return z
    .object({
      currentPassword: z.string().min(1, t('auth.validation.currentRequired')),
      password: z.string().min(8, t('auth.validation.passwordMin', { count: 8 })),
      confirmPassword: z.string().min(1, t('auth.validation.required')),
    })
    .superRefine((v, ctx) => {
      if (v.password === v.currentPassword) {
        ctx.addIssue({
          code: 'custom',
          path: ['password'],
          message: t('auth.validation.newMustDiffer'),
        })
      }
      if (v.password !== v.confirmPassword) {
        ctx.addIssue({
          code: 'custom',
          path: ['confirmPassword'],
          message: t('auth.validation.passwordsMismatch'),
        })
      }
    })
}