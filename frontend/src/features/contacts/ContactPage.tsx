// The contact page with its deals and timeline (FR-31, FR-33, FR-40, FR-41).
import { useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { isNotFound, type Contact, type Deal } from '../../lib/api';
import { initials, money } from '../../lib/format';
import { Icon } from '../../ui/Icon';
import { PageHeader } from '../../ui/PageHeader';
import { useShortcut } from '../../ui/Shortcuts';
import { NotFound } from '../../ui/NotFound';
import { Composer, type ComposerHandle } from '../activities/Composer';
import { Timeline } from '../activities/Timeline';
import { useDeals } from '../deals/api';
import { DealForm } from '../deals/DealForm';
import { StageTag } from '../deals/Tags';
import { useContact } from './api';
import { ContactForm } from './ContactForm';
import { DeleteContact } from './DeleteContact';
import { StatusChip } from './StatusChip';

const AVATAR: Record<string, [string, string]> = {
  lead: ['var(--cerulean-tint)', 'var(--cerulean-text)'],
  qualified: ['var(--marigold-tint)', 'var(--marigold-text)'],
  customer: ['var(--sea-green-tint)', 'var(--sea-green-text)'],
};

function ContactDetails({ contact }: { contact: Contact }) {
  return (
    <section className="panel" aria-labelledby="contact-details">
      <h2 id="contact-details">Details</h2>
      <dl className="fields">
        <div>
          <dt>Email</dt>
          <dd>{contact.email ? <a href={`mailto:${contact.email}`}>{contact.email}</a> : '—'}</dd>
        </div>
        <div>
          <dt>Phone</dt>
          <dd className="mono">{contact.phone ?? '—'}</dd>
        </div>
        <div>
          <dt>Job title</dt>
          <dd>{contact.job_title ?? '—'}</dd>
        </div>
        <div>
          <dt>Organization</dt>
          <dd>
            {contact.organization_id ? (
              <Link to={`/organizations/${contact.organization_id}`}>
                {contact.organization_name}
              </Link>
            ) : (
              '—'
            )}
          </dd>
        </div>
        <div>
          <dt>Status</dt>
          <dd>
            <StatusChip status={contact.status} />
          </dd>
        </div>
      </dl>
    </section>
  );
}

function ContactDeals({ deals, onAdd }: { deals: Deal[] | undefined; onAdd: () => void }) {
  return (
    <section className="panel" aria-labelledby="contact-deals">
      <div className="panel-head">
        <h2 id="contact-deals">Deals</h2>
        <button type="button" className="btn btn-sm" onClick={onAdd}>
          <Icon name="plus" />
          Add deal <kbd>N</kbd>
        </button>
      </div>
      {deals && deals.length === 0 ? (
        <p className="muted">No deals yet.</p>
      ) : (
        <ul className="list">
          {deals?.map((d) => (
            <li key={d.id}>
              <div className="body">
                <Link className="primary" to={`/deals/${d.id}`}>
                  {d.name}
                </Link>
                <div className="meta">
                  <StageTag stage={d.stage} />
                  {d.late && <span className="late-text"> · Late</span>}
                </div>
              </div>
              <span className="mono" style={{ fontWeight: 600 }}>
                {money(d.value)}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export function ContactPage() {
  const id = Number(useParams().id);
  const navigate = useNavigate();
  const { data: contact, error, isLoading } = useContact(id);
  const deals = useDeals({ q: '', page: 1, contact_id: id, page_size: 200 });
  const [editing, setEditing] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [addingDeal, setAddingDeal] = useState(false);
  const composer = useRef<ComposerHandle>(null);
  const target = useMemo(() => ({ contact_id: id }), [id]);
  useShortcut('l', () => composer.current?.focus());
  useShortcut('n', () => setAddingDeal(true));

  if (isNotFound(error) || !Number.isFinite(id)) return <NotFound />;
  if (isLoading || !contact)
    return (
      <main className="main" aria-busy="true">
        <p className="muted">Loading…</p>
      </main>
    );
  const [bg, fg] = AVATAR[contact.status]!;
  const preset = {
    contact: { id: contact.id, name: contact.name },
    organization: contact.organization_id
      ? { id: contact.organization_id, name: contact.organization_name ?? '' }
      : undefined,
  };

  return (
    <main className="main">
      <PageHeader
        title={contact.name}
        crumbs={[{ label: 'Contacts', to: '/contacts' }]}
        lead={
          <span className="avatar lg" aria-hidden="true" style={{ background: bg, color: fg }}>
            {initials(contact.name)}
          </span>
        }
        description={
          <>
            {contact.job_title}
            {contact.organization_id && (
              <>
                {contact.job_title ? ' at ' : ''}
                <Link to={`/organizations/${contact.organization_id}`}>
                  {contact.organization_name}
                </Link>
              </>
            )}
          </>
        }
        actions={
          <>
            <StatusChip status={contact.status} />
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
      <div className="detail">
        <div className="grid">
          <ContactDetails contact={contact} />
          <ContactDeals deals={deals.data?.items} onAdd={() => setAddingDeal(true)} />
        </div>
        <section className="panel" aria-labelledby="contact-timeline">
          <div className="panel-head">
            <h2 id="contact-timeline">Timeline</h2>
            <span className="muted">
              Newest first · <kbd>L</kbd> to log
            </span>
          </div>
          <Composer ref={composer} contactId={contact.id} />
          <Timeline target={target} showDeal />
        </section>
      </div>
      <ContactForm open={editing} onOpenChange={setEditing} contact={contact} />
      <DeleteContact
        target={deleting ? contact : null}
        onClose={() => setDeleting(false)}
        onDeleted={() => navigate('/contacts')}
      />
      <DealForm open={addingDeal} onOpenChange={setAddingDeal} preset={preset} />
    </main>
  );
}
