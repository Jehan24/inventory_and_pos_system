'use client';

import { useState } from 'react';
import { FintechInput } from '@/components/pos/bento';
import { Input } from '@/components/ui/input';
import { Product, useProductSearch } from '@/hooks/use-products';
import { cn } from '@/lib/utils';

/**
 * Type a name or scan a barcode, then click a result (or press Enter to take the first one).
 * Scanners behave like a keyboard that types the code and presses Enter.
 */
export function ProductPicker({
  onPick,
  placeholder = 'Search or scan a product…',
  autoFocus,
  variant = 'default',
}: {
  onPick: (p: Product) => void;
  placeholder?: string;
  autoFocus?: boolean;
  variant?: 'default' | 'fintech';
}) {
  const [term, setTerm] = useState('');
  const { data, isFetching } = useProductSearch(term);
  const results = data?.items ?? [];
  const isFintech = variant === 'fintech';

  function pick(p: Product) {
    onPick(p);
    setTerm('');
  }

  const InputComponent = isFintech ? FintechInput : Input;

  return (
    <div className="relative">
      <InputComponent
        value={term}
        autoFocus={autoFocus}
        placeholder={placeholder}
        onChange={(e) => setTerm(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            const exact = results.find((r) => r.barcode === term.trim() || r.sku?.toLowerCase() === term.trim().toLowerCase());
            const choice = exact ?? results[0];
            if (choice) pick(choice);
          }
        }}
      />
      {term.trim() && (
        <ul
          className={cn(
            'absolute z-20 mt-1.5 max-h-72 w-full overflow-auto border',
            isFintech
              ? 'rounded-xl border-[#273442] bg-[#151D27] text-[#F1F5F9] shadow-2xl'
              : 'rounded-md bg-background shadow-md',
          )}
        >
          {isFetching && results.length === 0 && (
            <li className={cn('px-3 py-2.5 text-sm', isFintech ? 'text-[#94A3B8]' : 'text-muted-foreground')}>
              Searching…
            </li>
          )}
          {!isFetching && results.length === 0 && (
            <li className={cn('px-3 py-2.5 text-sm', isFintech ? 'text-[#94A3B8]' : 'text-muted-foreground')}>
              No product found
            </li>
          )}
          {results.map((p) => (
            <li key={p.id} className={isFintech ? 'border-b border-[#273442] last:border-b-0' : undefined}>
              <button
                type="button"
                className={cn(
                  'flex w-full items-center justify-between px-3.5 py-2.5 text-left text-sm',
                  isFintech ? 'hover:bg-[#1B2633]' : 'hover:bg-accent',
                )}
                onClick={() => pick(p)}
              >
                <span>
                  <span className="font-medium">{p.name}</span>
                  <span className={cn('ml-2 text-xs', isFintech ? 'text-[#94A3B8]' : 'text-muted-foreground')}>
                    {p.barcode ?? p.sku}
                  </span>
                </span>
                <span className={cn('text-xs tabular-nums', isFintech ? 'text-[#38BDF8]' : 'text-muted-foreground')}>
                  {p.stockQty} {p.unit}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
