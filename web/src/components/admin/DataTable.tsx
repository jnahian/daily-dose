import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useSearchParams } from 'react-router';
import dayjs from 'dayjs';
import {
  ArrowDown,
  ArrowUp,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronsUpDown,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { FilterBar, FilterBarSearch, FilterChip } from '@/components/ui/filter-bar';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';

interface Column<T> {
  key: string;
  label: string;
  render?: (row: T) => ReactNode;
  /** Text used for searching. Falls back to the raw `key` value on the row. */
  value?: (row: T) => string | number | null | undefined;
  /** Set false to exclude a column from search (e.g. an actions column). */
  searchable?: boolean;
  /**
   * Makes the column sortable and says how to compare it. The compared value
   * is `sortValue(row)`, else `value(row)`, else the raw `key` value on the
   * row. 'date' accepts anything dayjs parses; empty values sort last.
   */
  sort?: 'text' | 'number' | 'date';
  sortValue?: (row: T) => string | number | null | undefined;
}

/** One single-select filter, shown as a chip in the table toolbar. */
export interface TableFilter<T> {
  /** Query-string parameter name, unique within the table. */
  key: string;
  label: string;
  options: { value: string; label: string }[];
  /** True when the row belongs to the selected option. */
  matches: (row: T, value: string) => boolean;
}

interface DataTableProps<T> {
  columns: Column<T>[];
  rows: T[];
  onRowClick?: (row: T) => void;
  emptyMessage?: string;
  /** Show the search box. */
  searchable?: boolean;
  /** Rows per page. Pass 0 to disable pagination. */
  pageSize?: number;
  searchPlaceholder?: string;
  /** Per-row class, e.g. to dim rows that are no longer relevant. */
  rowClassName?: (row: T) => string;
  filters?: TableFilter<T>[];
  /** Sort applied when the URL names none. */
  defaultSort?: { key: string; direction: 'asc' | 'desc' };
  /**
   * Keep search (`q`), filters (their keys), sort (`sort`, `dir`) and page
   * (`page`) in the URL query string. Default true.
   */
  urlState?: boolean;
  /** Prefix for this table's query parameters, for pages with two tables. */
  urlPrefix?: string;
  /** Extra controls for the toolbar, e.g. a date range owned by the page. */
  toolbar?: ReactNode;
}

const PAGE_SIZES = [10, 25, 50, 100];

type SortState = { key: string; direction: 'asc' | 'desc' };

const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });

function cellText<T>(col: Column<T>, row: T): string {
  const raw = col.value
    ? col.value(row)
    : (row as Record<string, unknown>)[col.key];
  if (raw === null || raw === undefined) return '';
  return String(raw);
}

/** The value a sortable column compares, or null when the row has none. */
function sortKey<T>(col: Column<T>, row: T): string | number | null {
  const raw: unknown =
    col.sortValue?.(row) ?? col.value?.(row) ?? (row as Record<string, unknown>)[col.key];
  if (raw === null || raw === undefined || raw === '') return null;
  if (col.sort === 'text') return String(raw);
  const n = col.sort === 'date'
    ? dayjs(raw as string | number | Date).valueOf()
    : Number(raw);
  return Number.isNaN(n) ? null : n;
}

/** A sorted copy of `rows`. Rows without a value keep their order, at the end. */
function sortRows<T>(rows: T[], col: Column<T>, direction: 'asc' | 'desc'): T[] {
  const keyed: { row: T; key: string | number }[] = [];
  const empty: T[] = [];
  for (const row of rows) {
    const key = sortKey(col, row);
    if (key === null) empty.push(row);
    else keyed.push({ row, key });
  }
  const sign = direction === 'asc' ? 1 : -1;
  keyed.sort((a, b) =>
    sign * (typeof a.key === 'string'
      ? collator.compare(a.key, b.key as string)
      : a.key - (b.key as number))
  );
  return [...keyed.map(k => k.row), ...empty];
}

/**
 * The table's named parameters: in the query string (under `prefix`), or in
 * component state when `inUrl` is false. `patch` takes null to remove one.
 */
function useTableParams(inUrl: boolean, prefix: string) {
  const [searchParams, setSearchParams] = useSearchParams();
  const [local, setLocal] = useState<Record<string, string>>({});

  const get = (name: string): string =>
    (inUrl ? searchParams.get(prefix + name) : local[name]) ?? '';

  const patch = (changes: Record<string, string | null>) => {
    if (!inUrl) {
      setLocal(prev => {
        const next = { ...prev };
        for (const [name, value] of Object.entries(changes)) {
          if (value === null) delete next[name];
          else next[name] = value;
        }
        return next;
      });
      return;
    }
    setSearchParams(prev => {
      const next = new URLSearchParams(prev);
      for (const [name, value] of Object.entries(changes)) {
        if (value === null) next.delete(prefix + name);
        else next.set(prefix + name, value);
      }
      return next;
    }, { replace: true });
  };

  return { get, patch };
}

export function DataTable<T extends { id: string }>({
  columns,
  rows,
  onRowClick,
  emptyMessage = 'No data',
  searchable = true,
  pageSize: initialPageSize = 25,
  searchPlaceholder = 'Search…',
  rowClassName,
  filters = [],
  defaultSort,
  urlState = true,
  urlPrefix = '',
  toolbar,
}: DataTableProps<T>) {
  const { get, patch } = useTableParams(urlState, urlPrefix);

  // The search box types into its own state and mirrors it to `q`: a URL
  // update lands a moment later, and feeding that back into the input while
  // the user is typing would move the caret. `written` holds the values on
  // their way to `q`, so only a change made elsewhere (a link, the back
  // button) replaces what is in the box.
  const storedQuery = get('q');
  const [query, setQuery] = useState(storedQuery);
  const written = useRef<string[]>([]);
  useEffect(() => {
    const i = written.current.indexOf(storedQuery);
    if (i >= 0) written.current.splice(0, i + 1);
    else {
      written.current = [];
      setQuery(storedQuery);
    }
  }, [storedQuery]);

  const changeQuery = (value: string) => {
    setQuery(value);
    if (value === (written.current.at(-1) ?? storedQuery)) return;
    written.current.push(value);
    patch({ q: value || null, page: null });
  };

  const applied = filters.flatMap(filter => {
    const option = filter.options.find(o => o.value === get(filter.key));
    return option ? [{ filter, option }] : [];
  });

  const setFilter = (key: string, value: string | null) =>
    patch({ [key]: value, page: null });

  const clearAll = () => {
    setQuery('');
    written.current = [];
    const changes: Record<string, string | null> = { q: null, page: null };
    for (const filter of filters) changes[filter.key] = null;
    patch(changes);
  };

  const sortColumn = (key: string) => columns.find(c => c.key === key && c.sort);
  const sortParam = get('sort');
  const explicitSort: SortState | null = sortColumn(sortParam)
    ? { key: sortParam, direction: get('dir') === 'desc' ? 'desc' : 'asc' }
    : null;
  const sort: SortState | null =
    explicitSort ?? (defaultSort && sortColumn(defaultSort.key) ? defaultSort : null);

  // Ascending, then descending, then back to the default sort. On the default
  // sort's own column that leaves just the two directions to switch between.
  const toggleSort = (key: string) => {
    let next: SortState | null = { key, direction: 'asc' };
    if (sort?.key === key) {
      if (!explicitSort) next.direction = sort.direction === 'asc' ? 'desc' : 'asc';
      else if (sort.direction === 'asc') next.direction = 'desc';
      else next = null;
    }
    const isDefault = !next
      || (next.key === defaultSort?.key && next.direction === defaultSort.direction);
    patch({
      sort: isDefault ? null : next!.key,
      dir: isDefault ? null : next!.direction,
      page: null,
    });
  };

  const sizeParam = Number(get('size'));
  const pageSize = initialPageSize > 0 && PAGE_SIZES.includes(sizeParam)
    ? sizeParam
    : initialPageSize;
  const paginated = pageSize > 0;

  // Filter, then search, then sort, then paginate.
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const searchColumns = columns.filter(c => c.searchable !== false);
  let matched = rows.filter(row =>
    applied.every(({ filter, option }) => filter.matches(row, option.value))
  );
  if (words.length > 0) {
    matched = matched.filter(row => {
      const texts = searchColumns.map(col => cellText(col, row).toLowerCase());
      return words.every(word => texts.some(text => text.includes(word)));
    });
  }
  const activeSortColumn = sort ? sortColumn(sort.key) : undefined;
  if (sort && activeSortColumn) {
    matched = sortRows(matched, activeSortColumn, sort.direction);
  }

  const pageCount = paginated
    ? Math.max(1, Math.ceil(matched.length / pageSize))
    : 1;
  const pageParam = Number(get('page'));
  const storedPage = Number.isInteger(pageParam) && pageParam > 1 ? pageParam : 1;
  const page = Math.min(storedPage, pageCount);
  const setPage = (n: number) => patch({ page: n > 1 ? String(n) : null });

  // Deleting the last row on the final page, or narrowing the search, can
  // leave the stored page past the end: `page` is clamped above, and this
  // brings the stored value back in line. Not while there are no rows, so a
  // page named in the URL survives the initial load.
  const pastEnd = rows.length > 0 && storedPage > pageCount;
  useEffect(() => {
    if (pastEnd) setPage(pageCount);
  });

  const visible = paginated
    ? matched.slice((page - 1) * pageSize, page * pageSize)
    : matched;

  // The footer stays while the size select is useful, even on a single page,
  // so picking a larger size never removes the way back.
  const showFooter = paginated && (pageCount > 1 || rows.length > PAGE_SIZES[0]);
  const firstShown = matched.length === 0 ? 0 : (page - 1) * pageSize + 1;
  const lastShown = Math.min(page * pageSize, matched.length);

  const narrowed = words.length > 0 || applied.length > 0;
  const showToolbar = searchable || filters.length > 0 || Boolean(toolbar);
  const appliedText = [
    ...(words.length > 0 ? [`search “${query.trim()}”`] : []),
    ...applied.map(({ filter, option }) => `${filter.label}: ${option.label}`),
  ].join(', ');

  const clearAllButton = (
    <Button variant="ghost" size="sm" onClick={clearAll}>
      Clear all
    </Button>
  );

  return (
    <Card className="gap-0 py-0">
      {showToolbar && (
        <div className="flex flex-col gap-2 px-3 pt-3">
          {searchable && (
            <FilterBar>
              <FilterBarSearch
                value={query}
                onValueChange={changeQuery}
                placeholder={searchPlaceholder}
                aria-label="Search table"
              />
              {narrowed && (
                <span className="px-1.5 text-xs text-muted-foreground whitespace-nowrap tabular-nums">
                  {matched.length} of {rows.length}
                </span>
              )}
              {narrowed && clearAllButton}
            </FilterBar>
          )}
          {(filters.length > 0 || Boolean(toolbar) || (!searchable && narrowed)) && (
            <div className="flex flex-wrap items-center gap-1.5">
              {filters.map(filter => {
                const selected = applied.find(a => a.filter.key === filter.key)?.option;
                return (
                  <DropdownMenu key={filter.key}>
                    <DropdownMenuTrigger asChild>
                      <FilterChip
                        active={Boolean(selected)}
                        aria-label={`Filter by ${filter.label}${selected ? `, ${selected.label} selected` : ''}`}
                        onRemove={selected ? () => setFilter(filter.key, null) : undefined}
                        removeLabel={`Remove filter ${filter.label}: ${selected?.label}`}
                      >
                        {selected ? `${filter.label}: ${selected.label}` : filter.label}
                        <ChevronDown className="size-3" aria-hidden="true" />
                      </FilterChip>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent className="w-auto min-w-40">
                      <DropdownMenuRadioGroup
                        value={selected?.value ?? ''}
                        onValueChange={value =>
                          setFilter(filter.key, value === selected?.value ? null : value)
                        }
                      >
                        {filter.options.map(option => (
                          <DropdownMenuRadioItem key={option.value} value={option.value}>
                            {option.label}
                          </DropdownMenuRadioItem>
                        ))}
                      </DropdownMenuRadioGroup>
                    </DropdownMenuContent>
                  </DropdownMenu>
                );
              })}
              {toolbar}
              {!searchable && narrowed && (
                <>
                  <span className="text-xs text-muted-foreground whitespace-nowrap tabular-nums">
                    {matched.length} of {rows.length}
                  </span>
                  {clearAllButton}
                </>
              )}
            </div>
          )}
        </div>
      )}

      <div className="p-3">
        <Table>
          <TableHeader>
            <TableRow>
              {columns.map(col => {
                if (!col.sort) return <TableHead key={col.key}>{col.label}</TableHead>;
                const direction = sort?.key === col.key ? sort.direction : null;
                const Icon = direction === 'asc' ? ArrowUp : direction === 'desc' ? ArrowDown : ChevronsUpDown;
                return (
                  <TableHead
                    key={col.key}
                    aria-sort={direction === 'asc' ? 'ascending' : direction === 'desc' ? 'descending' : 'none'}
                  >
                    <Button
                      variant="ghost"
                      size="sm"
                      className={`-ml-2.5 ${direction ? 'text-foreground' : 'text-subtle'}`}
                      onClick={() => toggleSort(col.key)}
                    >
                      {col.label}
                      <Icon aria-hidden="true" />
                    </Button>
                  </TableHead>
                );
              })}
            </TableRow>
          </TableHeader>
          <TableBody>
            {visible.length === 0 ? (
              <TableRow className="hover:bg-transparent">
                <TableCell colSpan={columns.length} className="py-8 text-center text-muted-foreground whitespace-normal">
                  {rows.length > 0 && narrowed ? (
                    <div className="flex flex-col items-center gap-2">
                      <span>No rows match {appliedText}</span>
                      <Button variant="outline" size="sm" onClick={clearAll}>
                        Clear filters
                      </Button>
                    </div>
                  ) : emptyMessage}
                </TableCell>
              </TableRow>
            ) : visible.map(row => (
              <TableRow
                key={row.id}
                onClick={() => onRowClick?.(row)}
                role={onRowClick ? 'button' : undefined}
                tabIndex={onRowClick ? 0 : undefined}
                onKeyDown={onRowClick ? (e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onRowClick(row);
                  }
                } : undefined}
                className={`${onRowClick ? 'cursor-pointer' : 'hover:bg-transparent'} ${rowClassName?.(row) ?? ''}`}
              >
                {columns.map(col => (
                  <TableCell key={col.key} className="whitespace-normal">
                    {col.render ? col.render(row) : (row as Record<string, unknown>)[col.key] as ReactNode}
                  </TableCell>
                ))}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      {showFooter && (
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 border-t border-divider">
          <span className="text-xs text-muted-foreground tabular-nums">
            {firstShown}–{lastShown} of {matched.length}
          </span>
          <div className="flex items-center gap-1">
            {rows.length > PAGE_SIZES[0] && (
              <NativeSelect
                size="sm"
                className="mr-1"
                aria-label="Rows per page"
                value={pageSize}
                onChange={e => {
                  const n = Number(e.target.value);
                  patch({ size: n === initialPageSize ? null : String(n), page: null });
                }}
              >
                {PAGE_SIZES.map(n => <NativeSelectOption key={n} value={n}>{n} / page</NativeSelectOption>)}
              </NativeSelect>
            )}
            {pageCount > 1 && (
              <>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  onClick={() => setPage(page - 1)}
                  disabled={page === 1}
                  aria-label="Previous page"
                >
                  <ChevronLeft />
                </Button>
                <span className="text-xs text-muted-foreground px-2 tabular-nums">
                  {page} / {pageCount}
                </span>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  onClick={() => setPage(page + 1)}
                  disabled={page === pageCount}
                  aria-label="Next page"
                >
                  <ChevronRight />
                </Button>
              </>
            )}
          </div>
        </div>
      )}
    </Card>
  );
}
