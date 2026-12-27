import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router';
import { Plus, Pencil, Trash2, UserPlus, Building2 } from 'lucide-react';
import { DataTable } from '../../components/admin/DataTable';
import { StatusBadge } from '../../components/admin/StatusBadge';
import { AdminModal } from '../../components/admin/AdminModal';
import { useAdminAuth } from '../../hooks/useAdminAuth';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Field, FieldDescription, FieldGroup, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { Page, PageActions, PageHeader, PageTitle } from '@/components/ui/page';
import { Switch } from '@/components/ui/switch';

interface Org {
  id: string;
  name: string;
  slackWorkspaceId: string;
  slackWorkspaceName: string;
  defaultTimezone: string;
  isActive: boolean;
  teamCount: number;
  memberCount: number;
  createdAt: string;
}

type ModalState =
  | { type: 'create' }
  | { type: 'edit'; org: Org }
  | { type: 'delete'; org: Org }
  | { type: 'addMember'; org: Org }
  | null;

const emptyForm = { name: '', slackWorkspaceId: '', slackWorkspaceName: '', defaultTimezone: 'America/New_York', isActive: true };

export default function AdminOrganizations() {
  const { isSuperAdmin, isLoading } = useAdminAuth();
  const navigate = useNavigate();
  const [orgs, setOrgs] = useState<Org[]>([]);
  const [modal, setModal] = useState<ModalState>(null);
  const [form, setForm] = useState(emptyForm);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [memberSlackId, setMemberSlackId] = useState('');
  const [memberRole, setMemberRole] = useState('MEMBER');

  useEffect(() => {
    if (isLoading) return;
    if (!isSuperAdmin) { navigate('/admin/dashboard'); return; }
    fetch('/api/admin/organizations', { credentials: 'include' })
      .then(r => r.ok ? r.json() : [])
      .then(setOrgs);
  }, [isLoading, isSuperAdmin, navigate]);

  const openCreate = () => {
    setForm(emptyForm);
    setError('');
    setModal({ type: 'create' });
  };

  const openEdit = (org: Org) => {
    setForm({ name: org.name, slackWorkspaceId: org.slackWorkspaceId || '', slackWorkspaceName: org.slackWorkspaceName || '', defaultTimezone: org.defaultTimezone || 'America/New_York', isActive: org.isActive });
    setError('');
    setModal({ type: 'edit', org });
  };

  const openDelete = (org: Org) => {
    setError('');
    setModal({ type: 'delete', org });
  };

  const handleSave = async () => {
    if (!form.name.trim()) { setError('Name is required.'); return; }
    setSaving(true);
    setError('');
    const isEdit = modal?.type === 'edit';
    const url = isEdit ? `/api/admin/organizations/${(modal as { type: 'edit'; org: Org }).org.id}` : '/api/admin/organizations';
    const res = await fetch(url, {
      method: isEdit ? 'PUT' : 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify(form),
    });
    setSaving(false);
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      setError(data.error || 'Failed to save.');
      return;
    }
    const saved: Org = await res.json();
    if (isEdit) {
      setOrgs(prev => prev.map(o => o.id === saved.id ? { ...o, ...saved } : o));
    } else {
      setOrgs(prev => [saved, ...prev]);
    }
    setModal(null);
  };

  const handleDelete = async () => {
    if (modal?.type !== 'delete') return;
    setSaving(true);
    const res = await fetch(`/api/admin/organizations/${modal.org.id}`, { method: 'DELETE', credentials: 'include' });
    setSaving(false);
    if (!res.ok) { setError('Failed to delete.'); return; }
    setOrgs(prev => prev.filter(o => o.id !== modal.org.id));
    setModal(null);
  };

  return (
    <Page>
      <PageHeader>
        <PageTitle><Building2 />Organizations</PageTitle>
        <PageActions>
          <Button onClick={openCreate}>
            <Plus />
            New Organization
          </Button>
        </PageActions>
      </PageHeader>

      <DataTable
        columns={[
          { key: 'name', label: 'Name', sort: 'text' },
          { key: 'slackWorkspaceId', label: 'Workspace ID', sort: 'text' },
          { key: 'defaultTimezone', label: 'Timezone', sort: 'text' },
          { key: 'teamCount', label: 'Teams', sort: 'number' },
          { key: 'memberCount', label: 'Members', sort: 'number' },
          {
            key: 'isActive', label: 'Status', sort: 'text',
            // Without this the search sees the raw boolean: "Active" matches
            // nothing and "true" matches everything.
            value: (o) => (o.isActive ? 'Active' : 'Inactive'),
            render: (o) => <StatusBadge variant={o.isActive ? 'active' : 'inactive'} label={o.isActive ? 'Active' : 'Inactive'} />
          },
          {
            key: 'actions', label: '', searchable: false,
            render: (o) => (
              <div className="flex items-center gap-1">
                <Button
                  variant="ghost"
                  size="icon-sm"
                  onClick={(e) => { e.stopPropagation(); setError(''); setModal({ type: 'addMember', org: o }); }}
                  title="Add member"
                >
                  <UserPlus />
                </Button>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  onClick={(e) => { e.stopPropagation(); openEdit(o); }}
                  title="Edit"
                >
                  <Pencil />
                </Button>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  onClick={(e) => { e.stopPropagation(); openDelete(o); }}
                  title="Delete"
                >
                  <Trash2 />
                </Button>
              </div>
            )
          }
        ]}
        rows={orgs}
        filters={[
          {
            key: 'status', label: 'Status',
            options: [
              { value: 'active', label: 'Active' },
              { value: 'inactive', label: 'Inactive' },
            ],
            matches: (o, v) => (o.isActive ? 'active' : 'inactive') === v,
          },
        ]}
        defaultSort={{ key: 'name', direction: 'asc' }}
        emptyMessage="No organizations found."
      />

      {/* Create / Edit Modal */}
      <AdminModal
        isOpen={modal?.type === 'create' || modal?.type === 'edit'}
        onClose={() => setModal(null)}
        title={modal?.type === 'edit' ? 'Edit Organization' : 'New Organization'}
      >
        <FieldGroup>
          <Field>
            <FieldLabel className="gap-1">Name <span className="text-critical-icon">*</span></FieldLabel>
            <Input
              value={form.name}
              onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
              placeholder="Acme Inc."
            />
          </Field>
          <Field>
            <FieldLabel>Slack Workspace ID</FieldLabel>
            <Input
              value={form.slackWorkspaceId}
              onChange={e => setForm(f => ({ ...f, slackWorkspaceId: e.target.value }))}
              placeholder="T0123456"
            />
          </Field>
          <Field>
            <FieldLabel>Slack Workspace Name</FieldLabel>
            <Input
              value={form.slackWorkspaceName}
              onChange={e => setForm(f => ({ ...f, slackWorkspaceName: e.target.value }))}
              placeholder="acme"
            />
          </Field>
          <Field>
            <FieldLabel>Default Timezone</FieldLabel>
            <Input
              value={form.defaultTimezone}
              onChange={e => setForm(f => ({ ...f, defaultTimezone: e.target.value }))}
              placeholder="America/New_York"
            />
          </Field>
          {modal?.type === 'edit' && (
            <label className="flex w-fit items-center gap-2 cursor-pointer">
              <Switch
                checked={form.isActive}
                onCheckedChange={v => setForm(f => ({ ...f, isActive: v === true }))}
              />
              <span className="text-sm text-foreground">Active</span>
            </label>
          )}
          {error && <Alert variant="destructive">{error}</Alert>}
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
        title="Delete Organization"
      >
        <div className="space-y-4">
          <p className="text-sm text-muted-foreground">
            Are you sure you want to delete <span className="text-foreground font-medium">{modal?.type === 'delete' ? modal.org.name : ''}</span>? This will permanently delete all teams, members, holidays, and standup data for this organization.
          </p>
          {error && <Alert variant="destructive">{error}</Alert>}
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setModal(null)}>Cancel</Button>
            <Button variant="destructive" onClick={handleDelete} disabled={saving}>
              {saving ? 'Deleting…' : 'Delete'}
            </Button>
          </div>
        </div>
      </AdminModal>

      {/* Add Member Modal */}
      <AdminModal
        isOpen={modal?.type === 'addMember'}
        onClose={() => setModal(null)}
        title={modal?.type === 'addMember' ? `Add Member — ${modal.org.name}` : 'Add Member'}
      >
        <FieldGroup>
          <Field>
            <FieldLabel className="gap-1">Slack User ID <span className="text-critical-icon">*</span></FieldLabel>
            <Input
              value={memberSlackId}
              onChange={e => setMemberSlackId(e.target.value)}
              placeholder="U0123456789"
            />
            <FieldDescription>The user must have signed in to the bot at least once.</FieldDescription>
          </Field>
          <Field>
            <FieldLabel>Role</FieldLabel>
            <NativeSelect
              className="w-full"
              value={memberRole}
              onChange={e => setMemberRole(e.target.value)}
            >
              {['MEMBER', 'ADMIN', 'OWNER'].map(r => <NativeSelectOption key={r} value={r}>{r}</NativeSelectOption>)}
            </NativeSelect>
          </Field>
          {error && <Alert variant="destructive">{error}</Alert>}
          <div className="flex justify-end gap-2 pt-1">
            <Button variant="ghost" onClick={() => setModal(null)}>Cancel</Button>
            <Button
              onClick={async () => {
                if (!memberSlackId.trim()) { setError('Slack User ID is required.'); return; }
                if (modal?.type !== 'addMember') return;
                setSaving(true); setError('');
                const res = await fetch('/api/admin/members', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  credentials: 'include',
                  body: JSON.stringify({ slackUserId: memberSlackId.trim(), orgId: modal.org.id, role: memberRole }),
                });
                setSaving(false);
                if (!res.ok) { const d = await res.json().catch(() => ({})); setError(d.error || 'Failed to add member.'); return; }
                setOrgs(prev => prev.map(o => o.id === modal.org.id ? { ...o, memberCount: o.memberCount + 1 } : o));
                setMemberSlackId(''); setModal(null);
              }}
              disabled={saving}
            >
              {saving ? 'Adding…' : 'Add Member'}
            </Button>
          </div>
        </FieldGroup>
      </AdminModal>
    </Page>
  );
}
