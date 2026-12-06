import { zodResolver } from '@hookform/resolvers/zod';
import { useEffect } from 'react';
import { useForm } from 'react-hook-form';
import type { Organization } from '../../lib/api';
import { applyServerErrors } from '../../lib/messages';
import { Dialog } from '../../ui/Dialog';
import { Field } from '../../ui/Field';
import { useToast } from '../../ui/Toast';
import { useSaveOrganization } from './api';
import {
  emptyOrganization,
  organizationSchema,
  toOrganizationPayload,
  type OrganizationValues,
} from './schema';

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  organization?: Pick<Organization, 'id' | 'name' | 'website' | 'industry' | 'notes'>;
  onSaved?: (org: Organization) => void;
};

const FIELDS = ['name', 'website', 'industry', 'notes'];

export function OrganizationForm({ open, onOpenChange, organization, onSaved }: Props) {
  const save = useSaveOrganization();
  const toast = useToast();
  const form = useForm<OrganizationValues>({
    resolver: zodResolver(organizationSchema),
    mode: 'onSubmit',
    reValidateMode: 'onChange',
    defaultValues: emptyOrganization,
  });
  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors, isSubmitting },
  } = form;

  useEffect(() => {
    if (open) {
      reset(
        organization
          ? {
              name: organization.name,
              website: organization.website ?? '',
              industry: organization.industry ?? '',
              notes: organization.notes ?? '',
            }
          : emptyOrganization,
      );
    }
  }, [open, organization, reset]);

  const submit = handleSubmit(async (values) => {
    try {
      const saved = await save.mutateAsync({
        id: organization?.id,
        body: toOrganizationPayload(values),
      });
      onOpenChange(false);
      toast('Organization saved');
      onSaved?.(saved);
    } catch (error) {
      if (!applyServerErrors(error, setError, FIELDS))
        toast('The organization wasn’t saved. Try again.', 'error');
    }
  });

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={organization ? 'Edit organization' : 'New organization'}
      description={
        <>
          Fields marked <span className="req">*</span> are required.
        </>
      }
    >
      <form className="modal-body form" noValidate onSubmit={submit} id="organization-form">
        <Field label="Name" required error={errors.name?.message} full>
          {(p) => <input className="input" autoComplete="off" {...p} {...register('name')} />}
        </Field>
        <Field label="Website" error={errors.website?.message} hint="For example company.com">
          {(p) => <input className="input" autoComplete="off" {...p} {...register('website')} />}
        </Field>
        <Field label="Industry" error={errors.industry?.message}>
          {(p) => <input className="input" autoComplete="off" {...p} {...register('industry')} />}
        </Field>
        <Field label="Notes" error={errors.notes?.message} full>
          {(p) => <textarea className="textarea" rows={3} {...p} {...register('notes')} />}
        </Field>
      </form>
      <div className="modal-foot">
        <button type="button" className="btn btn-ghost" onClick={() => onOpenChange(false)}>
          Cancel
        </button>
        <button
          type="submit"
          form="organization-form"
          className="btn btn-primary"
          disabled={isSubmitting}
        >
          Save organization
        </button>
      </div>
    </Dialog>
  );
}
