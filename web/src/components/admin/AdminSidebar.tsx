import { useCallback, useEffect, useState } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router';
import { Check, ChevronsUpDown, Laptop, LogOut, Moon, Sun, LayoutDashboard, Building2, Users, MessageSquare, CalendarDays, Clock, Activity, Key, BarChart3, ClipboardCheck, UserRound } from 'lucide-react';
import { useAdminAuth, adminLogout } from '../../hooks/useAdminAuth';
import { useTheme } from '../../context/ThemeContext';
import { PENDING_TEAMS_CHANGED_EVENT } from '../../utils/adminEvents';
import { Avatar, AvatarFallback, AvatarImage, avatarTone } from '@/components/ui/avatar';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
  SidebarTrigger,
} from '@/components/ui/sidebar';

const navItems = [
  { to: '/admin/dashboard', icon: LayoutDashboard, label: 'Dashboard' },
  { to: '/admin/organizations', icon: Building2, label: 'Organizations', superAdminOnly: true },
  { to: '/admin/teams', icon: Users, label: 'Teams' },
  { to: '/admin/approvals', icon: ClipboardCheck, label: 'Approvals', badge: 'pendingTeams' },
  { to: '/admin/members', icon: Users, label: 'Members' },
  { to: '/admin/standups', icon: MessageSquare, label: 'Standups' },
  { to: '/admin/holidays', icon: CalendarDays, label: 'Holidays' },
  { to: '/admin/scheduler', icon: Clock, label: 'Scheduler' },
  { to: '/admin/activity', icon: Activity, label: 'Activity' },
  { to: '/admin/mcp-usage', icon: BarChart3, label: 'MCP Usage' },
  // `self`: the signed-in user's own data, shown to every member. The rest need an admin role.
  { to: '/admin/my', icon: UserRound, label: 'My Overview', self: true },
  { to: '/admin/tokens', icon: Key, label: 'My Tokens', self: true },
];

const themes = [
  { value: 'light', label: 'Light', icon: Sun },
  { value: 'system', label: 'System', icon: Laptop },
  { value: 'dark', label: 'Dark', icon: Moon },
] as const;

/** "Demo Platform" -> "DP", "Startise" -> "ST". */
function initials(name: string) {
  const words = name.trim().split(/\s+/);
  return (words.length > 1 ? words[0][0] + words[1][0] : name.trim().slice(0, 2)).toUpperCase();
}

function OrgAvatar({ name }: { name: string }) {
  return (
    <Avatar size="sm">
      <AvatarFallback tone={avatarTone(name)}>{initials(name)}</AvatarFallback>
    </Avatar>
  );
}

export function AdminSidebar() {
  const { user, organizations, isSuperAdmin, isAdmin, activeOrgId, setActiveOrgId } = useAdminAuth();
  const navigate = useNavigate();
  const { theme, setTheme } = useTheme();
  const { pathname } = useLocation();
  const activeOrg = organizations.find(o => o.id === activeOrgId);
  const activeOrgLabel = activeOrg?.name || (isSuperAdmin ? 'All Organizations' : isAdmin ? 'Select org' : user?.name || 'Account');

  // Table search, filters and sort live in the query string and describe one
  // org's data (a team or timezone filter means nothing in the next org), so
  // switching org drops them.
  const switchOrg = (id: string | null) => {
    setActiveOrgId(id);
    navigate(pathname, { replace: true });
  };
  const [pendingCount, setPendingCount] = useState(0);

  const loadPendingCount = useCallback(async () => {
    if (!activeOrgId) { setPendingCount(0); return; }
    try {
      const res = await fetch(`/api/admin/teams/pending?orgId=${activeOrgId}`, { credentials: 'include' });
      setPendingCount(res.ok ? (await res.json()).length : 0);
    } catch {
      setPendingCount(0);
    }
  }, [activeOrgId]);

  useEffect(() => {
    loadPendingCount();
    // The Approvals page fires this after a decision so the badge stays honest.
    window.addEventListener(PENDING_TEAMS_CHANGED_EVENT, loadPendingCount);
    return () => window.removeEventListener(PENDING_TEAMS_CHANGED_EVENT, loadPendingCount);
  }, [loadPendingCount]);

  return (
    <Sidebar variant="inset" collapsible="icon">
      <SidebarHeader>
        <div className="flex items-center gap-2.5 px-1 py-1 group-data-[collapsible=icon]:flex-col group-data-[collapsible=icon]:px-0">
          <img src="/logo.png" alt="Daily Dose" className="size-7 rounded-lg shrink-0" />
          <div className="flex-1 truncate group-data-[collapsible=icon]:hidden">
            <span className="text-sidebar-primary font-semibold text-sm">Daily Dose</span>
            {isAdmin && <span className="text-sidebar-muted text-xs ml-1.5">Admin</span>}
          </div>
          <SidebarTrigger className="text-sidebar-muted hover:bg-sidebar-hover hover:text-sidebar-accent-foreground" />
        </div>
      </SidebarHeader>
      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupContent>
            <SidebarMenu>
              {navItems
                .filter(item => (item.self || isAdmin) && (!item.superAdminOnly || isSuperAdmin))
                .map(({ to, icon: Icon, label, badge }) => (
                  <SidebarMenuItem key={to}>
                    <SidebarMenuButton asChild isActive={pathname === to || pathname.startsWith(`${to}/`)} tooltip={label}>
                      <NavLink to={to}>
                        <Icon />
                        <span>{label}</span>
                      </NavLink>
                    </SidebarMenuButton>
                    {badge === 'pendingTeams' && pendingCount > 0 && (
                      <SidebarMenuBadge
                        className="bg-warning text-warning-foreground peer-hover/menu-button:text-warning-foreground peer-data-active/menu-button:text-warning-foreground"
                        aria-label={`${pendingCount} pending team approval${pendingCount === 1 ? '' : 's'}`}
                      >
                        {pendingCount}
                      </SidebarMenuBadge>
                    )}
                  </SidebarMenuItem>
                ))}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>
      <SidebarFooter>
        <SidebarMenu>
          <SidebarMenuItem>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <SidebarMenuButton variant="outline" tooltip={activeOrgLabel} aria-label={`Organization and account: ${activeOrgLabel}`}>
                  {/* In a div: the collapsed rail hides the button's direct span children. */}
                  <div className="shrink-0"><OrgAvatar name={activeOrgLabel} /></div>
                  <span className="flex-1 text-sidebar-accent-foreground">{activeOrgLabel}</span>
                  <ChevronsUpDown className="group-data-[collapsible=icon]:hidden" />
                </SidebarMenuButton>
              </DropdownMenuTrigger>
              <DropdownMenuContent side="top" align="start" className="w-64">
                {organizations.length > 0 && (
                  <>
                    <DropdownMenuLabel>{isSuperAdmin ? 'Organizations (super admin)' : 'Organizations'}</DropdownMenuLabel>
                    {isSuperAdmin && (
                      <DropdownMenuItem onSelect={() => switchOrg(null)}>
                        <OrgAvatar name="All Organizations" />
                        All Organizations
                        {activeOrgId === null && <Check className="ml-auto" />}
                      </DropdownMenuItem>
                    )}
                    {organizations.map(org => (
                      <DropdownMenuItem key={org.id} onSelect={() => switchOrg(org.id)}>
                        <OrgAvatar name={org.name} />
                        <span className="truncate">{org.name}</span>
                        {org.role && <span className="text-muted-foreground text-xs">{org.role}</span>}
                        {org.id === activeOrgId && <Check className="ml-auto" />}
                      </DropdownMenuItem>
                    ))}
                    <DropdownMenuSeparator />
                  </>
                )}
                <div className="flex items-center gap-2.5 px-2 py-1.5">
                  <Avatar>
                    {user?.avatar && <AvatarImage src={user.avatar} alt="" />}
                    <AvatarFallback tone={avatarTone(user?.name ?? '')}>{initials(user?.name ?? '?')}</AvatarFallback>
                  </Avatar>
                  <div className="min-w-0">
                    <div className="truncate text-sm font-medium">{user?.name}</div>
                    <div className="truncate text-xs text-muted-foreground">{user?.email || user?.slackUserId}</div>
                  </div>
                </div>
                <DropdownMenuSeparator />
                <DropdownMenuLabel>Theme</DropdownMenuLabel>
                <DropdownMenuRadioGroup value={theme} onValueChange={value => setTheme(value as typeof theme)}>
                  {themes.map(({ value, label, icon: Icon }) => (
                    // Stay open: the change is visible behind the menu, and
                    // people often try more than one.
                    <DropdownMenuRadioItem key={value} value={value} onSelect={e => e.preventDefault()}>
                      <Icon />
                      {label}
                    </DropdownMenuRadioItem>
                  ))}
                </DropdownMenuRadioGroup>
                <DropdownMenuSeparator />
                <DropdownMenuItem onSelect={() => adminLogout()}>
                  <LogOut />
                  Log out
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  );
}
