import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useRef } from 'react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { renderWithApp } from '../test-utils';
import {
  DataTable,
  useTableParams,
  type Column,
  type DataTableHandle,
  type TableParams,
} from './DataTable';

type Row = { id: number; name: string };
const columns: Column<Row>[] = [
  { id: 'name', header: 'Name', cell: ({ row }) => row.original.name },
];

function setup(rows: Row[], params: TableParams, onParams = vi.fn()) {
  render(
    <MemoryRouter>
      <DataTable
        label="Things"
        noun={['thing', 'things']}
        columns={columns}
        rows={rows}
        total={rows.length}
        params={params}
        onParams={onParams}
        defaultSort={{ key: 'name', dir: 'asc' }}
        searchPlaceholder="Search"
        getRowId={(r) => String(r.id)}
      />
    </MemoryRouter>,
  );
  return onParams;
}

describe('DataTable', () => {
  it('FR-12 sorting sets aria-sort and clicking again reverses it', () => {
    const onParams = setup([{ id: 1, name: 'A' }], { q: '', page: 1 });
    const header = screen.getByRole('columnheader', { name: /Name/ });
    expect(header).toHaveAttribute('aria-sort', 'ascending');
    fireEvent.click(screen.getByRole('button', { name: /Name/ }));
    expect(onParams).toHaveBeenCalledWith({ sort: 'name', dir: 'desc', page: 1 });
  });

  it('shows descending when sorted that way', () => {
    setup([{ id: 1, name: 'A' }], { q: '', page: 1, sort: 'name', dir: 'desc' });
    expect(screen.getByRole('columnheader', { name: /Name/ })).toHaveAttribute(
      'aria-sort',
      'descending',
    );
  });

  it('FR-11 an empty result shows "No results found" with a clear button', () => {
    const onParams = setup([], { q: 'zebra', page: 1 });
    expect(screen.getByText('No results found')).toBeInTheDocument();
    expect(screen.getByText(/No things match “zebra”/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Clear search' }));
    expect(onParams).toHaveBeenCalledWith({ q: '', page: 1 });
  });

  it('FR-14 shows the count and paging', () => {
    setup(
      [
        { id: 1, name: 'A' },
        { id: 2, name: 'B' },
      ],
      { q: '', page: 1 },
    );
    expect(screen.getByText('Showing 1–2 of 2')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Previous' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Next' })).toBeDisabled();
  });
});

type Deal = { id: number; name: string; value: number; stalled: boolean };
const dealColumns: Column<Deal>[] = [
  { id: 'name', header: 'Deal', cell: ({ row }) => row.original.name },
  {
    id: 'value',
    header: 'Value',
    cell: ({ row }) => `$${row.original.value}`,
    meta: { numeric: true, sortKey: 'amount' },
  },
  { id: 'owner', header: 'Owner', enableSorting: false, cell: () => 'Me' },
  { id: 'actions', header: 'Actions', enableSorting: false, cell: () => 'Edit' },
];
const deals = (count: number, from = 1): Deal[] =>
  Array.from({ length: count }, (_, i) => ({
    id: from + i,
    name: `Deal ${from + i}`,
    value: 100,
    stalled: i === 0,
  }));

function DealsTable({
  rows,
  total,
  isError,
  isLoading,
}: {
  rows: Deal[] | undefined;
  total: number;
  isError?: boolean;
  isLoading?: boolean;
}) {
  const [params, setParams] = useTableParams();
  const tableRef = useRef<DataTableHandle>(null);
  return (
    <>
      <button type="button" onClick={() => tableRef.current?.focusSearch()}>
        Search shortcut
      </button>
      <DataTable
        ref={tableRef}
        label="Deals"
        noun={['deal', 'deals']}
        columns={dealColumns}
        rows={rows}
        total={total}
        params={params}
        onParams={setParams}
        defaultSort={{ key: 'name', dir: 'asc' }}
        searchPlaceholder="Search deals"
        rowClassName={(row) => (row.stalled ? 'stalled' : undefined)}
        getRowId={(row) => String(row.id)}
        isError={isError}
        isLoading={isLoading}
      />
    </>
  );
}

function renderDeals(url: string, props: Parameters<typeof DealsTable>[0]) {
  const view = renderWithApp(<DealsTable {...props} />, url);
  const search = () => new URLSearchParams(view.router.state.location.search);
  return { ...view, search, user: userEvent.setup() };
}

describe('DataTable with its URL', () => {
  it('FR-10 searches as you type, after a short pause, and resets to page 1', async () => {
    const { user, search } = renderDeals('/deals?page=3', { rows: deals(2), total: 60 });
    await user.type(screen.getByRole('searchbox', { name: 'Search deals' }), 'acme');
    await waitFor(() => expect(search().get('q')).toBe('acme'));
    expect(search().get('page')).toBeNull();
  });

  it('FR-2 the search box follows the URL when it changes from outside', async () => {
    const { router } = renderDeals('/deals?q=acme', { rows: deals(1), total: 1 });
    expect(screen.getByRole('searchbox', { name: 'Search deals' })).toHaveValue('acme');
    await act(() => router.navigate('/deals?q=globex'));
    expect(screen.getByRole('searchbox', { name: 'Search deals' })).toHaveValue('globex');
  });

  it('FR-14 pages forward and back through the results', async () => {
    const { user, search } = renderDeals('/deals?page=2', { rows: deals(25, 26), total: 60 });
    expect(screen.getByText('Showing 26–50 of 60')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Next' }));
    expect(search().get('page')).toBe('3');
    await user.click(screen.getByRole('button', { name: 'Previous' }));
    await user.click(screen.getByRole('button', { name: 'Previous' }));
    expect(search().get('page')).toBeNull();
  });

  it('FR-12 sorts by a column’s own key, ascending first, and leaves some columns unsortable', async () => {
    const { user, search } = renderDeals('/deals?sort=amount', { rows: deals(1), total: 1 });
    expect(screen.getByRole('columnheader', { name: /Value/ })).toHaveAttribute(
      'aria-sort',
      'ascending',
    );
    expect(screen.getByRole('columnheader', { name: 'Owner' })).not.toHaveAttribute('aria-sort');
    expect(screen.queryByRole('button', { name: 'Owner' })).not.toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: 'Actions' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Deal' }));
    expect(search().get('sort')).toBe('name');
    expect(search().get('dir')).toBe('asc');
  });

  it('marks rows and right-aligns numbers', () => {
    renderDeals('/deals', { rows: deals(2), total: 2 });
    const [, stalledRow, plainRow] = screen.getAllByRole('row');
    expect(stalledRow).toHaveClass('stalled');
    expect(plainRow).not.toHaveClass('stalled');
    expect(within(stalledRow!).getByRole('cell', { name: '$100' })).toHaveClass('num');
  });

  it('FR-11 with no records at all, says there are none yet', () => {
    renderDeals('/deals', { rows: [], total: 0 });
    expect(screen.getByText('There are no deals yet.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Clear search' })).not.toBeInTheDocument();
  });

  it('FR-11 clearing the search empties the box and focuses it', async () => {
    const { user, search } = renderDeals('/deals?q=zebra', { rows: [], total: 0 });
    await user.click(screen.getByRole('button', { name: 'Clear search' }));
    const box = screen.getByRole('searchbox', { name: 'Search deals' });
    expect(box).toHaveValue('');
    expect(box).toHaveFocus();
    expect(search().get('q')).toBeNull();
  });

  it('says when the records could not be loaded', () => {
    renderDeals('/deals', { rows: undefined, total: 0, isError: true });
    expect(screen.getByRole('alert')).toHaveTextContent('Couldn’t load deals');
  });

  it('shows the table as busy while loading, without an empty message', () => {
    renderDeals('/deals', { rows: [], total: 0, isLoading: true });
    expect(screen.getByRole('table', { name: 'Deals' })).toHaveAttribute('aria-busy', 'true');
    expect(screen.queryByText('No results found')).not.toBeInTheDocument();
  });

  it('FR-5 the search can be focused from outside the table', async () => {
    const { user } = renderDeals('/deals', { rows: deals(1), total: 1 });
    await user.click(screen.getByRole('button', { name: 'Search shortcut' }));
    expect(screen.getByRole('searchbox', { name: 'Search deals' })).toHaveFocus();
  });
});
