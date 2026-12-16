'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { useAuth } from '@/components/auth-provider';
import {
  BentoCard,
  BentoHeader,
  FintechBadge,
  FintechButton,
  FintechCanvas,
  FintechDialog,
  FintechIcon,
  FintechInput,
  FintechSelect,
  FintechTBody,
  FintechTD,
  FintechTH,
  FintechTHead,
  FintechTR,
  FintechTable,
} from '@/components/pos/bento';
import { Label } from '@/components/ui/label';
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
    <FintechDialog open onOpenChange={(o) => !o && onClose()} title={isNew ? 'New Discount Code' : `Edit ${target.code}`}>
      <form onSubmit={submit} className="space-y-3.5">
        {isNew && (
          <div className="space-y-1.5">
            <Label htmlFor="dc-code" className="text-[#CBD5E1]">Code</Label>
            <FintechInput id="dc-code" autoFocus value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="e.g. PROMO10" />
          </div>
        )}
        <div className="space-y-1.5">
          <Label htmlFor="dc-desc" className="text-[#CBD5E1]">Description (optional)</Label>
          <FintechInput id="dc-desc" value={description} onChange={(e) => setDescription(e.target.value)} placeholder="e.g. Weekend promo" />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <Label htmlFor="dc-kind" className="text-[#CBD5E1]">Type</Label>
            <FintechSelect id="dc-kind" value={kind} onChange={(e) => setKind(e.target.value as 'PERCENT' | 'FIXED')}>
              <option value="PERCENT">Percent (%)</option>
              <option value="FIXED">Fixed Amount (PHP)</option>
            </FintechSelect>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="dc-val" className="text-[#CBD5E1]">{kind === 'PERCENT' ? 'Percent' : 'Amount (PHP)'}</Label>
            <FintechInput id="dc-val" type="number" step="0.01" min="0.01" value={value} onChange={(e) => setValue(e.target.value)} className="tabular-nums" />
          </div>
        </div>
        <label className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-[#273442] bg-[#1B2633] px-3.5 py-2.5 text-sm text-[#F1F5F9]">
          <input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} className="accent-[#38BDF8]" />
          <span>Active (usable at POS)</span>
        </label>
        {error && <p role="alert" className="rounded-xl border border-[#EF4444]/40 bg-[#EF4444]/12 px-3 py-2 text-sm text-[#FCA5A5]">{error}</p>}
        <div className="flex justify-end gap-2 pt-1">
          <FintechButton type="button" variant="ghost" size="sm" onClick={onClose}>Cancel</FintechButton>
          <FintechButton type="submit" variant="primary" size="sm" disabled={create.isPending || update.isPending}>Save</FintechButton>
        </div>
      </form>
    </FintechDialog>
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

  const activeCodeCount = codes.data?.filter((c) => c.active).length ?? 0;

  return (
    <FintechCanvas>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-semibold tracking-tight text-[#F1F5F9]">Settings</h1>
            {codes.data && (
              <FintechBadge tone="accent" className="tabular-nums">
                {activeCodeCount} active code{activeCodeCount === 1 ? '' : 's'}
              </FintechBadge>
            )}
          </div>
          <p className="mt-1 text-sm text-[#94A3B8]">
            Manage store receipt branding, tax and reorder defaults, SMS alerts, and POS promo codes.
          </p>
        </div>
      </div>

      <div className="grid items-start gap-4 lg:grid-cols-12">
        {/* LEFT COLUMN: Store Configuration */}
        <BentoCard className="lg:col-span-5">
          <BentoHeader
            icon={<FintechIcon.Settings />}
            title="Store Configuration (FR-30)"
            subtitle="Receipt header, VAT percentage, reorder threshold, and SMS alert number"
          />
          <div className="p-5">
            {settings.isLoading && <p className="text-sm text-[#94A3B8]">Loading settings…</p>}
            {settings.isError && <p className="text-sm text-[#FCA5A5]">{errorMessage(settings.error)}</p>}
            {settings.data && (
              <form onSubmit={onSaveSettings} className="space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="s-name" className="text-[#CBD5E1]">Store Name (printed on receipts)</Label>
                  <FintechInput id="s-name" value={storeName} onChange={(e) => setStoreName(e.target.value)} />
                </div>
                <div className="grid gap-3.5 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="s-vat" className="text-[#CBD5E1]">VAT Rate (%)</Label>
                    <FintechInput id="s-vat" type="number" step="0.01" min="0" max="100" value={vatRate} onChange={(e) => setVatRate(e.target.value)} className="tabular-nums" />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="s-reorder" className="text-[#CBD5E1]">Default Reorder Level</Label>
                    <FintechInput id="s-reorder" type="number" min="0" value={defaultReorderLevel} onChange={(e) => setDefaultReorderLevel(e.target.value)} className="tabular-nums" />
                  </div>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="s-sms" className="text-[#CBD5E1]">Owner SMS Alert Number (FR-13)</Label>
                  <FintechInput id="s-sms" value={smsAlertNumber} onChange={(e) => setSmsAlertNumber(e.target.value)} placeholder="e.g. 09171234567" />
                  <p className="text-xs text-[#94A3B8]">Leave blank to pause low-stock SMS alerts.</p>
                </div>
                {savedMsg && (
                  <p role="status" className="rounded-xl border border-[#22C55E]/35 bg-[#22C55E]/10 px-3.5 py-2.5 text-sm text-[#DCFCE7]">
                    {savedMsg}
                  </p>
                )}
                {errMsg && (
                  <p role="alert" className="rounded-xl border border-[#EF4444]/40 bg-[#EF4444]/12 px-3.5 py-2.5 text-sm text-[#FCA5A5]">
                    {errMsg}
                  </p>
                )}
                <FintechButton type="submit" variant="primary" size="lg" className="w-full sm:w-auto" disabled={saveSettings.isPending}>
                  {saveSettings.isPending ? 'Saving…' : 'Save Settings'}
                </FintechButton>
              </form>
            )}
          </div>
        </BentoCard>

        {/* RIGHT COLUMN: Discount Code Management */}
        <BentoCard className="lg:col-span-7">
          <BentoHeader
            icon={<FintechIcon.Tag />}
            title="Discount Codes (FR-17, FR-30)"
            subtitle="Promotional percentage or fixed PHP codes validated at POS checkout"
            action={
              <FintechButton size="sm" variant="primary" onClick={() => setDialogTarget('new')}>
                + New Code
              </FintechButton>
            }
          />
          <div>
            {codes.isLoading && <p className="p-5 text-sm text-[#94A3B8]">Loading discount codes…</p>}
            {codes.isError && <p className="p-5 text-sm text-[#FCA5A5]">{errorMessage(codes.error)}</p>}
            {codes.data && (
              <FintechTable>
                <FintechTHead>
                  <FintechTR className="hover:bg-transparent">
                    <FintechTH>Code</FintechTH>
                    <FintechTH>Description</FintechTH>
                    <FintechTH>Type</FintechTH>
                    <FintechTH className="text-right">Value</FintechTH>
                    <FintechTH>Status</FintechTH>
                    <FintechTH className="text-right">Actions</FintechTH>
                  </FintechTR>
                </FintechTHead>
                <FintechTBody>
                  {codes.data.map((c) => (
                    <FintechTR key={c.id} className={!c.active ? 'opacity-60' : undefined}>
                      <FintechTD className="font-mono font-semibold text-[#38BDF8]">{c.code}</FintechTD>
                      <FintechTD className="text-xs text-[#94A3B8]">{c.description ?? '—'}</FintechTD>
                      <FintechTD>
                        <FintechBadge tone="neutral">{c.kind === 'PERCENT' ? 'Percent' : 'Fixed'}</FintechBadge>
                      </FintechTD>
                      <FintechTD className="text-right font-semibold tabular-nums text-[#F1F5F9]">
                        {c.kind === 'PERCENT' ? `${Number(c.value)}%` : formatPeso(c.value)}
                      </FintechTD>
                      <FintechTD>
                        <FintechBadge tone={c.active ? 'success' : 'neutral'}>
                          {c.active ? 'Active' : 'Disabled'}
                        </FintechBadge>
                      </FintechTD>
                      <FintechTD className="space-x-2 whitespace-nowrap text-right">
                        <FintechButton size="sm" variant="secondary" onClick={() => setDialogTarget(c)}>Edit</FintechButton>
                        <FintechButton
                          size="sm"
                          variant={c.active ? 'dangerSoft' : 'secondary'}
                          disabled={updateCode.isPending}
                          onClick={() => void updateCode.mutateAsync({ id: c.id, active: !c.active })}
                        >
                          {c.active ? 'Disable' : 'Enable'}
                        </FintechButton>
                      </FintechTD>
                    </FintechTR>
                  ))}
                  {codes.data.length === 0 && (
                    <FintechTR className="hover:bg-transparent">
                      <FintechTD colSpan={6} className="py-10 text-center text-[#94A3B8]">
                        No discount codes yet.
                      </FintechTD>
                    </FintechTR>
                  )}
                </FintechTBody>
              </FintechTable>
            )}
          </div>
        </BentoCard>
      </div>

      {dialogTarget && <CodeDialog target={dialogTarget} onClose={() => setDialogTarget(null)} />}
    </FintechCanvas>
  );
}
