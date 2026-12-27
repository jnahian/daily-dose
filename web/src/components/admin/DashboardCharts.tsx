import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import {
  ResponsiveContainer, LineChart, Line, BarChart, Bar,
  XAxis, YAxis, CartesianGrid, Tooltip, Legend, ReferenceArea,
} from 'recharts';
import { formatDayMonth, toDateParam } from '../../utils/adminFormat';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Card as UiCard, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { Section, SectionHeader, SectionTitle } from '@/components/ui/page';
import { Spinner } from '@/components/ui/spinner';

/**
 * Palette: Hovera theme tokens (src/admin-theme.css), so the charts follow
 * light and dark. On-time/late is a *status* pair, not a categorical one, so it
 * uses the success/warning status hues, and per the status rule never carries
 * meaning by colour alone: every use here is paired with a legend and a
 * written label.
 */
const SERIES = 'var(--chart-1)';
const ON_TIME = 'var(--success-icon)';
const LATE = 'var(--warning-icon)';

const AXIS = 'var(--muted-foreground)';
const GRID = 'var(--chart-grid)';
const SURFACE = 'var(--card)';
// Flat band behind days nobody was expected to submit on.
const DAY_OFF = 'var(--neutral)';

const RANGES = [7, 14, 30, 60, 90];
const RANGE_KEY = 'admin-dashboard-range';

interface DailyPoint { day: string; submitted: number; late: number }
interface TeamPoint { teamId?: string; team: string; submitted: number; late: number; onTime: number }
interface ActivityPoint { member: string; day: string; late: boolean }
interface CalendarDay { day: string; expected: number; working: boolean; holiday: string | null }

/** One day of the completion chart. `rate` null means nobody was expected: a gap, not 0%. */
interface CompletionPoint {
  i: number;
  label: string;
  rate: number | null;
  submitted: number;
  expected: number | null;
  off: boolean;
  holiday: string | null;
}

interface ChartData {
  days: number;
  activeMembers: number;
  daily: DailyPoint[];
  byTeam: TeamPoint[];
  activity: ActivityPoint[];
  /** One entry per day of the window, ascending. Missing on an older API. */
  calendar?: CalendarDay[];
}

function Card({ title, subtitle, children }: { title: string; subtitle?: string; children: React.ReactNode }) {
  return (
    <UiCard>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        {subtitle && <CardDescription className="text-xs">{subtitle}</CardDescription>}
      </CardHeader>
      <CardContent>{children}</CardContent>
    </UiCard>
  );
}

// Recharts 3 doesn't export a usable public type for custom tooltip content,
// so the handful of fields this renders are declared directly.
interface TooltipEntry { name?: string | number; value?: number; color?: string; payload?: unknown }
interface ChartTooltipProps { active?: boolean; payload?: TooltipEntry[]; label?: string | number }

function ChartTooltip({ active, payload, label }: ChartTooltipProps) {
  if (!active || !payload?.length) return null;
  return (
    <div className="bg-popover text-popover-foreground border border-border rounded-lg px-3 py-2 shadow-(--elevation-popover)">
      <p className="text-xs text-muted-foreground mb-1">{label}</p>
      {payload.map(entry => (
        <p key={String(entry.name)} className="text-xs flex items-center gap-2">
          <span className="w-2 h-2 rounded-sm shrink-0" style={{ background: entry.color }} />
          {entry.name}: <span className="tabular-nums font-medium">{entry.value}</span>
        </p>
      ))}
    </div>
  );
}

function CompletionTooltip({ active, payload }: ChartTooltipProps) {
  const point = payload?.[0]?.payload as CompletionPoint | undefined;
  if (!active || !point) return null;
  return (
    <div className="bg-popover text-popover-foreground border border-border rounded-lg px-3 py-2 shadow-(--elevation-popover)">
      <p className="text-xs text-muted-foreground mb-1">{point.label}</p>
      {point.rate === null ? (
        <p className="text-xs">{point.holiday ? `Holiday: ${point.holiday}` : 'Day off'}, no standup expected</p>
      ) : (
        <>
          <p className="text-xs flex items-center gap-2">
            <span className="w-2 h-2 rounded-sm shrink-0" style={{ background: SERIES }} />
            Completion: <span className="tabular-nums font-medium">{point.rate}%</span>
          </p>
          <p className="text-xs text-muted-foreground tabular-nums">
            {point.submitted} of {point.expected ?? 0} submitted
          </p>
          {point.holiday && <p className="text-xs text-muted-foreground">Holiday: {point.holiday}</p>}
        </>
      )}
    </div>
  );
}

function Empty({ children }: { children: React.ReactNode }) {
  return <p className="text-xs text-muted-foreground py-8 text-center">{children}</p>;
}

interface DashboardChartsProps {
  orgId: string;
  /** Bump to refetch without changing org or range. */
  refreshKey?: number;
  onLoadingChange?: (loading: boolean) => void;
}

export function DashboardCharts({ orgId, refreshKey = 0, onLoadingChange }: DashboardChartsProps) {
  const navigate = useNavigate();
  // Kept with the org it belongs to: a refresh or a range change keeps the
  // previous charts on screen, a different org never shows the last org's data.
  const [loaded, setLoaded] = useState<{ orgId: string; data: ChartData } | null>(null);
  const [days, setDays] = useState(() => {
    const saved = Number(localStorage.getItem(RANGE_KEY));
    return RANGES.includes(saved) ? saved : 30;
  });
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setError(null);
    onLoadingChange?.(true);
    fetch(`/api/admin/stats/charts?orgId=${orgId}&days=${days}`, { credentials: 'include' })
      .then(r => { if (!r.ok) throw new Error(`Request failed (${r.status})`); return r.json(); })
      .then(d => { if (!cancelled) setLoaded({ orgId, data: d }); })
      .catch(e => { if (!cancelled) setError(e instanceof Error ? e.message : 'Failed to load'); })
      .finally(() => { if (!cancelled) onLoadingChange?.(false); });
    return () => { cancelled = true; onLoadingChange?.(false); };
  }, [orgId, days, refreshKey, onLoadingChange]);

  const data = loaded?.orgId === orgId ? loaded.data : null;

  const completion = useMemo<CompletionPoint[]>(() => {
    if (!data) return [];
    if (data.calendar) {
      const submittedByDay = new Map(data.daily.map(d => [d.day, d.submitted]));
      return data.calendar.map((c, i) => {
        const submitted = submittedByDay.get(c.day) ?? 0;
        return {
          i,
          label: formatDayMonth(c.day),
          rate: c.expected > 0 ? Math.min(100, Math.round((submitted / c.expected) * 100)) : null,
          submitted,
          expected: c.expected,
          off: !c.working || !!c.holiday,
          holiday: c.holiday,
        };
      });
    }
    // Older API without a calendar: every day is measured against today's roster.
    const denom = data.activeMembers || 0;
    return data.daily.map((d, i) => ({
      i,
      label: formatDayMonth(d.day),
      rate: denom > 0 ? Math.min(100, Math.round((d.submitted / denom) * 100)) : 0,
      submitted: d.submitted,
      expected: denom,
      off: false,
      holiday: null,
    }));
  }, [data]);

  // Consecutive days off merge into one band, e.g. a weekend is one rectangle.
  const offBands = useMemo(() => {
    const bands: { from: number; to: number }[] = [];
    for (const p of completion) {
      if (!p.off) continue;
      const last = bands[bands.length - 1];
      if (last && last.to === p.i - 1) last.to = p.i;
      else bands.push({ from: p.i, to: p.i });
    }
    return bands;
  }, [completion]);

  const completionTicks = useMemo(() => {
    const step = Math.max(1, Math.ceil(completion.length / 7));
    return completion.filter(p => p.i % step === 0).map(p => p.i);
  }, [completion]);

  const totals = useMemo(() => {
    if (!data) return { submitted: 0, late: 0, onTime: 0, onTimePct: 0 };
    const submitted = data.daily.reduce((n, d) => n + d.submitted, 0);
    const late = data.daily.reduce((n, d) => n + d.late, 0);
    const onTime = submitted - late;
    return { submitted, late, onTime, onTimePct: submitted ? Math.round((onTime / submitted) * 100) : 0 };
  }, [data]);

  // Heatmap grid: members × days, rendered as a real <table> so the numbers are
  // reachable without reading colour — this doubles as the table view.
  const heatmap = useMemo(() => {
    if (!data) return { members: [] as string[], dayKeys: [] as string[], cells: new Map<string, boolean>() };
    const dayKeys = [...new Set(data.daily.map(d => d.day))].sort();
    const members = [...new Set(data.activity.map(a => a.member))].sort();
    const cells = new Map<string, boolean>();
    for (const a of data.activity) cells.set(`${a.member}|${a.day}`, a.late);
    return { members, dayKeys, cells };
  }, [data]);

  if (error) return <Alert variant="destructive"><AlertDescription>Charts unavailable: {error}</AlertDescription></Alert>;
  if (!data) return <p className="flex items-center gap-2 text-sm text-muted-foreground"><Spinner /> Loading charts…</p>;

  // A working day between two days off has no neighbour to draw a line to, so
  // it gets a dot or it would vanish from the chart.
  const isolated = (i: number) =>
    completion[i]?.rate !== null && (completion[i - 1]?.rate ?? null) === null && (completion[i + 1]?.rate ?? null) === null;

  const noData = totals.submitted === 0;

  const openTeam = (bar: { payload?: TeamPoint }) => {
    const team = bar.payload;
    if (team?.teamId) navigate(`/admin/standups?${new URLSearchParams({ teamId: team.teamId, team: team.team })}`);
  };

  return (
    <Section className="mt-4">
      <SectionHeader className="justify-between">
        <SectionTitle>Activity</SectionTitle>
        <label htmlFor="dashboard-chart-range" className="sr-only">Time range</label>
        <NativeSelect
          id="dashboard-chart-range"
          size="sm"
          value={days}
          onChange={e => {
            const next = Number(e.target.value);
            localStorage.setItem(RANGE_KEY, String(next));
            setDays(next);
          }}
        >
          {RANGES.map(n => <NativeSelectOption key={n} value={n}>Last {n} days</NativeSelectOption>)}
        </NativeSelect>
      </SectionHeader>

      {noData ? (
        <UiCard>
          <Empty>No standup submissions in the last {data.days} days.</Empty>
        </UiCard>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <Card
            title="Standup completion"
            subtitle={data.calendar
              ? 'Share of the members expected each day who submitted. Leave, days off and holidays are left out. Past days use the current team roster, so they are approximate.'
              : `Share of ${data.activeMembers} active members submitting each day. Approximate: past days use the current team roster.`}
          >
            <ResponsiveContainer width="100%" height={200}>
              <LineChart data={completion} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
                <CartesianGrid stroke={GRID} vertical={false} />
                {/* A numeric axis over the day index, so each day owns a slot
                    half a step either side and a band can cover it exactly. */}
                <XAxis
                  type="number" dataKey="i" domain={[-0.5, completion.length - 0.5]}
                  ticks={completionTicks} tickFormatter={i => completion[i]?.label ?? ''}
                  tick={{ fill: AXIS, fontSize: 11 }} tickLine={false} axisLine={{ stroke: GRID }}
                />
                <YAxis domain={[0, 100]} unit="%" tick={{ fill: AXIS, fontSize: 11 }} tickLine={false} axisLine={false} width={44} />
                {offBands.map(b => (
                  <ReferenceArea key={b.from} x1={b.from - 0.5} x2={b.to + 0.5} fill={DAY_OFF} fillOpacity={1} stroke="none" />
                ))}
                <Tooltip content={<CompletionTooltip />} filterNull={false} cursor={{ stroke: 'var(--border)' }} />
                <Line
                  type="monotone" dataKey="rate" name="Completion %"
                  stroke={SERIES} strokeWidth={2} connectNulls={false}
                  dot={({ cx, cy, index }: { cx?: number; cy?: number; index?: number }) =>
                    index !== undefined && isolated(index)
                      ? <circle key={index} cx={cx} cy={cy} r={4} fill={SERIES} stroke={SURFACE} strokeWidth={2} />
                      : <g key={index} />}
                  activeDot={{ r: 4, strokeWidth: 2, stroke: SURFACE }}
                />
              </LineChart>
            </ResponsiveContainer>
            {offBands.length > 0 && (
              <p className="mt-2 flex items-center gap-1.5 text-xs text-muted-foreground">
                <span className="w-2.5 h-2.5 rounded-[2px]" style={{ background: DAY_OFF }} /> Day off or holiday
              </p>
            )}
          </Card>

          <Card title="Submissions by team" subtitle={`On time vs late, last ${data.days} days. Click a bar to open that team's standups.`}>
            {data.byTeam.length === 0 ? <Empty>No team activity.</Empty> : (
              <ResponsiveContainer width="100%" height={200}>
                <BarChart data={data.byTeam} layout="vertical" margin={{ top: 4, right: 16, bottom: 0, left: 8 }}>
                  <CartesianGrid stroke={GRID} horizontal={false} />
                  <XAxis type="number" tick={{ fill: AXIS, fontSize: 11 }} tickLine={false} axisLine={{ stroke: GRID }} allowDecimals={false} />
                  <YAxis type="category" dataKey="team" tick={{ fill: AXIS, fontSize: 11 }} tickLine={false} axisLine={false} width={92} />
                  <Tooltip content={<ChartTooltip />} cursor={{ fill: 'var(--neutral)' }} />
                  <Legend wrapperStyle={{ fontSize: 11, color: AXIS }} iconType="square" iconSize={8} />
                  {/* 2px surface-coloured gap between the stacked segments */}
                  <Bar dataKey="onTime" name="On time" stackId="s" fill={ON_TIME} stroke={SURFACE} strokeWidth={2} cursor="pointer" onClick={openTeam} />
                  <Bar dataKey="late" name="Late" stackId="s" fill={LATE} stroke={SURFACE} strokeWidth={2} radius={[0, 4, 4, 0]} cursor="pointer" onClick={openTeam} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </Card>

          <Card title="On time vs late" subtitle={`All ${totals.submitted} submissions, last ${data.days} days`}>
            <div className="flex items-baseline gap-2 mb-3">
              <span className="text-3xl font-semibold text-foreground tabular-nums">{totals.onTimePct}%</span>
              <span className="text-xs text-muted-foreground">submitted on time</span>
            </div>
            <div className="flex h-3 rounded-full overflow-hidden gap-[2px]" role="img"
              aria-label={`${totals.onTime} on time, ${totals.late} late, of ${totals.submitted} submissions`}>
              <div style={{ background: ON_TIME, width: `${totals.onTimePct}%` }} />
              <div style={{ background: LATE, width: `${100 - totals.onTimePct}%` }} />
            </div>
            <div className="flex gap-5 mt-3 text-xs">
              <span className="flex items-center gap-2 text-muted-foreground">
                <span className="w-2 h-2 rounded-sm" style={{ background: ON_TIME }} />
                On time <span className="text-foreground tabular-nums font-medium">{totals.onTime}</span>
              </span>
              <span className="flex items-center gap-2 text-muted-foreground">
                <span className="w-2 h-2 rounded-sm" style={{ background: LATE }} />
                Late <span className="text-foreground tabular-nums font-medium">{totals.late}</span>
              </span>
            </div>
          </Card>

          <Card title="Member activity" subtitle="One cell per member per day. Hover for detail, click a filled cell to open that day.">
            {heatmap.members.length === 0 ? <Empty>No member activity.</Empty> : (
              <div className="overflow-x-auto">
                <table className="border-separate border-spacing-[2px]">
                  <caption className="sr-only">Standup submissions by member and day</caption>
                  <thead>
                    <tr>
                      <th scope="col" className="sr-only">Member</th>
                      {heatmap.dayKeys.map(d => (
                        <th key={d} scope="col" className="sr-only">{formatDayMonth(d)}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {heatmap.members.map(member => (
                      <tr key={member}>
                        <th scope="row" className="text-left text-xs text-muted-foreground font-normal pr-3 whitespace-nowrap sticky left-0 bg-card">
                          {member}
                        </th>
                        {heatmap.dayKeys.map(day => {
                          const late = heatmap.cells.get(`${member}|${day}`);
                          const submitted = late !== undefined;
                          const state = !submitted ? 'No submission' : late ? 'Late' : 'On time';
                          /* role="img" is what makes the aria-label announce:
                             on a bare <div> with no role it's ignored by most
                             screen readers, and the cell has no text of its own. */
                          const cell = (
                            <div
                              role="img"
                              title={`${member} · ${formatDayMonth(day)} · ${state}`}
                              aria-label={`${formatDayMonth(day)}: ${state}`}
                              className="w-3 h-3 rounded-[2px]"
                              style={{ background: !submitted ? 'var(--neutral)' : late ? LATE : ON_TIME }}
                            />
                          );
                          return (
                            <td key={day} className="p-0">
                              {/* A filled cell is a real link (named by the img
                                  inside it), so it is reachable by keyboard. */}
                              {submitted ? (
                                <Link
                                  to={`/admin/standups?from=${toDateParam(day)}&to=${toDateParam(day)}`}
                                  className="block rounded-[2px] outline-none focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring focus-visible:outline-solid"
                                >
                                  {cell}
                                </Link>
                              ) : cell}
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
                <div className="flex gap-4 mt-3 text-xs text-muted-foreground">
                  <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-[2px]" style={{ background: ON_TIME }} /> On time</span>
                  <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-[2px]" style={{ background: LATE }} /> Late</span>
                  <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-[2px] bg-neutral" /> None</span>
                </div>
              </div>
            )}
          </Card>
        </div>
      )}
    </Section>
  );
}
