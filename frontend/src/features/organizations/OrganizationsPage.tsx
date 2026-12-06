import { useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import type { OrganizationRow } from '../../lib/api';
import { displayUrl, money } from '../../lib/format';
import { DataTable, useTableParams, type Column, type DataTableHandle } from '../../ui/DataTable';
import { Icon } from '../../ui/Icon';
import { PageHeader } from '../../ui/PageHeader';
import { useShortcut } from '../../ui/Shortcuts';
import { NewDealShortcut } from '../deals/NewDealShortcut';
import { useOrganizations } from './api';
import { DeleteOrganization } from './DeleteOrganization';
import { OrganizationForm } from './OrganizationForm';

export function OrganizationsPage() {
  const [params, setParams] = useTableParams();
  const { data, isLoading, isError } = useOrganizations(params);
  const [editing, setEditing] = useState<OrganizationRow | 'new' | null>(null);
  const [deleting, setDeleting] = useState<OrganizationRow | null>(null);
  const table = useRef<DataTableHandle>(null);
  useShortcut('/', () => table.current?.focusSearch());

  // Stable column definitions, so the cells (and the button that opened a dialog) aren't remounted.
  const columns = useMemo<Column<OrganizationRow>[]>(
    () => [
      {
        id: 'name',
        header: 'Name',
        cell: ({ row }) => (
          <Link className="primary" to={`/organizations/${row.original.id}`}>
            {row.original.name}
          </Link>
        ),
      },
      { id: 'industry', header: 'Industry', cell: ({ row }) => row.original.industry ?? '' },
      {
        id: 'website',
        header: 'Website',
        cell: ({ row }) =>
          row.original.website ? (
            <a href={row.original.website} target="_blank" rel="noreferrer">
              {displayUrl(row.original.website)}
              <span className="sr-only"> (opens in a new tab)</span>
            </a>
          ) : (
            ''
          ),
      },
      {
        id: 'contact_count',
        header: 'Contacts',
        meta: { numeric: true },
        cell: ({ row }) => row.original.contact_count,
      },
      {
        id: 'open_deal_count',
        header: 'Open deals',
        meta: { numeric: true },
        cell: ({ row }) => row.original.open_deal_count,
      },
      {
        id: 'open_value',
        header: 'Open value',
        meta: { numeric: true },
        cell: ({ row }) => money(row.original.open_value),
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

  return (
    <main className="main">
      <PageHeader
        title="Organizations"
        description="The companies we do business with"
        actions={
          <button type="button" className="btn btn-primary" onClick={() => setEditing('new')}>
            <Icon name="plus" />
            New organization
          </button>
        }
      />
      <DataTable
        ref={table}
        label="Organizations"
        noun={['organization', 'organizations']}
        columns={columns}
        rows={data?.items}
        total={data?.total ?? 0}
        params={params}
        onParams={setParams}
        defaultSort={{ key: 'name', dir: 'asc' }}
        searchPlaceholder="Search name, website, industry"
        getRowId={(o) => String(o.id)}
        isLoading={isLoading}
        isError={isError}
      />
      <OrganizationForm
        open={editing !== null}
        onOpenChange={(open) => {
          if (!open) setEditing(null);
        }}
        organization={editing && editing !== 'new' ? editing : undefined}
      />
      <DeleteOrganization target={deleting} onClose={() => setDeleting(null)} />
      <NewDealShortcut />
    </main>
  );
}
