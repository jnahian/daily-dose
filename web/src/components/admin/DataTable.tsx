import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Search, ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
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
}

const PAGE_SIZES = [10, 25, 50, 100];

function cellText<T>(col: Column<T>, row: T): string {
  const raw = col.value
    ? col.value(row)
    : (row as Record<string, unknown>)[col.key];
  if (raw === null || raw === undefined) return '';
  return String(raw);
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
}: DataTableProps<T>) {
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(initialPageSize);

  const paginated = pageSize > 0;
  // With a handful of rows there is nothing to search — keep the chrome out of
  // the way rather than showing a control that can't help.
  const showSearch = searchable && rows.length > 5;

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return rows;
    const cols = columns.filter(c => c.searchable !== false);
    return rows.filter(row =>
      cols.some(col => cellText(col, row).toLowerCase().includes(q))
    );
  }, [rows, query, columns]);

  const pageCount = paginated
    ? Math.max(1, Math.ceil(filtered.length / pageSize))
    : 1;

  // Deleting the last row on the final page, or narrowing the search, can
  // leave `page` past the end — clamp instead of rendering an empty table.
  useEffect(() => {
    if (page > pageCount) setPage(pageCount);
  }, [page, pageCount]);

  const visible = useMemo(() => {
    if (!paginated) return filtered;
    const start = (page - 1) * pageSize;
    return filtered.slice(start, start + pageSize);
  }, [filtered, page, pageSize, paginated]);

  const showPager = paginated && filtered.length > pageSize;
  const firstShown = filtered.length === 0 ? 0 : (page - 1) * pageSize + 1;
  const lastShown = Math.min(page * pageSize, filtered.length);

  return (
    <Card className="gap-0 py-0">
      {showSearch && (
        <div className="flex items-center gap-3 px-3 pt-3">
          <div className="relative flex-1 max-w-xs">
            <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none z-10" />
            <Input
              type="search"
              value={query}
              onChange={e => { setQuery(e.target.value); setPage(1); }}
              placeholder={searchPlaceholder}
              aria-label="Search table"
              className="pl-8"
            />
          </div>
          {query && (
            <span className="text-xs text-muted-foreground whitespace-nowrap">
              {filtered.length} of {rows.length}
            </span>
          )}
          {paginated && rows.length > PAGE_SIZES[0] && (
            <NativeSelect
              size="sm"
              className="ml-auto"
              aria-label="Rows per page"
              value={pageSize}
              onChange={e => { setPageSize(Number(e.target.value)); setPage(1); }}
            >
              {PAGE_SIZES.map(n => <NativeSelectOption key={n} value={n}>{n} / page</NativeSelectOption>)}
            </NativeSelect>
          )}
        </div>
      )}

      <div className="p-3">
        <Table>
          <TableHeader>
            <TableRow>
              {columns.map(col => (
                <TableHead key={col.key}>{col.label}</TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {visible.length === 0 ? (
              <TableRow className="hover:bg-transparent">
                <TableCell colSpan={columns.length} className="py-8 text-center text-muted-foreground">
                  {query ? `No matches for “${query}”` : emptyMessage}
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

      {showPager && (
        <div className="flex items-center justify-between px-4 py-2.5 border-t border-divider">
          <span className="text-xs text-muted-foreground tabular-nums">
            {firstShown}–{lastShown} of {filtered.length}
          </span>
          <div className="flex items-center gap-1">
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={() => setPage(p => Math.max(1, p - 1))}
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
              onClick={() => setPage(p => Math.min(pageCount, p + 1))}
              disabled={page === pageCount}
              aria-label="Next page"
            >
              <ChevronRight />
            </Button>
          </div>
        </div>
      )}
    </Card>
  );
}
