import { useCallback, useEffect, useRef, useState } from 'react';
import { RefreshCw, Plus, Trash2, AlertTriangle } from 'lucide-react';
import { AdminModal } from '../../components/admin/AdminModal';
import { DataTable } from '../../components/admin/DataTable';
import { StatusBadge } from '../../components/admin/StatusBadge';
import { useAdminAuth } from '../../hooks/useAdminAuth';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Field, FieldDescription, FieldGroup, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { Page, PageActions, PageHeader, PageTitle, Section, SectionHeader, SectionTitle } from '@/components/ui/page';
import { Spinner } from '@/components/ui/spinner';

interface SyncRun {
  status: 'SUCCESS' | 'FAILED';
  recordsSynced: number;
  skippedUnmapped: number;
  skippedNotApproved: number;
  skippedInvalid: number;
  failed: boolean;
  startedAt: string;
  completedAt: string | null;
  warning: string | null;
}

interface Mapping {
  id: string;
  slackUserId: string;
  name: string;
  zohoEmployeeId: string;
}

interface ZohoState {
  credential: { enabled: boolean; dataCenter: string } | null;
  runs: { HOLIDAY: SyncRun | null; LEAVE: SyncRun | null };
  mappings: Mapping[];
}

interface OrgMember {
  userId: string;
  slackUserId: string;
  name: string;
}

const SYNC_TYPES = ['HOLIDAY', 'LEAVE'] as const;

function formatWhen(iso: string) {
  const date = new Date(iso);
  // Include the year once a run is old enough that "Jul 28" would be ambiguous.
  const showYear = date.getFullYear() !== new Date().getFullYear();
  return date.toLocaleString(undefined, {
    month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit',
    ...(showYear ? { year: 'numeric' } : {}),
  });
}

function SyncRunRow({ type, run }: { type: string; run: SyncRun | null }) {
  if (!run) {
    return (
      <div className="flex items-center justify-between py-2 border-b border-divider last:border-0">
        <span className="text-sm text-foreground">{type}</span>
        <span className="text-xs text-muted-foreground">Never synced</span>
      </div>
    );
  }

  const skips = [
    run.skippedUnmapped && `${run.skippedUnmapped} unmapped`,
    run.skippedNotApproved && `${run.skippedNotApproved} not approved`,
    run.skippedInvalid && `${run.skippedInvalid} unreadable`,
  ].filter(Boolean) as string[];

  return (
    <div className="py-2 border-b border-divider last:border-0">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <span className="text-sm text-foreground w-20">{type}</span>
          <StatusBadge
            variant={run.failed ? 'late' : 'active'}
            label={run.failed ? 'Failed' : `${run.recordsSynced} synced`}
          />
        </div>
        <span className="text-xs text-muted-foreground tabular-nums">{formatWhen(run.startedAt)}</span>
      </div>
      {run.failed && (
        <p className="text-xs text-warning-icon mt-1 ml-[5.75rem]">
          Run failed — check the server logs.
        </p>
      )}
      {skips.length > 0 && (
        <p className="text-xs text-muted-foreground mt-1 ml-[5.75rem]">Skipped: {skips.join(', ')}</p>
      )}
      {run.warning && (
        <p className="flex items-start gap-1.5 text-xs text-warning-icon mt-1 ml-[5.75rem]">
          <AlertTriangle size={12} className="mt-0.5 shrink-0" /> {run.warning}
        </p>
      )}
    </div>
  );
}

export default function AdminZoho() {
  const { activeOrgId } = useAdminAuth();
  const [data, setData] = useState<ZohoState | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [mapOpen, setMapOpen] = useState(false);
  const [form, setForm] = useState({ slackUserId: '', zohoEmployeeId: '' });
  const [members, setMembers] = useState<OrgMember[]>([]);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<Mapping | null>(null);

  // Guards against a slow response for org A landing after the operator has
  // switched to org B and overwriting B's state. That matters here beyond
  // cosmetics: the delete buttons are keyed on mapping IDs, and the backend
  // authorizes each delete against the mapping's *own* org — so acting on a
  // stale row would successfully remove a mapping from the org no longer on
  // screen. Every response is stamped with the request it belongs to and
  // dropped if it isn't the latest. One counter per endpoint — a shared one
  // would let the members fetch invalidate an in-flight Zoho response.
  const zohoRequestId = useRef(0);
  const membersRequestId = useRef(0);

  const load = useCallback(() => {
    if (!activeOrgId) return;
    const id = ++zohoRequestId.current;
    fetch(`/api/admin/zoho?orgId=${activeOrgId}`, { credentials: 'include' })
      .then(r => (r.ok ? r.json() : null))
      .then(payload => { if (id === zohoRequestId.current) setData(payload); })
      .catch(() => { if (id === zohoRequestId.current) setData(null); });
  }, [activeOrgId]);

  // Clear immediately on an org switch so the previous org's mappings are
  // never on screen — and never clickable — while the new ones load.
  useEffect(() => {
    setData(null);
    setError(null);
    setNotice(null);
    setConfirmDelete(null);
    load();
  }, [load]);

  // Org members back the mapping picker. Choosing from this list instead of
  // typing a Slack ID is what keeps a typo from reaching the server at all.
  useEffect(() => {
    if (!activeOrgId) { setMembers([]); return; }
    const id = ++membersRequestId.current;
    fetch(`/api/admin/members?orgId=${activeOrgId}`, { credentials: 'include' })
      .then(r => (r.ok ? r.json() : []))
      .then(list => { if (id === membersRequestId.current) setMembers(list); })
      .catch(() => { if (id === membersRequestId.current) setMembers([]); });
  }, [activeOrgId]);

  const runSync = async () => {
    if (!activeOrgId || syncing) return;
    setSyncing(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch('/api/admin/zoho/sync', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ orgId: activeOrgId, type: 'ALL' }),
      });
      const body = await res.json();
      if (!res.ok) {
        setError(body.error || 'Sync failed');
        return;
      }
      // A partial run comes back 200 with both what synced and what failed —
      // report each, rather than letting one failure hide the other's counts.
      const total = SYNC_TYPES.reduce((n, t) => n + (body[t]?.recordsSynced ?? 0), 0);
      const failures = Object.entries(body.errors ?? {});
      setNotice(`Synced ${total} record${total === 1 ? '' : 's'}.`);
      if (failures.length > 0) {
        setError(failures.map(([type, message]) => `${type}: ${message}`).join(' · '));
      }
    } catch {
      setError('Sync request failed');
    } finally {
      setSyncing(false);
      load();
    }
  };

  const saveMapping = async () => {
    if (!activeOrgId || saving) return;
    setSaving(true);
    setFormError(null);
    try {
      const res = await fetch('/api/admin/zoho/mappings', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ orgId: activeOrgId, ...form }),
      });
      const body = await res.json();
      if (!res.ok) {
        setFormError(body.error || 'Failed to save mapping');
        return;
      }
      setMapOpen(false);
      setForm({ slackUserId: '', zohoEmployeeId: '' });
      load();
    } catch {
      setFormError('Failed to save mapping');
    } finally {
      setSaving(false);
    }
  };

  const deleteMapping = async () => {
    if (!confirmDelete || saving) return;
    setSaving(true);
    setDeleteError(null);
    try {
      const res = await fetch(`/api/admin/zoho/mappings/${confirmDelete.id}`, {
        method: 'DELETE',
        credentials: 'include',
      });
      if (!res.ok) {
        // Keep the dialog open — closing it on a 403/404/500 would imply the
        // mapping was removed while the row is still there after the refetch.
        const body = await res.json().catch(() => ({}));
        setDeleteError(body.error || 'Failed to remove mapping');
        return;
      }
      setConfirmDelete(null);
      load();
    } catch {
      setDeleteError('Failed to remove mapping');
    } finally {
      setSaving(false);
    }
  };

  if (!activeOrgId) {
    return <p className="px-4 text-sm text-muted-foreground">Select an organization.</p>;
  }

  return (
    <Page>
      <PageHeader>
        <PageTitle><RefreshCw />Zoho Sync</PageTitle>
        {data?.credential && (
          <PageActions>
            <Button
              onClick={runSync}
              // A disabled credential makes the sync fail with "integration is
              // disabled" — don't offer a round trip to learn that.
              disabled={syncing || !data.credential.enabled}
              title={data.credential.enabled ? undefined : 'Zoho integration is disabled for this organization'}
              className="disabled:pointer-events-auto disabled:hover:bg-disabled disabled:active:scale-100"
            >
              <RefreshCw className={syncing ? 'animate-spin' : ''} />
              {syncing ? 'Syncing…' : 'Sync now'}
            </Button>
          </PageActions>
        )}
      </PageHeader>

      {!data ? (
        <p className="flex items-center gap-2 text-sm text-muted-foreground"><Spinner /> Loading…</p>
      ) : !data.credential ? (
        <Card>
          <CardContent>
            <p className="text-sm text-foreground mb-1">Zoho People is not connected for this organization.</p>
            <p className="text-xs text-muted-foreground">
              Run <code className="rounded bg-muted px-1 py-0.5 font-mono text-foreground">npm run zoho:auth-setup</code> on the server to
              exchange a Zoho grant token for a refresh token. Credential setup is deliberately
              not exposed here.
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-4">
          {error && (
            <Alert variant="destructive">
              <AlertTriangle />
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}
          {notice && (
            <Alert variant="success">
              <AlertDescription>{notice}</AlertDescription>
            </Alert>
          )}

          <Card>
            <CardContent className="flex items-center justify-between">
              <StatusBadge
                variant={data.credential.enabled ? 'active' : 'inactive'}
                label={data.credential.enabled ? 'Enabled' : 'Disabled'}
              />
              <span className="text-xs text-muted-foreground">
                Data center: <span className="text-foreground">zoho.{data.credential.dataCenter}</span>
              </span>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Last run</CardTitle>
            </CardHeader>
            <CardContent>
              {SYNC_TYPES.map(type => (
                <SyncRunRow key={type} type={type} run={data.runs[type]} />
              ))}
            </CardContent>
          </Card>

          {/* A section, not a card: DataTable draws its own card. */}
          <Section>
            <SectionHeader>
              <SectionTitle>Employee mappings ({data.mappings.length})</SectionTitle>
              <Button
                variant="outline"
                size="sm"
                className="ml-auto"
                onClick={() => { setForm({ slackUserId: '', zohoEmployeeId: '' }); setFormError(null); setMapOpen(true); }}
              >
                <Plus /> Map member
              </Button>
            </SectionHeader>
              {data.mappings.length === 0 ? (
                <Card>
                  <CardContent className="text-xs text-muted-foreground">
                    No members mapped. Leave records for unmapped employees are skipped.
                  </CardContent>
                </Card>
              ) : (
                <DataTable
                  columns={[
                    { key: 'name', label: 'Member', sort: 'text' },
                    {
                      key: 'zohoEmployeeId', label: 'Zoho employee ID', sort: 'text',
                      render: (m) => <span className="text-muted-foreground font-mono text-xs">{m.zohoEmployeeId}</span>,
                    },
                    {
                      key: 'actions', label: '', searchable: false,
                      render: (m) => (
                        <div className="flex justify-end">
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            onClick={() => setConfirmDelete(m)}
                            aria-label={`Remove mapping for ${m.name}`}
                            className="text-muted-foreground hover:text-destructive"
                          >
                            <Trash2 />
                          </Button>
                        </div>
                      ),
                    },
                  ]}
                  rows={data.mappings}
                  urlPrefix="map."
                  pageSize={10}
                  searchPlaceholder="Search mappings…"
                />
              )}
          </Section>
        </div>
      )}

      <AdminModal isOpen={mapOpen} onClose={() => setMapOpen(false)} title="Map Member to Zoho">
        <FieldGroup>
          <Field>
            <FieldLabel htmlFor="zoho-slack-id">Organization member</FieldLabel>
            <NativeSelect
              id="zoho-slack-id"
              value={form.slackUserId}
              onChange={e => setForm({ ...form, slackUserId: e.target.value })}
              className="w-full"
            >
              <NativeSelectOption value="">Select a member…</NativeSelectOption>
              {members.map(m => (
                <NativeSelectOption key={m.userId} value={m.slackUserId}>
                  {m.name} ({m.slackUserId})
                </NativeSelectOption>
              ))}
            </NativeSelect>
            {members.length === 0 && (
              <FieldDescription>No members loaded for this organization.</FieldDescription>
            )}
          </Field>
          <Field>
            <FieldLabel htmlFor="zoho-employee-id">Zoho employee ID</FieldLabel>
            <Input
              id="zoho-employee-id"
              value={form.zohoEmployeeId}
              onChange={e => setForm({ ...form, zohoEmployeeId: e.target.value })}
              placeholder="ZP-0012345"
              className="font-mono"
            />
          </Field>
          {formError && (
            <Alert variant="destructive">
              <AlertTriangle />
              <AlertDescription>{formError}</AlertDescription>
            </Alert>
          )}
          <div className="flex justify-end gap-2 pt-1">
            <Button variant="ghost" onClick={() => setMapOpen(false)}>Cancel</Button>
            <Button
              onClick={saveMapping}
              disabled={saving || !form.slackUserId.trim() || !form.zohoEmployeeId.trim()}
            >
              {saving ? 'Saving…' : 'Save'}
            </Button>
          </div>
        </FieldGroup>
      </AdminModal>

      <AdminModal isOpen={!!confirmDelete} onClose={() => { setConfirmDelete(null); setDeleteError(null); }} title="Remove Mapping">
        <p className="text-sm text-muted-foreground mb-5">
          Remove the Zoho mapping for <span className="text-foreground font-medium">{confirmDelete?.name}</span>? Their
          leave will stop syncing until they are mapped again.
        </p>
        {deleteError && (
          <Alert variant="destructive" className="mb-4">
            <AlertTriangle />
            <AlertDescription>{deleteError}</AlertDescription>
          </Alert>
        )}
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={() => { setConfirmDelete(null); setDeleteError(null); }}>Cancel</Button>
          <Button
            variant="destructive"
            onClick={deleteMapping}
            disabled={saving}
          >
            {saving ? 'Removing…' : 'Remove'}
          </Button>
        </div>
      </AdminModal>
    </Page>
  );
}
