'use client';

import { useState } from 'react';
import { Input } from '@/components/ui/input';
import { Product, useProductSearch } from '@/hooks/use-products';

/**
 * Type a name or scan a barcode, then click a result (or press Enter to take the first one).
 * Scanners behave like a keyboard that types the code and presses Enter.
 */
export function ProductPicker({ onPick, placeholder = 'Search or scan a product…', autoFocus }: {
  onPick: (p: Product) => void; placeholder?: string; autoFocus?: boolean;
}) {
  const [term, setTerm] = useState('');
  const { data, isFetching } = useProductSearch(term);
  const results = data?.items ?? [];

  function pick(p: Product) {
    onPick(p);
    setTerm('');
  }

  return (
    <div className="relative">
      <Input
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
        <ul className="absolute z-20 mt-1 max-h-72 w-full overflow-auto rounded-md border bg-background shadow-md">
          {isFetching && results.length === 0 && <li className="px-3 py-2 text-sm text-muted-foreground">Searching…</li>}
          {!isFetching && results.length === 0 && <li className="px-3 py-2 text-sm text-muted-foreground">No product found</li>}
          {results.map((p) => (
            <li key={p.id}>
              <button type="button" className="flex w-full items-center justify-between px-3 py-2 text-left text-sm hover:bg-accent" onClick={() => pick(p)}>
                <span>
                  <span className="font-medium">{p.name}</span>
                  <span className="ml-2 text-xs text-muted-foreground">{p.barcode ?? p.sku}</span>
                </span>
                <span className="text-xs text-muted-foreground">{p.stockQty} {p.unit}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
