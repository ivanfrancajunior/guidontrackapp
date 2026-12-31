import { useEffect, type ReactNode } from 'react';
import { X } from 'lucide-react';

import { cn } from '@/lib/utils';

/**
 * Casca de diálogo: sheet encostado embaixo no mobile, centralizado no desktop.
 * Fecha com Esc, clique no fundo ou no X; trava o scroll do body enquanto aberto.
 */
export function DialogShell({
  titulo,
  subtitulo,
  onClose,
  children,
  className,
}: {
  titulo: string;
  subtitulo?: ReactNode;
  onClose: () => void;
  children: ReactNode;
  className?: string;
}) {
  useEffect(() => {
    const anterior = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const aoTeclar = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', aoTeclar);
    return () => {
      document.body.style.overflow = anterior;
      window.removeEventListener('keydown', aoTeclar);
    };
  }, [onClose]);

  return (
    <div
      className="anim-fade fixed inset-0 z-40 flex items-end justify-center bg-ink/45 sm:items-center sm:p-4"
      onMouseDown={onClose}
      role="presentation"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={titulo}
        onMouseDown={(e) => e.stopPropagation()}
        className={cn(
          'anim-enter flex max-h-[92vh] w-full flex-col overflow-hidden rounded-t-2xl border border-line bg-surface shadow-2xl shadow-ink/20 sm:max-w-2xl sm:rounded-2xl',
          className,
        )}
      >
        <header className="flex items-start gap-3 border-b border-line px-5 py-4">
          <div className="min-w-0 flex-1">
            <h2 className="truncate text-lg font-semibold tracking-tight text-ink">{titulo}</h2>
            {subtitulo ? <div className="mt-0.5 text-[13px] text-muted">{subtitulo}</div> : null}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar"
            className="-mr-1 -mt-1 rounded-lg p-2 text-muted transition-colors hover:bg-paper hover:text-ink"
          >
            <X className="h-5 w-5" strokeWidth={1.5} />
          </button>
        </header>
        <div className="scroll-slim flex-1 overflow-y-auto px-5 pb-24 pt-4 sm:pb-16">{children}</div>
      </div>
    </div>
  );
}
