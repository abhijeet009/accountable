import { useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import type { Deal } from '../../lib/api';
import { date, money, percent, plural } from '../../lib/format';
import { DataTable, useTableParams, type Column, type DataTableHandle } from '../../ui/DataTable';
import { Icon } from '../../ui/Icon';
import { PageHeader } from '../../ui/PageHeader';
import { useShortcut } from '../../ui/Shortcuts';
import { useDeals } from './api';
import { DealForm } from './DealForm';
import { DeleteDeal } from './DeleteDeal';
import { LateTag, StageTag } from './Tags';

export function DealsPage() {
  const [params, setParams] = useTableParams();
  const { data, isLoading, isError } = useDeals(params);
  const [editing, setEditing] = useState<Deal | 'new' | null>(null);
  const [deleting, setDeleting] = useState<Deal | null>(null);
  const table = useRef<DataTableHandle>(null);
  useShortcut('/', () => table.current?.focusSearch());
  useShortcut('n', () => setEditing('new'));

  // Stable column definitions, so the cells (and the button that opened a dialog) aren't remounted.
  const columns = useMemo<Column<Deal>[]>(
    () => [
      {
        id: 'name',
        header: 'Deal',
        cell: ({ row }) => (
          <Link className="primary" to={`/deals/${row.original.id}`}>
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
      {
        id: 'contact_name',
        header: 'Main contact',
        cell: ({ row }) =>
          row.original.contact_id ? (
            <Link to={`/contacts/${row.original.contact_id}`}>{row.original.contact_name}</Link>
          ) : (
            ''
          ),
      },
      { id: 'stage', header: 'Stage', cell: ({ row }) => <StageTag stage={row.original.stage} /> },
      {
        id: 'value',
        header: 'Value',
        meta: { numeric: true },
        cell: ({ row }) => money(row.original.value),
      },
      {
        id: 'probability',
        header: 'Probability',
        meta: { numeric: true },
        cell: ({ row }) => percent(row.original.probability),
      },
      {
        id: 'close_date',
        header: 'Close date',
        cell: ({ row }) =>
          row.original.close_date ? (
            <>
              <span className={row.original.late ? 'mono late-text' : 'mono'}>
                {date(row.original.close_date)}
              </span>
              {row.original.late && (
                <>
                  {' '}
                  <LateTag />
                </>
              )}
            </>
          ) : (
            ''
          ),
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
        title="Deals"
        description="Every potential sale, open and closed"
        actions={
          <button type="button" className="btn btn-primary" onClick={() => setEditing('new')}>
            <Icon name="plus" />
            New deal <kbd>N</kbd>
          </button>
        }
      />
      <DataTable
        ref={table}
        label="Deals"
        noun={['deal', 'deals']}
        columns={columns}
        rows={data?.items}
        total={data?.total ?? 0}
        params={params}
        onParams={setParams}
        defaultSort={{ key: 'close_date', dir: 'asc' }}
        searchPlaceholder="Search deal, organization, contact, stage"
        getRowId={(d) => String(d.id)}
        rowClassName={(d) => (d.late ? 'late' : undefined)}
        isLoading={isLoading}
        isError={isError}
        summary={
          data && (
            <>
              {plural(data.total, 'deal')} · <span className="mono">{money(data.open_value)}</span>{' '}
              open
            </>
          )
        }
      />
      <DealForm
        open={editing !== null}
        onOpenChange={(open) => {
          if (!open) setEditing(null);
        }}
        deal={editing && editing !== 'new' ? editing : undefined}
      />
      <DeleteDeal target={deleting} onClose={() => setDeleting(null)} />
    </main>
  );
}
