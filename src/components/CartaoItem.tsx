import type { DragEvent, KeyboardEvent } from 'react';
import { Phone } from 'lucide-react';

import type { Card } from '@/lib/types';
import { classificarPrazo, dataSP, diasParados, formatarData } from '@/lib/prazo';
import { Badge, textoDias } from './ui/Badge';

export function CartaoItem({
  card,
  hoje,
  onOpen,
  arrastavel = false,
  onDragStart,
  onDragEnd,
}: {
  card: Card;
  hoje: string;
  onOpen: () => void;
  arrastavel?: boolean;
  onDragStart?: (e: DragEvent<HTMLElement>) => void;
  onDragEnd?: () => void;
}) {
  const capa = card.fotos[0];
  const concluido = card.status === 'concluido' && card.data_finalizacao;
  const dias = concluido ? diasParados(card.data_finalizacao as string, hoje) : 0;
  const prazo = classificarPrazo(dias);

  function aoTeclar(e: KeyboardEvent<HTMLElement>) {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      onOpen();
    }
  }

  return (
    <article
      role="button"
      tabIndex={0}
      draggable={arrastavel}
      onDragStart={onDragStart}
      onDragEnd={onDragEnd}
      onClick={onOpen}
      onKeyDown={aoTeclar}
      className="anim-enter group flex cursor-pointer gap-3 rounded-xl border border-line bg-surface p-3 text-left transition-all duration-150 hover:border-line-strong hover:shadow-sm active:scale-[0.995]"
    >
      <div className="h-[72px] w-[72px] shrink-0 overflow-hidden rounded-lg border border-line bg-paper">
        {capa ? (
          <img
            src={`/api/fotos/${capa.id}`}
            alt={`Foto do serviço de ${card.cliente}`}
            loading="lazy"
            draggable={false}
            className="h-full w-full object-cover"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center text-[11px] font-medium text-muted">
            Sem foto
          </div>
        )}
      </div>

      <div className="min-w-0 flex-1">
        <div className="flex items-start gap-2">
          <h3 className="min-w-0 flex-1 truncate text-[15px] font-semibold leading-snug tracking-tight text-ink">
            {card.cliente}
          </h3>
          {concluido ? (
            <Badge tom={prazo}>
              {textoDias(dias)}
              {prazo === 'vencido' ? ' · prazo vencido' : ''}
            </Badge>
          ) : (
            <Badge tom="neutro">Em andamento</Badge>
          )}
        </div>

        <p className="mt-0.5 truncate font-mono text-xs text-muted">
          {card.oes.map((oe) => `O.E. ${oe}`).join(' · ')}
        </p>

        <p className="mt-1 truncate text-[13px] text-ink">{card.servico}</p>

        <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-muted">
          <span className="inline-flex items-center gap-1">
            <Phone className="h-3 w-3" strokeWidth={1.5} />
            {card.telefone}
          </span>
          {concluido ? (
            <span>Pronto em {formatarData(card.data_finalizacao)}</span>
          ) : (
            <span>Entrou em {formatarData(dataSP(card.criado_em))}</span>
          )}
        </div>
      </div>
    </article>
  );
}
