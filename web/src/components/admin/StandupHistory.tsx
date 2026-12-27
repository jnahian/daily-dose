import { useEffect, useMemo, useState } from 'react';
import { X } from 'lucide-react';
import { formatDate, localDateToParam, localToday } from '../../utils/adminFormat';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { DateRangePicker } from '@/components/ui/date-range-picker';
import { Spinner } from '@/components/ui/spinner';

interface StandupEntry {
  id: string;
  teamName: string;
  standupDate: string;
  yesterdayTasks: string | null;
  todayTasks: string | null;
  blockers: string | null;
  hasBlockers: boolean;
  isLate: boolean;
}

/**
 * One person's standup responses, newest first, with a date range. `url` is
 * the endpoint that lists them: `/api/admin/my/standups` for the signed-in
 * user, `/api/admin/members/:id/standups` for a member an admin is viewing.
 */
export function StandupHistory({ url, listClassName }: { url: string; listClassName?: string }) {
  const [range, setRange] = useState<{ from: Date; to: Date } | null>(null);
  const [entries, setEntries] = useState<StandupEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const today = useMemo(() => localToday(), []);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    const query = range
      ? `?startDate=${localDateToParam(range.from)}&endDate=${localDateToParam(range.to)}`
      : '';
    fetch(`${url}${query}`, { credentials: 'include' })
      .then(r => (r.ok ? r.json() : []))
      .catch(() => [])
      .then(data => {
        if (cancelled) return;
        setEntries(data);
        setLoading(false);
      });
    return () => { cancelled = true; };
  }, [url, range]);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
        <DateRangePicker value={range ?? undefined} onValueChange={setRange} today={today} />
        {range
          ? <Button variant="ghost" size="xs" onClick={() => setRange(null)}><X aria-hidden /> Clear dates</Button>
          : <span>Showing the last 30 days.</span>}
      </div>
      {loading && <p className="flex items-center gap-2 text-muted-foreground text-sm"><Spinner /> Loading...</p>}
      {!loading && entries.length === 0 && <p className="text-muted-foreground text-sm">No standups in this period.</p>}
      {!loading && entries.length > 0 && (
        <div className={`space-y-3 ${listClassName ?? ''}`}>
          {entries.map(e => (
            <div key={e.id} className="border border-divider rounded-lg p-4 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-medium text-foreground">
                  <span className="tabular-nums">{formatDate(e.standupDate)}</span>
                  <span className="text-muted-foreground font-normal"> · {e.teamName}</span>
                </span>
                <div className="flex gap-2">
                  {e.isLate && <Badge variant="warning">Late</Badge>}
                  {e.hasBlockers && <Badge variant="destructive">Blocked</Badge>}
                </div>
              </div>
              <div className="text-xs text-foreground space-y-2 whitespace-pre-line">
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <p className="text-muted-foreground mb-0.5">Yesterday</p>
                    <p>{e.yesterdayTasks}</p>
                  </div>
                  <div>
                    <p className="text-muted-foreground mb-0.5">Today</p>
                    <p>{e.todayTasks}</p>
                  </div>
                </div>
                {e.hasBlockers && <p><span className="text-muted-foreground">Blockers: </span>{e.blockers}</p>}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
