// src/features/routes/schemas.ts
import { z } from 'zod'

/** Esquema de validación para el formulario de generar ruta. */
export const generateRouteSchema = z.object({
  scheduledDate: z.string().min(1, 'La fecha programada es obligatoria'),
  deliveryPersonId: z.string().min(1, 'Selecciona un repartidor'),
  distributionCenterId: z.number().int().positive('Selecciona un centro válido'),
  balanceCriterionId: z.number().int().positive('Selecciona un criterio válido'),
})

/** Valores inferidos del formulario de generar ruta. */
export type GenerateRouteValues = z.infer<typeof generateRouteSchema>

/** Esquema de validación para el formulario de revisión de ruta. */
export const addReviewSchema = z
  .object({
    decision: z.enum(['Approved', 'Rejected']),
    observations: z.string().trim().optional(),
    reconfigCriterionId: z.string().optional(),
  })
  .superRefine((values, ctx) => {
    if (values.decision === 'Rejected' && !values.observations?.trim()) {
      ctx.addIssue({
        code: 'custom',
        path: ['observations'],
        message: 'Escribe una observación antes de rechazar la ruta',
      })
    }
  })

/** Valores inferidos del formulario de revisión de ruta. */
export type AddReviewValues = z.infer<typeof addReviewSchema>
