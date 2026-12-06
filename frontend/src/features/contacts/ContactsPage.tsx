import { useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import type { Contact } from '../../lib/api';
import { plural } from '../../lib/format';
import { DataTable, useTableParams, type Column, type DataTableHandle } from '../../ui/DataTable';
import { Icon } from '../../ui/Icon';
import { PageHeader } from '../../ui/PageHeader';
import { useShortcut } from '../../ui/Shortcuts';
import { NewDealShortcut } from '../deals/NewDealShortcut';
import { useContacts } from './api';
import { ContactForm } from './ContactForm';
import { DeleteContact } from './DeleteContact';
import { STATUSES, type Status } from './schema';
import { StatusChip } from './StatusChip';

const FILTERS: [Status | 'all', string][] = [
  ['all', 'All'],
  ['lead', 'Leads'],
  ['qualified', 'Qualified'],
  ['customer', 'Customers'],
];

export function ContactsPage() {
  const [params, setParams, search] = useTableParams();
  const statusParam = search.get('status');
  const status = (STATUSES as readonly string[]).includes(statusParam ?? '')
    ? (statusParam as Status)
    : undefined;
  const { data, isLoading, isError } = useContacts({ ...params, status });
  const [editing, setEditing] = useState<Contact | 'new' | null>(null);
  const [deleting, setDeleting] = useState<Contact | null>(null);
  const table = useRef<DataTableHandle>(null);
  useShortcut('/', () => table.current?.focusSearch());

  const setStatus = (s: Status | 'all') =>
    setParams({ page: 1, status: s === 'all' ? undefined : s });

  // Stable column definitions, so the cells (and the button that opened a dialog) aren't remounted.
  const columns = useMemo<Column<Contact>[]>(
    () => [
      {
        id: 'name',
        header: 'Name',
        cell: ({ row }) => (
          <Link className="primary" to={`/contacts/${row.original.id}`}>
            {row.original.name}
          </Link>
        ),
      },
      {
        id: 'organization_name',
        header: 'Organization',
        cell: ({ row }) =>
          row.original.organization_id ? (
            <Link to={`/organizations/${row.original.organization_id}`}>
              {row.original.organization_name}
            </Link>
          ) : (
            ''
          ),
      },
      { id: 'job_title', header: 'Job title', cell: ({ row }) => row.original.job_title ?? '' },
      {
        id: 'email',
        header: 'Email',
        cell: ({ row }) =>
          row.original.email ? (
            <a href={`mailto:${row.original.email}`}>{row.original.email}</a>
          ) : (
            ''
          ),
      },
      {
        id: 'phone',
        header: 'Phone',
        cell: ({ row }) => <span className="mono">{row.original.phone ?? ''}</span>,
      },
      {
        id: 'status',
        header: 'Status',
        cell: ({ row }) => <StatusChip status={row.original.status} />,
      },
      {
        id: 'actions',
        header: '',
        enableSorting: false,
        cell: ({ row }) => (
          <div className="row-actions">
            <button
              type="button"
              className="icon-btn"
              aria-label={`Edit ${row.original.name}`}
              onClick={() => setEditing(row.original)}
            >
              <Icon name="edit" />
            </button>
            <button
              type="button"
              className="icon-btn"
              aria-label={`Delete ${row.original.name}`}
              onClick={() => setDeleting(row.original)}
            >
              <Icon name="trash" />
            </button>
          </div>
        ),
      },
    ],
    [],
  );

  const counts = data?.counts;
  const summary =
    data &&
    (params.q
      ? `${plural(data.total, 'contact')} ${data.total === 1 ? 'matches' : 'match'} “${params.q}”`
      : plural(data.total, 'contact'));

  return (
    <main className="main">
      <PageHeader
        title="Contacts"
        description="Leads, qualified contacts and customers"
        actions={
          <button type="button" className="btn btn-primary" onClick={() => setEditing('new')}>
            <Icon name="plus" />
            New contact
          </button>
        }
      />
      <DataTable
        ref={table}
        label="Contacts"
        noun={['contact', 'contacts']}
        columns={columns}
        rows={data?.items}
        total={data?.total ?? 0}
        params={params}
        onParams={setParams}
        defaultSort={{ key: 'name', dir: 'asc' }}
        searchPlaceholder="Search name, organization, email, phone"
        getRowId={(c) => String(c.id)}
        isLoading={isLoading}
        isError={isError}
        summary={summary}
        filters={
          <div className="segmented" role="group" aria-label="Filter by status">
            {FILTERS.map(([key, label]) => (
              <button
                key={key}
                type="button"
                aria-pressed={(status ?? 'all') === key}
                onClick={() => setStatus(key)}
              >
                {label}
                <span className="count">{counts ? counts[key] : ''}</span>
              </button>
            ))}
          </div>
        }
      />
      <ContactForm
        open={editing !== null}
        onOpenChange={(open) => {
          if (!open) setEditing(null);
        }}
        contact={editing && editing !== 'new' ? editing : undefined}
      />
      <DeleteContact target={deleting} onClose={() => setDeleting(null)} />
      <NewDealShortcut />
    </main>
  );
}
