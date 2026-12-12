// src/features/orders/schemas.ts
import { z } from 'zod'

/** Esquema de validación para el formulario de crear pedido. */
export const orderSchema = z.object({
  description: z.string().trim().min(1, 'La descripción es obligatoria').max(500, 'Máximo 500 caracteres'),
  deliveryType: z.enum(['Parcel', 'Documents', 'Perishable']),
  priority: z.enum(['Low', 'Medium', 'Urgent']),
  weightKg: z.number().positive('El peso debe ser mayor a 0'),
  entryDate: z.string().min(1, 'La fecha de ingreso es obligatoria'),
  deadlineAt: z.string().min(1, 'La fecha límite es obligatoria'),
  distributionCenterId: z.number().int().positive('Selecciona un centro válido'),
  stopId: z.number().int().positive('Selecciona una parada válida').optional(),
  stopAddress: z.string().optional(),
  stopZoneId: z.number().int().positive().optional(),
  stopZoneName: z.string().optional(),
}).superRefine((values, context) => {
  const hasExistingStop = Number.isInteger(values.stopId) && (values.stopId ?? 0) > 0
  const hasNewStop = Boolean(values.stopAddress?.trim()) && Number.isInteger(values.stopZoneId) && (values.stopZoneId ?? 0) > 0
  if (!hasExistingStop && !hasNewStop) {
    context.addIssue({ code: 'custom', path: ['stopId'], message: 'Selecciona una parada o indica dirección y zona.' })
  }
})

/** Valores inferidos del formulario de pedidos. */
export type OrderValues = z.infer<typeof orderSchema>
