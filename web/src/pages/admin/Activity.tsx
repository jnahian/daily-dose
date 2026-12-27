import { useEffect, useState } from 'react';
import { useAdminAuth } from '../../hooks/useAdminAuth';
import { formatDateTime } from '../../utils/adminFormat';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { Empty, EmptyDescription } from '@/components/ui/empty';
import { Page, PageHeader, PageTitle } from '@/components/ui/page';

interface ActivityEvent {
  type: string;
  user: string;
  team: string;
  date: string;
  isLate: boolean;
  timestamp: string;
}

export default function AdminActivity() {
  const { activeOrgId } = useAdminAuth();
  const [events, setEvents] = useState<ActivityEvent[]>([]);

  useEffect(() => {
    if (!activeOrgId) return;
    fetch(`/api/admin/activity?orgId=${activeOrgId}&limit=50`, { credentials: 'include' })
      .then(r => r.ok ? r.json() : [])
      .then(setEvents);
  }, [activeOrgId]);

  return (
    <Page>
      <PageHeader>
        <PageTitle>Activity</PageTitle>
      </PageHeader>
      <Card className="gap-0 py-0 divide-y divide-divider">
        {events.length === 0 ? (
          <Empty><EmptyDescription>No recent activity.</EmptyDescription></Empty>
        ) : events.map((e, i) => (
          <div key={i} className="px-4 py-3 flex items-center justify-between">
            <div className="text-sm">
              <span className="text-foreground font-medium">{e.user}</span>
              <span className="text-muted-foreground"> submitted standup for </span>
              <span className="text-foreground">{e.team}</span>
              {e.isLate && <Badge variant="warning" className="ml-2">late</Badge>}
            </div>
            <span className="text-xs text-subtle tabular-nums shrink-0 ml-4">{formatDateTime(e.timestamp)}</span>
          </div>
        ))}
      </Card>
    </Page>
  );
}
