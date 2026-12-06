// Log an activity from a contact or deal page (FR-40).
import { zodResolver } from '@hookform/resolvers/zod';
import { forwardRef, useId, useImperativeHandle, useRef } from 'react';
import { useForm } from 'react-hook-form';
import { isoDateTime } from '../../lib/format';
import { applyServerErrors } from '../../lib/messages';
import { useToast } from '../../ui/Toast';
import { useSaveActivity } from './api';
import {
  TYPES,
  TYPE_LABEL,
  activitySchema,
  toActivityPayload,
  type ActivityType,
  type ActivityValues,
} from './schema';

export type ComposerHandle = { focus: () => void };
type Props = { contactId?: number; dealId?: number };

const fresh = (type: string = 'note'): ActivityValues => ({
  type,
  description: '',
  occurred_at: isoDateTime(),
  follow_up_date: '',
  follow_up_done: false,
  contact: null,
});

export const Composer = forwardRef<ComposerHandle, Props>(function Composer(
  { contactId, dealId },
  ref,
) {
  const id = useId();
  const save = useSaveActivity();
  const toast = useToast();
  const textRef = useRef<HTMLTextAreaElement | null>(null);
  const {
    register,
    handleSubmit,
    reset,
    setError,
    setValue,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<ActivityValues>({
    resolver: zodResolver(activitySchema),
    mode: 'onSubmit',
    reValidateMode: 'onChange',
    defaultValues: fresh(),
  });
  useImperativeHandle(ref, () => ({ focus: () => textRef.current?.focus() }));
  const type = watch('type') as ActivityType;
  const { ref: descRef, ...desc } = register('description');

  const submit = handleSubmit(async (values) => {
    try {
      await save.mutateAsync({
        body: {
          ...toActivityPayload(values),
          contact_id: contactId ?? null,
          deal_id: dealId ?? null,
        },
      });
      reset(fresh(values.type));
      toast(`${TYPE_LABEL[values.type as ActivityType]} logged`);
    } catch (error) {
      if (
        !applyServerErrors(error, setError, [
          'description',
          'occurred_at',
          'follow_up_date',
          'type',
        ])
      ) {
        toast('The activity wasn’t saved. Try again.', 'error');
      }
    }
  });

  return (
    <form className="composer" noValidate onSubmit={submit} aria-label="Log an activity">
      <div className="segmented" role="group" aria-label="Activity type">
        {TYPES.map((t) => (
          <button
            key={t}
            type="button"
            aria-pressed={type === t}
            onClick={() => setValue('type', t)}
          >
            {TYPE_LABEL[t]}
          </button>
        ))}
      </div>
      <textarea
        className="textarea"
        rows={2}
        aria-label="Description"
        placeholder={`What happened? For example, “${type === 'call' ? 'Talked about the 12-month term' : type === 'email' ? 'Sent the proposal' : 'Budget approved for Q1'}”`}
        aria-invalid={errors.description ? true : undefined}
        aria-describedby={errors.description ? `${id}-err` : undefined}
        ref={(el) => {
          descRef(el);
          textRef.current = el;
        }}
        {...desc}
      />
      {errors.description && (
        <div className="error" id={`${id}-err`}>
          {errors.description.message}
        </div>
      )}
      <div className="row">
        <label htmlFor={`${id}-at`}>Happened</label>
        <input
          id={`${id}-at`}
          className="input"
          type="datetime-local"
          {...register('occurred_at')}
        />
        <label htmlFor={`${id}-fu`} style={{ marginLeft: '.5rem' }}>
          Follow up on
        </label>
        <input id={`${id}-fu`} className="input" type="date" {...register('follow_up_date')} />
        <span className="spacer" />
        <button type="submit" className="btn btn-primary" disabled={isSubmitting}>
          Log {TYPE_LABEL[type].toLowerCase()}
        </button>
      </div>
    </form>
  );
});
