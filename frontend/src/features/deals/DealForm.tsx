import { zodResolver } from '@hookform/resolvers/zod';
import { useEffect } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import type { Deal, Stage } from '../../lib/api';
import { applyServerErrors } from '../../lib/messages';
import { Dialog } from '../../ui/Dialog';
import { Field } from '../../ui/Field';
import { RecordPicker } from '../../ui/RecordPicker';
import { useToast } from '../../ui/Toast';
import { searchContacts } from '../contacts/api';
import { searchOrganizations } from '../organizations/api';
import { useSaveDeal } from './api';
import { dealSchema, emptyDeal, toDealPayload, type DealValues } from './schema';
import { STAGES, STAGE_LABEL, USUAL_PROBABILITY } from './stages';

export type DealPreset = {
  stage?: Stage;
  organization?: { id: number; name: string };
  contact?: { id: number; name: string };
};

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  deal?: Deal;
  preset?: DealPreset;
  onSaved?: (deal: Deal) => void;
};

const FIELDS = ['name', 'organization', 'contact', 'stage', 'value', 'probability', 'close_date'];
const RENAME = { organization_id: 'organization', contact_id: 'contact' };

export function DealForm({ open, onOpenChange, deal, preset, onSaved }: Props) {
  const save = useSaveDeal();
  const toast = useToast();
  const {
    register,
    handleSubmit,
    reset,
    setError,
    setValue,
    control,
    formState: { errors, isSubmitting },
  } = useForm<DealValues>({
    resolver: zodResolver(dealSchema),
    mode: 'onSubmit',
    reValidateMode: 'onChange',
    defaultValues: emptyDeal,
  });
  const organization = useWatch({ control, name: 'organization' });

  useEffect(() => {
    if (!open) return;
    if (deal) {
      reset({
        name: deal.name,
        organization: deal.organization_id
          ? { id: deal.organization_id, name: deal.organization_name ?? '' }
          : null,
        contact: deal.contact_id ? { id: deal.contact_id, name: deal.contact_name ?? '' } : null,
        stage: deal.stage,
        value: String(deal.value),
        probability: String(deal.probability),
        close_date: deal.close_date ?? '',
      });
    } else {
      const stage = preset?.stage ?? 'new';
      reset({
        ...emptyDeal,
        stage,
        probability: String(USUAL_PROBABILITY[stage]),
        organization: preset?.organization ?? null,
        contact: preset?.contact ?? null,
      });
    }
  }, [open, deal, preset, reset]);

  const submit = handleSubmit(async (values) => {
    try {
      const saved = await save.mutateAsync({ id: deal?.id, body: toDealPayload(values) });
      onOpenChange(false);
      toast('Deal saved');
      onSaved?.(saved);
    } catch (error) {
      if (!applyServerErrors(error, setError, FIELDS, RENAME))
        toast('The deal wasn’t saved. Try again.', 'error');
    }
  });

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={deal ? 'Edit deal' : 'New deal'}
      description={
        <>
          Fields marked <span className="req">*</span> are required.
        </>
      }
    >
      <form className="modal-body form" noValidate onSubmit={submit} id="deal-form">
        <Field label="Deal name" required error={errors.name?.message} full>
          {(p) => <input className="input" autoComplete="off" {...p} {...register('name')} />}
        </Field>
        <Field label="Organization" error={errors.organization?.message}>
          {(p) => (
            <Controller
              control={control}
              name="organization"
              render={({ field }) => (
                <RecordPicker
                  {...p}
                  value={field.value}
                  onChange={field.onChange}
                  load={searchOrganizations}
                  queryKey={['organization-options']}
                  placeholder="None"
                  searchLabel="Search organizations"
                />
              )}
            />
          )}
        </Field>
        <Field
          label="Main contact"
          error={errors.contact?.message}
          hint={organization ? `Contacts at ${organization.name} are listed first.` : undefined}
        >
          {(p) => (
            <Controller
              control={control}
              name="contact"
              render={({ field }) => (
                <RecordPicker
                  {...p}
                  value={field.value}
                  onChange={field.onChange}
                  load={(q) => searchContacts(q, organization?.id)}
                  queryKey={['contact-options', organization?.id ?? null]}
                  placeholder="None"
                  searchLabel="Search contacts"
                />
              )}
            />
          )}
        </Field>
        <Field label="Stage" required error={errors.stage?.message}>
          {(p) => (
            <select
              className="select"
              {...p}
              {...register('stage', {
                // FR-24: choosing a stage fills in its usual probability.
                onChange: (e) =>
                  setValue(
                    'probability',
                    String(USUAL_PROBABILITY[e.target.value as Stage] ?? ''),
                    { shouldValidate: !!errors.probability },
                  ),
              })}
            >
              {STAGES.map((s) => (
                <option key={s} value={s}>
                  {STAGE_LABEL[s]}
                </option>
              ))}
            </select>
          )}
        </Field>
        <Field label="Probability of close (%)" error={errors.probability?.message}>
          {(p) => (
            <input
              className="input mono"
              inputMode="numeric"
              autoComplete="off"
              {...p}
              {...register('probability')}
            />
          )}
        </Field>
        <Field label="Value (USD)" required error={errors.value?.message}>
          {(p) => (
            <div className="input-affix">
              <span aria-hidden="true">$</span>
              <input
                className="input"
                inputMode="numeric"
                autoComplete="off"
                {...p}
                {...register('value')}
              />
            </div>
          )}
        </Field>
        <Field label="Expected close date" error={errors.close_date?.message}>
          {(p) => <input className="input mono" type="date" {...p} {...register('close_date')} />}
        </Field>
      </form>
      <div className="modal-foot">
        <button type="button" className="btn btn-ghost" onClick={() => onOpenChange(false)}>
          Cancel
        </button>
        <button type="submit" form="deal-form" className="btn btn-primary" disabled={isSubmitting}>
          Save deal
        </button>
      </div>
    </Dialog>
  );
}
