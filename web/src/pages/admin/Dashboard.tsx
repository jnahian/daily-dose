import { useEffect, useState } from 'react';
import { Building2, Users, MessageSquare, TrendingUp, ClipboardCheck } from 'lucide-react';
import { StatCard } from '../../components/admin/StatCard';
import { DashboardCharts } from '../../components/admin/DashboardCharts';
import { useAdminAuth } from '../../hooks/useAdminAuth';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Empty, EmptyDescription } from '@/components/ui/empty';
import { Page, PageHeader, PageTitle } from '@/components/ui/page';
import { Spinner } from '@/components/ui/spinner';

export default function AdminDashboard() {
  const { isSuperAdmin, activeOrgId } = useAdminAuth();
  const [stats, setStats] = useState<Record<string, number> | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!activeOrgId && !isSuperAdmin) return;
    const url = isSuperAdmin && !activeOrgId
      ? '/api/admin/stats'
      : `/api/admin/stats?orgId=${activeOrgId}`;

    let cancelled = false;
    setLoading(true);
    setError(null);

    fetch(url, { credentials: 'include' })
      .then(r => {
        if (!r.ok) throw new Error(`Request failed (${r.status})`);
        return r.json();
      })
      .then(data => { if (!cancelled) setStats(data); })
      .catch(err => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Failed to load stats');
          setStats(null);
        }
      })
      .finally(() => { if (!cancelled) setLoading(false); });

    return () => { cancelled = true; };
  }, [isSuperAdmin, activeOrgId]);

  if (loading) return <Page><div className="flex items-center gap-2 pt-3 text-sm text-muted-foreground"><Spinner /> Loading stats...</div></Page>;
  if (error) return <Page className="pt-3"><Alert variant="destructive"><AlertDescription>Failed to load stats: {error}</AlertDescription></Alert></Page>;
  if (!stats) return <Page><Empty><EmptyDescription>No stats available.</EmptyDescription></Empty></Page>;

  return (
    <Page>
      <PageHeader>
        <PageTitle>Dashboard</PageTitle>
      </PageHeader>
      {isSuperAdmin && !activeOrgId ? (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <StatCard label="Organizations" value={stats.orgCount ?? 0} icon={<Building2 size={18} />} />
          <StatCard label="Teams" value={stats.teamCount ?? 0} icon={<Users size={18} />} />
          <StatCard label="Users" value={stats.userCount ?? 0} icon={<Users size={18} />} />
          <StatCard label="Standups Today" value={stats.todayStandups ?? 0} icon={<MessageSquare size={18} />} />
        </div>
      ) : (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <StatCard label="Teams" value={stats.teamCount ?? 0} icon={<Users size={18} />} />
          <StatCard label="Members" value={stats.memberCount ?? 0} icon={<Users size={18} />} />
          <StatCard label="Pending Approvals" value={stats.pendingTeamCount ?? 0} icon={<ClipboardCheck size={18} />} />
          <StatCard label="Today's Completion" value={`${stats.todayCompletionRate ?? 0}%`} icon={<TrendingUp size={18} />} />
        </div>
      )}

      {/* Charts are org-scoped; a super admin with no active org sees the
          cross-org stat cards above and nothing to chart. */}
      {activeOrgId && <DashboardCharts orgId={activeOrgId} />}
    </Page>
  );
}
