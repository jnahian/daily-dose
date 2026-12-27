import { Check, ChevronDown, Laptop, LogOut, Moon, Sun } from 'lucide-react';
import { useAdminAuth, adminLogout } from '../../hooks/useAdminAuth';
import { useTheme } from '../../context/ThemeContext';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Separator } from '@/components/ui/separator';
import { SidebarTrigger } from '@/components/ui/sidebar';

const themes = [
  { value: 'light', label: 'Light mode', icon: Sun },
  { value: 'system', label: 'System theme', icon: Laptop },
  { value: 'dark', label: 'Dark mode', icon: Moon },
] as const;

export function AdminTopBar() {
  const { theme, setTheme } = useTheme();
  const { user, organizations, activeOrgId, setActiveOrgId, isSuperAdmin } = useAdminAuth();
  const activeOrg = organizations.find(o => o.id === activeOrgId);

  return (
    <header className="h-12 shrink-0 border-b border-divider px-3 flex items-center justify-between gap-2">
      <div className="flex items-center gap-2 min-w-0">
        <SidebarTrigger />
        {organizations.length > 0 && (
          <>
            <Separator orientation="vertical" className="h-4!" />
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="sm">
                  {activeOrg?.name || (isSuperAdmin ? 'All Organizations' : 'Select org')}
                  <ChevronDown />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent className="min-w-48">
                {isSuperAdmin && (
                  <>
                    <DropdownMenuItem onSelect={() => setActiveOrgId(null)}>
                      All Organizations
                      {activeOrgId === null && <Check className="ml-auto" />}
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                  </>
                )}
                {organizations.map(org => (
                  <DropdownMenuItem key={org.id} onSelect={() => setActiveOrgId(org.id)}>
                    {org.name}
                    <span className="text-muted-foreground text-xs">{org.role}</span>
                    {org.id === activeOrgId && <Check className="ml-auto" />}
                  </DropdownMenuItem>
                ))}
                {isSuperAdmin && (
                  <>
                    <DropdownMenuSeparator />
                    <DropdownMenuLabel>Super Admin</DropdownMenuLabel>
                  </>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          </>
        )}
      </div>

      <div className="flex items-center gap-2">
        <div className="flex items-center gap-0.5" role="group" aria-label="Theme">
          {themes.map(({ value, label, icon: Icon }) => (
            <Button
              key={value}
              variant={theme === value ? 'secondary' : 'ghost'}
              size="icon-sm"
              aria-label={label}
              aria-pressed={theme === value}
              title={label}
              onClick={() => setTheme(value)}
            >
              <Icon />
            </Button>
          ))}
        </div>
        <Separator orientation="vertical" className="h-4!" />
        <span className="text-sm text-muted-foreground">{user?.name}</span>
        <Button variant="ghost" size="sm" onClick={() => adminLogout()}>
          <LogOut />
          Logout
        </Button>
      </div>
    </header>
  );
}
