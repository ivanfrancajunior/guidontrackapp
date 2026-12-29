import type { ReactNode } from 'react';

import type { PrazoStatus } from '@/lib/prazo';
import { cn } from '@/lib/utils';

export type BadgeTom = PrazoStatus | 'neutro' | 'marca';

const TONS: Record<BadgeTom, string> = {
  ok: 'border-ok/20 bg-ok-soft text-ok',
  warn: 'border-warn/20 bg-warn-soft text-warn',
  vencido: 'border-danger/25 bg-danger-soft text-danger',
  neutro: 'border-line bg-paper text-muted',
  marca: 'border-ink bg-brand text-ink',
};

export function Badge({
  tom = 'neutro',
  className,
  children,
}: {
  tom?: BadgeTom;
  className?: string;
  children: ReactNode;
}) {
  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold leading-tight',
        TONS[tom],
        className,
      )}
    >
      {children}
    </span>
  );
}

/** Texto do selo de dias parados desde a finalização. */
export function textoDias(dias: number): string {
  if (dias <= 0) return 'Pronto hoje';
  if (dias === 1) return '1 dia';
  return `${dias} dias`;
}
