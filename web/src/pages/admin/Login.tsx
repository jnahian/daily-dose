import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';

export default function AdminLogin() {
  const params = new URLSearchParams(window.location.search);
  const error = params.get('error');

  const errorMessages: Record<string, string> = {
    not_authorized: 'Your Slack account does not have admin access.',
    not_registered: 'Your Slack account is not registered in this workspace.',
    oauth_failed: 'Slack authentication failed. Please try again.',
    invalid_state: 'Invalid OAuth state. Please try again.',
    oauth_denied: 'Slack OAuth was denied. Please try again.',
  };

  return (
    <div className="min-h-svh bg-background text-foreground flex items-center justify-center p-4">
      <Card className="w-full max-w-sm text-center [--card-spacing:--spacing(8)]">
        <CardContent>
          <div className="mb-6">
            <img src="/logo.png" alt="Daily Dose" className="w-16 h-16 mx-auto mb-3 rounded-2xl" />
            <span className="text-foreground font-bold text-2xl">Daily Dose</span>
            <p className="text-muted-foreground text-sm mt-1">Admin Dashboard</p>
          </div>

          {error && (
            <Alert variant="destructive" className="mb-4">
              <AlertDescription>
                {errorMessages[error] || 'An error occurred. Please try again.'}
              </AlertDescription>
            </Alert>
          )}

          <Button asChild size="lg" className="w-full">
            <a href="/api/admin/auth/slack">
              Sign in with Slack
            </a>
          </Button>

          <p className="mt-4 text-xs text-subtle">
            Only organization admins and super admins can access this dashboard.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
