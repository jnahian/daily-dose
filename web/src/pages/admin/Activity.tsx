import { useEffect, useMemo, useState } from 'react';
import { Activity as ActivityIcon } from 'lucide-react';
import { DataTable, type TableFilter } from '../../components/admin/DataTable';
import { useAdminAuth } from '../../hooks/useAdminAuth';
import { formatDate, formatDateTime } from '../../utils/adminFormat';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Page, PageHeader, PageTitle } from '@/components/ui/page';

interface ActivityEvent {
  type: string;
  user: string;
  team: string;
  date: string;
  isLate: boolean;
  timestamp: string;
}

type ActivityRow = ActivityEvent & { id: string };

const STEP = 50;
// The API caps `limit` here.
const MAX = 200;

export default function AdminActivity() {
  const { activeOrgId } = useAdminAuth();
  // The limit is remembered per org, so switching orgs starts again at STEP.
  const [more, setMore] = useState({ orgId: activeOrgId, limit: STEP });
  const limit = more.orgId === activeOrgId ? more.limit : STEP;
  // Events are kept with the limit they were fetched with: that pair is what
  // says whether the API may hold more.
  const [loaded, setLoaded] = useState<{ events: ActivityEvent[]; limit: number }>({ events: [], limit: STEP });

  useEffect(() => {
    if (!activeOrgId) return;
    let cancelled = false;
    fetch(`/api/admin/activity?orgId=${activeOrgId}&limit=${limit}`, { credentials: 'include' })
      .then(r => r.ok ? r.json() : [])
      .then(events => { if (!cancelled) setLoaded({ events, limit }); });
    return () => { cancelled = true; };
  }, [activeOrgId, limit]);

  // The API sends no id. Timestamp, member and team identify a submission and
  // stay the same when a larger page is fetched; the index only breaks ties.
  const rows = useMemo<ActivityRow[]>(() => {
    const seen = new Map<string, number>();
    return loaded.events.map(e => {
      const base = `${e.timestamp}|${e.user}|${e.team}`;
      const n = seen.get(base) ?? 0;
      seen.set(base, n + 1);
      return { ...e, id: n ? `${base}|${n}` : base };
    });
  }, [loaded.events]);

  const filters = useMemo<TableFilter<ActivityRow>[]>(() => [
    {
      key: 'team',
      label: 'Team',
      options: [...new Set(rows.map(r => r.team))].sort((a, b) => a.localeCompare(b)).map(t => ({ value: t, label: t })),
      matches: (r, value) => r.team === value,
    },
    {
      key: 'timing',
      label: 'Timing',
      options: [
        { value: 'late', label: 'Late' },
        { value: 'ontime', label: 'On time' },
      ],
      matches: (r, value) => r.isLate === (value === 'late'),
    },
  ], [rows]);

  const loading = loaded.limit !== limit;
  const canLoadMore = loaded.limit < MAX && loaded.events.length >= loaded.limit;

  return (
    <Page>
      <PageHeader>
        <PageTitle><ActivityIcon />Activity</PageTitle>
      </PageHeader>
      {/* Keyed on the org so switching orgs clears the search box and page. */}
      <DataTable
        key={activeOrgId}
        columns={[
          { key: 'user', label: 'Member', sort: 'text' },
          { key: 'team', label: 'Team', sort: 'text' },
          {
            key: 'date', label: 'Standup date',
            value: (r) => formatDate(r.date),
            render: (r) => <span className="tabular-nums">{formatDate(r.date)}</span>,
            sort: 'date', sortValue: (r) => r.date,
          },
          {
            key: 'isLate', label: 'Late',
            value: (r) => (r.isLate ? 'Late' : ''),
            render: (r) => (r.isLate ? <Badge variant="warning">Late</Badge> : null),
            sort: 'number', sortValue: (r) => (r.isLate ? 1 : 0),
          },
          {
            key: 'timestamp', label: 'Submitted',
            value: (r) => formatDateTime(r.timestamp),
            render: (r) => <span className="tabular-nums">{formatDateTime(r.timestamp)}</span>,
            sort: 'date', sortValue: (r) => r.timestamp,
          },
        ]}
        rows={rows}
        filters={filters}
        defaultSort={{ key: 'timestamp', direction: 'desc' }}
        searchPlaceholder="Search activity…"
        emptyMessage="No recent activity."
      />
      {rows.length > 0 && (
        <div className="flex items-center gap-3">
          <span className="text-xs text-muted-foreground tabular-nums">
            {rows.length} most recent {rows.length === 1 ? 'submission' : 'submissions'} loaded
          </span>
          {canLoadMore && (
            <Button
              variant="outline"
              size="sm"
              disabled={loading}
              onClick={() => setMore({ orgId: activeOrgId, limit: Math.min(limit + STEP, MAX) })}
            >
              {loading ? 'Loading…' : 'Load more'}
            </Button>
          )}
        </div>
      )}
    </Page>
  );
}
