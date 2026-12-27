import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { CircleCheck, ClipboardCheck, Clock, RefreshCw, UserX, Users } from 'lucide-react';
import { formatDate } from '../../../utils/adminFormat';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { standupLink, type AttentionItem } from './types';

/** "A, B and 3 more": enough names to act on without a wall of text. */
function nameList(names: string[], total: number): string {
  const shown = names.slice(0, 2);
  const rest = Math.max(total, names.length) - shown.length;
  if (shown.length === 0) return '';
  if (rest <= 0) return shown.join(' and ');
  return `${shown.join(', ')} and ${rest} more`;
}

interface Row { icon: ReactNode; text: ReactNode; to: string; action: string; context?: string }

function describe(item: AttentionItem): Row | null {
  switch (item.type) {
    case 'pending_approvals':
      return {
        icon: <ClipboardCheck className="text-info-icon" />,
        text: `${item.count} ${item.count === 1 ? 'team is' : 'teams are'} waiting for approval.`,
        to: '/admin/approvals',
        action: 'Review approvals',
      };
    case 'not_submitted': {
      const names = nameList(item.names ?? [], item.count);
      return {
        icon: <UserX className="text-warning-icon" />,
        text: (
          <>
            <span className="font-medium">{item.teamName}</span>: {item.count} not submitted for {formatDate(item.date)}
            {names && <span className="text-muted-foreground"> ({names})</span>}.
          </>
        ),
        to: standupLink(item.teamId, item.date, item.teamName),
        action: 'View standup',
        context: item.teamName,
      };
    }
    case 'zoho_sync':
      return {
        icon: <RefreshCw className={item.status === 'FAILED' ? 'text-critical-icon' : 'text-warning-icon'} />,
        text: `Zoho ${item.syncType} sync ${item.status === 'FAILED' ? 'failed' : 'finished with a warning'}${item.message ? `: ${item.message}` : '.'}`,
        to: '/admin/zoho',
        action: 'Open Zoho Sync',
      };
    case 'team_no_members':
      return {
        icon: <Users className="text-warning-icon" />,
        text: <><span className="font-medium">{item.teamName}</span> has no members.</>,
        to: '/admin/members',
        action: 'Add members',
        context: item.teamName,
      };
    case 'team_time_order':
      return {
        icon: <Clock className="text-warning-icon" />,
        text: (
          <>
            <span className="font-medium">{item.teamName}</span>: posting time ({item.postingTime}) is not after
            the standup time ({item.standupTime}).
          </>
        ),
        to: '/admin/teams',
        action: 'Fix times',
        context: item.teamName,
      };
    default:
      // A type this build does not know yet: skip it instead of guessing.
      return null;
  }
}

export function AttentionCard({ items }: { items: AttentionItem[] }) {
  const rows = items.map(describe).filter((r): r is Row => r !== null);

  if (rows.length === 0) {
    return (
      <p className="flex items-center gap-2 text-sm text-muted-foreground">
        <CircleCheck size={16} aria-hidden /> Nothing needs your attention.
      </p>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Needs attention</CardTitle>
      </CardHeader>
      <CardContent>
        <ul className="divide-y divide-divider">
          {rows.map((row, i) => (
            <li key={i} className="flex items-center gap-3 py-2 first:pt-0 last:pb-0">
              <span className="shrink-0 [&_svg]:size-4" aria-hidden>{row.icon}</span>
              <p className="min-w-0 flex-1 text-sm">{row.text}</p>
              <Button asChild variant="outline" size="sm">
                <Link to={row.to}>
                  {row.action}
                  {row.context && <span className="sr-only"> for {row.context}</span>}
                </Link>
              </Button>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}
