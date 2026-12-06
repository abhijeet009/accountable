// Edit an activity from a timeline, or log one from the dashboard with a contact picker.
import { zodResolver } from '@hookform/resolvers/zod';
import { useEffect } from 'react';
import { Controller, useForm } from 'react-hook-form';
import type { Activity } from '../../lib/api';
import { isoDateTime } from '../../lib/format';
import { applyServerErrors } from '../../lib/messages';
import { Dialog } from '../../ui/Dialog';
import { Field } from '../../ui/Field';
import { RecordPicker } from '../../ui/RecordPicker';
import { useToast } from '../../ui/Toast';
import { searchContacts } from '../contacts/api';
import { useSaveActivity } from './api';
import {
  TYPES,
  TYPE_LABEL,
  activitySchema,
  toActivityPayload,
  type ActivityValues,
} from './schema';

type Props = { open: boolean; onOpenChange: (open: boolean) => void; activity?: Activity };

export function ActivityForm({ open, onOpenChange, activity }: Props) {
  const save = useSaveActivity();
  const toast = useToast();
  const {
    register,
    handleSubmit,
    reset,
    setError,
    control,
    formState: { errors, isSubmitting },
  } = useForm<ActivityValues>({
    resolver: zodResolver(activitySchema),
    mode: 'onSubmit',
    reValidateMode: 'onChange',
  });

  useEffect(() => {
    if (!open) return;
    reset(
      activity
        ? {
            type: activity.type,
            description: activity.description,
            occurred_at: activity.occurred_at.slice(0, 16),
            follow_up_date: activity.follow_up_date ?? '',
            follow_up_done: activity.follow_up_done,
            contact: null,
          }
        : {
            type: 'call',
            description: '',
            occurred_at: isoDateTime(),
            follow_up_date: '',
            follow_up_done: false,
            contact: null,
          },
    );
  }, [open, activity, reset]);

  const submit = handleSubmit(async (values) => {
    if (!activity && !values.contact) {
      setError(
        'contact',
        { message: 'Choose a contact for this activity.' },
        { shouldFocus: true },
      );
      return;
    }
    try {
      const body = activity
        ? toActivityPayload(values)
        : { ...toActivityPayload(values), contact_id: values.contact!.id };
      await save.mutateAsync({ id: activity?.id, body });
      onOpenChange(false);
      toast(
        activity
          ? 'Activity saved'
          : `${TYPE_LABEL[values.type as keyof typeof TYPE_LABEL]} logged`,
      );
    } catch (error) {
      if (
        !applyServerErrors(
          error,
          setError,
          ['type', 'description', 'occurred_at', 'follow_up_date', 'contact'],
          { contact_id: 'contact' },
        )
      ) {
        toast('The activity wasn’t saved. Try again.', 'error');
      }
    }
  });

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={activity ? 'Edit activity' : 'Log activity'}
      description={
        <>
          Fields marked <span className="req">*</span> are required.
        </>
      }
    >
      <form className="modal-body form" noValidate onSubmit={submit} id="activity-form">
        {!activity && (
          <Field label="Contact" required error={errors.contact?.message} full>
            {(p) => (
              <Controller
                control={control}
                name="contact"
                render={({ field }) => (
                  <RecordPicker
                    {...p}
                    value={field.value}
                    onChange={field.onChange}
                    load={(q) => searchContacts(q)}
                    queryKey={['contact-options', null]}
                    placeholder="Choose a contact"
                    searchLabel="Search contacts"
                  />
                )}
              />
            )}
          </Field>
        )}
        <Field label="Type" required error={errors.type?.message}>
          {(p) => (
            <select className="select" {...p} {...register('type')}>
              {TYPES.map((t) => (
                <option key={t} value={t}>
                  {TYPE_LABEL[t]}
                </option>
              ))}
            </select>
          )}
        </Field>
        <Field label="Happened" error={errors.occurred_at?.message}>
          {(p) => (
            <input
              className="input mono"
              type="datetime-local"
              {...p}
              {...register('occurred_at')}
            />
          )}
        </Field>
        <Field label="Description" required error={errors.description?.message} full>
          {(p) => <textarea className="textarea" rows={3} {...p} {...register('description')} />}
        </Field>
        <Field label="Follow up on" error={errors.follow_up_date?.message}>
          {(p) => (
            <input className="input mono" type="date" {...p} {...register('follow_up_date')} />
          )}
        </Field>
        {activity && (
          <div className="field" style={{ alignSelf: 'end' }}>
            <label className="row" style={{ fontWeight: 500 }}>
              <input type="checkbox" {...register('follow_up_done')} /> Follow-up done
            </label>
          </div>
        )}
      </form>
      <div className="modal-foot">
        <button type="button" className="btn btn-ghost" onClick={() => onOpenChange(false)}>
          Cancel
        </button>
        <button
          type="submit"
          form="activity-form"
          className="btn btn-primary"
          disabled={isSubmitting}
        >
          {activity ? 'Save activity' : 'Log activity'}
        </button>
      </div>
    </Dialog>
  );
}
