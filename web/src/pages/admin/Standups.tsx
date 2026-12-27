import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router';
import { X } from 'lucide-react';
import { DataTable } from '../../components/admin/DataTable';
import { AdminModal } from '../../components/admin/AdminModal';
import { useAdminAuth } from '../../hooks/useAdminAuth';
import { formatDate, toDateParam } from '../../utils/adminFormat';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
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

export default function AdminStandups() {
  const { activeOrgId } = useAdminAuth();
  const [rows, setRows] = useState<StandupRow[]>([]);
  // The modal only needs these three, so a deep link can open it for a day
  // that has no posted standup row.
  const [selected, setSelected] = useState<Pick<StandupRow, 'teamId' | 'teamName' | 'standupDate'> | null>(null);
  const [responses, setResponses] = useState<Response[]>([]);
  const [loadingResponses, setLoadingResponses] = useState(false);

  // Deep links from the dashboard: `teamId` + `date` opens that day's
  // responses, `date` alone narrows the list to one day, `teamId` alone to one
  // team. `team` carries the team name for the modal title.
  const [params, setParams] = useSearchParams();
  const teamId = params.get('teamId');
  const date = toDateParam(params.get('date')) || null;
  const teamParam = params.get('team');
  const dateFilter = teamId ? null : date;
  const teamFilter = date ? null : teamId;

  const clearParams = (...keys: string[]) => {
    setParams(prev => {
      const next = new URLSearchParams(prev);
      for (const key of keys) next.delete(key);
      return next;
    }, { replace: true });
  };

  useEffect(() => {
    if (!activeOrgId) return;
    const range = dateFilter ? `&startDate=${dateFilter}&endDate=${dateFilter}` : '';
    fetch(`/api/admin/standups?orgId=${activeOrgId}${range}`, { credentials: 'include' })
      .then(r => r.ok ? r.json() : [])
      .then(setRows);
  }, [activeOrgId, dateFilter]);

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
    // Only a deep-linked modal owns these params; a plain date or team filter
    // stays in place when a row's modal is closed.
    if (teamId && date) clearParams('teamId', 'date', 'team');
  };

  const visibleRows = teamFilter ? rows.filter(r => r.teamId === teamFilter) : rows;
  const teamFilterName = teamParam || visibleRows[0]?.teamName || 'one team';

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
        <PageTitle>Standups</PageTitle>
      </PageHeader>
      <p className="text-muted-foreground text-sm">Click a row to view individual responses.</p>
      {(dateFilter || teamFilter) && (
        <div className="flex items-center gap-1.5">
          <Badge variant="info">
            Showing {dateFilter ? formatDate(dateFilter) : teamFilterName}
          </Badge>
          <Button
            variant="ghost"
            size="xs"
            onClick={() => (dateFilter ? clearParams('date') : clearParams('teamId', 'team'))}
          >
            <X aria-hidden /> Clear<span className="sr-only"> {dateFilter ? 'date' : 'team'} filter</span>
          </Button>
        </div>
      )}
      {/* Keyed on the org so switching orgs clears the search box and page. */}
      <DataTable
        key={activeOrgId}
        columns={[
          { key: 'teamName', label: 'Team' },
          { key: 'standupDate', label: 'Date', value: (r) => formatDate(r.standupDate), render: (r) => <span className="tabular-nums">{formatDate(r.standupDate)}</span> },
          { key: 'submittedCount', label: 'Submitted' },
          { key: 'totalMembers', label: 'Members' },
          {
            key: 'rate', label: 'Rate',
            // Derived column — the row has no `rate` field to fall back to.
            value: (r) => `${r.totalMembers > 0 ? Math.round((r.submittedCount / r.totalMembers) * 100) : 0}%`,
            render: (r) => `${r.totalMembers > 0 ? Math.round((r.submittedCount / r.totalMembers) * 100) : 0}%`
          }
        ]}
        rows={visibleRows}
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
