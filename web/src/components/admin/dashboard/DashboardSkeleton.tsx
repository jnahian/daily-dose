import { Card, CardContent } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';

const TILE_GRID = 'grid grid-cols-2 gap-4 @2xl/page:grid-cols-3 @5xl/page:grid-cols-5';

/** First-load placeholder shaped like the tiles and cards it stands in for. */
export function DashboardSkeleton({ tiles }: { tiles: number }) {
  return (
    <div className="flex flex-col gap-4" aria-busy="true" aria-label="Loading dashboard">
      <div className={tiles === 4 ? 'grid grid-cols-2 gap-4 lg:grid-cols-4' : TILE_GRID}>
        {Array.from({ length: tiles }, (_, i) => (
          <Card key={i}>
            <CardContent className="space-y-3">
              <Skeleton className="h-4 w-24" />
              <Skeleton className="h-7 w-16" />
            </CardContent>
          </Card>
        ))}
      </div>
      <Card>
        <CardContent className="space-y-3">
          <Skeleton className="h-4 w-32" />
          {Array.from({ length: 4 }, (_, i) => <Skeleton key={i} className="h-8 w-full" />)}
        </CardContent>
      </Card>
    </div>
  );
}
