import { z } from 'zod';
import { MSG, orNull } from '../../lib/messages';

export const TYPES = ['note', 'call', 'email'] as const;
export type ActivityType = (typeof TYPES)[number];
export const TYPE_LABEL: Record<ActivityType, string> = {
  note: 'Note',
  call: 'Call',
  email: 'Email',
};

export const activitySchema = z.object({
  type: z.string().refine((v) => (TYPES as readonly string[]).includes(v), MSG.type),
  description: z.string().refine((v) => v.trim().length > 0, MSG.description),
  occurred_at: z.string(),
  follow_up_date: z.string(),
  follow_up_done: z.boolean(),
  contact: z.object({ id: z.number(), name: z.string() }).nullable(),
});

export type ActivityValues = z.infer<typeof activitySchema>;

export const toActivityPayload = (v: ActivityValues) => ({
  type: v.type,
  description: v.description.trim(),
  occurred_at: orNull(v.occurred_at),
  follow_up_date: orNull(v.follow_up_date),
  follow_up_done: v.follow_up_done,
});
