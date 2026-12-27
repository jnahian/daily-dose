import { useEffect, useRef, useState } from 'react';
import { UploadCloud, AlertTriangle } from 'lucide-react';
import { AdminModal } from './AdminModal';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';

interface PreviewItem {
  date: string;
  name: string;
  description: string | null;
  status: 'new' | 'update' | 'unchanged';
}

const STATUS_LABEL: Record<PreviewItem['status'], string> = {
  new: 'New',
  update: 'Update',
  unchanged: 'Unchanged',
};

const STATUS_VARIANT: Record<PreviewItem['status'], 'success' | 'warning' | 'secondary'> = {
  new: 'success',
  update: 'warning',
  unchanged: 'secondary',
};

interface ImportHolidaysModalProps {
  isOpen: boolean;
  onClose: () => void;
  orgId: string;
  onImported: () => void;
}

export function ImportHolidaysModal({ isOpen, onClose, orgId, onImported }: ImportHolidaysModalProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const selectAllRef = useRef<HTMLInputElement>(null);
  const [step, setStep] = useState<'select' | 'review' | 'done'>('select');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [items, setItems] = useState<PreviewItem[]>([]);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [summary, setSummary] = useState<{ created: number; updated: number; skipped: number } | null>(null);

  const allSelected = items.length > 0 && selected.size === items.length;

  // "Unchanged" rows start deselected, so the header box is usually partial.
  useEffect(() => {
    if (selectAllRef.current) {
      selectAllRef.current.indeterminate = selected.size > 0 && !allSelected;
    }
  }, [selected, allSelected]);

  const reset = () => {
    setStep('select');
    setLoading(false);
    setError(null);
    setWarnings([]);
    setItems([]);
    setSelected(new Set());
    setSummary(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleClose = () => {
    reset();
    onClose();
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setLoading(true);
    setError(null);
    try {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('orgId', orgId);
      const res = await fetch('/api/admin/holidays/import/preview', {
        method: 'POST',
        credentials: 'include',
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Failed to parse file');
        return;
      }
      if (data.items.length === 0) {
        setError('No holidays could be read from this file.');
        setWarnings(data.warnings || []);
        return;
      }
      setItems(data.items);
      setWarnings(data.warnings || []);
      setSelected(new Set(data.items.filter((i: PreviewItem) => i.status !== 'unchanged').map((i: PreviewItem) => i.date)));
      setStep('review');
    } catch {
      setError('Failed to upload file');
    } finally {
      setLoading(false);
    }
  };

  const toggle = (date: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(date)) next.delete(date);
      else next.add(date);
      return next;
    });
  };

  const toggleAll = () => {
    if (allSelected) setSelected(new Set());
    else setSelected(new Set(items.map((i) => i.date)));
  };

  const importSelected = async () => {
    if (selected.size === 0 || loading) return;
    setLoading(true);
    setError(null);
    try {
      const payload = items.filter((i) => selected.has(i.date));
      const res = await fetch('/api/admin/holidays/import', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ orgId, items: payload }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Failed to import holidays');
        return;
      }
      setSummary({ created: data.created, updated: data.updated, skipped: data.skipped ?? 0 });
      setStep('done');
      onImported();
    } catch {
      setError('Failed to import holidays');
    } finally {
      setLoading(false);
    }
  };

  return (
    <AdminModal isOpen={isOpen} onClose={handleClose} title="Import Holidays">
      {step === 'select' && (
        <div className="space-y-4">
          <p className="text-sm text-muted-foreground">
            Upload a Zoho People holiday export (.xls, .xlsx, or .csv). Multi-day holidays are expanded into one entry per day.
          </p>
          <label className="flex flex-col items-center justify-center gap-2 border border-dashed border-border rounded-(--radius-control) py-8 cursor-pointer hover:bg-muted has-focus-visible:border-ring transition-colors">
            <UploadCloud size={22} className="text-muted-foreground" />
            <span className="text-sm text-muted-foreground">{loading ? 'Reading file…' : 'Click to choose a file'}</span>
            <input
              ref={fileInputRef}
              type="file"
              accept=".xls,.xlsx,.csv"
              className="sr-only"
              disabled={loading}
              onChange={handleFileChange}
            />
          </label>
          {error && (
            <Alert variant="destructive">
              <AlertTriangle />
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}
          {warnings.length > 0 && (
            <ul className="text-xs text-warning-icon space-y-1">
              {warnings.map((w, i) => <li key={i}>• {w}</li>)}
            </ul>
          )}
        </div>
      )}

      {step === 'review' && (
        <div className="space-y-4">
          {warnings.length > 0 && (
            <Alert variant="warning">
              <AlertTitle className="text-xs mb-1">{warnings.length} row(s) skipped</AlertTitle>
              <AlertDescription>
                <ul className="text-xs space-y-0.5 max-h-20 overflow-y-auto">
                  {warnings.map((w, i) => <li key={i}>• {w}</li>)}
                </ul>
              </AlertDescription>
            </Alert>
          )}

          <div className="flex items-center justify-between">
            <label className="flex items-center gap-2 text-xs text-muted-foreground">
              <input ref={selectAllRef} type="checkbox" checked={allSelected} onChange={toggleAll} className="size-4 accent-primary" />
              Select all
            </label>
            <span className="text-xs text-muted-foreground tabular-nums">{selected.size} of {items.length} selected</span>
          </div>

          <div className="border border-border rounded-(--radius-control) max-h-72 overflow-y-auto">
            <Table>
              <TableHeader className="sr-only">
                <TableRow>
                  <TableHead scope="col">Include</TableHead>
                  <TableHead scope="col">Date</TableHead>
                  <TableHead scope="col">Holiday</TableHead>
                  <TableHead scope="col">Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {items.map((item) => (
                  <TableRow key={item.date} className="hover:bg-transparent">
                    <TableCell>
                      <Checkbox
                        aria-label={`Import ${item.name} on ${item.date}`}
                        checked={selected.has(item.date)}
                        onCheckedChange={() => toggle(item.date)}
                      />
                    </TableCell>
                    <TableCell className="text-muted-foreground tabular-nums">{item.date}</TableCell>
                    <TableCell className="whitespace-normal">
                      {item.name}
                      {item.description && <div className="text-xs text-muted-foreground">{item.description}</div>}
                    </TableCell>
                    <TableCell className="text-right">
                      <Badge variant={STATUS_VARIANT[item.status]}>
                        {STATUS_LABEL[item.status]}
                      </Badge>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>

          {error && (
            <Alert variant="destructive">
              <AlertTriangle />
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="ghost" onClick={reset}>Back</Button>
            <Button
              onClick={importSelected}
              disabled={loading || selected.size === 0}
            >
              {loading ? 'Importing…' : `Import ${selected.size} Holiday${selected.size === 1 ? '' : 's'}`}
            </Button>
          </div>
        </div>
      )}

      {step === 'done' && summary && (
        <div className="space-y-4">
          <p className="text-sm text-foreground">
            Imported successfully — <span className="text-success-icon font-medium">{summary.created} created</span>
            {summary.updated > 0 && <>, <span className="text-warning-icon font-medium">{summary.updated} updated</span></>}
            {summary.skipped > 0 && <>, <span className="text-muted-foreground">{summary.skipped} skipped</span></>}.
          </p>
          <div className="flex justify-end">
            <Button onClick={handleClose}>
              Done
            </Button>
          </div>
        </div>
      )}
    </AdminModal>
  );
}
