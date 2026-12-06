import { zodResolver } from '@hookform/resolvers/zod';
import { useEffect } from 'react';
import { Controller, useForm } from 'react-hook-form';
import type { Contact } from '../../lib/api';
import { applyServerErrors } from '../../lib/messages';
import { Dialog } from '../../ui/Dialog';
import { Field } from '../../ui/Field';
import { RecordPicker } from '../../ui/RecordPicker';
import { useToast } from '../../ui/Toast';
import { searchOrganizations } from '../organizations/api';
import { useSaveContact } from './api';
import {
  STATUSES,
  STATUS_LABEL,
  contactSchema,
  emptyContact,
  toContactPayload,
  type ContactValues,
} from './schema';

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  contact?: Contact;
  organization?: { id: number; name: string };
  onSaved?: (contact: Contact) => void;
};

const FIELDS = ['name', 'email', 'phone', 'job_title', 'organization', 'status'];

export function ContactForm({ open, onOpenChange, contact, organization, onSaved }: Props) {
  const save = useSaveContact();
  const toast = useToast();
  const {
    register,
    handleSubmit,
    reset,
    setError,
    control,
    formState: { errors, isSubmitting },
  } = useForm<ContactValues>({
    resolver: zodResolver(contactSchema),
    mode: 'onSubmit',
    reValidateMode: 'onChange',
    defaultValues: emptyContact,
  });

  useEffect(() => {
    if (!open) return;
    reset(
      contact
        ? {
            name: contact.name,
            email: contact.email ?? '',
            phone: contact.phone ?? '',
            job_title: contact.job_title ?? '',
            organization: contact.organization_id
              ? { id: contact.organization_id, name: contact.organization_name ?? '' }
              : null,
            status: contact.status,
          }
        : { ...emptyContact, organization: organization ?? null },
    );
  }, [open, contact, organization, reset]);

  const submit = handleSubmit(async (values) => {
    try {
      const saved = await save.mutateAsync({ id: contact?.id, body: toContactPayload(values) });
      onOpenChange(false);
      toast('Contact saved');
      onSaved?.(saved);
    } catch (error) {
      if (!applyServerErrors(error, setError, FIELDS, { organization_id: 'organization' }))
        toast('The contact wasn’t saved. Try again.', 'error');
    }
  });

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={contact ? 'Edit contact' : 'New contact'}
      description={
        <>
          Fields marked <span className="req">*</span> are required.
        </>
      }
    >
      <form className="modal-body form" noValidate onSubmit={submit} id="contact-form">
        <Field label="Name" required error={errors.name?.message} full>
          {(p) => <input className="input" autoComplete="off" {...p} {...register('name')} />}
        </Field>
        <Field label="Email" error={errors.email?.message}>
          {(p) => (
            <input
              className="input"
              type="email"
              autoComplete="off"
              {...p}
              {...register('email')}
            />
          )}
        </Field>
        <Field label="Phone" error={errors.phone?.message}>
          {(p) => (
            <input
              className="input mono"
              type="tel"
              autoComplete="off"
              {...p}
              {...register('phone')}
            />
          )}
        </Field>
        <Field label="Job title" error={errors.job_title?.message}>
          {(p) => <input className="input" autoComplete="off" {...p} {...register('job_title')} />}
        </Field>
        <Field label="Status" required error={errors.status?.message}>
          {(p) => (
            <select className="select" {...p} {...register('status')}>
              {STATUSES.map((s) => (
                <option key={s} value={s}>
                  {STATUS_LABEL[s]}
                </option>
              ))}
            </select>
          )}
        </Field>
        <Field label="Organization" error={errors.organization?.message} full>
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
      </form>
      <div className="modal-foot">
        <button type="button" className="btn btn-ghost" onClick={() => onOpenChange(false)}>
          Cancel
        </button>
        <button
          type="submit"
          form="contact-form"
          className="btn btn-primary"
          disabled={isSubmitting}
        >
          Save contact
        </button>
      </div>
    </Dialog>
  );
}
