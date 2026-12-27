import { useEffect, useState } from 'react';
import { Building2, CalendarOff, ClipboardCheck, MessageSquare, RefreshCw, TrendingUp, Users, LayoutDashboard } from 'lucide-react';
import { StatCard } from '../../components/admin/StatCard';
import { DashboardCharts } from '../../components/admin/DashboardCharts';
import { AttentionCard } from '../../components/admin/dashboard/AttentionCard';
import { BlockersCard } from '../../components/admin/dashboard/BlockersCard';
import { DashboardSkeleton } from '../../components/admin/dashboard/DashboardSkeleton';
import { OrgsTable } from '../../components/admin/dashboard/OrgsTable';
import { TeamsTodayCard } from '../../components/admin/dashboard/TeamsTodayCard';
import type { DashboardStats } from '../../components/admin/dashboard/types';
import { useAdminAuth } from '../../hooks/useAdminAuth';
import { formatDateTime, formatTime } from '../../utils/adminFormat';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Empty, EmptyDescription } from '@/components/ui/empty';
import { Page, PageActions, PageHeader, PageTitle } from '@/components/ui/page';

export default function AdminDashboard() {
  const { isSuperAdmin, activeOrgId, setActiveOrgId } = useAdminAuth();
  // Stats are stored with the URL they came from, so switching org never shows
  // one org's numbers under another while the new request is in flight, yet a
  // refresh of the same URL keeps the previous data on screen.
  const [loaded, setLoaded] = useState<{ url: string; data: DashboardStats } | null>(null);
  const [loading, setLoading] = useState(true);
  const [chartsLoading, setChartsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);

  const global = isSuperAdmin && !activeOrgId;
  const url = global ? '/api/admin/stats' : `/api/admin/stats?orgId=${activeOrgId}`;

  useEffect(() => {
    if (!activeOrgId && !isSuperAdmin) return;

    let cancelled = false;
    setLoading(true);
    setError(null);

    fetch(url, { credentials: 'include' })
      .then(r => {
        if (!r.ok) throw new Error(`Request failed (${r.status})`);
        return r.json();
      })
      .then(data => { if (!cancelled) setLoaded({ url, data }); })
      .catch(err => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Failed to load stats');
          setLoaded(null);
        }
      })
      .finally(() => { if (!cancelled) setLoading(false); });

    return () => { cancelled = true; };
  }, [isSuperAdmin, activeOrgId, url, refreshKey]);

  const stats = loaded?.url === url ? loaded.data : null;
  const busy = loading || chartsLoading;

  const today = stats?.today;
  const trend = stats?.trend;
  const completion7d = trend?.completion7d ?? null;
  const completionPrev7d = trend?.completionPrev7d ?? null;

  return (
    <Page>
      <PageHeader>
        <PageTitle><LayoutDashboard />Dashboard</PageTitle>
        <PageActions>
          {stats?.generatedAt && (
            <span className="text-xs text-muted-foreground tabular-nums" title={formatDateTime(stats.generatedAt)}>
              Updated {formatTime(stats.generatedAt)}
            </span>
          )}
          <Button variant="outline" size="sm" onClick={() => setRefreshKey(k => k + 1)} disabled={busy}>
            <RefreshCw className={busy ? 'animate-spin' : undefined} aria-hidden />
            Refresh
          </Button>
        </PageActions>
      </PageHeader>

      {error ? (
        <Alert variant="destructive"><AlertDescription>Failed to load stats: {error}</AlertDescription></Alert>
      ) : !stats ? (
        loaded?.url === url
          ? <Empty><EmptyDescription>No stats available.</EmptyDescription></Empty>
          : <DashboardSkeleton tiles={global ? 4 : 5} />
      ) : global ? (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <StatCard label="Organizations" value={stats.orgCount ?? 0} icon={<Building2 size={18} />} />
            <StatCard label="Teams" value={stats.teamCount ?? 0} icon={<Users size={18} />} />
            <StatCard label="Users" value={stats.userCount ?? 0} icon={<Users size={18} />} />
            <StatCard label="Standups Today" value={stats.todayStandups ?? 0} icon={<MessageSquare size={18} />} />
          </div>
          {stats.orgs && <OrgsTable orgs={stats.orgs} onSelect={setActiveOrgId} />}
        </>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-4 @2xl/page:grid-cols-3 @5xl/page:grid-cols-5">
            <StatCard
              label="Today's Completion"
              value={`${stats.todayCompletionRate ?? 0}%`}
              icon={<TrendingUp size={18} />}
              href="/admin/standups"
              hint={today ? `${today.submitted} of ${today.expected} submitted` : undefined}
              trend={trend ? {
                label: completion7d === null ? 'Last 7 days: no data' : `Last 7 days: ${completion7d}%`,
                delta: completion7d === null || completionPrev7d === null
                  ? null
                  : Math.round(completion7d - completionPrev7d),
              } : undefined}
            />
            <StatCard
              label="Pending Approvals"
              value={stats.pendingTeamCount ?? 0}
              icon={<ClipboardCheck size={18} />}
              href="/admin/approvals"
            />
            <StatCard
              label="On Leave Today"
              value={today?.onLeave ?? 0}
              icon={<CalendarOff size={18} />}
              href="/admin/members"
            />
            <StatCard label="Members" value={stats.memberCount ?? 0} icon={<Users size={18} />} href="/admin/members" />
            <StatCard label="Teams" value={stats.teamCount ?? 0} icon={<Users size={18} />} href="/admin/teams" />
          </div>

          {(stats.teamsToday || stats.blockers) && (
            <div className="grid grid-cols-1 items-start gap-4 @5xl/page:grid-cols-3">
              {stats.teamsToday && (
                <div className={stats.blockers ? '@5xl/page:col-span-2' : '@5xl/page:col-span-3'}>
                  <TeamsTodayCard teams={stats.teamsToday} />
                </div>
              )}
              {stats.blockers && <BlockersCard blockers={stats.blockers} />}
            </div>
          )}
        </>
      )}

      {/* Charts are org-scoped; a super admin with no active org sees the
          cross-org stat cards above and nothing to chart. */}
      {activeOrgId && (
        <DashboardCharts orgId={activeOrgId} refreshKey={refreshKey} onLoadingChange={setChartsLoading} />
      )}

      {!error && !global && stats?.attention && <AttentionCard items={stats.attention} />}
    </Page>
  );
}
