import { useEffect, useState } from 'react';
import { Clock } from 'lucide-react';
import { useAdminAuth } from '../../hooks/useAdminAuth';
import { StatusBadge } from '../../components/admin/StatusBadge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Empty, EmptyDescription } from '@/components/ui/empty';
import { FilterBar, FilterBarSearch } from '@/components/ui/filter-bar';
import { Page, PageHeader, PageTitle } from '@/components/ui/page';

interface SchedulerJob {
  teamId: string;
  teamName: string;
  standupTime: string;
  postingTime: string;
  timezone: string;
  reminderJobActive: boolean;
  postJobActive: boolean;
}

export default function AdminScheduler() {
  const { activeOrgId } = useAdminAuth();
  const [jobs, setJobs] = useState<SchedulerJob[]>([]);
  const [query, setQuery] = useState('');

  useEffect(() => {
    if (!activeOrgId) return;
    fetch(`/api/admin/scheduler?orgId=${activeOrgId}`, { credentials: 'include' })
      .then(r => r.ok ? r.json() : [])
      .then(setJobs);
  }, [activeOrgId]);

  const q = query.trim().toLowerCase();
  const visibleJobs = q
    ? jobs.filter(job => `${job.teamName} ${job.timezone}`.toLowerCase().includes(q))
    : jobs;

  return (
    <Page>
      <PageHeader>
        <PageTitle><Clock />Scheduler</PageTitle>
      </PageHeader>
      {jobs.length === 0 ? (
        <Empty><EmptyDescription>No active teams.</EmptyDescription></Empty>
      ) : (
        <div className="flex flex-col gap-3">
          <div className="flex items-center gap-3">
            <FilterBar className="max-w-xs">
              <FilterBarSearch
                value={query}
                onValueChange={setQuery}
                placeholder="Search teams…"
                aria-label="Search teams by name or timezone"
              />
            </FilterBar>
            {q && (
              <span className="text-xs text-muted-foreground whitespace-nowrap">
                {visibleJobs.length} of {jobs.length} teams
              </span>
            )}
          </div>
          {visibleJobs.length === 0 && (
            <p className="text-sm text-muted-foreground">No teams match “{query.trim()}”.</p>
          )}
          {visibleJobs.map(job => (
            <Card key={job.teamId}>
              <CardHeader className="flex items-center justify-between">
                <CardTitle>{job.teamName}</CardTitle>
                <span className="text-xs text-subtle">{job.timezone}</span>
              </CardHeader>
              <CardContent className="flex gap-8">
                <div>
                  <p className="text-xs text-muted-foreground mb-1">Reminder at</p>
                  <p className="text-sm text-foreground tabular-nums mb-2">{job.standupTime}</p>
                  <StatusBadge variant={job.reminderJobActive ? 'active' : 'inactive'} label={job.reminderJobActive ? 'Running' : 'Inactive'} />
                </div>
                <div>
                  <p className="text-xs text-muted-foreground mb-1">Post at</p>
                  <p className="text-sm text-foreground tabular-nums mb-2">{job.postingTime}</p>
                  <StatusBadge variant={job.postJobActive ? 'active' : 'inactive'} label={job.postJobActive ? 'Running' : 'Inactive'} />
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </Page>
  );
}
