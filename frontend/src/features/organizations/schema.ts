import { z } from 'zod';
import { MSG, isWebsite, orNull } from '../../lib/messages';

export const organizationSchema = z.object({
  name: z
    .string()
    .refine((v) => v.trim().length > 0, MSG.name('organization'))
    .refine((v) => v.trim().length <= 200, MSG.nameLong),
  website: z.string().refine((v) => v.trim() === '' || isWebsite(v), MSG.website),
  industry: z.string().refine((v) => v.trim().length <= 100, MSG.tooLong(100)),
  notes: z.string(),
});

export type OrganizationValues = z.infer<typeof organizationSchema>;

export const emptyOrganization: OrganizationValues = {
  name: '',
  website: '',
  industry: '',
  notes: '',
};

export const toOrganizationPayload = (v: OrganizationValues) => ({
  name: v.name.trim(),
  website: orNull(v.website),
  industry: orNull(v.industry),
  notes: orNull(v.notes),
});
