// Shapes of GET /api/admin/stats. Every field is optional: the page has to
// survive an older API that does not send the newer ones yet.

export interface TeamToday {
  teamId: string;
  teamName: string;
  timezone: string;
  date: string;
  standupTime: string;
  postingTime: string;
  isActive: boolean;
  workingDay: boolean;
  expected: number;
  submitted: number;
  late: number;
  onLeave: number;
  notSubmitted: { userId: string; name: string }[];
  posted: boolean;
}

export type AttentionItem =
  | { type: 'pending_approvals'; count: number }
  | { type: 'not_submitted'; teamId: string; teamName: string; date: string; count: number; names: string[] }
  | { type: 'zoho_sync'; syncType: string; status: 'FAILED' | 'WARNING'; message: string }
  | { type: 'team_no_members'; teamId: string; teamName: string }
  | { type: 'team_time_order'; teamId: string; teamName: string; standupTime: string; postingTime: string };

export interface Blocker {
  id: string;
  teamId: string;
  teamName: string;
  member: string;
  date: string;
  text: string;
  isLate: boolean;
}

export interface OrgSummary {
  id: string;
  name: string;
  teamCount: number;
  memberCount: number;
  completion7d: number | null;
  lastActivityAt: string | null;
}

export interface DashboardStats {
  // Org view
  teamCount?: number;
  memberCount?: number;
  pendingTeamCount?: number;
  todayCompletionRate?: number;
  today?: { submitted: number; expected: number; late: number; onLeave: number };
  trend?: { completion7d: number | null; completionPrev7d: number | null };
  teamsToday?: TeamToday[];
  attention?: AttentionItem[];
  blockers?: Blocker[];
  // Super admin view
  orgCount?: number;
  userCount?: number;
  todayStandups?: number;
  orgs?: OrgSummary[];
  generatedAt?: string;
}

/** Deep link that opens one team's responses for one day on the Standups page. */
export function standupLink(teamId: string, date: string, teamName: string): string {
  return `/admin/standups?${new URLSearchParams({ teamId, date, team: teamName })}`;
}
