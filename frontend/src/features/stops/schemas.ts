// src/features/stops/schemas.ts
import { z } from 'zod'

const optionalLatitude = z
  .number()
  .min(-90, 'La latitud debe estar entre -90 y 90')
  .max(90, 'La latitud debe estar entre -90 y 90')
  .optional()

const optionalLongitude = z
  .number()
  .min(-180, 'La longitud debe estar entre -180 y 180')
  .max(180, 'La longitud debe estar entre -180 y 180')
  .optional()

/** Esquema de validación para el formulario de crear/editar parada. */
export const stopSchema = z
  .object({
    address: z.string().trim().min(1, 'La dirección es obligatoria').max(300, 'Máximo 300 caracteres'),
    zoneId: z.number().int().positive('Selecciona una zona válida'),
    latitude: optionalLatitude,
    longitude: optionalLongitude,
  })
  .refine(
    (values) => (values.latitude === undefined) === (values.longitude === undefined),
    {
      message: 'Indica latitud y longitud juntas, o deja ambas vacías',
      path: ['latitude'],
    },
  )

/** Valores inferidos del formulario de paradas. */
export type StopValues = z.infer<typeof stopSchema>
