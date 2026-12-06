// The deal page: stage stepper, four figures, details and timeline (FR-32, FR-33, FR-40, FR-41).
import { useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { isNotFound, type Deal } from '../../lib/api';
import { date, money, percent, shortDate } from '../../lib/format';
import { Icon } from '../../ui/Icon';
import { PageHeader } from '../../ui/PageHeader';
import { useShortcut } from '../../ui/Shortcuts';
import { NotFound } from '../../ui/NotFound';
import { Composer, type ComposerHandle } from '../activities/Composer';
import { Timeline } from '../activities/Timeline';
import { useDeal } from './api';
import { DealForm } from './DealForm';
import { DeleteDeal } from './DeleteDeal';
import { NewDealShortcut } from './NewDealShortcut';
import { OPEN_STAGES, STAGES, STAGE_LABEL, USUAL_PROBABILITY } from './stages';
import { LateTag, StageTag } from './Tags';

function StageAndFigures({ deal }: { deal: Deal }) {
  const currentIndex = STAGES.indexOf(deal.stage);
  const stepClass = (i: number) => {
    const stage = STAGES[i]!;
    if (i === currentIndex) return `current ${stage}`;
    if (OPEN_STAGES.includes(stage) && (i < currentIndex || deal.stage === 'won')) return 'done';
    return undefined;
  };

  return (
    <section className="panel" style={{ marginBottom: '1rem' }} aria-label="Stage and figures">
      <ol className="stepper" aria-label="Stage">
        {STAGES.map((s, i) => (
          <li
            key={s}
            className={stepClass(i)}
            aria-current={i === currentIndex ? 'step' : undefined}
          >
            {STAGE_LABEL[s]}
          </li>
        ))}
      </ol>
      <div className="figures">
        <div>
          <div className="l">Value</div>
          <div className="v">{money(deal.value)}</div>
        </div>
        <div>
          <div className="l">Probability of close</div>
          <div className="v">{percent(deal.probability)}</div>
        </div>
        <div>
          <div className="l">Expected revenue</div>
          <div className="v">{money(deal.expected_revenue)}</div>
        </div>
        <div>
          <div className="l">
            {deal.stage === 'won' || deal.stage === 'lost' ? 'Closed' : 'Expected close'}
          </div>
          <div className={deal.late ? 'v late-text' : 'v'}>
            {deal.close_date ? date(deal.close_date) : '—'}
          </div>
        </div>
      </div>
    </section>
  );
}

function DealDetails({ deal }: { deal: Deal }) {
  return (
    <section className="panel" aria-labelledby="deal-details">
      <h2 id="deal-details">Details</h2>
      <dl className="fields">
        <div>
          <dt>Organization</dt>
          <dd>
            {deal.organization_id ? (
              <Link to={`/organizations/${deal.organization_id}`}>{deal.organization_name}</Link>
            ) : (
              '—'
            )}
          </dd>
        </div>
        <div>
          <dt>Main contact</dt>
          <dd>
            {deal.contact_id ? (
              <Link to={`/contacts/${deal.contact_id}`}>{deal.contact_name}</Link>
            ) : (
              '—'
            )}
          </dd>
        </div>
        <div>
          <dt>Stage</dt>
          <dd>
            <StageTag stage={deal.stage} />
          </dd>
        </div>
        <div>
          <dt>Probability</dt>
          <dd className="mono">
            {percent(deal.probability)}
            <span className="muted" style={{ fontFamily: 'var(--font-sans)', fontSize: '.75rem' }}>
              {deal.probability === USUAL_PROBABILITY[deal.stage]
                ? ` · usual for ${STAGE_LABEL[deal.stage]}`
                : ' · set by hand'}
            </span>
          </dd>
        </div>
      </dl>
    </section>
  );
}

export function DealPage() {
  const id = Number(useParams().id);
  const navigate = useNavigate();
  const { data: deal, error, isLoading } = useDeal(id);
  const [editing, setEditing] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const composer = useRef<ComposerHandle>(null);
  const target = useMemo(() => ({ deal_id: id }), [id]);
  useShortcut('l', () => composer.current?.focus());

  if (isNotFound(error) || !Number.isFinite(id)) return <NotFound />;
  if (isLoading || !deal)
    return (
      <main className="main" aria-busy="true">
        <p className="muted">Loading…</p>
      </main>
    );

  return (
    <main className="main">
      <PageHeader
        title={deal.name}
        crumbs={[{ label: 'Deals', to: '/deals' }]}
        description={
          <>
            {deal.organization_id && (
              <Link to={`/organizations/${deal.organization_id}`}>{deal.organization_name}</Link>
            )}
            {deal.organization_id && deal.contact_id && ' · '}
            {deal.contact_id && (
              <>
                Main contact <Link to={`/contacts/${deal.contact_id}`}>{deal.contact_name}</Link>
              </>
            )}
          </>
        }
        actions={
          <>
            {deal.late && deal.close_date && (
              <LateTag>Late · expected {shortDate(deal.close_date)}</LateTag>
            )}
            <button type="button" className="btn" onClick={() => setEditing(true)}>
              <Icon name="edit" />
              Edit
            </button>
            <button type="button" className="btn" onClick={() => setDeleting(true)}>
              <Icon name="trash" />
              Delete
            </button>
          </>
        }
      />
      <StageAndFigures deal={deal} />
      <div className="detail">
        <DealDetails deal={deal} />
        <section className="panel" aria-labelledby="deal-timeline">
          <div className="panel-head">
            <h2 id="deal-timeline">Timeline</h2>
            <span className="muted">
              Newest first · <kbd>L</kbd> to log
            </span>
          </div>
          <Composer ref={composer} dealId={deal.id} />
          <Timeline target={target} />
        </section>
      </div>
      <DealForm open={editing} onOpenChange={setEditing} deal={deal} />
      <NewDealShortcut />
      <DeleteDeal
        target={deleting ? deal : null}
        onClose={() => setDeleting(false)}
        onDeleted={() => navigate('/deals')}
      />
    </main>
  );
}
