import { z } from 'zod';
import { MSG, wholeNumber } from '../../lib/messages';
import { STAGES } from './stages';

const option = z.object({ id: z.number(), name: z.string() }).nullable();

export const dealSchema = z.object({
  name: z
    .string()
    .refine((v) => v.trim().length > 0, MSG.name('deal'))
    .refine((v) => v.trim().length <= 200, MSG.nameLong),
  organization: option,
  contact: option,
  stage: z.string().refine((v) => (STAGES as string[]).includes(v), MSG.stage),
  value: z.string().superRefine((v, ctx) => {
    const n = wholeNumber(v);
    if (v.trim() === '' || Number.isNaN(n))
      ctx.addIssue({ code: 'custom', message: MSG.valueEmpty });
    else if (n < 0) ctx.addIssue({ code: 'custom', message: MSG.valueNegative });
  }),
  probability: z.string().refine((v) => {
    if (v.trim() === '') return true;
    const n = wholeNumber(v);
    return !Number.isNaN(n) && n >= 0 && n <= 100;
  }, MSG.probability),
  close_date: z.string(),
});

export type DealValues = z.infer<typeof dealSchema>;

export const emptyDeal: DealValues = {
  name: '',
  organization: null,
  contact: null,
  stage: 'new',
  value: '',
  probability: '10',
  close_date: '',
};

export const toDealPayload = (v: DealValues) => ({
  name: v.name.trim(),
  organization_id: v.organization?.id ?? null,
  contact_id: v.contact?.id ?? null,
  stage: v.stage,
  value: wholeNumber(v.value),
  probability: v.probability.trim() === '' ? null : wholeNumber(v.probability),
  close_date: v.close_date || null,
});
