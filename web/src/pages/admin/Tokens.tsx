import { useEffect, useState } from 'react';
import { Plus, Trash2, Copy, Check, Key } from 'lucide-react';
import { DataTable } from '../../components/admin/DataTable';
import { AdminModal } from '../../components/admin/AdminModal';
import { StatusBadge } from '../../components/admin/StatusBadge';
import { formatDateTime } from '../../utils/adminFormat';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Field, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Page, PageActions, PageHeader, PageTitle, Section, SectionDescription, SectionHeader, SectionTitle } from '@/components/ui/page';

interface McpToken {
  id: string;
  name: string | null;
  created_at: string;
  last_used_at: string | null;
  expires_at: string | null;
  revoked_at: string | null;
}

interface Connection {
  id: string;
  clientId: string;
  clientName: string | null;
  lastUsedAt: string | null;
  createdAt: string;
}

export default function AdminTokens() {
  const [tokens, setTokens] = useState<McpToken[]>([]);
  const [connections, setConnections] = useState<Connection[]>([]);
  const [error, setError] = useState<string | null>(null);

  const [modal, setModal] = useState<'add' | 'reveal' | 'revoke' | 'disconnect' | null>(null);
  const [selectedToken, setSelectedToken] = useState<McpToken | null>(null);
  const [selectedConnection, setSelectedConnection] = useState<Connection | null>(null);
  const [tokenName, setTokenName] = useState('');
  const [newToken, setNewToken] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [saving, setSaving] = useState(false);

  const loadTokens = () => {
    fetch('/api/admin/tokens', { credentials: 'include' })
      .then(r => (r.ok ? r.json() : []))
      .then(setTokens)
      .catch(() => setError('Failed to load tokens'));
  };

  const loadConnections = () => {
    fetch('/api/admin/connections', { credentials: 'include' })
      .then(r => (r.ok ? r.json() : []))
      .then((data: Omit<Connection, 'id'>[]) =>
        setConnections(data.map(c => ({ ...c, id: c.clientId })))
      )
      .catch(() => setError('Failed to load connections'));
  };

  useEffect(() => {
    loadTokens();
    loadConnections();
  }, []);

  const openAdd = () => { setTokenName(''); setNewToken(null); setModal('add'); };
  const openRevoke = (t: McpToken) => { setSelectedToken(t); setModal('revoke'); };
  const openDisconnect = (c: Connection) => { setSelectedConnection(c); setModal('disconnect'); };

  const generate = async () => {
    if (saving) return;
    setSaving(true);
    setError(null);
    try {
      const res = await fetch('/api/admin/tokens', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: tokenName.trim() || undefined }),
      });
      if (res.ok) {
        const data = await res.json();
        setNewToken(data.token);
        setCopied(false);
        setModal('reveal');
        loadTokens();
      } else {
        setError('Failed to generate token');
      }
    } finally {
      setSaving(false);
    }
  };

  const confirmRevoke = async () => {
    if (!selectedToken || saving) return;
    setSaving(true);
    try {
      const res = await fetch(`/api/admin/tokens/${selectedToken.id}`, {
        method: 'DELETE',
        credentials: 'include',
      });
      if (res.ok) loadTokens();
      setModal(null);
    } finally {
      setSaving(false);
    }
  };

  const confirmDisconnect = async () => {
    if (!selectedConnection || saving) return;
    setSaving(true);
    try {
      const res = await fetch(`/api/admin/connections/${selectedConnection.clientId}`, {
        method: 'DELETE',
        credentials: 'include',
      });
      if (res.ok) loadConnections();
      setModal(null);
    } finally {
      setSaving(false);
    }
  };

  const handleCopy = () => {
    if (!newToken) return;
    navigator.clipboard.writeText(newToken).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  };

  return (
    <Page>
      <PageHeader>
        <PageTitle><Key />My Tokens</PageTitle>
        <PageActions>
          <Button onClick={openAdd}>
            <Plus /> Generate Token
          </Button>
        </PageActions>
      </PageHeader>
      <p className="text-sm text-muted-foreground">
        Manage your personal MCP access tokens and connected AI clients.
      </p>

      {error && <Alert variant="destructive"><AlertDescription>{error}</AlertDescription></Alert>}

      {/* MCP access tokens */}
      <Section>
      <SectionTitle>MCP access tokens</SectionTitle>
      <DataTable
        columns={[
          { key: 'name', label: 'Name', sort: 'text', render: (t: McpToken) => t.name || <span className="text-muted-foreground">Unnamed token</span> },
          {
            key: 'status', label: 'Status', sort: 'text',
            // Derived column — the row has no `status` field to fall back to.
            value: (t: McpToken) => (t.revoked_at ? 'Revoked' : 'Active'),
            render: (t: McpToken) => (
              <StatusBadge variant={t.revoked_at ? 'inactive' : 'active'} label={t.revoked_at ? 'Revoked' : 'Active'} />
            ),
          },
          { key: 'created_at', label: 'Created', sort: 'date', sortValue: (t: McpToken) => t.created_at, value: (t: McpToken) => formatDateTime(t.created_at), render: (t: McpToken) => formatDateTime(t.created_at) },
          { key: 'last_used_at', label: 'Last used', sort: 'date', sortValue: (t: McpToken) => t.last_used_at, value: (t: McpToken) => formatDateTime(t.last_used_at), render: (t: McpToken) => formatDateTime(t.last_used_at) },
          { key: 'expires_at', label: 'Expires', sort: 'date', sortValue: (t: McpToken) => t.expires_at, value: (t: McpToken) => formatDateTime(t.expires_at), render: (t: McpToken) => formatDateTime(t.expires_at) },
          {
            key: 'actions', label: '', searchable: false,
            render: (t: McpToken) =>
              t.revoked_at ? null : (
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label={`Revoke ${t.name || 'token'}`}
                  onClick={(e) => { e.stopPropagation(); openRevoke(t); }}
                  className="text-muted-foreground hover:text-destructive"
                >
                  <Trash2 />
                </Button>
              ),
          },
        ]}
        rows={tokens}
        filters={[
          {
            key: 'status', label: 'Status',
            options: [
              { value: 'active', label: 'Active' },
              { value: 'revoked', label: 'Revoked' },
            ],
            matches: (t: McpToken, v) => (t.revoked_at ? 'revoked' : 'active') === v,
          },
        ]}
        defaultSort={{ key: 'created_at', direction: 'desc' }}
        emptyMessage="No tokens yet. Generate one to connect the Daily Dose MCP server."
      />
      </Section>

      {/* Connected AI clients (OAuth) */}
      <Section className="mt-4">
      <SectionHeader>
        <SectionTitle>Connected AI clients</SectionTitle>
        <SectionDescription>
          Clients connected via Slack sign-in (OAuth). These are separate from the manual tokens above.
        </SectionDescription>
      </SectionHeader>
      <DataTable
        columns={[
          { key: 'clientName', label: 'Client', sort: 'text', render: (c: Connection) => c.clientName || <span className="text-muted-foreground">Unknown client</span> },
          { key: 'createdAt', label: 'Connected', sort: 'date', sortValue: (c: Connection) => c.createdAt, value: (c: Connection) => formatDateTime(c.createdAt), render: (c: Connection) => formatDateTime(c.createdAt) },
          { key: 'lastUsedAt', label: 'Last used', sort: 'date', sortValue: (c: Connection) => c.lastUsedAt, value: (c: Connection) => formatDateTime(c.lastUsedAt), render: (c: Connection) => formatDateTime(c.lastUsedAt) },
          {
            key: 'actions', label: '', searchable: false,
            render: (c: Connection) => (
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label={`Disconnect ${c.clientName || 'client'}`}
                onClick={(e) => { e.stopPropagation(); openDisconnect(c); }}
                className="text-muted-foreground hover:text-destructive"
              >
                <Trash2 />
              </Button>
            ),
          },
        ]}
        rows={connections}
        urlPrefix="clients."
        defaultSort={{ key: 'createdAt', direction: 'desc' }}
        emptyMessage="No connected clients yet."
      />
      </Section>

      {/* Generate modal */}
      <AdminModal isOpen={modal === 'add'} onClose={() => setModal(null)} title="Generate Token">
        <div className="space-y-4">
          <Field>
            <FieldLabel htmlFor="token-name">Token name (optional)</FieldLabel>
            <Input
              id="token-name"
              type="text"
              value={tokenName}
              onChange={e => setTokenName(e.target.value)}
              placeholder="e.g. Claude Desktop"
            />
          </Field>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="ghost" onClick={() => setModal(null)}>Cancel</Button>
            <Button onClick={generate} disabled={saving}>{saving ? 'Generating…' : 'Generate'}</Button>
          </div>
        </div>
      </AdminModal>

      {/* Reveal modal — shown once */}
      <AdminModal isOpen={modal === 'reveal'} onClose={() => setModal(null)} title="Your New Token">
        <div className="space-y-4">
          <p className="text-sm rounded-(--radius-control) border border-caution-border bg-caution-surface text-caution-foreground p-3">
            Copy this token now — it won't be shown again.
          </p>
          <div className="flex gap-2 items-center">
            <code className="flex-1 px-3 py-2 rounded-(--radius-control) bg-muted text-foreground text-sm font-mono break-all select-all">
              {newToken}
            </code>
            <Button
              variant="outline"
              size="icon"
              onClick={handleCopy}
              className="shrink-0"
              title="Copy to clipboard"
            >
              {copied ? <Check className="text-success-icon" /> : <Copy />}
            </Button>
          </div>
          <div className="flex justify-end pt-2">
            <Button onClick={() => setModal(null)}>Done</Button>
          </div>
        </div>
      </AdminModal>

      {/* Revoke modal */}
      <AdminModal isOpen={modal === 'revoke'} onClose={() => setModal(null)} title="Revoke Token">
        <p className="text-sm text-muted-foreground mb-6">
          Revoke <span className="text-foreground font-medium">{selectedToken?.name || 'this token'}</span>? Any client using it will lose access immediately. This cannot be undone.
        </p>
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={() => setModal(null)}>Cancel</Button>
          <Button variant="destructive" onClick={confirmRevoke} disabled={saving}>{saving ? 'Revoking…' : 'Revoke'}</Button>
        </div>
      </AdminModal>

      {/* Disconnect modal */}
      <AdminModal isOpen={modal === 'disconnect'} onClose={() => setModal(null)} title="Disconnect Client">
        <p className="text-sm text-muted-foreground mb-6">
          Disconnect <span className="text-foreground font-medium">{selectedConnection?.clientName || 'this client'}</span>? It will need to sign in again to regain access.
        </p>
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={() => setModal(null)}>Cancel</Button>
          <Button variant="destructive" onClick={confirmDisconnect} disabled={saving}>{saving ? 'Disconnecting…' : 'Disconnect'}</Button>
        </div>
      </AdminModal>
    </Page>
  );
}
