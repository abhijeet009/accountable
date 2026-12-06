// A table that searches, sorts and pages on the server (FR-10 to FR-14), using TanStack Table in manual mode.
import {
  createTable,
  flexRender,
  getCoreRowModel,
  type ColumnDef,
  type SortingState,
} from '@tanstack/react-table';
import {
  forwardRef,
  useEffect,
  useEffectEvent,
  useImperativeHandle,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { useSearchParams } from 'react-router-dom';
import { plural } from '../lib/format';
import { Icon } from './Icon';

export const PAGE_SIZE = 25;

export type TableParams = { q: string; sort?: string; dir?: 'asc' | 'desc'; page: number };

/** Search, sort and page live in the URL, so refresh and the back button keep them (FR-2). */
type ParamUpdate = Partial<TableParams> & Record<string, string | number | undefined>;

export function useTableParams(): [TableParams, (next: ParamUpdate) => void, URLSearchParams] {
  const [params, setParams] = useSearchParams();
  const value: TableParams = {
    q: params.get('q') ?? '',
    sort: params.get('sort') ?? undefined,
    dir: (params.get('dir') as 'asc' | 'desc' | null) ?? undefined,
    page: Math.max(1, Number(params.get('page')) || 1),
  };
  const update = (next: ParamUpdate) => {
    setParams(
      (current) => {
        const out = new URLSearchParams(current);
        for (const [key, v] of Object.entries(next)) {
          if (v === undefined || v === '' || (key === 'page' && v === 1)) out.delete(key);
          else out.set(key, String(v));
        }
        return out;
      },
      { replace: true },
    );
  };
  return [value, update, params];
}

export type Column<T> = ColumnDef<T> & { meta?: { numeric?: boolean; sortKey?: string } };

type Props<T> = {
  label: string;
  noun: [string, string];
  columns: Column<T>[];
  rows: T[] | undefined;
  total: number;
  params: TableParams;
  onParams: (next: Partial<TableParams>) => void;
  defaultSort: { key: string; dir: 'asc' | 'desc' };
  searchPlaceholder: string;
  filters?: ReactNode;
  summary?: ReactNode;
  rowClassName?: (row: T) => string | undefined;
  getRowId: (row: T) => string;
  isLoading?: boolean;
  isError?: boolean;
};

/**
 * Builds a fresh table from its inputs on every call. Sorting and paging happen on the server, so the
 * table keeps no state of its own; unlike useReactTable's long-lived mutable instance, this one is a
 * plain value React Compiler can memoize safely.
 */
function buildServerTable<T>(
  rows: T[],
  columns: Column<T>[],
  getRowId: (row: T) => string,
  sorting: SortingState,
) {
  const table = createTable<T>({
    data: rows,
    columns,
    getCoreRowModel: getCoreRowModel(),
    getRowId,
    manualSorting: true,
    manualPagination: true,
    state: {},
    onStateChange: () => {},
    renderFallbackValue: null,
  });
  table.setOptions((options) => ({ ...options, state: { ...table.initialState, sorting } }));
  return table;
}

function TableFooter({
  total,
  params,
  onParams,
}: {
  total: number;
  params: TableParams;
  onParams: (next: Partial<TableParams>) => void;
}) {
  const first = total === 0 ? 0 : (params.page - 1) * PAGE_SIZE + 1;
  const last = Math.min(params.page * PAGE_SIZE, total);
  const lastPage = Math.max(1, Math.ceil(total / PAGE_SIZE));
  return (
    <div className="table-foot">
      <span>{total > 0 ? `Showing ${first}–${last} of ${total.toLocaleString('en-US')}` : ''}</span>
      <div className="pager">
        <button
          type="button"
          className="btn btn-sm"
          disabled={params.page <= 1}
          onClick={() => onParams({ page: params.page - 1 })}
        >
          Previous
        </button>
        <button
          type="button"
          className="btn btn-sm"
          disabled={params.page >= lastPage}
          onClick={() => onParams({ page: params.page + 1 })}
        >
          Next
        </button>
      </div>
    </div>
  );
}

export type DataTableHandle = { focusSearch: () => void };

function DataTableInner<T>(props: Props<T>, ref: React.Ref<DataTableHandle>) {
  const { label, noun, columns, rows, total, params, onParams, defaultSort, searchPlaceholder } =
    props;
  const [text, setText] = useState(params.q);
  const [shownQuery, setShownQuery] = useState(params.q);
  // The URL's search changed from outside the box (back button, Clear search), so the box follows it.
  if (params.q !== shownQuery) {
    setShownQuery(params.q);
    setText(params.q);
  }
  const searchRef = useRef<HTMLInputElement>(null);
  useImperativeHandle(ref, () => ({ focusSearch: () => searchRef.current?.focus() }));

  // Results update as you type, after a 200 ms pause (FR-10).
  const searchFor = useEffectEvent((query: string) => {
    if (query !== params.q) onParams({ q: query, page: 1 });
  });
  useEffect(() => {
    const timer = setTimeout(() => searchFor(text), 200);
    return () => clearTimeout(timer);
  }, [text]);

  const sortKey = params.sort ?? defaultSort.key;
  const sortDir = params.dir ?? (params.sort ? 'asc' : defaultSort.dir);
  const sorting: SortingState = [{ id: sortKey, desc: sortDir === 'desc' }];

  const table = buildServerTable(rows ?? [], columns, props.getRowId, sorting);

  const toggleSort = (key: string) => {
    const dir = key === sortKey && sortDir === 'asc' ? 'desc' : 'asc';
    onParams({ sort: key, dir, page: 1 });
  };

  const clear = () => {
    setText('');
    onParams({ q: '', page: 1 });
    searchRef.current?.focus();
  };

  return (
    <>
      <div className="toolbar">
        <label className="search">
          <Icon name="search" />
          <input
            ref={searchRef}
            className="input"
            type="search"
            placeholder={searchPlaceholder}
            aria-label={`Search ${label.toLowerCase()}`}
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
        </label>
        {props.filters}
        <span className="spacer" />
        <span className="muted" aria-live="polite">
          {props.summary ?? plural(total, noun[0], noun[1])}
        </span>
      </div>
      <div className="table-wrap">
        {props.isError ? (
          <div className="empty" role="alert">
            <h3>Couldn’t load {label.toLowerCase()}</h3>
            <p>Check that the app is running, then reload the page.</p>
          </div>
        ) : rows && rows.length === 0 && !props.isLoading ? (
          <div className="empty">
            <div className="type-icon t-stage">
              <Icon name="search" />
            </div>
            <h3>No results found</h3>
            <p style={{ margin: '.25rem 0 1rem' }}>
              {params.q ? (
                <>
                  No {noun[1]} match “{params.q}”. Check the spelling or clear the search.
                </>
              ) : (
                <>There are no {noun[1]} yet.</>
              )}
            </p>
            {params.q && (
              <button type="button" className="btn" onClick={clear}>
                Clear search
              </button>
            )}
          </div>
        ) : (
          <>
            <table aria-label={label} aria-busy={props.isLoading || undefined}>
              <thead>
                {table.getHeaderGroups().map((group) => (
                  <tr key={group.id}>
                    {group.headers.map((header) => {
                      const meta = (header.column.columnDef as Column<T>).meta;
                      const key = meta?.sortKey ?? header.column.id;
                      const sortable = header.column.columnDef.enableSorting !== false;
                      const active = sortable && key === sortKey;
                      const content = flexRender(
                        header.column.columnDef.header,
                        header.getContext(),
                      );
                      return (
                        <th
                          key={header.id}
                          className={meta?.numeric ? 'num' : undefined}
                          aria-sort={
                            active ? (sortDir === 'asc' ? 'ascending' : 'descending') : undefined
                          }
                        >
                          {sortable ? (
                            <button type="button" onClick={() => toggleSort(key)}>
                              {content}
                              {active && (
                                <span className="sort">
                                  <Icon name={sortDir === 'asc' ? 'sortdown' : 'sortup'} />
                                </span>
                              )}
                            </button>
                          ) : header.column.id === 'actions' ? (
                            <span className="sr-only">Actions</span>
                          ) : (
                            content
                          )}
                        </th>
                      );
                    })}
                  </tr>
                ))}
              </thead>
              <tbody>
                {table.getRowModel().rows.map((row) => (
                  <tr key={row.id} className={props.rowClassName?.(row.original)}>
                    {row.getVisibleCells().map((cell) => {
                      const meta = (cell.column.columnDef as Column<T>).meta;
                      return (
                        <td key={cell.id} className={meta?.numeric ? 'num' : undefined}>
                          {flexRender(cell.column.columnDef.cell, cell.getContext())}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
            <TableFooter total={total} params={params} onParams={onParams} />
          </>
        )}
      </div>
    </>
  );
}

export const DataTable = forwardRef(DataTableInner) as <T>(
  props: Props<T> & { ref?: React.Ref<DataTableHandle> },
) => ReturnType<typeof DataTableInner>;
