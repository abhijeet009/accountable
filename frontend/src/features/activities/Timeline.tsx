// Activities and stage changes, newest first (FR-41), with edit, delete and follow-up done (FR-42).
import { useState } from 'react';
import { Link } from 'react-router-dom';
import type { Activity, Stage, TimelineItem } from '../../lib/api';
import { date, shortDate } from '../../lib/format';
import { ConfirmDelete } from '../../ui/ConfirmDelete';
import { Icon } from '../../ui/Icon';
import { useToast } from '../../ui/Toast';
import { STAGE_LABEL } from '../deals/stages';
import { ActivityForm } from './ActivityForm';
import { useDeleteActivity, useSaveActivity, useTimeline, type TimelineFor } from './api';
import { TYPE_LABEL } from './schema';

function FollowUp({ activity }: { activity: Activity }) {
  const save = useSaveActivity();
  const toast = useToast();
  if (!activity.follow_up_date) return null;
  const toggle = async () => {
    try {
      await save.mutateAsync({
        id: activity.id,
        body: { follow_up_done: !activity.follow_up_done },
      });
      toast(activity.follow_up_done ? 'Follow-up marked not done' : 'Follow-up done');
    } catch {
      toast('That didn’t save. Try again.', 'error');
    }
  };
  const when = shortDate(activity.follow_up_date);
  if (activity.follow_up_done) {
    return (
      <span className="follow done">
        <Icon name="check" />
        Follow-up done · {when}
        <button type="button" onClick={toggle}>
          Mark not done
        </button>
      </span>
    );
  }
  return (
    <span className="follow">
      <Icon name="calendar" />
      Follow up {when}
      {activity.follow_up_state === 'overdue' && (
        <>
          {' '}
          · <span className="overdue">Overdue</span>
        </>
      )}
      <button type="button" onClick={toggle}>
        Mark done
      </button>
    </span>
  );
}

type Props = { target: TimelineFor; showDeal?: boolean };

export function Timeline({ target, showDeal }: Props) {
  const { data, isLoading } = useTimeline(target);
  const [editing, setEditing] = useState<Activity | null>(null);
  const [deleting, setDeleting] = useState<Activity | null>(null);
  const remove = useDeleteActivity();
  const toast = useToast();

  if (isLoading) return <p className="muted">Loading the timeline…</p>;
  if (!data || data.length === 0) {
    return (
      <p className="muted" style={{ padding: '.5rem 0' }}>
        Nothing logged yet. Use the form above to log a note, call or email.
      </p>
    );
  }
  return (
    <>
      <ol className="timeline" aria-label="Timeline">
        {data.map((item: TimelineItem) => {
          if (item.kind === 'stage_change' && item.stage_change) {
            const c = item.stage_change;
            const move = `${STAGE_LABEL[c.from_stage as Stage]} to ${STAGE_LABEL[c.to_stage as Stage]}`;
            return (
              <li key={item.key}>
                <span className="type-icon t-stage">
                  <Icon name="stage" />
                </span>
                <div className="card stage-change">
                  <div className="card-head">
                    <span>
                      {showDeal ? (
                        <>
                          <Link to={`/deals/${c.deal_id}`}>
                            <b>{c.deal_name}</b>
                          </Link>{' '}
                          moved from {move}
                        </>
                      ) : (
                        `Moved from ${move}`
                      )}
                    </span>
                    <span className="when">{date(c.changed_at)}</span>
                  </div>
                </div>
              </li>
            );
          }
          const a = item.activity!;
          return (
            <li key={item.key}>
              <span className={`type-icon t-${a.type}`}>
                <Icon name={a.type} />
              </span>
              <div className="card">
                <div className="card-head">
                  <b>
                    {TYPE_LABEL[a.type]}
                    {!showDeal && a.contact_name ? ` with ${a.contact_name}` : ''}
                  </b>
                  <span className="when">{date(a.occurred_at)}</span>
                  <span className="tools">
                    <button
                      type="button"
                      className="icon-btn"
                      aria-label={`Edit ${TYPE_LABEL[a.type].toLowerCase()} from ${date(a.occurred_at)}`}
                      onClick={() => setEditing(a)}
                    >
                      <Icon name="edit" />
                    </button>
                    <button
                      type="button"
                      className="icon-btn"
                      aria-label={`Delete ${TYPE_LABEL[a.type].toLowerCase()} from ${date(a.occurred_at)}`}
                      onClick={() => setDeleting(a)}
                    >
                      <Icon name="trash" />
                    </button>
                  </span>
                </div>
                <div className="desc">{a.description}</div>
                {showDeal && a.deal_id && (
                  <div className="on-deal">
                    On deal: <Link to={`/deals/${a.deal_id}`}>{a.deal_name}</Link>
                  </div>
                )}
                <div>
                  <FollowUp activity={a} />
                </div>
              </div>
            </li>
          );
        })}
      </ol>
      <ActivityForm
        open={editing !== null}
        onOpenChange={(open) => {
          if (!open) setEditing(null);
        }}
        activity={editing ?? undefined}
      />
      <ConfirmDelete
        open={deleting !== null}
        onOpenChange={(open) => {
          if (!open) setDeleting(null);
        }}
        name={deleting ? `this ${TYPE_LABEL[deleting.type].toLowerCase()}` : ''}
        kind="activity"
        impact={{ kept: [], deleted: [] }}
        onConfirm={async () => {
          await remove.mutateAsync(deleting!.id);
          toast('Activity deleted');
        }}
      />
    </>
  );
}
