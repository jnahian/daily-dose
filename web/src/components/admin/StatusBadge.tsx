import { Badge } from '@/components/ui/badge';

const variants = {
  active: 'success',
  inactive: 'secondary',
  admin: 'info',
  owner: 'magic',
  member: 'outline',
  late: 'warning',
} as const;

type Variant = keyof typeof variants;

export function StatusBadge({ variant, label }: { variant: Variant; label: string }) {
  return <Badge variant={variants[variant]}>{label}</Badge>;
}
