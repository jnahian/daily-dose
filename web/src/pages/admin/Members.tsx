import { useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { History, Plus, Pencil, Trash2, Users } from 'lucide-react';
import { DataTable } from '../../components/admin/DataTable';
import { StatusBadge } from '../../components/admin/StatusBadge';
import { AdminModal } from '../../components/admin/AdminModal';
import { StandupHistory } from '../../components/admin/StandupHistory';
import { useAdminAuth } from '../../hooks/useAdminAuth';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Field, FieldDescription, FieldGroup, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { Page, PageActions, PageHeader, PageTitle } from '@/components/ui/page';
import { formatDate, isWithinLastDays } from '../../utils/adminFormat';

interface Team {
  id: string;
  name: string;
}

interface Member {
  id: string;
  userId: string;
  slackUserId: string;
  name: string;
  role: string;
  teams: { teamMemberId: string; id: string; name: string }[];
  receiveNotifications: boolean;
  lastStandupDate: string | null;
  joinedAt: string;
}

type ModalState =
  | { type: 'add'; orgId: string }
  | { type: 'role'; member: Member }
  | { type: 'delete'; member: Member }
  | { type: 'manageTeams'; member: Member }
  | { type: 'history'; member: Member }
  | null;

const ROLES = ['MEMBER', 'ADMIN', 'OWNER'] as const;

export default function AdminMembers() {
  const { activeOrgId, setActiveOrgId } = useAdminAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [members, setMembers] = useState<Member[]>([]);
  const [modal, setModal] = useState<ModalState>(null);
  const [slackUserId, setSlackUserId] = useState('');
  const [selectedRole, setSelectedRole] = useState<string>('MEMBER');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [teams, setTeams] = useState<Team[]>([]);
  const [addTeamId, setAddTeamId] = useState('');
  const [addTeamRole, setAddTeamRole] = useState<'MEMBER' | 'ADMIN'>('MEMBER');
  const [managingMember, setManagingMember] = useState<Member | null>(null);

  const teamOptions = useMemo(
    () => [...new Map(members.flatMap(m => m.teams).map(t => [t.id, t.name])).entries()]
      .map(([id, name]) => ({ value: id, label: name }))
      .sort((a, b) => a.label.localeCompare(b.label)),
    [members]
  );

  useEffect(() => {
    if (!activeOrgId) return;
    fetch(`/api/admin/members?orgId=${activeOrgId}`, { credentials: 'include' })
      .then(r => r.ok ? r.json() : [])
      .then(setMembers);
  }, [activeOrgId]);

  // Consume route state once: navigations from other pages can carry an org to
  // switch to and/or an intent to open the add modal. After applying it, clear
  // the state so the screen follows the topbar's active org thereafter.
  useEffect(() => {
    const state = location.state as { addMember?: boolean; orgId?: string } | null;
    if (!state?.orgId && !state?.addMember) return;
    if (state.orgId) setActiveOrgId(state.orgId);
    if (state.addMember && state.orgId) openAdd(state.orgId);
    navigate('.', { replace: true, state: null });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.key]);

  const openAdd = (orgId: string) => {
    setSlackUserId('');
    setSelectedRole('MEMBER');
    setError('');
    setModal({ type: 'add', orgId });
  };

  const openRoleEdit = (member: Member) => {
    setSelectedRole(member.role);
    setError('');
    setModal({ type: 'role', member });
  };

  const openManageTeams = async (member: Member) => {
    setError('');
    setAddTeamId('');
    setAddTeamRole('MEMBER');
    setManagingMember(member);
    setModal({ type: 'manageTeams', member });
    if (!activeOrgId) return;
    const res = await fetch(`/api/admin/teams?orgId=${activeOrgId}`, { credentials: 'include' });
    if (res.ok) setTeams(await res.json());
  };

  const handleAdd = async () => {
    if (!slackUserId.trim()) { setError('Slack User ID is required.'); return; }
    if (modal?.type !== 'add') return;
    setSaving(true);
    setError('');
    const res = await fetch('/api/admin/members', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ slackUserId: slackUserId.trim(), orgId: modal.orgId, role: selectedRole }),
    });
    setSaving(false);
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      setError(data.error || 'Failed to add member.');
      return;
    }
    const added: Member = await res.json();
    setMembers(prev => {
      const exists = prev.find(m => m.id === added.id);
      return exists ? prev.map(m => m.id === added.id ? added : m) : [added, ...prev];
    });
    setModal(null);
  };

  const handleRoleChange = async () => {
    if (modal?.type !== 'role') return;
    setSaving(true);
    setError('');
    const res = await fetch(`/api/admin/members/${modal.member.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ role: selectedRole }),
    });
    setSaving(false);
    if (!res.ok) { setError('Failed to update role.'); return; }
    setMembers(prev => prev.map(m => m.id === modal.member.id ? { ...m, role: selectedRole } : m));
    setModal(null);
  };

  const handleDelete = async () => {
    if (modal?.type !== 'delete') return;
    setSaving(true);
    const res = await fetch(`/api/admin/members/${modal.member.id}`, { method: 'DELETE', credentials: 'include' });
    setSaving(false);
    if (!res.ok) { setError('Failed to remove member.'); return; }
    setMembers(prev => prev.filter(m => m.id !== modal.member.id));
    setModal(null);
  };

  const handleAddToTeam = async () => {
    if (!addTeamId) { setError('Please select a team.'); return; }
    if (!managingMember) return;
    setSaving(true);
    setError('');
    const res = await fetch('/api/admin/team-members', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ userId: managingMember.userId, teamId: addTeamId, role: addTeamRole }),
    });
    setSaving(false);
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      setError(data.error || 'Failed to add to team.');
      return;
    }
    const added = await res.json();
    const updatedMember = { ...managingMember, teams: [...managingMember.teams, added] };
    setManagingMember(updatedMember);
    setMembers(prev => prev.map(m => m.id === managingMember.id ? updatedMember : m));
    setAddTeamId('');
    setAddTeamRole('MEMBER');
  };

  const handleRemoveFromTeam = async (teamMemberId: string) => {
    if (!managingMember) return;
    setSaving(true);
    setError('');
    const res = await fetch(`/api/admin/team-members/${teamMemberId}`, { method: 'DELETE', credentials: 'include' });
    setSaving(false);
    if (!res.ok) { setError('Failed to remove from team.'); return; }
    const updatedMember = { ...managingMember, teams: managingMember.teams.filter(t => t.teamMemberId !== teamMemberId) };
    setManagingMember(updatedMember);
    setMembers(prev => prev.map(m => m.id === managingMember.id ? updatedMember : m));
  };

  const roleVariant = (role: string) =>
    role === 'OWNER' ? 'owner' : role === 'ADMIN' ? 'admin' : 'member';

  return (
    <Page>
      <PageHeader>
        <PageTitle><Users />Members</PageTitle>
        {activeOrgId && (
          <PageActions>
            <Button onClick={() => openAdd(activeOrgId)}>
              <Plus />
              Add Member
            </Button>
          </PageActions>
        )}
      </PageHeader>

      {/* Keyed on the org so switching orgs clears the search box and page. */}
      <DataTable
        key={activeOrgId}
        columns={[
          { key: 'name', label: 'Name', sort: 'text' },
          { key: 'slackUserId', label: 'Slack ID', sort: 'text' },
          {
            key: 'role', label: 'Role', sort: 'text',
            render: (m) => <StatusBadge variant={roleVariant(m.role) as 'owner' | 'admin' | 'member'} label={m.role} />
          },
          {
            key: 'teams', label: 'Teams', sort: 'number',
            sortValue: (m) => m.teams.length,
            // Without this the search would stringify the array to
            // "[object Object]": no team name would match, and "object" would
            // match every row that has one.
            value: (m) => m.teams.map(t => t.name).join(', '),
            render: (m) => <span className="text-muted-foreground">{m.teams.map(t => t.name).join(', ') || '—'}</span>
          },
          {
            key: 'lastStandupDate', label: 'Last Standup', sort: 'date',
            sortValue: (m) => m.lastStandupDate,
            // Search the rendered text, not the raw ISO string.
            value: (m) => formatDate(m.lastStandupDate),
            render: (m) => <span className="text-muted-foreground tabular-nums">{formatDate(m.lastStandupDate)}</span>
          },
          {
            key: 'actions', label: '', searchable: false,
            render: (m) => (
              <div className="flex items-center gap-1">
                <Button
                  variant="ghost"
                  size="icon-sm"
                  onClick={(e) => { e.stopPropagation(); setModal({ type: 'history', member: m }); }}
                  title="Standup history"
                >
                  <History />
                </Button>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  onClick={(e) => { e.stopPropagation(); openManageTeams(m); }}
                  title="Manage teams"
                >
                  <Users />
                </Button>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  onClick={(e) => { e.stopPropagation(); openRoleEdit(m); }}
                  title="Change role"
                >
                  <Pencil />
                </Button>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  onClick={(e) => { e.stopPropagation(); setError(''); setModal({ type: 'delete', member: m }); }}
                  title="Remove"
                >
                  <Trash2 />
                </Button>
              </div>
            )
          }
        ]}
        rows={members}
        filters={[
          {
            key: 'role', label: 'Role',
            options: ROLES.map(r => ({ value: r, label: r })),
            matches: (m, v) => m.role === v,
          },
          {
            key: 'team', label: 'Team',
            options: teamOptions,
            matches: (m, v) => m.teams.some(t => t.id === v),
          },
          {
            key: 'lastStandup', label: 'Last standup',
            options: [
              { value: 'recent', label: 'In the last 7 days' },
              { value: 'stale', label: 'Not in the last 7 days' },
            ],
            matches: (m, v) => isWithinLastDays(m.lastStandupDate, 7) === (v === 'recent'),
          },
        ]}
        defaultSort={{ key: 'name', direction: 'asc' }}
        emptyMessage="No members found."
      />

      {/* Add Member Modal */}
      <AdminModal isOpen={modal?.type === 'add'} onClose={() => setModal(null)} title="Add Member">
        <FieldGroup>
          <Field>
            <FieldLabel className="gap-1">Slack User ID <span className="text-critical-icon">*</span></FieldLabel>
            <Input
              value={slackUserId}
              onChange={e => setSlackUserId(e.target.value)}
              placeholder="U0123456789"
            />
            <FieldDescription>The user must have signed in to the bot at least once.</FieldDescription>
          </Field>
          <Field>
            <FieldLabel>Role</FieldLabel>
            <NativeSelect
              className="w-full"
              value={selectedRole}
              onChange={e => setSelectedRole(e.target.value)}
            >
              {ROLES.map(r => <NativeSelectOption key={r} value={r}>{r}</NativeSelectOption>)}
            </NativeSelect>
          </Field>
          {error && <Alert variant="destructive">{error}</Alert>}
          <div className="flex justify-end gap-2 pt-1">
            <Button variant="ghost" onClick={() => setModal(null)}>Cancel</Button>
            <Button onClick={handleAdd} disabled={saving}>
              {saving ? 'Adding…' : 'Add Member'}
            </Button>
          </div>
        </FieldGroup>
      </AdminModal>

      {/* Change Role Modal */}
      <AdminModal isOpen={modal?.type === 'role'} onClose={() => setModal(null)} title="Change Role">
        <div className="space-y-4">
          <p className="text-sm text-muted-foreground">
            Change role for <span className="text-foreground font-medium">{modal?.type === 'role' ? modal.member.name : ''}</span>
          </p>
          <NativeSelect
            className="w-full"
            value={selectedRole}
            onChange={e => setSelectedRole(e.target.value)}
          >
            {ROLES.map(r => <NativeSelectOption key={r} value={r}>{r}</NativeSelectOption>)}
          </NativeSelect>
          {error && <Alert variant="destructive">{error}</Alert>}
          <div className="flex justify-end gap-2 pt-1">
            <Button variant="ghost" onClick={() => setModal(null)}>Cancel</Button>
            <Button onClick={handleRoleChange} disabled={saving}>
              {saving ? 'Saving…' : 'Save'}
            </Button>
          </div>
        </div>
      </AdminModal>

      {/* Remove Confirmation Modal */}
      <AdminModal isOpen={modal?.type === 'delete'} onClose={() => setModal(null)} title="Remove Member">
        <div className="space-y-4">
          <p className="text-sm text-muted-foreground">
            Remove <span className="text-foreground font-medium">{modal?.type === 'delete' ? modal.member.name : ''}</span> from this organization?
          </p>
          {error && <Alert variant="destructive">{error}</Alert>}
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setModal(null)}>Cancel</Button>
            <Button variant="destructive" onClick={handleDelete} disabled={saving}>
              {saving ? 'Removing…' : 'Remove'}
            </Button>
          </div>
        </div>
      </AdminModal>

      {/* Standup History Modal */}
      <AdminModal
        isOpen={modal?.type === 'history'}
        onClose={() => setModal(null)}
        title={`Standup history: ${modal?.type === 'history' ? modal.member.name : ''}`}
      >
        {modal?.type === 'history' && (
          <StandupHistory url={`/api/admin/members/${modal.member.id}/standups`} listClassName="max-h-96 overflow-y-auto pr-1" />
        )}
      </AdminModal>

      {/* Manage Teams Modal */}
      <AdminModal
        isOpen={modal?.type === 'manageTeams'}
        onClose={() => { setModal(null); setManagingMember(null); }}
        title={`Manage Teams — ${managingMember?.name ?? ''}`}
      >
        <div className="space-y-4">
          <div>
            <p className="text-xs text-muted-foreground mb-2">Current Teams</p>
            {managingMember?.teams.length === 0 ? (
              <p className="text-sm text-muted-foreground">Not in any teams.</p>
            ) : (
              <div className="space-y-2">
                {managingMember?.teams.map(t => (
                  <div key={t.teamMemberId} className="flex items-center justify-between bg-muted rounded-lg px-3 py-2">
                    <span className="text-sm text-foreground">{t.name}</span>
                    <Button
                      variant="destructive-subtle"
                      size="xs"
                      onClick={() => handleRemoveFromTeam(t.teamMemberId)}
                      disabled={saving}
                    >
                      Remove
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="border-t border-divider pt-4">
            <p className="text-xs text-muted-foreground mb-2">Add to Team</p>
            <div className="flex items-center gap-2">
              <NativeSelect
                className="flex-1 min-w-0"
                value={addTeamId}
                onChange={e => setAddTeamId(e.target.value)}
              >
                <NativeSelectOption value="">Select team…</NativeSelectOption>
                {teams
                  .filter(t => !managingMember?.teams.some(mt => mt.id === t.id))
                  .map(t => <NativeSelectOption key={t.id} value={t.id}>{t.name}</NativeSelectOption>)
                }
              </NativeSelect>
              <NativeSelect
                value={addTeamRole}
                onChange={e => setAddTeamRole(e.target.value as 'MEMBER' | 'ADMIN')}
              >
                <NativeSelectOption value="MEMBER">MEMBER</NativeSelectOption>
                <NativeSelectOption value="ADMIN">ADMIN</NativeSelectOption>
              </NativeSelect>
              <Button onClick={handleAddToTeam} disabled={saving || !addTeamId}>
                {saving ? '…' : 'Add'}
              </Button>
            </div>
          </div>

          {error && <Alert variant="destructive">{error}</Alert>}
          <div className="flex justify-end pt-1">
            <Button variant="ghost" onClick={() => { setModal(null); setManagingMember(null); }}>
              Done
            </Button>
          </div>
        </div>
      </AdminModal>
    </Page>
  );
}
