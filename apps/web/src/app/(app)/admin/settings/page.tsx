'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { useAuth } from '@/components/auth-provider';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { Table, TBody, TD, TH, THead, TR } from '@/components/ui/table';
import {
  type DiscountCodeRow,
  useCreateDiscountCode,
  useDiscountCodes,
  useSettings,
  useUpdateDiscountCode,
  useUpdateSettings,
} from '@/hooks/use-admin';
import { errorMessage } from '@/lib/api';
import { formatPeso } from '@/lib/format';

function CodeDialog({
  target,
  onClose,
}: {
  target: DiscountCodeRow | 'new';
  onClose: () => void;
}) {
  const create = useCreateDiscountCode();
  const update = useUpdateDiscountCode();
  const isNew = target === 'new';

  const [code, setCode] = useState(isNew ? '' : target.code);
  const [description, setDescription] = useState(isNew ? '' : target.description ?? '');
  const [kind, setKind] = useState<'PERCENT' | 'FIXED'>(isNew ? 'PERCENT' : target.kind);
  const [value, setValue] = useState(isNew ? '10' : target.value);
  const [active, setActive] = useState(isNew ? true : target.active);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    const num = Number(value);
    if (!Number.isFinite(num) || num <= 0) return setError('Discount value must be greater than 0');
    if (kind === 'PERCENT' && num > 100) return setError('Percentage cannot exceed 100%');

    try {
      if (isNew) {
        if (code.trim().length < 2) return setError('Enter a discount code');
        await create.mutateAsync({
          code: code.trim().toUpperCase(),
          description: description.trim() || null,
          kind,
          value: Math.round(num * 100) / 100,
          active,
        });
      } else {
        await update.mutateAsync({
          id: target.id,
          description: description.trim() || null,
          kind,
          value: Math.round(num * 100) / 100,
          active,
        });
      }
      onClose();
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()} title={isNew ? 'New Discount Code' : `Edit ${target.code}`}>
      <form onSubmit={submit} className="space-y-3">
        {isNew && (
          <div className="space-y-1.5">
            <Label htmlFor="dc-code">Code</Label>
            <Input id="dc-code" autoFocus value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="e.g. PROMO10" />
          </div>
        )}
        <div className="space-y-1.5">
          <Label htmlFor="dc-desc">Description (optional)</Label>
          <Input id="dc-desc" value={description} onChange={(e) => setDescription(e.target.value)} placeholder="e.g. Weekend promo" />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <Label htmlFor="dc-kind">Type</Label>
            <Select id="dc-kind" value={kind} onChange={(e) => setKind(e.target.value as 'PERCENT' | 'FIXED')}>
              <option value="PERCENT">Percent (%)</option>
              <option value="FIXED">Fixed Amount (PHP)</option>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="dc-val">{kind === 'PERCENT' ? 'Percent' : 'Amount (PHP)'}</Label>
            <Input id="dc-val" type="number" step="0.01" min="0.01" value={value} onChange={(e) => setValue(e.target.value)} />
          </div>
        </div>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} />
          Active (usable at POS)
        </label>
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={onClose}>Cancel</Button>
          <Button type="submit" disabled={create.isPending || update.isPending}>Save</Button>
        </div>
      </form>
    </Dialog>
  );
}

export default function SettingsPage() {
  const { user } = useAuth();
  const settings = useSettings();
  const saveSettings = useUpdateSettings();
  const codes = useDiscountCodes();
  const updateCode = useUpdateDiscountCode();

  const [storeName, setStoreName] = useState('');
  const [vatRate, setVatRate] = useState('12');
  const [defaultReorderLevel, setDefaultReorderLevel] = useState('10');
  const [smsAlertNumber, setSmsAlertNumber] = useState('');
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const [errMsg, setErrMsg] = useState<string | null>(null);
  const [dialogTarget, setDialogTarget] = useState<DiscountCodeRow | 'new' | null>(null);

  useEffect(() => {
    if (!settings.data) return;
    setStoreName(settings.data.storeName);
    setVatRate(String(Number(settings.data.vatRate)));
    setDefaultReorderLevel(String(settings.data.defaultReorderLevel));
    setSmsAlertNumber(settings.data.smsAlertNumber ?? '');
  }, [settings.data]);

  if (user && user.role !== 'ADMIN') return <p className="text-sm">You do not have access to this page.</p>;

  async function onSaveSettings(e: FormEvent) {
    e.preventDefault();
    setSavedMsg(null);
    setErrMsg(null);
    const vat = Number(vatRate);
    const reorder = Number(defaultReorderLevel);
    if (storeName.trim().length < 2) return setErrMsg('Store name must be at least 2 characters');
    if (!Number.isFinite(vat) || vat < 0 || vat > 100) return setErrMsg('VAT rate must be between 0 and 100');
    if (!Number.isInteger(reorder) || reorder < 0) return setErrMsg('Default reorder level must be a whole number (0 or more)');

    try {
      await saveSettings.mutateAsync({
        storeName: storeName.trim(),
        vatRate: Math.round(vat * 100) / 100,
        defaultReorderLevel: reorder,
        smsAlertNumber: smsAlertNumber.trim() || null,
      });
      setSavedMsg('Store settings saved.');
    } catch (err) {
      setErrMsg(errorMessage(err));
    }
  }

  return (
    <div className="space-y-6">
      <h1 className="text-xl font-semibold">Settings</h1>

      <Card className="max-w-2xl">
        <CardHeader><CardTitle>Store Configuration (FR-30)</CardTitle></CardHeader>
        <CardContent>
          {settings.isLoading && <p className="text-sm text-muted-foreground">Loading settings…</p>}
          {settings.isError && <p className="text-sm text-destructive">{errorMessage(settings.error)}</p>}
          {settings.data && (
            <form onSubmit={onSaveSettings} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="s-name">Store Name (printed on receipts)</Label>
                <Input id="s-name" value={storeName} onChange={(e) => setStoreName(e.target.value)} />
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="s-vat">VAT Rate (%)</Label>
                  <Input id="s-vat" type="number" step="0.01" min="0" max="100" value={vatRate} onChange={(e) => setVatRate(e.target.value)} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="s-reorder">Default Reorder Level</Label>
                  <Input id="s-reorder" type="number" min="0" value={defaultReorderLevel} onChange={(e) => setDefaultReorderLevel(e.target.value)} />
                </div>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="s-sms">Owner SMS Alert Number (FR-13)</Label>
                <Input id="s-sms" value={smsAlertNumber} onChange={(e) => setSmsAlertNumber(e.target.value)} placeholder="e.g. 09171234567" />
                <p className="text-xs text-muted-foreground">Leave blank to pause low-stock SMS alerts.</p>
              </div>
              {savedMsg && <p role="status" className="rounded-md bg-green-50 p-2 text-sm text-green-800">{savedMsg}</p>}
              {errMsg && <p role="alert" className="rounded-md bg-red-50 p-2 text-sm text-red-800">{errMsg}</p>}
              <Button type="submit" disabled={saveSettings.isPending}>
                {saveSettings.isPending ? 'Saving…' : 'Save Settings'}
              </Button>
            </form>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0">
          <CardTitle>Discount Codes (FR-17, FR-30)</CardTitle>
          <Button size="sm" onClick={() => setDialogTarget('new')}>+ New Code</Button>
        </CardHeader>
        <CardContent className="p-0">
          {codes.isLoading && <p className="p-4 text-sm text-muted-foreground">Loading discount codes…</p>}
          {codes.isError && <p className="p-4 text-sm text-destructive">{errorMessage(codes.error)}</p>}
          {codes.data && (
            <Table>
              <THead><TR><TH>Code</TH><TH>Description</TH><TH>Type</TH><TH className="text-right">Value</TH><TH>Status</TH><TH /></TR></THead>
              <TBody>
                {codes.data.map((c) => (
                  <TR key={c.id}>
                    <TD className="font-mono font-medium">{c.code}</TD>
                    <TD className="text-sm text-muted-foreground">{c.description ?? '—'}</TD>
                    <TD>{c.kind === 'PERCENT' ? 'Percent' : 'Fixed'}</TD>
                    <TD className="text-right">{c.kind === 'PERCENT' ? `${Number(c.value)}%` : formatPeso(c.value)}</TD>
                    <TD><Badge tone={c.active ? 'green' : 'gray'}>{c.active ? 'Active' : 'Disabled'}</Badge></TD>
                    <TD className="space-x-2 whitespace-nowrap text-right">
                      <Button size="sm" variant="outline" onClick={() => setDialogTarget(c)}>Edit</Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        disabled={updateCode.isPending}
                        onClick={() => void updateCode.mutateAsync({ id: c.id, active: !c.active })}
                      >
                        {c.active ? 'Disable' : 'Enable'}
                      </Button>
                    </TD>
                  </TR>
                ))}
                {codes.data.length === 0 && <TR><TD colSpan={6} className="text-muted-foreground">No discount codes yet.</TD></TR>}
              </TBody>
            </Table>
          )}
        </CardContent>
      </Card>

      {dialogTarget && <CodeDialog target={dialogTarget} onClose={() => setDialogTarget(null)} />}
    </div>
  );
}
