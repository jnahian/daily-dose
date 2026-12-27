import { useMemo } from 'react';
import { formatDateTime } from '../../../utils/adminFormat';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import type { OrgSummary } from './types';

export function OrgsTable({ orgs, onSelect }: { orgs: OrgSummary[]; onSelect: (id: string) => void }) {
  const sorted = useMemo(() => [...orgs].sort((a, b) => a.name.localeCompare(b.name)), [orgs]);

  return (
    <Card>
      <CardHeader>
        <CardTitle>Organizations</CardTitle>
      </CardHeader>
      <CardContent>
        {sorted.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted-foreground">No organizations yet.</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Organization</TableHead>
                <TableHead>Teams</TableHead>
                <TableHead>Members</TableHead>
                <TableHead>7-day completion</TableHead>
                <TableHead>Last activity</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {sorted.map(org => (
                <TableRow
                  key={org.id}
                  role="button"
                  tabIndex={0}
                  aria-label={`Open the dashboard for ${org.name}`}
                  onClick={() => onSelect(org.id)}
                  onKeyDown={e => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onSelect(org.id);
                    }
                  }}
                  className="cursor-pointer"
                >
                  <TableCell className="font-medium">{org.name}</TableCell>
                  <TableCell className="tabular-nums">{org.teamCount}</TableCell>
                  <TableCell className="tabular-nums">{org.memberCount}</TableCell>
                  <TableCell className="tabular-nums">
                    {org.completion7d === null || org.completion7d === undefined
                      ? <span className="text-muted-foreground">No data</span>
                      : `${org.completion7d}%`}
                  </TableCell>
                  <TableCell className="tabular-nums">{formatDateTime(org.lastActivityAt)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </CardContent>
    </Card>
  );
}
