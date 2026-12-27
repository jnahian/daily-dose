import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router';
import { X, MessageSquare } from 'lucide-react';
import { DataTable, type TableFilter } from '../../components/admin/DataTable';
import { AdminModal } from '../../components/admin/AdminModal';
import { useAdminAuth } from '../../hooks/useAdminAuth';
import { dateParamToLocalDate, formatDate, localDateToParam, localToday, toDateParam } from '../../utils/adminFormat';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { DateRangePicker } from '@/components/ui/date-range-picker';
import { Page, PageHeader, PageTitle } from '@/components/ui/page';
import { Spinner } from '@/components/ui/spinner';

interface StandupRow {
  id: string;
  teamId: string;
  teamName: string;
  standupDate: string;
  submittedCount: number;
  totalMembers: number;
  postedAt: string;
}

interface Response {
  id: string;
  user: { slackUserId: string; name: string };
  yesterdayTasks: string;
  todayTasks: string;
  blockers: string;
  hasBlockers: boolean;
  isLate: boolean;
  submittedAt: string;
}

/** Same maths as the Rate column: a team with no members counts as 0%. */
const rate = (r: StandupRow) =>
  r.totalMembers > 0 ? Math.round((r.submittedCount / r.totalMembers) * 100) : 0;

export default function AdminStandups() {
  const { activeOrgId } = useAdminAuth();
  const [rows, setRows] = useState<StandupRow[]>([]);
  // The modal only needs these three, so a deep link can open it for a day
  // that has no posted standup row.
  const [selected, setSelected] = useState<Pick<StandupRow, 'teamId' | 'teamName' | 'standupDate'> | null>(null);
  const [responses, setResponses] = useState<Response[]>([]);
  const [loadingResponses, setLoadingResponses] = useState(false);

  // `teamId` is the table's Team filter, and with `date` it is also the
  // dashboard's deep link that opens that day's responses (`team` carries the
  // team name for the modal title). `from` and `to` are the date range, owned
  // by this page because they change what is fetched.
  const [params, setParams] = useSearchParams();
  const teamId = params.get('teamId');
  const date = toDateParam(params.get('date')) || null;
  const teamParam = params.get('team');
  const from = toDateParam(params.get('from'));
  const to = toDateParam(params.get('to'));

  const clearParams = (...keys: string[]) => {
    setParams(prev => {
      const next = new URLSearchParams(prev);
      for (const key of keys) next.delete(key);
      return next;
    }, { replace: true });
  };

  const setRange = (range: { from: Date; to: Date }) => {
    setParams(prev => {
      const next = new URLSearchParams(prev);
      next.set('from', localDateToParam(range.from));
      next.set('to', localDateToParam(range.to));
      return next;
    }, { replace: true });
  };

  // Given up front so the button can name a preset ("Last 30 days") before
  // the picker has been opened, e.g. after a reload.
  const today = useMemo(() => localToday(), []);
  const fromDate = dateParamToLocalDate(from);
  const toDate = dateParamToLocalDate(to);

  useEffect(() => {
    if (!activeOrgId) return;
    let cancelled = false;
    const range = `${from ? `&startDate=${from}` : ''}${to ? `&endDate=${to}` : ''}`;
    fetch(`/api/admin/standups?orgId=${activeOrgId}${range}`, { credentials: 'include' })
      .then(r => r.ok ? r.json() : [])
      .then(data => { if (!cancelled) setRows(data); });
    return () => { cancelled = true; };
  }, [activeOrgId, from, to]);

  useEffect(() => {
    if (!teamId || !date) return;
    let cancelled = false;
    setSelected({ teamId, teamName: teamParam || 'Standup', standupDate: date });
    setLoadingResponses(true);
    setResponses([]);
    fetch(`/api/admin/standups/${teamId}/${date}`, { credentials: 'include' })
      .then(r => r.ok ? r.json() : [])
      .then(data => {
        if (cancelled) return;
        setResponses(data);
        setLoadingResponses(false);
      });
    return () => { cancelled = true; };
  }, [teamId, date, teamParam]);

  const closeResponses = () => {
    setSelected(null);
    setResponses([]);
    // Only a deep-linked modal owns these params (clearing `teamId` also drops
    // the Team filter the link applied); a Team filter on its own stays in
    // place when a row's modal is closed.
    if (teamId && date) clearParams('teamId', 'date', 'team');
  };

  const filters = useMemo<TableFilter<StandupRow>[]>(() => {
    const teams = new Map(rows.map(r => [r.teamId, r.teamName]));
    // A linked team with nothing posted in the range still needs an option, or
    // the filter that emptied the list could not be seen or cleared.
    if (teamId && !teams.has(teamId)) teams.set(teamId, teamParam || 'Selected team');
    return [
      {
        key: 'teamId',
        label: 'Team',
        options: [...teams]
          .map(([value, label]) => ({ value, label }))
          .sort((a, b) => a.label.localeCompare(b.label)),
        matches: (r, value) => r.teamId === value,
      },
      {
        key: 'completion',
        label: 'Completion',
        options: [
          { value: 'below', label: 'Below 100%' },
          { value: 'full', label: '100%' },
        ],
        matches: (r, value) => (rate(r) === 100) === (value === 'full'),
      },
    ];
  }, [rows, teamId, teamParam]);

  const openResponses = async (row: StandupRow) => {
    setSelected(row);
    setLoadingResponses(true);
    setResponses([]);
    // standupDate is a @db.Date — read it back in UTC or the URL asks the API
    // for the wrong day.
    const date = toDateParam(row.standupDate);
    const data = await fetch(`/api/admin/standups/${row.teamId}/${date}`, { credentials: 'include' })
      .then(r => r.ok ? r.json() : []);
    setResponses(data);
    setLoadingResponses(false);
  };

  return (
    <Page>
      <PageHeader>
        <PageTitle><MessageSquare />Standups</PageTitle>
      </PageHeader>
      <p className="text-muted-foreground text-sm">Click a row to view individual responses.</p>
      {/* Keyed on the org so switching orgs clears the search box and page. */}
      <DataTable
        key={activeOrgId}
        columns={[
          { key: 'teamName', label: 'Team', sort: 'text' },
          { key: 'standupDate', label: 'Date', value: (r) => formatDate(r.standupDate), render: (r) => <span className="tabular-nums">{formatDate(r.standupDate)}</span>, sort: 'date', sortValue: (r) => r.standupDate },
          { key: 'submittedCount', label: 'Submitted', sort: 'number' },
          { key: 'totalMembers', label: 'Members', sort: 'number' },
          {
            key: 'rate', label: 'Rate', sort: 'number', sortValue: rate,
            // Derived column — the row has no `rate` field to fall back to.
            value: (r) => `${r.totalMembers > 0 ? Math.round((r.submittedCount / r.totalMembers) * 100) : 0}%`,
            render: (r) => `${r.totalMembers > 0 ? Math.round((r.submittedCount / r.totalMembers) * 100) : 0}%`
          }
        ]}
        rows={rows}
        filters={filters}
        defaultSort={{ key: 'standupDate', direction: 'desc' }}
        toolbar={
          <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
            <DateRangePicker
              value={fromDate && toDate ? { from: fromDate, to: toDate } : undefined}
              onValueChange={setRange}
              today={today}
            />
            {(from || to) && (
              <Button variant="ghost" size="xs" onClick={() => clearParams('from', 'to')}>
                <X aria-hidden /> Clear dates
              </Button>
            )}
            {/* The API starts 7 days back unless told otherwise, so say so:
                an empty list is otherwise read as "no standups at all". */}
            {!from && (
              <span>{to ? 'With no From date, the list starts 7 days ago.' : 'Showing the last 7 days.'}</span>
            )}
          </div>
        }
        onRowClick={openResponses}
        emptyMessage="No standups found."
      />

      <AdminModal
        isOpen={!!selected}
        onClose={closeResponses}
        title={selected ? `${selected.teamName} — ${formatDate(selected.standupDate)}` : ''}
      >
        <div className="space-y-3 max-h-96 overflow-y-auto pr-1">
          {loadingResponses && <p className="flex items-center gap-2 text-muted-foreground text-sm"><Spinner /> Loading...</p>}
          {!loadingResponses && responses.length === 0 && <p className="text-muted-foreground text-sm">No responses.</p>}
          {responses.map(r => (
            <div key={r.id} className="border border-divider rounded-lg p-4 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium text-foreground">{r.user.name}</span>
                <div className="flex gap-2">
                  {r.isLate && <Badge variant="warning">Late</Badge>}
                  {r.hasBlockers && <Badge variant="destructive">Blocked</Badge>}
                </div>
              </div>
              <div className="text-xs text-foreground space-y-1">
                <p><span className="text-muted-foreground">Yesterday: </span>{r.yesterdayTasks}</p>
                <p><span className="text-muted-foreground">Today: </span>{r.todayTasks}</p>
                {r.hasBlockers && <p><span className="text-muted-foreground">Blockers: </span>{r.blockers}</p>}
              </div>
            </div>
          ))}
        </div>
      </AdminModal>
    </Page>
  );
}
