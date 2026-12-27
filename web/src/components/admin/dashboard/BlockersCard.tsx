import { Link } from 'react-router';
import { formatDate } from '../../../utils/adminFormat';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { standupLink, type Blocker } from './types';

export function BlockersCard({ blockers }: { blockers: Blocker[] }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Recent blockers</CardTitle>
        <CardDescription className="text-xs">Reported in the last 7 days</CardDescription>
      </CardHeader>
      <CardContent>
        {blockers.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted-foreground">No blockers reported in the last 7 days.</p>
        ) : (
          <ul className="-mx-2 max-h-96 space-y-1 overflow-y-auto">
            {blockers.map(b => (
              <li key={b.id}>
                <Link
                  to={standupLink(b.teamId, b.date, b.teamName)}
                  className="block rounded-(--radius-control) px-2 py-2 outline-none transition-colors duration-100 hover:bg-muted focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring focus-visible:outline-solid"
                >
                  <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <span className="text-sm font-medium">{b.member}</span>
                    <span className="text-xs text-muted-foreground">
                      {b.teamName} · <span className="tabular-nums">{formatDate(b.date)}</span>
                    </span>
                    {b.isLate && <Badge variant="warning">Late</Badge>}
                  </span>
                  <span className="mt-1 line-clamp-3 text-xs whitespace-pre-line text-foreground">{b.text}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
