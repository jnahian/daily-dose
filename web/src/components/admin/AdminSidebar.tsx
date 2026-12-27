import { useCallback, useEffect, useState } from 'react';
import { NavLink, useLocation } from 'react-router';
import { LayoutDashboard, Building2, Users, MessageSquare, CalendarDays, Clock, Activity, Key, BarChart3, ClipboardCheck, RefreshCw } from 'lucide-react';
import { useAdminAuth } from '../../hooks/useAdminAuth';
import { PENDING_TEAMS_CHANGED_EVENT } from '../../utils/adminEvents';
import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupContent,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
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
  { to: '/admin/zoho', icon: RefreshCw, label: 'Zoho Sync' },
  { to: '/admin/activity', icon: Activity, label: 'Activity' },
  { to: '/admin/mcp-usage', icon: BarChart3, label: 'MCP Usage' },
  { to: '/admin/tokens', icon: Key, label: 'My Tokens' },
];

export function AdminSidebar() {
  const { isSuperAdmin, activeOrgId } = useAdminAuth();
  const { pathname } = useLocation();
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
        <div className="flex items-center gap-2.5 px-1 py-1 group-data-[collapsible=icon]:justify-center group-data-[collapsible=icon]:px-0">
          <img src="/logo.png" alt="Daily Dose" className="size-7 rounded-lg shrink-0" />
          <div className="truncate group-data-[collapsible=icon]:hidden">
            <span className="text-sidebar-primary font-semibold text-sm">Daily Dose</span>
            <span className="text-sidebar-muted text-xs ml-1.5">Admin</span>
          </div>
        </div>
      </SidebarHeader>
      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupContent>
            <SidebarMenu>
              {navItems
                .filter(item => !item.superAdminOnly || isSuperAdmin)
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
      <SidebarRail />
    </Sidebar>
  );
}
