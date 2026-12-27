import { useEffect } from 'react';
import { Navigate, useNavigate, Outlet } from 'react-router';
import { AdminAuthProvider, useAdminAuthContext } from '../../context/AdminAuthContext';
import { AdminSidebar } from './AdminSidebar';
import { SidebarInset, SidebarProvider, SidebarTrigger } from '@/components/ui/sidebar';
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
          {/* The sidebar is a sheet on small screens, and its own toggle is inside it. */}
          <div className="px-3 pt-2 md:hidden">
            <SidebarTrigger />
          </div>
          <div className="flex-1">
            <Outlet />
          </div>
        </SidebarInset>
      </SidebarProvider>
    </TooltipProvider>
  );
}

/** Wraps the pages only an org admin or super admin can use: a plain member lands on their own overview. */
export function AdminOnly() {
  const { isAdmin } = useAdminAuthContext();
  return isAdmin ? <Outlet /> : <Navigate to="/admin/my" replace />;
}

export function AdminLayout() {
  return (
    <AdminAuthProvider>
      <AdminLayoutInner />
    </AdminAuthProvider>
  );
}
