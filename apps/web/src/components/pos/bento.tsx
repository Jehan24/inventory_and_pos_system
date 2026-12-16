'use client';

import * as DialogPrimitive from '@radix-ui/react-dialog';
import {
  forwardRef,
  type ButtonHTMLAttributes,
  type HTMLAttributes,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  type TableHTMLAttributes,
  type TdHTMLAttributes,
  type ThHTMLAttributes,
} from 'react';
import type { StockStatus } from '@/hooks/use-inventory';
import type { SaleStatus } from '@/hooks/use-sales';
import { cn } from '@/lib/utils';

/**
 * Dark Mode Fintech Bento workspace surface scoped strictly to the 4 Cashier views.
 * Colors:
 * - Canvas: #0B0F14
 * - Sidebar/Chrome: #10161D
 * - Card: #151D27
 * - Secondary Card: #1B2633
 * - Border: #273442
 * - Text: #F1F5F9 / #94A3B8
 * - Accents: #38BDF8 (Primary), #22C55E (Success), #F59E0B (Warning), #EF4444 (Error)
 */
export function FintechCanvas({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div
      className={cn(
        '-m-6 min-h-[calc(100vh-3.625rem)] bg-[#0B0F14] p-4 text-[#F1F5F9] sm:p-6 print:m-0 print:min-h-0 print:bg-white print:p-0 print:text-black',
        className,
      )}
    >
      <div className="mx-auto max-w-[1440px] space-y-5 print:max-w-none print:space-y-0">{children}</div>
    </div>
  );
}

export const CashierCanvas = FintechCanvas;

const CARD_TONE = {
  default: 'border-[#273442] bg-[#151D27] text-[#F1F5F9]',
  secondary: 'border-[#273442] bg-[#1B2633] text-[#F1F5F9]',
  accent: 'border-[#38BDF8]/35 bg-[#151D27] text-[#F1F5F9]',
  success: 'border-[#22C55E]/35 bg-[#151D27] text-[#F1F5F9]',
  warning: 'border-[#F59E0B]/35 bg-[#151D27] text-[#F1F5F9]',
  error: 'border-[#EF4444]/40 bg-[#151D27] text-[#F1F5F9]',
} as const;

export type BentoTone = keyof typeof CARD_TONE;

export function BentoCard({
  tone = 'default',
  className,
  ...props
}: HTMLAttributes<HTMLDivElement> & { tone?: BentoTone }) {
  return (
    <div
      className={cn(
        'rounded-2xl border shadow-[0_8px_24px_-12px_rgba(0,0,0,0.65)]',
        CARD_TONE[tone],
        className,
      )}
      {...props}
    />
  );
}

export function BentoHeader({
  title,
  subtitle,
  action,
  icon,
  className,
}: {
  title: ReactNode;
  subtitle?: ReactNode;
  action?: ReactNode;
  icon?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn('flex items-start justify-between gap-3 border-b border-[#273442] px-5 py-4', className)}>
      <div className="flex items-center gap-3">
        {icon && (
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#273442] bg-[#1B2633] text-[#38BDF8]">
            {icon}
          </span>
        )}
        <div>
          <h2 className="text-sm font-semibold tracking-tight text-[#F1F5F9]">{title}</h2>
          {subtitle && <p className="mt-0.5 text-xs text-[#94A3B8]">{subtitle}</p>}
        </div>
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}

const METRIC_TONE = {
  default: 'border-[#273442] bg-[#1B2633]/85',
  accent: 'border-[#38BDF8]/30 bg-[#38BDF8]/[0.07]',
  success: 'border-[#22C55E]/30 bg-[#22C55E]/[0.07]',
  warning: 'border-[#F59E0B]/30 bg-[#F59E0B]/[0.07]',
  error: 'border-[#EF4444]/30 bg-[#EF4444]/[0.07]',
} as const;

const METRIC_VALUE_COLOR = {
  default: 'text-[#F1F5F9]',
  accent: 'text-[#38BDF8]',
  success: 'text-[#22C55E]',
  warning: 'text-[#F59E0B]',
  error: 'text-[#EF4444]',
} as const;

export function BentoMetric({
  label,
  value,
  hint,
  tone = 'default',
  className,
}: {
  label: string;
  value: ReactNode;
  hint?: ReactNode;
  tone?: keyof typeof METRIC_TONE;
  className?: string;
}) {
  return (
    <div className={cn('rounded-xl border px-3.5 py-3', METRIC_TONE[tone], className)}>
      <p className="text-[11px] font-medium uppercase tracking-wider text-[#94A3B8]">{label}</p>
      <p className={cn('mt-1 text-lg font-semibold tabular-nums', METRIC_VALUE_COLOR[tone])}>{value}</p>
      {hint && <p className="mt-0.5 text-xs text-[#94A3B8]">{hint}</p>}
    </div>
  );
}

export function LedgerRow({
  label,
  value,
  muted,
  strong,
  valueClassName,
}: {
  label: ReactNode;
  value: ReactNode;
  muted?: boolean;
  strong?: boolean;
  valueClassName?: string;
}) {
  return (
    <div className={cn('flex items-center justify-between gap-3 py-2 text-sm', strong && 'font-semibold text-[#F1F5F9]')}>
      <span className={muted ? 'text-[#94A3B8]' : 'text-[#CBD5E1]'}>{label}</span>
      <span className={cn('tabular-nums text-[#F1F5F9]', valueClassName)}>{value}</span>
    </div>
  );
}

const BADGE_TONES = {
  neutral: 'border-[#273442] bg-[#1B2633] text-[#94A3B8]',
  accent: 'border-[#38BDF8]/35 bg-[#38BDF8]/12 text-[#38BDF8]',
  success: 'border-[#22C55E]/35 bg-[#22C55E]/12 text-[#22C55E]',
  warning: 'border-[#F59E0B]/35 bg-[#F59E0B]/12 text-[#F59E0B]',
  error: 'border-[#EF4444]/35 bg-[#EF4444]/12 text-[#EF4444]',
} as const;

export function FintechBadge({
  tone = 'neutral',
  className,
  ...props
}: HTMLAttributes<HTMLSpanElement> & { tone?: keyof typeof BADGE_TONES }) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium',
        BADGE_TONES[tone],
        className,
      )}
      {...props}
    />
  );
}

const SALE_STATUS_MAP: Record<SaleStatus, { label: string; tone: keyof typeof BADGE_TONES }> = {
  OPEN: { label: 'Open', tone: 'accent' },
  HELD: { label: 'Held', tone: 'warning' },
  PENDING_PAYMENT: { label: 'Pending Payment', tone: 'accent' },
  COMPLETED: { label: 'Completed', tone: 'success' },
  VOIDED: { label: 'Voided', tone: 'error' },
  REFUNDED: { label: 'Refunded', tone: 'neutral' },
};

export function FintechSaleStatusBadge({ status }: { status: SaleStatus }) {
  const m = SALE_STATUS_MAP[status];
  return <FintechBadge tone={m.tone}>{m.label}</FintechBadge>;
}

export function FintechStockBadge({ status }: { status: StockStatus }) {
  if (status === 'OUT_OF_STOCK') return <FintechBadge tone="error">Out of Stock</FintechBadge>;
  if (status === 'LOW_STOCK') return <FintechBadge tone="warning">Low Stock</FintechBadge>;
  return <FintechBadge tone="success">In Stock</FintechBadge>;
}

const BTN_VARIANTS = {
  primary: 'border border-[#38BDF8] bg-[#38BDF8] text-[#0B0F14] font-semibold hover:bg-[#38BDF8]/90 active:bg-[#0EA5E9]',
  secondary: 'border border-[#273442] bg-[#1B2633] text-[#F1F5F9] font-medium hover:border-[#38BDF8]/60 hover:bg-[#223041] active:bg-[#273442]',
  ghost: 'border border-transparent bg-transparent text-[#94A3B8] font-medium hover:bg-[#1B2633] hover:text-[#F1F5F9]',
  danger: 'border border-[#EF4444] bg-[#EF4444] text-white font-semibold hover:bg-[#DC2636] active:bg-[#B91C1C]',
  dangerSoft: 'border border-[#EF4444]/40 bg-[#EF4444]/12 text-[#F87171] font-medium hover:bg-[#EF4444] hover:text-white',
} as const;

const BTN_SIZES = {
  sm: 'h-9 px-3 text-xs rounded-xl',
  md: 'h-10 px-4 text-sm rounded-xl',
  lg: 'h-11 px-5 text-sm rounded-xl',
  xl: 'h-14 px-6 text-base rounded-xl',
} as const;

export function fintechBtnClass(
  variant: keyof typeof BTN_VARIANTS = 'primary',
  size: keyof typeof BTN_SIZES = 'md',
  className?: string,
) {
  return cn(
    'inline-flex items-center justify-center whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#38BDF8]/70 disabled:pointer-events-none disabled:opacity-40',
    BTN_VARIANTS[variant],
    BTN_SIZES[size],
    className,
  );
}

export function FintechButton({
  variant = 'primary',
  size = 'md',
  className,
  type = 'button',
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: keyof typeof BTN_VARIANTS;
  size?: keyof typeof BTN_SIZES;
}) {
  return <button type={type} className={fintechBtnClass(variant, size, className)} {...props} />;
}

export const FintechInput = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(
  ({ className, ...props }, ref) => (
    <input
      ref={ref}
      className={cn(
        'flex h-11 w-full rounded-xl border border-[#273442] bg-[#0B0F14] px-3.5 py-2 text-sm text-[#F1F5F9] placeholder:text-[#94A3B8]/65 focus-visible:border-[#38BDF8] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#38BDF8]/30 disabled:cursor-not-allowed disabled:opacity-45',
        className,
      )}
      {...props}
    />
  ),
);
FintechInput.displayName = 'FintechInput';

export const FintechSelect = forwardRef<HTMLSelectElement, SelectHTMLAttributes<HTMLSelectElement>>(
  ({ className, ...props }, ref) => (
    <select
      ref={ref}
      className={cn(
        'flex h-11 w-full rounded-xl border border-[#273442] bg-[#0B0F14] px-3.5 py-2 text-sm text-[#F1F5F9] focus-visible:border-[#38BDF8] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#38BDF8]/30 disabled:cursor-not-allowed disabled:opacity-45',
        className,
      )}
      {...props}
    />
  ),
);
FintechSelect.displayName = 'FintechSelect';

export const FintechTable = ({ className, ...p }: TableHTMLAttributes<HTMLTableElement>) => (
  <div className="w-full overflow-x-auto">
    <table className={cn('w-full caption-bottom text-sm', className)} {...p} />
  </div>
);

export const FintechTHead = ({ className, ...p }: HTMLAttributes<HTMLTableSectionElement>) => (
  <thead className={cn('border-b border-[#273442] bg-[#1B2633]/80', className)} {...p} />
);

export const FintechTBody = ({ className, ...p }: HTMLAttributes<HTMLTableSectionElement>) => (
  <tbody className={cn('divide-y divide-[#273442]', className)} {...p} />
);

export const FintechTR = ({ className, ...p }: HTMLAttributes<HTMLTableRowElement>) => (
  <tr className={cn('transition-colors hover:bg-[#1B2633]/55', className)} {...p} />
);

export const FintechTH = ({ className, ...p }: ThHTMLAttributes<HTMLTableCellElement>) => (
  <th className={cn('h-11 px-4 text-left text-[11px] font-semibold uppercase tracking-wider text-[#94A3B8]', className)} {...p} />
);

export const FintechTD = ({ className, ...p }: TdHTMLAttributes<HTMLTableCellElement>) => (
  <td className={cn('px-4 py-3 align-middle text-[#F1F5F9]', className)} {...p} />
);

/** Dark Mode Fintech modal scoped strictly to Cashier POS workflows (keeps shared ui/dialog untouched). */
export function FintechDialog({
  open,
  onOpenChange,
  title,
  description,
  wide,
  children,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  title: string;
  description?: string;
  wide?: boolean;
  children: ReactNode;
}) {
  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-black/75 backdrop-blur-[2px] print:hidden" />
        <DialogPrimitive.Content
          className={cn(
            'fixed left-1/2 top-1/2 z-50 max-h-[90vh] w-[calc(100%-2rem)] -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-2xl border border-[#273442] bg-[#151D27] p-6 text-[#F1F5F9] shadow-2xl print:static print:max-h-none print:w-full print:max-w-none print:translate-x-0 print:translate-y-0 print:border-0 print:bg-white print:p-0 print:text-black print:shadow-none',
            wide ? 'max-w-2xl' : 'max-w-md',
          )}
        >
          <DialogPrimitive.Title className="text-lg font-semibold tracking-tight text-[#F1F5F9] print:hidden">
            {title}
          </DialogPrimitive.Title>
          <DialogPrimitive.Description className="mt-1 text-sm text-[#94A3B8] print:hidden">
            {description ?? ' '}
          </DialogPrimitive.Description>
          <div className="mt-4 print:mt-0">{children}</div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}

type IconProps = { className?: string };

export const PosIcon = {
  Scan: ({ className }: IconProps) => (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} className={cn('h-4 w-4', className)} aria-hidden="true">
      <path strokeLinecap="round" strokeLinejoin="round" d="M3 7V5a2 2 0 0 1 2-2h2M17 3h2a2 2 0 0 1 2 2v2M21 17v2a2 2 0 0 1-2 2h-2M7 21H5a2 2 0 0 1-2-2v-2M7 8v8M11 8v8M15 8v8M17 8v8" />
    </svg>
  ),
  Cart: ({ className }: IconProps) => (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} className={cn('h-4 w-4', className)} aria-hidden="true">
      <path strokeLinecap="round" strokeLinejoin="round" d="M3 4h2l2.4 10.5a1 1 0 0 0 1 .8h9.8a1 1 0 0 0 1-.8L21 7H6" />
      <circle cx="9.5" cy="19.5" r="1.25" />
      <circle cx="17.5" cy="19.5" r="1.25" />
    </svg>
  ),
  Grid: ({ className }: IconProps) => (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} className={cn('h-4 w-4', className)} aria-hidden="true">
      <rect x="3" y="3" width="7" height="7" rx="1.5" />
      <rect x="14" y="3" width="7" height="7" rx="1.5" />
      <rect x="3" y="14" width="7" height="7" rx="1.5" />
      <rect x="14" y="14" width="7" height="7" rx="1.5" />
    </svg>
  ),
  Clock: ({ className }: IconProps) => (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} className={cn('h-4 w-4', className)} aria-hidden="true">
      <circle cx="12" cy="12" r="9" />
      <path strokeLinecap="round" strokeLinejoin="round" d="M12 7v5l3 2" />
    </svg>
  ),
  Cash: ({ className }: IconProps) => (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} className={cn('h-4 w-4', className)} aria-hidden="true">
      <rect x="2" y="6" width="20" height="12" rx="2" />
      <circle cx="12" cy="12" r="2.5" />
      <path strokeLinecap="round" d="M6 12h.01M18 12h.01" />
    </svg>
  ),
  Pause: ({ className }: IconProps) => (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} className={cn('h-4 w-4', className)} aria-hidden="true">
      <rect x="6" y="5" width="4" height="14" rx="1" />
      <rect x="14" y="5" width="4" height="14" rx="1" />
    </svg>
  ),
  Play: ({ className }: IconProps) => (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} className={cn('h-4 w-4', className)} aria-hidden="true">
      <path strokeLinecap="round" strokeLinejoin="round" d="M6 4l13 8-13 8V4z" />
    </svg>
  ),
  Receipt: ({ className }: IconProps) => (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} className={cn('h-4 w-4', className)} aria-hidden="true">
      <path strokeLinecap="round" strokeLinejoin="round" d="M6 3h12v18l-3-2-3 2-3-2-3 2V3z" />
      <path strokeLinecap="round" d="M9 8h6M9 12h6M9 16h4" />
    </svg>
  ),
  Box: ({ className }: IconProps) => (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} className={cn('h-4 w-4', className)} aria-hidden="true">
      <path strokeLinecap="round" strokeLinejoin="round" d="M21 8l-9-5-9 5v8l9 5 9-5V8z" />
      <path strokeLinecap="round" strokeLinejoin="round" d="M3 8l9 5 9-5M12 13v9" />
    </svg>
  ),
  Search: ({ className }: IconProps) => (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} className={cn('h-4 w-4', className)} aria-hidden="true">
      <circle cx="11" cy="11" r="7" />
      <path strokeLinecap="round" d="M20 20l-3.5-3.5" />
    </svg>
  ),
  Tag: ({ className }: IconProps) => (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} className={cn('h-4 w-4', className)} aria-hidden="true">
      <path strokeLinecap="round" strokeLinejoin="round" d="M20 13l-7 7-9-9V4h7l9 9z" />
      <circle cx="7.5" cy="7.5" r="1" fill="currentColor" />
    </svg>
  ),
  Alert: ({ className }: IconProps) => (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} className={cn('h-4 w-4', className)} aria-hidden="true">
      <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v4M12 17h.01" />
      <path strokeLinecap="round" strokeLinejoin="round" d="M10.3 3.9L2.5 17.5A1.8 1.8 0 0 0 4 20h16a1.8 1.8 0 0 0 1.5-2.5L13.7 3.9a1.8 1.8 0 0 0-3.4 0z" />
    </svg>
  ),
  ArrowRight: ({ className }: IconProps) => (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} className={cn('h-4 w-4', className)} aria-hidden="true">
      <path strokeLinecap="round" strokeLinejoin="round" d="M5 12h14M13 6l6 6-6 6" />
    </svg>
  ),
  TrendingUp: ({ className }: IconProps) => (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} className={cn('h-4 w-4', className)} aria-hidden="true">
      <path strokeLinecap="round" strokeLinejoin="round" d="M3 17l6-6 4 4 8-8" />
      <path strokeLinecap="round" strokeLinejoin="round" d="M15 7h6v6" />
    </svg>
  ),
  ShieldCheck: ({ className }: IconProps) => (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} className={cn('h-4 w-4', className)} aria-hidden="true">
      <path strokeLinecap="round" strokeLinejoin="round" d="M12 3l7 3v6c0 4.5-3 7.8-7 9-4-1.2-7-4.5-7-9V6l7-3z" />
      <path strokeLinecap="round" strokeLinejoin="round" d="M9.5 12.5l1.75 1.75L15 10.5" />
    </svg>
  ),
  Sliders: ({ className }: IconProps) => (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} className={cn('h-4 w-4', className)} aria-hidden="true">
      <path strokeLinecap="round" d="M4 7h16M4 17h16" />
      <circle cx="9" cy="7" r="2" />
      <circle cx="15" cy="17" r="2" />
    </svg>
  ),
  History: ({ className }: IconProps) => (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} className={cn('h-4 w-4', className)} aria-hidden="true">
      <path strokeLinecap="round" strokeLinejoin="round" d="M3 12a9 9 0 1 0 3-6.7L3 8" />
      <path strokeLinecap="round" strokeLinejoin="round" d="M3 3v5h5M12 7v5l3 2" />
    </svg>
  ),
  Layers: ({ className }: IconProps) => (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} className={cn('h-4 w-4', className)} aria-hidden="true">
      <path strokeLinecap="round" strokeLinejoin="round" d="M12 3l9 4.5-9 4.5-9-4.5L12 3z" />
      <path strokeLinecap="round" strokeLinejoin="round" d="M3 12l9 4.5 9-4.5M3 16.5L12 21l9-4.5" />
    </svg>
  ),
  Plus: ({ className }: IconProps) => (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} className={cn('h-4 w-4', className)} aria-hidden="true">
      <path strokeLinecap="round" d="M12 5v14M5 12h14" />
    </svg>
  ),
  Users: ({ className }: IconProps) => (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} className={cn('h-4 w-4', className)} aria-hidden="true">
      <circle cx="9" cy="8" r="3.25" />
      <path strokeLinecap="round" d="M3 19c0-2.8 2.7-4.5 6-4.5s6 1.7 6 4.5" />
      <path strokeLinecap="round" d="M16 11a2.75 2.75 0 1 0 0-5.5M17.5 14.8c2 .5 3.5 1.8 3.5 4.2" />
    </svg>
  ),
  Bell: ({ className }: IconProps) => (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} className={cn('h-4 w-4', className)} aria-hidden="true">
      <path strokeLinecap="round" strokeLinejoin="round" d="M6 9a6 6 0 1 1 12 0c0 5 2 6.5 2 6.5H4S6 14 6 9z" />
      <path strokeLinecap="round" d="M10 19a2 2 0 0 0 4 0" />
    </svg>
  ),
  FileText: ({ className }: IconProps) => (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} className={cn('h-4 w-4', className)} aria-hidden="true">
      <path strokeLinecap="round" strokeLinejoin="round" d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8l-5-5z" />
      <path strokeLinecap="round" strokeLinejoin="round" d="M14 3v5h5M9 13h6M9 17h4" />
    </svg>
  ),
  Settings: ({ className }: IconProps) => (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} className={cn('h-4 w-4', className)} aria-hidden="true">
      <circle cx="12" cy="12" r="3" />
      <path strokeLinecap="round" strokeLinejoin="round" d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h.01a1.65 1.65 0 0 0 .99-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51h.01a1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v.01a1.65 1.65 0 0 0 1.51.99H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
    </svg>
  ),
  Download: ({ className }: IconProps) => (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} className={cn('h-4 w-4', className)} aria-hidden="true">
      <path strokeLinecap="round" strokeLinejoin="round" d="M12 3v12m0 0l-4-4m4 4l4-4M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2" />
    </svg>
  ),
  Truck: ({ className }: IconProps) => (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} className={cn('h-4 w-4', className)} aria-hidden="true">
      <path strokeLinecap="round" strokeLinejoin="round" d="M1 4h14v11H1zM15 8h4l4 4v3h-8V8z" />
      <circle cx="5.5" cy="17.5" r="2" />
      <circle cx="18.5" cy="17.5" r="2" />
    </svg>
  ),
  User: ({ className }: IconProps) => (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} className={cn('h-4 w-4', className)} aria-hidden="true">
      <circle cx="12" cy="8" r="3.5" />
      <path strokeLinecap="round" d="M5 20c0-3.3 3.1-5.5 7-5.5s7 2.2 7 5.5" />
    </svg>
  ),
  Lock: ({ className }: IconProps) => (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} className={cn('h-4 w-4', className)} aria-hidden="true">
      <rect x="4" y="11" width="16" height="10" rx="2" />
      <path strokeLinecap="round" d="M8 11V7a4 4 0 0 1 8 0v4" />
    </svg>
  ),
  Eye: ({ className }: IconProps) => (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} className={cn('h-4 w-4', className)} aria-hidden="true">
      <path strokeLinecap="round" strokeLinejoin="round" d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6-10-6-10-6z" />
      <circle cx="12" cy="12" r="2.5" />
    </svg>
  ),
  EyeOff: ({ className }: IconProps) => (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} className={cn('h-4 w-4', className)} aria-hidden="true">
      <path strokeLinecap="round" strokeLinejoin="round" d="M3 3l18 18M10.6 10.6a2.5 2.5 0 0 0 3.5 3.5M9.9 5.2A10.7 10.7 0 0 1 12 5c6.5 0 10 7 10 7a17 17 0 0 1-3.2 4.3M6.6 6.6A16.5 16.5 0 0 0 2 12s3.5 7 10 7c1.6 0 3-.4 4.2-1" />
    </svg>
  ),
};

export const FintechIcon = PosIcon;
