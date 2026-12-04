import { z } from 'zod';
import { DONATION_TITLES } from '../types/donation.dto';

export const createDonationSchema = z
  .object({
    monto: z
      .number()
      .finite('El monto debe ser un número válido')
      .positive('El monto debe ser mayor a $0')
      .max(10000000, 'El monto máximo permitido por donación es $10.000.000'),
    esAnonima: z.boolean().default(false),
    mensaje: z
      .string()
      .trim()
      .max(300, 'El mensaje no puede superar los 300 caracteres')
      .optional()
      .default(''),
  })
  .strict();

export const confirmDonationSchema = z
  .object({
    paymentId: z.string().trim().min(1).max(120).optional(),
  })
  .strict();

export const selectDonationTitleSchema = z
  .object({
    titulo: z.enum(DONATION_TITLES).nullable(),
  })
  .strict();

export type CreateDonationInput = z.infer<typeof createDonationSchema>;
export type ConfirmDonationInput = z.infer<typeof confirmDonationSchema>;
export type SelectDonationTitleInput = z.infer<typeof selectDonationTitleSchema>;
