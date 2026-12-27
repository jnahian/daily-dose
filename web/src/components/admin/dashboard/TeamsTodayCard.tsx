import { useNavigate } from 'react-router';
import { Check, Clock, Moon, Pause } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { standupLink, type TeamToday } from './types';

function StatusCell({ team }: { team: TeamToday }) {
  if (!team.isActive) return <Badge variant="secondary"><Pause aria-hidden /> Inactive</Badge>;
  if (!team.workingDay) return <Badge variant="outline"><Moon aria-hidden /> Day off</Badge>;
  if (team.posted) return <Badge variant="success"><Check aria-hidden /> Posted</Badge>;
  return <Badge variant="caution"><Clock aria-hidden /> Not posted yet</Badge>;
}

export function TeamsTodayCard({ teams }: { teams: TeamToday[] }) {
  const navigate = useNavigate();

  return (
    <Card>
      <CardHeader>
        <CardTitle>Today by team</CardTitle>
      </CardHeader>
      <CardContent>
        {teams.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted-foreground">No teams yet.</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Team</TableHead>
                <TableHead>Submitted</TableHead>
                <TableHead>Late</TableHead>
                <TableHead>On leave</TableHead>
                <TableHead>Standup</TableHead>
                <TableHead>Posting</TableHead>
                <TableHead>Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {teams.map(team => {
                const open = () => navigate(standupLink(team.teamId, team.date, team.teamName));
                const pct = team.expected > 0 ? Math.min(100, Math.round((team.submitted / team.expected) * 100)) : 0;
                return (
                  <TableRow
                    key={team.teamId}
                    role="button"
                    tabIndex={0}
                    aria-label={`Open today's standup for ${team.teamName}`}
                    onClick={open}
                    onKeyDown={e => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        open();
                      }
                    }}
                    className="cursor-pointer"
                  >
                    <TableCell>
                      <span className="font-medium">{team.teamName}</span>
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-2">
                        <span className="tabular-nums">{team.submitted} / {team.expected}</span>
                        <span className="h-1.5 w-16 overflow-hidden rounded-full bg-neutral" aria-hidden>
                          <span className="block h-full rounded-full bg-chart-1" style={{ width: `${pct}%` }} />
                        </span>
                      </div>
                    </TableCell>
                    <TableCell className="tabular-nums">{team.late}</TableCell>
                    <TableCell className="tabular-nums">{team.onLeave}</TableCell>
                    <TableCell className="tabular-nums" title={team.timezone}>{team.standupTime}</TableCell>
                    <TableCell className="tabular-nums" title={team.timezone}>{team.postingTime}</TableCell>
                    <TableCell><StatusCell team={team} /></TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        )}
      </CardContent>
    </Card>
  );
}
