import { z } from 'zod';

export const cancelAppointmentSchema = z.object({
  body: z.object({
    reason: z.string().trim().min(1).max(300),
  }),
  params: z.object({ id: z.string() }),
});

export const rescheduleAppointmentSchema = z.object({
  body: z.object({
    newSlotId: z.string().min(1),
  }),
  params: z.object({ id: z.string() }),
});

export const rejectAppointmentSchema = z.object({
  body: z.object({ reason: z.string().trim().min(1).max(300) }),
  params: z.object({ id: z.string().min(1) }),
});

export const appointmentIdSchema = z.object({
  params: z.object({ id: z.string().min(1) }),
});
