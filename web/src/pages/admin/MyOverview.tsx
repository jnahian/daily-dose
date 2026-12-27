import { useEffect, useState } from 'react';
import { UserRound } from 'lucide-react';
import { DataTable } from '../../components/admin/DataTable';
import { StandupHistory } from '../../components/admin/StandupHistory';
import { StatusBadge } from '../../components/admin/StatusBadge';
import { formatDate } from '../../utils/adminFormat';
import { Page, PageHeader, PageTitle, Section, SectionDescription, SectionHeader, SectionTitle } from '@/components/ui/page';

interface MyTeam {
  id: string;
  name: string;
  organization: string;
  role: 'ADMIN' | 'MEMBER';
  standupTime: string;
  postingTime: string;
  timezone: string;
  receiveNotifications: boolean;
}

interface MyLeave {
  id: string;
  startDate: string;
  endDate: string;
  reason: string | null;
}

const load = <T,>(path: string): Promise<T[]> =>
  fetch(path, { credentials: 'include' }).then(r => (r.ok ? r.json() : [])).catch(() => []);

/** The signed-in user's own teams, leaves and standups. Read-only, and open to every member. */
export default function AdminMyOverview() {
  const [teams, setTeams] = useState<MyTeam[]>([]);
  const [leaves, setLeaves] = useState<MyLeave[]>([]);

  useEffect(() => {
    load<MyTeam>('/api/admin/my/teams').then(setTeams);
    load<MyLeave>('/api/admin/my/leaves').then(setLeaves);
  }, []);

  return (
    <Page>
      <PageHeader>
        <PageTitle><UserRound />My Overview</PageTitle>
      </PageHeader>

      <Section>
        <SectionHeader>
          <SectionTitle>My teams</SectionTitle>
        </SectionHeader>
        <DataTable
          columns={[
            { key: 'name', label: 'Team', sort: 'text' },
            { key: 'organization', label: 'Organization', sort: 'text' },
            {
              key: 'role', label: 'Role', sort: 'text',
              render: (t: MyTeam) => <StatusBadge variant={t.role === 'ADMIN' ? 'admin' : 'member'} label={t.role} />,
            },
            { key: 'standupTime', label: 'Reminder', render: (t: MyTeam) => <span className="tabular-nums">{t.standupTime}</span> },
            { key: 'postingTime', label: 'Posting', render: (t: MyTeam) => <span className="tabular-nums">{t.postingTime}</span> },
            { key: 'timezone', label: 'Timezone' },
            {
              key: 'receiveNotifications', label: 'Notifications',
              render: (t: MyTeam) => (
                <StatusBadge variant={t.receiveNotifications ? 'active' : 'inactive'} label={t.receiveNotifications ? 'On' : 'Off'} />
              ),
            },
          ]}
          rows={teams}
          searchable={false}
          urlState={false}
          defaultSort={{ key: 'name', direction: 'asc' }}
          emptyMessage="You are not in any team yet."
        />
      </Section>

      <Section className="mt-4">
        <SectionHeader>
          <SectionTitle>My leaves</SectionTitle>
          <SectionDescription>Set or cancel a leave in Slack with /dd-leave-set and /dd-leave-cancel.</SectionDescription>
        </SectionHeader>
        <DataTable
          columns={[
            { key: 'startDate', label: 'From', sort: 'date', sortValue: (l: MyLeave) => l.startDate, render: (l: MyLeave) => <span className="tabular-nums">{formatDate(l.startDate)}</span> },
            { key: 'endDate', label: 'To', sort: 'date', sortValue: (l: MyLeave) => l.endDate, render: (l: MyLeave) => <span className="tabular-nums">{formatDate(l.endDate)}</span> },
            { key: 'reason', label: 'Reason' },
          ]}
          rows={leaves}
          searchable={false}
          urlState={false}
          defaultSort={{ key: 'startDate', direction: 'desc' }}
          emptyMessage="No leaves."
        />
      </Section>

      <Section className="mt-4">
        <SectionHeader>
          <SectionTitle>My standups</SectionTitle>
        </SectionHeader>
        <StandupHistory url="/api/admin/my/standups" />
      </Section>
    </Page>
  );
}
