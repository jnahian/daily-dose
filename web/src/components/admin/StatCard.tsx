import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { Minus, TrendingDown, TrendingUp } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';

interface StatCardProps {
  label: string;
  value: string | number;
  icon?: ReactNode;
  /** Makes the whole tile a link to the page behind the number. */
  href?: string;
  /** One short line under the value, e.g. "4 of 6 submitted". */
  hint?: string;
  /** A comparison figure with its change in points; `delta` null hides the change. */
  trend?: { label: string; delta: number | null };
}

function Trend({ label, delta }: { label: string; delta: number | null }) {
  // The direction is written out and carried by the icon shape, so the colour
  // on the icon is a reinforcement, never the only signal.
  const Icon = delta === null || delta === 0 ? Minus : delta > 0 ? TrendingUp : TrendingDown;
  const tone = delta === null || delta === 0
    ? 'text-muted-foreground'
    : delta > 0 ? 'text-success-icon' : 'text-critical-icon';
  const change = delta === null
    ? null
    : delta === 0 ? 'no change' : `${delta > 0 ? 'up' : 'down'} ${Math.abs(delta)} pts`;
  return (
    <p className="mt-1 flex flex-wrap items-center gap-x-1.5 text-xs text-muted-foreground">
      <span>{label}</span>
      {change && (
        <span className="inline-flex items-center gap-1">
          <Icon size={12} className={tone} aria-hidden />
          {change}
        </span>
      )}
    </p>
  );
}

export function StatCard({ label, value, icon, href, hint, trend }: StatCardProps) {
  const card = (
    <Card className={href ? 'h-full transition-colors duration-100 group-hover/stat:bg-muted' : undefined}>
      <CardContent>
        <div className="flex items-center justify-between mb-2">
          <span className="text-sm text-muted-foreground">{label}</span>
          {icon && <span className="text-muted-foreground">{icon}</span>}
        </div>
        <div className="text-2xl font-semibold tabular-nums">{value}</div>
        {hint && <p className="mt-1 text-xs text-muted-foreground">{hint}</p>}
        {trend && <Trend {...trend} />}
      </CardContent>
    </Card>
  );
  if (!href) return card;
  return (
    <Link
      to={href}
      className="group/stat block rounded-(--radius-card) outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring focus-visible:outline-solid"
    >
      {card}
    </Link>
  );
}
