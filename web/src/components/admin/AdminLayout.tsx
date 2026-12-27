import { useEffect } from 'react';
import { useNavigate, Outlet } from 'react-router';
import { AdminAuthProvider, useAdminAuthContext } from '../../context/AdminAuthContext';
import { AdminSidebar } from './AdminSidebar';
import { AdminTopBar } from './AdminTopBar';
import { SidebarInset, SidebarProvider } from '@/components/ui/sidebar';
import { TooltipProvider } from '@/components/ui/tooltip';
import { Spinner } from '@/components/ui/spinner';

function AdminLayoutInner() {
  const { user, isLoading } = useAdminAuthContext();
  const navigate = useNavigate();

  useEffect(() => {
    if (!isLoading && !user) {
      navigate('/admin/login');
    }
  }, [user, isLoading, navigate]);

  if (isLoading) {
    return (
      <div className="min-h-svh bg-background flex items-center justify-center gap-2 text-sm text-muted-foreground">
        <Spinner /> Loading...
      </div>
    );
  }

  if (!user) return null;

  return (
    <TooltipProvider>
      <SidebarProvider>
        <AdminSidebar />
        <SidebarInset>
          <AdminTopBar />
          <div className="flex-1 pt-2">
            <Outlet />
          </div>
        </SidebarInset>
      </SidebarProvider>
    </TooltipProvider>
  );
}

export function AdminLayout() {
  return (
    <AdminAuthProvider>
      <AdminLayoutInner />
    </AdminAuthProvider>
  );
}
