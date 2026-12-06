// The organization page (FR-30, FR-33).
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { isNotFound, type Contact, type Deal, type Organization } from '../../lib/api';
import { date, displayUrl, initials, money } from '../../lib/format';
import { Icon } from '../../ui/Icon';
import { PageHeader } from '../../ui/PageHeader';
import { useShortcut } from '../../ui/Shortcuts';
import { NotFound } from '../../ui/NotFound';
import { useContacts } from '../contacts/api';
import { ContactForm } from '../contacts/ContactForm';
import { StatusChip } from '../contacts/StatusChip';
import { useDeals } from '../deals/api';
import { DealForm } from '../deals/DealForm';
import { StageTag } from '../deals/Tags';
import { useOrganization } from './api';
import { DeleteOrganization } from './DeleteOrganization';
import { OrganizationForm } from './OrganizationForm';

const AVATAR: Record<string, [string, string]> = {
  lead: ['var(--cerulean-tint)', 'var(--cerulean-text)'],
  qualified: ['var(--marigold-tint)', 'var(--marigold-text)'],
  customer: ['var(--sea-green-tint)', 'var(--sea-green-text)'],
};

function OrganizationDetails({ org }: { org: Organization }) {
  return (
    <section className="panel" aria-labelledby="org-details">
      <h2 id="org-details">Details</h2>
      <dl className="fields">
        <div>
          <dt>Industry</dt>
          <dd>{org.industry ?? '—'}</dd>
        </div>
        <div>
          <dt>Website</dt>
          <dd>
            {org.website ? (
              <a href={org.website} target="_blank" rel="noreferrer">
                {displayUrl(org.website)}
                <span className="sr-only"> (opens in a new tab)</span>
              </a>
            ) : (
              '—'
            )}
          </dd>
        </div>
        <div>
          <dt>Notes</dt>
          <dd className="notes">{org.notes ?? '—'}</dd>
        </div>
      </dl>
    </section>
  );
}

function OrganizationContacts({
  contacts,
  onAdd,
}: {
  contacts: Contact[] | undefined;
  onAdd: () => void;
}) {
  return (
    <section className="panel" aria-labelledby="org-contacts">
      <div className="panel-head">
        <h2 id="org-contacts">Contacts</h2>
        <button type="button" className="btn btn-sm" onClick={onAdd}>
          <Icon name="plus" />
          Add contact
        </button>
      </div>
      {contacts && contacts.length === 0 ? (
        <p className="muted">No contacts yet.</p>
      ) : (
        <ul className="list">
          {contacts?.map((c) => (
            <li key={c.id}>
              <span
                className="avatar"
                aria-hidden="true"
                style={{ background: AVATAR[c.status]![0], color: AVATAR[c.status]![1] }}
              >
                {initials(c.name)}
              </span>
              <div className="body">
                <Link className="primary" to={`/contacts/${c.id}`}>
                  {c.name}
                </Link>
                <div className="meta">{[c.job_title, c.email].filter(Boolean).join(' · ')}</div>
              </div>
              <StatusChip status={c.status} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function OrganizationDeals({ deals, onAdd }: { deals: Deal[] | undefined; onAdd: () => void }) {
  return (
    <section className="panel" aria-labelledby="org-deals">
      <div className="panel-head">
        <h2 id="org-deals">Deals</h2>
        <button type="button" className="btn btn-sm" onClick={onAdd}>
          <Icon name="plus" />
          Add deal <kbd>N</kbd>
        </button>
      </div>
      {deals && deals.length === 0 ? (
        <p className="muted">No deals yet.</p>
      ) : (
        <table className="compact">
          <thead>
            <tr>
              <th>Deal</th>
              <th>Stage</th>
              <th className="n">Value</th>
              <th>Close date</th>
            </tr>
          </thead>
          <tbody>
            {deals?.map((d) => (
              <tr key={d.id}>
                <td>
                  <Link className="primary" to={`/deals/${d.id}`}>
                    {d.name}
                  </Link>
                </td>
                <td>
                  <StageTag stage={d.stage} />
                </td>
                <td className="n">{money(d.value)}</td>
                <td className={d.late ? 'mono late-text' : 'mono'}>
                  {d.close_date ? date(d.close_date) : ''}
                  {d.late && ' · Late'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}

export function OrganizationPage() {
  const id = Number(useParams().id);
  const navigate = useNavigate();
  const { data: org, error, isLoading } = useOrganization(id);
  const contacts = useContacts({ q: '', page: 1, organization_id: id, page_size: 200 });
  const deals = useDeals({ q: '', page: 1, organization_id: id, page_size: 200 });
  const [editing, setEditing] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [adding, setAdding] = useState<'contact' | 'deal' | null>(null);
  useShortcut('n', () => setAdding('deal'), Boolean(org));

  if (isNotFound(error) || !Number.isFinite(id)) return <NotFound />;
  if (isLoading || !org)
    return (
      <main className="main" aria-busy="true">
        <p className="muted">Loading…</p>
      </main>
    );

  return (
    <main className="main">
      <PageHeader
        title={org.name}
        crumbs={[{ label: 'Organizations', to: '/organizations' }]}
        description={
          <>
            {org.industry}
            {org.industry && org.website ? ' · ' : ''}
            {org.website && (
              <a href={org.website} target="_blank" rel="noreferrer">
                {displayUrl(org.website)}
                <span className="sr-only"> (opens in a new tab)</span>
              </a>
            )}
          </>
        }
        actions={
          <>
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
          <OrganizationDetails org={org} />
          <section className="panel" aria-labelledby="org-glance">
            <h2 id="org-glance">At a glance</h2>
            <dl className="fields two">
              <div>
                <dt>Open deals</dt>
                <dd className="mono">{org.open_deal_count}</dd>
              </div>
              <div>
                <dt>Open value</dt>
                <dd className="mono">{money(org.open_value)}</dd>
              </div>
              <div>
                <dt>Won to date</dt>
                <dd className="mono">{money(org.won_value)}</dd>
              </div>
              <div>
                <dt>Contacts</dt>
                <dd className="mono">{org.contact_count}</dd>
              </div>
            </dl>
          </section>
        </div>
        <div className="grid">
          <OrganizationContacts
            contacts={contacts.data?.items}
            onAdd={() => setAdding('contact')}
          />
          <OrganizationDeals deals={deals.data?.items} onAdd={() => setAdding('deal')} />
        </div>
      </div>
      <OrganizationForm open={editing} onOpenChange={setEditing} organization={org} />
      <DeleteOrganization
        target={deleting ? org : null}
        onClose={() => setDeleting(false)}
        onDeleted={() => navigate('/organizations')}
      />
      <ContactForm
        open={adding === 'contact'}
        onOpenChange={(o) => {
          if (!o) setAdding(null);
        }}
        organization={{ id: org.id, name: org.name }}
      />
      <DealForm
        open={adding === 'deal'}
        onOpenChange={(o) => {
          if (!o) setAdding(null);
        }}
        preset={{ organization: { id: org.id, name: org.name } }}
      />
    </main>
  );
}
