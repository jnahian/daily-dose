import { useCallback, useEffect, useState } from 'react';
import { Check, X, RefreshCw, ClipboardCheck } from 'lucide-react';
import { DataTable } from '../../components/admin/DataTable';
import { AdminModal } from '../../components/admin/AdminModal';
import { useAdminAuth } from '../../hooks/useAdminAuth';
import { PENDING_TEAMS_CHANGED_EVENT } from '../../utils/adminEvents';
import { formatDateTime } from '../../utils/adminFormat';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { FieldError } from '@/components/ui/field';
import { Page, PageActions, PageHeader, PageTitle } from '@/components/ui/page';

interface PendingTeam {
  id: string;
  name: string;
  slackChannelId: string;
  standupTime: string;
  postingTime: string;
  timezone: string;
  createdAt: string;
  proposedBy: {
    name: string | null;
    username: string | null;
    slackUserId: string;
  } | null;
}

type ModalState =
  | { type: 'approve'; team: PendingTeam }
  | { type: 'reject'; team: PendingTeam }
  | null;

function proposerLabel(team: PendingTeam) {
  if (!team.proposedBy) return 'Unknown';
  return (
    team.proposedBy.name ||
    team.proposedBy.username ||
    team.proposedBy.slackUserId
  );
}

export default function AdminApprovals() {
  const { activeOrgId } = useAdminAuth();
  const [teams, setTeams] = useState<PendingTeam[]>([]);
  const [modal, setModal] = useState<ModalState>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [modalError, setModalError] = useState('');
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    // Super admins land here with no org selected; don't leave the table
    // stuck on "Loading…" with the Refresh button disabled.
    if (!activeOrgId) {
      setTeams([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError('');
    try {
      const res = await fetch(`/api/admin/teams/pending?orgId=${activeOrgId}`, {
        credentials: 'include',
      });
      if (!res.ok) throw new Error(`Request failed (${res.status})`);
      setTeams(await res.json());
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Failed to load pending teams.'
      );
      setTeams([]);
    } finally {
      setLoading(false);
    }
  }, [activeOrgId]);

  useEffect(() => {
    load();
  }, [load]);

  const decide = async (action: 'approve' | 'reject') => {
    if (!modal) return;
    setSaving(true);
    setModalError('');

    try {
      const res = await fetch(`/api/admin/teams/${modal.team.id}/${action}`, {
        method: 'POST',
        credentials: 'include',
      });

      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setModalError(data.error || `Failed to ${action} the team.`);
        // A 409 means someone else already decided — refresh so the stale row goes away.
        if (res.status === 409) load();
        return;
      }

      setTeams((prev) => prev.filter((t) => t.id !== modal.team.id));
      setModal(null);
      // Let the sidebar badge drop without a full reload.
      window.dispatchEvent(new Event(PENDING_TEAMS_CHANGED_EVENT));
    } catch {
      setModalError(`Failed to ${action} the team.`);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Page>
      <PageHeader>
        <PageTitle><ClipboardCheck />Pending Approvals</PageTitle>
        <PageActions>
          <Button
            variant="outline"
            onClick={load}
            disabled={loading}
            title="Refresh"
          >
            <RefreshCw className={loading ? 'animate-spin' : ''} />
            Refresh
          </Button>
        </PageActions>
      </PageHeader>

      <p className="text-sm text-muted-foreground">
        Teams proposed with{' '}
        <code className="font-mono text-foreground">/dd-team-create</code> by
        members who aren&apos;t org admins. They stay unscheduled until
        approved.
      </p>

      {error && (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      {/* Keyed on the org so switching orgs clears the search box and page. */}
      <DataTable
        key={activeOrgId}
        columns={[
          { key: 'name', label: 'Team', sort: 'text' },
          {
            key: 'proposedBy',
            label: 'Proposed By',
            sort: 'text',
            // `proposedBy` is an object — searching the raw key would stringify
            // it to "[object Object]".
            value: (t) => proposerLabel(t),
            render: (t) => proposerLabel(t),
          },
          { key: 'slackChannelId', label: 'Channel ID', sort: 'text' },
          { key: 'standupTime', label: 'Standup', sort: 'text' },
          { key: 'postingTime', label: 'Posting', sort: 'text' },
          { key: 'timezone', label: 'Timezone', sort: 'text' },
          {
            key: 'createdAt',
            label: 'Requested',
            sort: 'date',
            sortValue: (t) => t.createdAt,
            value: (t) => formatDateTime(t.createdAt),
            render: (t) => formatDateTime(t.createdAt),
          },
          {
            key: 'actions',
            label: '',
            searchable: false,
            render: (t) => (
              <div className="flex items-center gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={(e) => {
                    e.stopPropagation();
                    setModalError('');
                    setModal({ type: 'approve', team: t });
                  }}
                  className="bg-success-surface text-success-foreground hover:bg-success active:bg-success-border"
                >
                  <Check />
                  Approve
                </Button>
                <Button
                  variant="destructive-subtle"
                  size="sm"
                  onClick={(e) => {
                    e.stopPropagation();
                    setModalError('');
                    setModal({ type: 'reject', team: t });
                  }}
                >
                  <X />
                  Reject
                </Button>
              </div>
            ),
          },
        ]}
        rows={teams}
        defaultSort={{ key: 'createdAt', direction: 'asc' }}
        emptyMessage={
          loading ? 'Loading…' : 'No teams are waiting for approval.'
        }
      />

      {/* Approve Confirmation */}
      <AdminModal
        isOpen={modal?.type === 'approve'}
        onClose={() => setModal(null)}
        title="Approve Team"
      >
        <div className="space-y-4">
          <p className="text-sm text-muted-foreground">
            Approve{' '}
            <span className="text-foreground font-medium">
              {modal?.type === 'approve' ? modal.team.name : ''}
            </span>
            ? Standup reminders and posting will be scheduled immediately, and
            the member who proposed it will be notified in Slack.
          </p>
          {modalError && <FieldError>{modalError}</FieldError>}
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setModal(null)}>
              Cancel
            </Button>
            <Button
              onClick={() => decide('approve')}
              disabled={saving}
            >
              {saving ? 'Approving…' : 'Approve'}
            </Button>
          </div>
        </div>
      </AdminModal>

      {/* Reject Confirmation */}
      <AdminModal
        isOpen={modal?.type === 'reject'}
        onClose={() => setModal(null)}
        title="Reject Team"
      >
        <div className="space-y-4">
          <p className="text-sm text-muted-foreground">
            Reject{' '}
            <span className="text-foreground font-medium">
              {modal?.type === 'reject' ? modal.team.name : ''}
            </span>
            ? The proposed team is deleted so the channel is free for a new
            request, and the member who proposed it will be notified in Slack.
          </p>
          {modalError && <FieldError>{modalError}</FieldError>}
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setModal(null)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={() => decide('reject')}
              disabled={saving}
            >
              {saving ? 'Rejecting…' : 'Reject'}
            </Button>
          </div>
        </div>
      </AdminModal>
    </Page>
  );
}
