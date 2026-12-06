// The dashboard (FR-60 to FR-67), following mockup C.
import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import type { Activity, FeedItem } from '../../lib/api';
import { headerDate, money, plural, recentTime, shortDate } from '../../lib/format';
import { Dialog } from '../../ui/Dialog';
import { usePageTitle } from '../../ui/PageHeader';
import { useShortcut } from '../../ui/Shortcuts';
import { useToast } from '../../ui/Toast';
import { ActivityForm } from '../activities/ActivityForm';
import { useFeed, useSaveActivity } from '../activities/api';
import { DealForm } from '../deals/DealForm';
import { STAGE_LABEL } from '../deals/stages';
import { useDashboard } from './api';
import { DealsWonChart, FunnelChart, RevenueChart } from './charts';
import { GlobalSearch } from './GlobalSearch';

const TAG: Record<FeedItem['kind'], string> = {
  call: 'CALL',
  email: 'EMAIL',
  note: 'NOTE',
  stage: 'STAGE',
  won: 'WON',
  lost: 'LOST',
};

function FeedRow({ item }: { item: FeedItem }) {
  const link =
    item.deal_id &&
    (item.kind === 'stage' || item.kind === 'won' || item.kind === 'lost' || !item.contact_id)
      ? `/deals/${item.deal_id}`
      : item.contact_id
        ? `/contacts/${item.contact_id}`
        : `/deals/${item.deal_id}`;
  let summary: React.ReactNode;
  if (item.kind === 'stage')
    summary = (
      <>
        <b>{item.deal_name}</b> → {STAGE_LABEL[item.to_stage as keyof typeof STAGE_LABEL]}
      </>
    );
  else if (item.kind === 'won' || item.kind === 'lost')
    summary = (
      <>
        <b>{item.deal_name}</b> · {money(item.value ?? 0)}
      </>
    );
  else
    summary = (
      <>
        {item.contact_name ?? item.deal_name} · {item.description}
      </>
    );
  return (
    <tr>
      <td className="when">{recentTime(item.at)}</td>
      <td>
        <span className={`tag tag-${item.kind}`}>{TAG[item.kind]}</span>
      </td>
      <td>
        <Link to={link} className="ttl" style={{ color: 'var(--ink)' }}>
          {summary}
        </Link>
      </td>
    </tr>
  );
}

function FollowUpRow({ activity, overdue }: { activity: Activity; overdue: boolean }) {
  const save = useSaveActivity();
  const toast = useToast();
  const today = new Date();
  const due = activity.follow_up_date!;
  const isToday = shortDate(due, today) === shortDate(today, today);
  const task = activity.description;
  return (
    <tr className={overdue ? 'over' : undefined}>
      <td>
        <input
          type="checkbox"
          aria-label={`Mark “${task}” done`}
          disabled={save.isPending}
          onChange={async () => {
            try {
              await save.mutateAsync({ id: activity.id, body: { follow_up_done: true } });
              toast('Follow-up done');
            } catch {
              toast('That didn’t save. Try again.', 'error');
            }
          }}
        />
      </td>
      <td>
        <span className="ttl" title={task}>
          {task}
        </span>
      </td>
      <td>
        {activity.contact_id ? (
          <Link to={`/contacts/${activity.contact_id}`} className="muted">
            {activity.contact_name}
          </Link>
        ) : (
          <span className="muted">{activity.deal_name}</span>
        )}
      </td>
      <td className="n d">
        {isToday ? 'Today' : shortDate(due, today)}
        {overdue && <span className="sr-only"> (overdue)</span>}
      </td>
    </tr>
  );
}

function AllActivity({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
}) {
  const feed = useFeed(open);
  const items = feed.data?.pages.flatMap((p) => p.items) ?? [];
  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title="Recent activity"
      description="Activities and stage changes, newest first."
    >
      <div className="modal-body">
        <table className="compact" aria-label="All recent activity">
          <tbody>
            {items.map((item) => (
              <FeedRow key={item.key} item={item} />
            ))}
          </tbody>
        </table>
      </div>
      <div className="modal-foot">
        {feed.hasNextPage && (
          <button
            type="button"
            className="btn"
            disabled={feed.isFetchingNextPage}
            onClick={() => feed.fetchNextPage()}
          >
            Load more
          </button>
        )}
        <button type="button" className="btn btn-ghost" onClick={() => onOpenChange(false)}>
          Close
        </button>
      </div>
    </Dialog>
  );
}

export function DashboardPage() {
  usePageTitle('Dashboard');
  const { data, isError } = useDashboard();
  const search = useRef<HTMLInputElement>(null);
  const [newDeal, setNewDeal] = useState(false);
  const [logging, setLogging] = useState(false);
  const [allActivity, setAllActivity] = useState(false);
  useShortcut('/', () => search.current?.focus());
  useShortcut('n', () => setNewDeal(true));
  useShortcut('l', () => setLogging(true));

  const t = data?.tiles;
  const change = t?.won_change_pct;
  const sixMonthWins = data?.months.reduce((n, m) => n + m.deals, 0) ?? 0;
  const followUps = data
    ? [
        ...data.follow_ups.overdue.map((a) => [a, true] as const),
        ...data.follow_ups.coming_up.map((a) => [a, false] as const),
      ]
    : [];

  return (
    <main className="main">
      <header className="dash-head">
        <h1>Dashboard</h1>
        <span className="date">{headerDate()}</span>
        <span className="spacer" />
        <GlobalSearch ref={search} />
        <button type="button" className="btn" onClick={() => setLogging(true)}>
          Log activity <kbd>L</kbd>
        </button>
        <button type="button" className="btn btn-primary" onClick={() => setNewDeal(true)}>
          New deal <kbd>N</kbd>
        </button>
      </header>
      {isError && (
        <p role="alert">
          Couldn’t load the dashboard. Check that the app is running, then reload the page.
        </p>
      )}
      {data && t && (
        <>
          <ul className="strip" aria-label="Key figures">
            <li>
              <div className="l">Open pipeline</div>
              <div className="v" data-testid="tile-open">
                {money(t.open_value)}
              </div>
              <div className="s">{plural(t.open_count, 'open deal')}</div>
            </li>
            <li>
              <div className="l">Expected revenue</div>
              <div className="v" data-testid="tile-expected">
                {money(t.expected_revenue)}
              </div>
              <div className="s">Value × probability</div>
            </li>
            <li className="won">
              <div className="l">Won · {t.month_label}</div>
              <div className="v" data-testid="tile-won">
                {money(t.won_this_month)}
              </div>
              <div className="s">
                {change === null || change === undefined ? (
                  `${money(t.won_last_month)} in ${t.last_month_label}`
                ) : (
                  <>
                    <b className={change < 0 ? 'down-b' : undefined}>
                      {change >= 0 ? '▲' : '▼'} {Math.abs(change)}%
                    </b>{' '}
                    vs {t.last_month_label}
                  </>
                )}
              </div>
            </li>
            <li>
              <div className="l">Deals won · {t.month_label}</div>
              <div className="v" data-testid="tile-deals-won">
                {t.deals_won_this_month}
              </div>
              <div className="s">
                {t.deals_won_last_month} in {t.last_month_label}
              </div>
            </li>
            <li>
              <div className="l">Average won deal</div>
              <div className="v" data-testid="tile-average">
                {money(t.average_won_deal)}
              </div>
              <div className="s">Last 6 months</div>
            </li>
            <li className="alert">
              <div className="l">Overdue follow-ups</div>
              <div className="v" data-testid="tile-overdue">
                {t.overdue_follow_ups}
              </div>
              <div className="s">{t.coming_up_follow_ups} due in 7 days</div>
            </li>
          </ul>

          <div className="r2">
            <section className="panel" aria-labelledby="h-revenue">
              <div className="ph">
                <h2 id="h-revenue">Revenue won · last 6 months</h2>
                <div className="legend" aria-hidden="true">
                  <span>
                    <i style={{ background: 'var(--chart-line)' }} />
                    Revenue won
                  </span>
                  <span>
                    <i style={{ background: 'var(--marigold)', height: 8, width: 8 }} />
                    Current month
                  </span>
                </div>
              </div>
              <RevenueChart months={data.months} />
            </section>
            <section className="panel" aria-labelledby="h-won">
              <div className="ph">
                <h2 id="h-won">Deals won</h2>
                <span className="mono muted">{sixMonthWins} total</span>
              </div>
              <DealsWonChart months={data.months} />
            </section>
          </div>

          <div className="r3">
            <section className="panel" aria-labelledby="h-funnel">
              <div className="ph">
                <h2 id="h-funnel">Funnel · open value</h2>
                <Link to="/pipeline">Board →</Link>
              </div>
              <FunnelChart funnel={data.funnel} />
            </section>
            <section className="panel" aria-labelledby="h-follow">
              <div className="ph">
                <h2 id="h-follow">Follow-ups</h2>
                <span className="tag tag-overdue">{t.overdue_follow_ups} overdue</span>
              </div>
              {followUps.length === 0 ? (
                <p className="muted">Nothing due in the next 7 days.</p>
              ) : (
                <div className="scroll-y" role="region" aria-label="Follow-ups list">
                  <table className="compact" aria-labelledby="h-follow">
                    <thead>
                      <tr>
                        <th>
                          <span className="sr-only">Done</span>
                        </th>
                        <th>Task</th>
                        <th>Contact</th>
                        <th className="n">Due</th>
                      </tr>
                    </thead>
                    <tbody>
                      {followUps.map(([a, overdue]) => (
                        <FollowUpRow key={a.id} activity={a} overdue={overdue} />
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
            <section className="panel" aria-labelledby="h-recent">
              <div className="ph">
                <h2 id="h-recent">Recent activity</h2>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  style={{ color: 'var(--cerulean-text)' }}
                  onClick={() => setAllActivity(true)}
                >
                  View all
                </button>
              </div>
              <table className="compact" aria-labelledby="h-recent">
                <tbody>
                  {data.recent.items.map((item) => (
                    <FeedRow key={item.key} item={item} />
                  ))}
                </tbody>
              </table>
            </section>
          </div>
        </>
      )}
      <DealForm open={newDeal} onOpenChange={setNewDeal} />
      <ActivityForm open={logging} onOpenChange={setLogging} />
      <AllActivity open={allActivity} onOpenChange={setAllActivity} />
    </main>
  );
}
