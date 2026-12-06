import { z } from 'zod';
import { MSG, isEmail, orNull } from '../../lib/messages';

const option = z.object({ id: z.number(), name: z.string() }).nullable();

export const STATUSES = ['lead', 'qualified', 'customer'] as const;
export type Status = (typeof STATUSES)[number];
export const STATUS_LABEL: Record<Status, string> = {
  lead: 'Lead',
  qualified: 'Qualified',
  customer: 'Customer',
};

export const contactSchema = z.object({
  name: z
    .string()
    .refine((v) => v.trim().length > 0, MSG.name('contact'))
    .refine((v) => v.trim().length <= 200, MSG.nameLong),
  email: z.string().refine((v) => v.trim() === '' || isEmail(v.trim()), MSG.email),
  phone: z.string().refine((v) => v.trim().length <= 50, MSG.tooLong(50)),
  job_title: z.string().refine((v) => v.trim().length <= 100, MSG.tooLong(100)),
  organization: option,
  status: z.string().refine((v) => (STATUSES as readonly string[]).includes(v), MSG.status),
});

export type ContactValues = z.infer<typeof contactSchema>;

export const emptyContact: ContactValues = {
  name: '',
  email: '',
  phone: '',
  job_title: '',
  organization: null,
  status: 'lead',
};

export const toContactPayload = (v: ContactValues) => ({
  name: v.name.trim(),
  email: orNull(v.email),
  phone: orNull(v.phone),
  job_title: orNull(v.job_title),
  organization_id: v.organization?.id ?? null,
  status: v.status,
});
