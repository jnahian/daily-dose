import { useEffect, useMemo, useState } from 'react';
import { Plus, Pencil, Trash2, ArrowRightLeft, Users } from 'lucide-react';
import { DataTable } from '../../components/admin/DataTable';
import { StatusBadge } from '../../components/admin/StatusBadge';
import { AdminModal } from '../../components/admin/AdminModal';
import { useAdminAuth } from '../../hooks/useAdminAuth';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { Page, PageActions, PageHeader, PageTitle } from '@/components/ui/page';

interface Team {
  id: string;
  name: string;
  slackChannelId: string;
  standupTime: string;
  postingTime: string;
  timezone: string;
  isActive: boolean;
  status: 'PENDING' | 'ACTIVE' | 'REJECTED';
  memberCount: number;
}

type ModalState =
  | { type: 'create'; orgId: string | null }
  | { type: 'edit'; team: Team }
  | { type: 'delete'; team: Team }
  | { type: 'migrate'; team: Team }
  | null;

const emptyForm = {
  name: '',
  channelName: '',
  standupTime: '09:00',
  postingTime: '10:00',
  timezone: 'America/New_York',
  isActive: true,
};

const emptyMigrateForm = {
  targetTeamId: '',
  keepSource: false,
  resetRole: false,
};

export default function AdminTeams() {
  const { activeOrgId } = useAdminAuth();
  const [teams, setTeams] = useState<Team[]>([]);
  const [modal, setModal] = useState<ModalState>(null);
  const [form, setForm] = useState(emptyForm);
  const [migrateForm, setMigrateForm] = useState(emptyMigrateForm);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const timezoneOptions = useMemo(
    () => [...new Set(teams.map(t => t.timezone).filter(Boolean))]
      .sort((a, b) => a.localeCompare(b))
      .map(tz => ({ value: tz, label: tz })),
    [teams]
  );

  useEffect(() => {
    if (!activeOrgId) return;
    fetch(`/api/admin/teams?orgId=${activeOrgId}`, { credentials: 'include' })
      .then(r => r.ok ? r.json() : [])
      .then(setTeams);
  }, [activeOrgId]);

  const openCreate = () => {
    setForm(emptyForm);
    setError('');
    setModal({ type: 'create', orgId: activeOrgId });
  };

  const openEdit = (team: Team) => {
    setForm({
      name: team.name,
      channelName: team.slackChannelId,
      standupTime: team.standupTime,
      postingTime: team.postingTime,
      timezone: team.timezone,
      isActive: team.isActive,
    });
    setError('');
    setModal({ type: 'edit', team });
  };

  const openDelete = (team: Team) => {
    setError('');
    setModal({ type: 'delete', team });
  };

  const openMigrate = (team: Team) => {
    setMigrateForm(emptyMigrateForm);
    setError('');
    setModal({ type: 'migrate', team });
  };

  const handleSave = async () => {
    if (!form.name.trim()) { setError('Name is required.'); return; }
    if (modal?.type === 'create' && !form.channelName.trim()) { setError('Channel name is required.'); return; }
    if (!form.standupTime || !form.postingTime || !form.timezone) { setError('Standup time, posting time, and timezone are required.'); return; }

    setSaving(true);
    setError('');

    const isEdit = modal?.type === 'edit';
    const url = isEdit ? `/api/admin/teams/${(modal as { type: 'edit'; team: Team }).team.id}` : '/api/admin/teams';
    const body = isEdit
      ? { name: form.name, standupTime: form.standupTime, postingTime: form.postingTime, timezone: form.timezone, isActive: form.isActive }
      : { orgId: modal?.type === 'create' ? modal.orgId : activeOrgId, name: form.name, channelName: form.channelName, standupTime: form.standupTime, postingTime: form.postingTime, timezone: form.timezone };

    const res = await fetch(url, {
      method: isEdit ? 'PUT' : 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify(body),
    });
    setSaving(false);

    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      setError(data.error || 'Failed to save.');
      return;
    }

    const saved: Team = await res.json();
    if (isEdit) {
      setTeams(prev => prev.map(t => t.id === saved.id ? { ...t, ...saved } : t));
    } else {
      setTeams(prev => [saved, ...prev]);
    }
    setModal(null);
  };

  const handleDelete = async () => {
    if (modal?.type !== 'delete') return;
    setSaving(true);
    const res = await fetch(`/api/admin/teams/${modal.team.id}`, { method: 'DELETE', credentials: 'include' });
    setSaving(false);
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      setError(data.error || 'Failed to delete.');
      return;
    }
    setTeams(prev => prev.filter(t => t.id !== modal.team.id));
    setModal(null);
  };

  const handleMigrate = async () => {
    if (modal?.type !== 'migrate') return;
    if (!migrateForm.targetTeamId) { setError('Select a target team.'); return; }

    setSaving(true);
    setError('');

    try {
      const res = await fetch(`/api/admin/teams/${modal.team.id}/migrate-members`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          targetTeamId: migrateForm.targetTeamId,
          keepSource: migrateForm.keepSource,
          resetRole: migrateForm.resetRole,
        }),
      });

      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setError(data.error || 'Failed to migrate members.');
        return;
      }

      const { migratedCount, skippedCount } = await res.json();
      setTeams(prev => prev.map(t => {
        if (t.id === modal.team.id && !migrateForm.keepSource) {
          return { ...t, memberCount: Math.max(0, t.memberCount - migratedCount - skippedCount) };
        }
        if (t.id === migrateForm.targetTeamId) {
          return { ...t, memberCount: t.memberCount + migratedCount };
        }
        return t;
      }));
      setModal(null);
    } catch {
      setError('Failed to migrate members.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Page>
      <PageHeader>
        <PageTitle><Users />Teams</PageTitle>
        <PageActions>
          <Button onClick={openCreate}>
            <Plus />
            New Team
          </Button>
        </PageActions>
      </PageHeader>

      {/* Keyed on the org so switching orgs clears the search box and page,
          instead of filtering the new org's rows by the old org's query. */}
      <DataTable
        key={activeOrgId}
        columns={[
          { key: 'name', label: 'Name', sort: 'text' },
          { key: 'slackChannelId', label: 'Channel ID', sort: 'text' },
          { key: 'standupTime', label: 'Standup', sort: 'text' },
          { key: 'postingTime', label: 'Posting', sort: 'text' },
          { key: 'timezone', label: 'Timezone', sort: 'text' },
          { key: 'memberCount', label: 'Members', sort: 'number' },
          {
            key: 'isActive', label: 'Status', sort: 'text',
            // A PENDING team carries isActive=true but is deliberately unscheduled,
            // so status wins over isActive here.
            value: (t) => t.status === 'PENDING' ? 'Pending' : t.isActive ? 'Active' : 'Inactive',
            render: (t) => t.status === 'PENDING'
              ? <StatusBadge variant="late" label="Pending" />
              : <StatusBadge variant={t.isActive ? 'active' : 'inactive'} label={t.isActive ? 'Active' : 'Inactive'} />
          },
          {
            key: 'actions', label: '', searchable: false,
            render: (t) => (
              <div className="flex items-center gap-1">
                <Button
                  variant="ghost"
                  size="icon-sm"
                  onClick={(e) => { e.stopPropagation(); openEdit(t); }}
                  className="text-muted-foreground hover:text-link"
                  title="Edit"
                >
                  <Pencil />
                </Button>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  onClick={(e) => { e.stopPropagation(); openMigrate(t); }}
                  disabled={teams.length < 2 || t.status === 'PENDING'}
                  className="text-muted-foreground hover:text-link disabled:pointer-events-auto disabled:hover:bg-transparent disabled:hover:text-disabled-foreground"
                  title={t.status === 'PENDING' ? 'Awaiting approval' : 'Migrate Members'}
                >
                  <ArrowRightLeft />
                </Button>
                {/* Soft-deleting a pending team hides it from Approvals and
                    permanently blocks its channel — reject it instead. */}
                <Button
                  variant="ghost"
                  size="icon-sm"
                  onClick={(e) => { e.stopPropagation(); openDelete(t); }}
                  disabled={t.status === 'PENDING'}
                  className="text-muted-foreground hover:text-destructive disabled:pointer-events-auto disabled:hover:bg-transparent disabled:hover:text-disabled-foreground"
                  title={t.status === 'PENDING' ? 'Reject from Approvals instead' : 'Delete'}
                >
                  <Trash2 />
                </Button>
              </div>
            )
          }
        ]}
        rows={teams}
        filters={[
          {
            key: 'status', label: 'Status',
            options: [
              { value: 'active', label: 'Active' },
              { value: 'inactive', label: 'Inactive' },
              { value: 'pending', label: 'Pending' },
            ],
            // Same precedence as the Status column: PENDING wins over isActive.
            matches: (t, v) => (t.status === 'PENDING' ? 'pending' : t.isActive ? 'active' : 'inactive') === v,
          },
          {
            key: 'timezone', label: 'Timezone',
            options: timezoneOptions,
            matches: (t, v) => t.timezone === v,
          },
        ]}
        defaultSort={{ key: 'name', direction: 'asc' }}
        emptyMessage="No teams found."
      />

      {/* Create / Edit Modal */}
      <AdminModal
        isOpen={modal?.type === 'create' || modal?.type === 'edit'}
        onClose={() => setModal(null)}
        title={modal?.type === 'edit' ? `Edit — ${(modal as { type: 'edit'; team: Team }).team.name}` : 'New Team'}
      >
        <FieldGroup>
          <Field>
            <FieldLabel className="gap-1">Name <span className="text-critical-icon">*</span></FieldLabel>
            <Input
              value={form.name}
              onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
              placeholder="Engineering"
            />
          </Field>
          {modal?.type === 'create' && (
            <Field>
              <FieldLabel className="gap-1">Channel Name <span className="text-critical-icon">*</span></FieldLabel>
              <Input
                value={form.channelName}
                onChange={e => setForm(f => ({ ...f, channelName: e.target.value }))}
                placeholder="#engineering"
              />
              <FieldDescription>Channel name will be resolved to a Slack channel ID.</FieldDescription>
            </Field>
          )}
          <Field>
            <FieldLabel className="gap-1">Standup Time <span className="text-critical-icon">*</span></FieldLabel>
            <Input
              value={form.standupTime}
              onChange={e => setForm(f => ({ ...f, standupTime: e.target.value }))}
              placeholder="09:00"
            />
          </Field>
          <Field>
            <FieldLabel className="gap-1">Posting Time <span className="text-critical-icon">*</span></FieldLabel>
            <Input
              value={form.postingTime}
              onChange={e => setForm(f => ({ ...f, postingTime: e.target.value }))}
              placeholder="10:00"
            />
          </Field>
          <Field>
            <FieldLabel className="gap-1">Timezone <span className="text-critical-icon">*</span></FieldLabel>
            <Input
              value={form.timezone}
              onChange={e => setForm(f => ({ ...f, timezone: e.target.value }))}
              placeholder="America/New_York"
            />
          </Field>
          {modal?.type === 'edit' && (
            <Label className="w-fit cursor-pointer font-normal">
              <Checkbox
                checked={form.isActive}
                onCheckedChange={v => setForm(f => ({ ...f, isActive: v === true }))}
              />
              <span>Active</span>
            </Label>
          )}
          {error && <FieldError>{error}</FieldError>}
          <div className="flex justify-end gap-2 pt-1">
            <Button variant="ghost" onClick={() => setModal(null)}>Cancel</Button>
            <Button onClick={handleSave} disabled={saving}>
              {saving ? 'Saving…' : modal?.type === 'edit' ? 'Save Changes' : 'Create'}
            </Button>
          </div>
        </FieldGroup>
      </AdminModal>

      {/* Delete Confirmation Modal */}
      <AdminModal
        isOpen={modal?.type === 'delete'}
        onClose={() => setModal(null)}
        title="Delete Team"
      >
        <FieldGroup>
          <p className="text-sm text-muted-foreground">
            Are you sure you want to delete <span className="text-foreground font-medium">{modal?.type === 'delete' ? modal.team.name : ''}</span>? The team will be soft-deleted and hidden from the admin panel.
          </p>
          {error && <FieldError>{error}</FieldError>}
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setModal(null)}>Cancel</Button>
            <Button variant="destructive" onClick={handleDelete} disabled={saving}>
              {saving ? 'Deleting…' : 'Delete'}
            </Button>
          </div>
        </FieldGroup>
      </AdminModal>

      {/* Migrate Members Modal */}
      <AdminModal
        isOpen={modal?.type === 'migrate'}
        onClose={() => setModal(null)}
        title={modal?.type === 'migrate' ? `Migrate Members — ${modal.team.name}` : 'Migrate Members'}
      >
        {modal?.type === 'migrate' && (
          <FieldGroup>
            <p className="text-sm text-muted-foreground">
              Move {modal.team.memberCount} active member{modal.team.memberCount === 1 ? '' : 's'} from{' '}
              <span className="text-foreground font-medium">{modal.team.name}</span> to another team.
            </p>
            <Field>
              <FieldLabel className="gap-1">Target Team <span className="text-critical-icon">*</span></FieldLabel>
              <NativeSelect
                className="w-full"
                value={migrateForm.targetTeamId}
                onChange={e => setMigrateForm(f => ({ ...f, targetTeamId: e.target.value }))}
              >
                <NativeSelectOption value="">Select a team…</NativeSelectOption>
                {teams.filter(t => t.id !== modal.team.id && t.isActive && t.status === 'ACTIVE').map(t => (
                  <NativeSelectOption key={t.id} value={t.id}>{t.name}</NativeSelectOption>
                ))}
              </NativeSelect>
            </Field>
            <Label className="cursor-pointer font-normal leading-5">
              <Checkbox
                checked={migrateForm.keepSource}
                onCheckedChange={v => setMigrateForm(f => ({ ...f, keepSource: v === true }))}
              />
              <span>Keep members on the source team (copy instead of move)</span>
            </Label>
            <Label className="cursor-pointer font-normal leading-5">
              <Checkbox
                checked={migrateForm.resetRole}
                onCheckedChange={v => setMigrateForm(f => ({ ...f, resetRole: v === true }))}
              />
              <span>Add everyone to the target team as a regular member (ignore admin role)</span>
            </Label>
            <p className="text-xs text-muted-foreground">
              Members already active on the target team are skipped, not duplicated. Standup history stays with the original team.
            </p>
            {error && <FieldError>{error}</FieldError>}
            <div className="flex justify-end gap-2 pt-1">
              <Button variant="ghost" onClick={() => setModal(null)}>Cancel</Button>
              <Button onClick={handleMigrate} disabled={saving}>
                {saving ? 'Migrating…' : 'Migrate'}
              </Button>
            </div>
          </FieldGroup>
        )}
      </AdminModal>
    </Page>
  );
}
