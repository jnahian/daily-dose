import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { useSearchParams } from 'react-router';
import dayjs from 'dayjs';
import {
  ArrowDown,
  ArrowUp,
  Check,
  ChevronLeft,
  ChevronRight,
  ChevronsUpDown,
  CircleX,
  Search,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@/components/ui/empty';
import { FilterBar, FilterBarSearch, FilterChip } from '@/components/ui/filter-bar';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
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
  // The suggestion list under the search box: first the filters that can still
  // be added (narrowed by what is typed), then the chosen filter's options.
  const [menu, setMenu] = useState<{ key: string | null; active: number; left: number } | null>(null);
  const barRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listId = useId();

  const openMenu = (key: string | null) =>
    setMenu({ key, active: key ? 0 : -1, left: inputRef.current?.offsetLeft ?? 0 });

  // Functional update: a filter chip opens its own options and then focuses
  // the box in the same tick, and that focus must not replace them.
  const openMenuIfClosed = () =>
    setMenu(m => m ?? { key: null, active: -1, left: inputRef.current?.offsetLeft ?? 0 });

  const menuFilter = menu?.key ? filters.find(f => f.key === menu.key) : undefined;
  const menuApplied = menuFilter && applied.find(a => a.filter.key === menuFilter.key)?.option;
  const typed = query.trim().toLowerCase();
  const menuItems: { id: string; label: string; selected?: boolean; pick: () => void }[] = menuFilter
    ? [
        ...menuFilter.options.map(option => ({
          id: option.value,
          label: option.label,
          selected: option.value === menuApplied?.value,
          pick: () => { setFilter(menuFilter.key, option.value); setMenu(null); },
        })),
        ...(menuApplied
          ? [{ id: '\u0000clear', label: 'Clear filter', pick: () => { setFilter(menuFilter.key, null); setMenu(null); } }]
          : []),
      ]
    : filters
        .filter(f => !applied.some(a => a.filter.key === f.key))
        .filter(f => !typed || f.label.toLowerCase().includes(typed))
        .map(f => ({
          id: f.key,
          label: f.label,
          // The typed text was used to find the filter, not to search rows.
          pick: () => { if (typed) changeQuery(''); openMenu(f.key); },
        }));
  const menuOpen = menu !== null && menuItems.length > 0;

  const onSearchKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (!menuOpen) { openMenu(null); return; }
      const step = e.key === 'ArrowDown' ? 1 : -1;
      setMenu({ ...menu, active: (menu.active + step + menuItems.length) % menuItems.length });
    } else if (e.key === 'Enter' && menuOpen && menuItems[menu.active]) {
      e.preventDefault();
      menuItems[menu.active].pick();
    } else if (e.key === 'Escape') {
      if (menuOpen) setMenu(null);
      else if (query) changeQuery('');
    } else if (e.key === 'Backspace' && !query && applied.length > 0) {
      setFilter(applied[applied.length - 1].filter.key, null);
    }
  };

  return (
    <Card className="gap-0 py-0">
      {showToolbar && (
        <div className="flex flex-col gap-2 px-3 pt-3">
          {(searchable || filters.length > 0) && (
            <div
              ref={barRef}
              className="relative"
              onBlur={e => { if (!barRef.current?.contains(e.relatedTarget)) setMenu(null); }}
            >
              <FilterBar>
                <FilterBarSearch
                  ref={inputRef}
                  value={query}
                  onValueChange={value => { changeQuery(value); openMenu(null); }}
                  placeholder={searchPlaceholder}
                  aria-label="Search table"
                  hideClear
                  role="combobox"
                  aria-expanded={menuOpen}
                  aria-controls={listId}
                  aria-autocomplete="list"
                  aria-activedescendant={menuOpen && menu.active >= 0 ? `${listId}-${menu.active}` : undefined}
                  onFocus={openMenuIfClosed}
                  onClick={openMenuIfClosed}
                  onKeyDown={onSearchKeyDown}
                >
                  {applied.map(({ filter, option }) => (
                    <FilterChip
                      key={filter.key}
                      aria-label={`${filter.label} is ${option.label}. Change filter`}
                      className="font-normal"
                      onClick={() => { openMenu(filter.key); inputRef.current?.focus(); }}
                    >
                      {filter.label} is
                      <span className="-mr-1 rounded-sm bg-info-surface px-1 font-medium text-info-foreground">
                        {option.label}
                      </span>
                    </FilterChip>
                  ))}
                </FilterBarSearch>
                {narrowed && (
                  <span className="px-1.5 text-xs text-muted-foreground whitespace-nowrap tabular-nums">
                    {matched.length} of {rows.length}
                  </span>
                )}
                {narrowed && (
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label="Clear search and filters"
                    title="Clear search and filters"
                    onClick={() => { clearAll(); setMenu(null); }}
                  >
                    <CircleX />
                  </Button>
                )}
              </FilterBar>
              {menuOpen && (
                <div
                  id={listId}
                  role="listbox"
                  aria-label={menuFilter ? menuFilter.label : 'Add a filter'}
                  style={{ left: menu.left }}
                  className="squircle absolute top-full z-30 mt-1 max-h-72 w-64 max-w-[calc(100%-1rem)] overflow-y-auto rounded-(--radius-popover) bg-popover p-1 text-sm text-popover-foreground shadow-(--elevation-popover)"
                >
                  {menuItems.map((item, i) => (
                    <div
                      key={item.id}
                      id={`${listId}-${i}`}
                      role="option"
                      aria-selected={i === menu.active}
                      // Keep focus in the search box: a blur would close the list
                      // before the click lands.
                      onMouseDown={e => e.preventDefault()}
                      onMouseEnter={() => setMenu({ ...menu, active: i })}
                      onClick={item.pick}
                      className="flex cursor-default items-center gap-2 rounded-lg px-2 py-1.5 aria-selected:bg-accent"
                    >
                      <span className="flex-1 truncate">{item.label}</span>
                      {item.selected && <Check className="size-4 text-muted-foreground" aria-label="Selected" />}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
          {toolbar && <div className="flex flex-wrap items-center gap-1.5">{toolbar}</div>}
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
                    <Empty>
                      <EmptyHeader>
                        <EmptyMedia><Search className="size-10 text-muted-foreground" /></EmptyMedia>
                        <EmptyTitle>No results found</EmptyTitle>
                        <EmptyDescription>Try changing the filters or search terms for this view</EmptyDescription>
                      </EmptyHeader>
                      <EmptyContent>
                        <Button onClick={() => { clearAll(); setMenu(null); }}>Clear search and filters</Button>
                      </EmptyContent>
                    </Empty>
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
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="outline" size="sm" className="mr-1 tabular-nums" aria-label={`Rows per page: ${pageSize}`}>
                    {pageSize} / page
                    <ChevronsUpDown aria-hidden="true" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-auto min-w-32">
                  <DropdownMenuRadioGroup
                    value={String(pageSize)}
                    onValueChange={value =>
                      patch({ size: Number(value) === initialPageSize ? null : value, page: null })
                    }
                  >
                    {PAGE_SIZES.map(n => (
                      <DropdownMenuRadioItem key={n} value={String(n)}>{n} / page</DropdownMenuRadioItem>
                    ))}
                  </DropdownMenuRadioGroup>
                </DropdownMenuContent>
              </DropdownMenu>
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
