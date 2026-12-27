import { useEffect, useMemo, useState } from 'react';
import { Plus, Pencil, Trash2, Upload, CalendarDays } from 'lucide-react';
import { DataTable, type TableFilter } from '../../components/admin/DataTable';
import { AdminModal } from '../../components/admin/AdminModal';
import { DatePicker } from '../../components/admin/DatePicker';
import { ImportHolidaysModal } from '../../components/admin/ImportHolidaysModal';
import { StatusBadge } from '../../components/admin/StatusBadge';
import { useAdminAuth } from '../../hooks/useAdminAuth';
import { formatDate, dateStatus, yearOf, type HolidayStatus } from '../../utils/adminFormat';
import { Button } from '@/components/ui/button';
import { Field, FieldGroup, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Page, PageActions, PageHeader, PageTitle } from '@/components/ui/page';

interface Holiday {
  id: string;
  name: string;
  date: string;
  description: string | null;
  source: string;
}

const emptyForm = { name: '', date: '', description: '' };

const STATUS_LABEL: Record<HolidayStatus, string> = {
  upcoming: 'Upcoming',
  today: 'Today',
  passed: 'Passed',
};

const SOURCE_LABEL: Record<string, string> = {
  MANUAL: 'Added by hand',
  ZOHO: 'Synced from Zoho',
};

const STATUS_VARIANT: Record<HolidayStatus, 'active' | 'admin' | 'inactive'> = {
  upcoming: 'active',
  today: 'admin',
  passed: 'inactive',
};

export default function AdminHolidays() {
  const { activeOrgId } = useAdminAuth();
  const [holidays, setHolidays] = useState<Holiday[]>([]);
  const [modal, setModal] = useState<'add' | 'edit' | 'delete' | null>(null);
  const [selected, setSelected] = useState<Holiday | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);
  const [importOpen, setImportOpen] = useState(false);

  const loadHolidays = () => {
    if (!activeOrgId) return;
    fetch(`/api/admin/holidays?orgId=${activeOrgId}`, { credentials: 'include' })
      .then(r => r.ok ? r.json() : [])
      .then(setHolidays);
  };

  useEffect(loadHolidays, [activeOrgId]);

  const filters = useMemo<TableFilter<Holiday>[]>(() => {
    const years = [...new Set(holidays.map(h => yearOf(h.date)).filter(Boolean))].sort().reverse();
    const sources = [...new Set(holidays.map(h => h.source).filter(Boolean))].sort();
    return [
      {
        key: 'status',
        label: 'Status',
        options: (Object.keys(STATUS_LABEL) as HolidayStatus[]).map(s => ({ value: s, label: STATUS_LABEL[s] })),
        matches: (h, value) => dateStatus(h.date) === value,
      },
      {
        key: 'year',
        label: 'Year',
        options: years.map(y => ({ value: y, label: y })),
        matches: (h, value) => yearOf(h.date) === value,
      },
      {
        key: 'source',
        label: 'Source',
        options: sources.map(s => ({ value: s, label: SOURCE_LABEL[s] ?? s })),
        matches: (h, value) => h.source === value,
      },
    ];
  }, [holidays]);

  const openAdd = () => { setForm(emptyForm); setSelected(null); setModal('add'); };
  const openEdit = (h: Holiday) => {
    setSelected(h);
    setForm({ name: h.name, date: h.date.split('T')[0], description: h.description ?? '' });
    setModal('edit');
  };
  const openDelete = (h: Holiday) => { setSelected(h); setModal('delete'); };

  const save = async () => {
    if (saving) return;
    setSaving(true);
    try {
      if (modal === 'add') {
        const res = await fetch('/api/admin/holidays', {
          method: 'POST', credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ...form, orgId: activeOrgId })
        });
        if (res.ok) {
          const created = await res.json();
          setHolidays(prev => [...prev, created]);
          setModal(null);
        } else {
          console.error('Failed to save holiday');
        }
      } else if (modal === 'edit' && selected) {
        const res = await fetch(`/api/admin/holidays/${selected.id}`, {
          method: 'PUT', credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(form)
        });
        if (res.ok) {
          const updated = await res.json();
          setHolidays(prev => prev.map(h => h.id === selected.id ? updated : h));
          setModal(null);
        } else {
          console.error('Failed to save holiday');
        }
      }
    } finally {
      setSaving(false);
    }
  };

  const confirmDelete = async () => {
    if (!selected || saving) return;
    setSaving(true);
    try {
      const res = await fetch(`/api/admin/holidays/${selected.id}`, { method: 'DELETE', credentials: 'include' });
      if (res.ok) setHolidays(prev => prev.filter(h => h.id !== selected.id));
      setModal(null);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Page>
      <PageHeader>
        <PageTitle><CalendarDays />Holidays</PageTitle>
        <PageActions>
          <Button variant="outline" onClick={() => setImportOpen(true)}>
            <Upload /> Import
          </Button>
          <Button onClick={openAdd}>
            <Plus /> Add Holiday
          </Button>
        </PageActions>
      </PageHeader>

      {/* Keyed on the org so switching orgs clears the search box and page. */}
      <DataTable
        key={activeOrgId}
        columns={[
          {
            key: 'date',
            label: 'Date',
            // Search the rendered text ("26 Mar, 26"), not the raw ISO string.
            value: (h) => formatDate(h.date),
            render: (h) => <span className="tabular-nums">{formatDate(h.date)}</span>,
            sort: 'date',
            sortValue: (h) => h.date,
          },
          { key: 'name', label: 'Name', sort: 'text' },
          {
            key: 'status',
            label: 'Status',
            value: (h) => dateStatus(h.date) ?? '',
            sort: 'text',
            render: (h) => {
              const status = dateStatus(h.date);
              if (!status) return null;
              return <StatusBadge variant={STATUS_VARIANT[status]} label={STATUS_LABEL[status]} />;
            },
          },
          { key: 'description', label: 'Description', sort: 'text', render: (h) => <span className="text-muted-foreground">{h.description || '—'}</span> },
          {
            key: 'actions', label: '', searchable: false,
            render: (h) => (
              <div className="flex items-center gap-1">
                <Button variant="ghost" size="icon-sm" aria-label={`Edit ${h.name}`} onClick={(e) => { e.stopPropagation(); openEdit(h); }} className="text-muted-foreground hover:text-foreground"><Pencil /></Button>
                <Button variant="ghost" size="icon-sm" aria-label={`Delete ${h.name}`} onClick={(e) => { e.stopPropagation(); openDelete(h); }} className="text-muted-foreground hover:text-destructive"><Trash2 /></Button>
              </div>
            )
          }
        ]}
        rows={holidays}
        filters={filters}
        // Newest first: the next holiday and the ones just gone are what an
        // operator is usually looking for, not January of whichever year the
        // list starts in.
        defaultSort={{ key: 'date', direction: 'desc' }}
        // Past holidays stay listed and editable, just visually receded.
        rowClassName={(h) => (dateStatus(h.date) === 'passed' ? 'opacity-40' : '')}
        searchPlaceholder="Search holidays…"
        emptyMessage="No holidays found."
      />

      <AdminModal isOpen={modal === 'add'} onClose={() => setModal(null)} title="Add Holiday">
        <FieldGroup>
          {[
            { key: 'name', label: 'Name', type: 'text' },
            { key: 'date', label: 'Date', type: 'date' },
            { key: 'description', label: 'Description (optional)', type: 'text' }
          ].map(({ key, label, type }) => (
            <Field key={key}>
              <FieldLabel>{label}</FieldLabel>
              {type === 'date' ? (
                <DatePicker
                  label={label}
                  value={form.date}
                  onChange={date => setForm(f => ({ ...f, date }))}
                />
              ) : (
                <Input
                  type={type}
                  value={form[key as keyof typeof form]}
                  onChange={e => setForm(f => ({ ...f, [key]: e.target.value }))}
                />
              )}
            </Field>
          ))}
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="ghost" onClick={() => setModal(null)}>Cancel</Button>
            <Button onClick={save} disabled={saving}>{saving ? 'Saving…' : 'Save'}</Button>
          </div>
        </FieldGroup>
      </AdminModal>
      <AdminModal isOpen={modal === 'edit'} onClose={() => setModal(null)} title="Edit Holiday">
        <FieldGroup>
          {[
            { key: 'name', label: 'Name', type: 'text' },
            { key: 'date', label: 'Date', type: 'date' },
            { key: 'description', label: 'Description (optional)', type: 'text' }
          ].map(({ key, label, type }) => (
            <Field key={key}>
              <FieldLabel>{label}</FieldLabel>
              {type === 'date' ? (
                <DatePicker
                  label={label}
                  value={form.date}
                  onChange={date => setForm(f => ({ ...f, date }))}
                />
              ) : (
                <Input
                  type={type}
                  value={form[key as keyof typeof form]}
                  onChange={e => setForm(f => ({ ...f, [key]: e.target.value }))}
                />
              )}
            </Field>
          ))}
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="ghost" onClick={() => setModal(null)}>Cancel</Button>
            <Button onClick={save} disabled={saving}>{saving ? 'Saving…' : 'Save'}</Button>
          </div>
        </FieldGroup>
      </AdminModal>
      <AdminModal isOpen={modal === 'delete'} onClose={() => setModal(null)} title="Delete Holiday">
        <p className="text-sm text-muted-foreground mb-6">
          Delete <span className="text-foreground font-medium">{selected?.name}</span>? This cannot be undone.
        </p>
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={() => setModal(null)}>Cancel</Button>
          <Button variant="destructive" onClick={confirmDelete} disabled={saving}>{saving ? 'Deleting…' : 'Delete'}</Button>
        </div>
      </AdminModal>
      {activeOrgId && (
        <ImportHolidaysModal
          isOpen={importOpen}
          onClose={() => setImportOpen(false)}
          orgId={activeOrgId}
          onImported={loadHolidays}
        />
      )}
    </Page>
  );
}
