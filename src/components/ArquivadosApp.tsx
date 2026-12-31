import { useCallback, useMemo, useState } from 'react';
import { Archive, Search } from 'lucide-react';

import type { Card } from '@/lib/types';
import { formatarDataHora } from '@/lib/prazo';
import { cartaoCombina } from '@/lib/search';
import { CartaoDialog } from './CartaoDialog';
import { Badge } from './ui/Badge';
import { Input } from './ui/Input';

function mensagemErro(erro: unknown): string {
  return erro instanceof Error ? erro.message : 'Erro inesperado.';
}

export function ArquivadosApp({ initial }: { initial: Card[] }) {
  const [cards, setCards] = useState<Card[]>(initial);
  const [busca, setBusca] = useState('');
  const [selecionadoId, setSelecionadoId] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  const recarregar = useCallback(async () => {
    try {
      const res = await fetch('/api/cards');
      const corpo = await res.json().catch(() => null);
      if (!res.ok) throw new Error(corpo?.error ?? 'Não foi possível atualizar a lista.');
      setCards((corpo as { arquivado: Card[] }).arquivado);
      setErro(null);
    } catch (err) {
      setErro(mensagemErro(err));
    }
  }, []);

  const filtrados = useMemo(
    () => cards.filter((card) => cartaoCombina(card, busca)),
    [cards, busca],
  );

  return (
    <div className="flex flex-col gap-4">
      <div className="relative">
        <Search
          className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted"
          strokeWidth={1.5}
          aria-hidden="true"
        />
        <Input
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
          placeholder="Buscar por cliente, telefone, O.E., modelo ou serviço"
          aria-label="Buscar serviços arquivados"
          className="pl-9"
          autoComplete="off"
        />
      </div>

      {erro ? (
        <p
          role="alert"
          className="rounded-lg border border-danger/25 bg-danger-soft px-3 py-2 text-[13px] text-danger"
        >
          {erro}
        </p>
      ) : null}

      {filtrados.length === 0 ? (
        <p className="rounded-xl border border-dashed border-line bg-surface/60 px-4 py-10 text-center text-sm text-muted">
          {cards.length === 0
            ? 'Nenhum serviço arquivado.'
            : 'Nenhum serviço arquivado encontrado para essa busca.'}
        </p>
      ) : (
        <ul className="flex flex-col gap-2">
          {filtrados.map((card) => (
            <li key={card.id}>
              <button
                type="button"
                onClick={() => setSelecionadoId(card.id)}
                className="anim-enter flex w-full items-start gap-3 rounded-xl border border-line bg-surface p-3 text-left transition-all duration-150 hover:border-line-strong hover:shadow-sm active:scale-[0.995]"
              >
                <div className="flex h-[60px] w-[60px] shrink-0 items-center justify-center overflow-hidden rounded-lg border border-line bg-paper text-muted">
                  {card.fotos[0] ? (
                    <img
                      src={`/api/fotos/${card.fotos[0].id}`}
                      alt={`Foto do serviço de ${card.cliente}`}
                      loading="lazy"
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <Archive className="h-5 w-5" strokeWidth={1.5} />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-start gap-2">
                    <h3 className="min-w-0 flex-1 truncate text-[15px] font-semibold leading-snug tracking-tight text-ink">
                      {card.cliente}
                    </h3>
                    <Badge tom="neutro">Arquivado</Badge>
                  </div>
                  <p className="mt-0.5 truncate font-mono text-xs text-muted">
                    {card.oes.map((oe) => `O.E. ${oe}`).join(' · ')}
                  </p>
                  <p className="mt-1 truncate text-[13px] text-ink">{card.servico}</p>
                  <p className="mt-1 text-xs text-muted">
                    {card.motivo_arquivo ? `${card.motivo_arquivo} · ` : ''}
                    {card.arquivado_em
                      ? `Arquivado em ${formatarDataHora(card.arquivado_em)}`
                      : 'Arquivado'}
                  </p>
                </div>
              </button>
            </li>
          ))}
        </ul>
      )}

      {selecionadoId ? (
        <CartaoDialog
          key={selecionadoId}
          cardId={selecionadoId}
          onClose={() => setSelecionadoId(null)}
          onChanged={recarregar}
        />
      ) : null}
    </div>
  );
}
