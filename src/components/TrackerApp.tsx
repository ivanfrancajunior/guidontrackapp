import { useCallback, useMemo, useState, type DragEvent } from 'react';
import { Plus, Search, TriangleAlert } from 'lucide-react';

import type { Card, CardsPorStatus } from '@/lib/types';
import { diasParados, PRAZO_MAXIMO_DIAS } from '@/lib/prazo';
import { cartaoCombina } from '@/lib/search';
import { cn } from '@/lib/utils';
import { CartaoDialog, type AcaoInicial } from './CartaoDialog';
import { CartaoForm } from './CartaoForm';
import { CartaoItem } from './CartaoItem';
import { Button } from './ui/Button';
import { DialogShell } from './ui/Dialog';
import { Input } from './ui/Input';

type Dialogo =
  | { tipo: 'novo' }
  | { tipo: 'card'; id: string; acaoInicial?: AcaoInicial }
  | null;

type AbaMobile = 'concluido' | 'em_andamento';

/** O quadro só recebe Em andamento e Concluídos; arquivados ficam em /arquivados. */
type ListaQuadro = Pick<CardsPorStatus, 'em_andamento' | 'concluido'>;

function mensagemErro(erro: unknown): string {
  return erro instanceof Error ? erro.message : 'Erro inesperado.';
}

export function TrackerApp({
  initial,
  hoje,
}: {
  initial: ListaQuadro;
  hoje: string;
}) {
  const [dados, setDados] = useState<ListaQuadro>(initial);
  const [busca, setBusca] = useState('');
  const [filtroVencidos, setFiltroVencidos] = useState(false);
  const [aba, setAba] = useState<AbaMobile>('concluido');
  const [dialogo, setDialogo] = useState<Dialogo>(null);
  const [erroLista, setErroLista] = useState<string | null>(null);
  const [arrastandoId, setArrastandoId] = useState<string | null>(null);
  const [colunaSobre, setColunaSobre] = useState<'em_andamento' | 'concluido' | null>(null);

  const recarregar = useCallback(async () => {
    try {
      const res = await fetch('/api/cards');
      const corpo = await res.json().catch(() => null);
      if (!res.ok) throw new Error(corpo?.error ?? 'Não foi possível atualizar a lista.');
      setDados(corpo as ListaQuadro);
      setErroLista(null);
    } catch (err) {
      setErroLista(mensagemErro(err));
    }
  }, []);

  const fecharDialogo = useCallback(() => setDialogo(null), []);

  const vencidos = useMemo(
    () =>
      dados.concluido.filter(
        (card) =>
          cartaoCombina(card, busca) &&
          card.data_finalizacao !== null &&
          diasParados(card.data_finalizacao, hoje) >= PRAZO_MAXIMO_DIAS,
      ),
    [dados.concluido, busca, hoje],
  );

  const emAndamento = useMemo(
    () => dados.em_andamento.filter((card) => cartaoCombina(card, busca)),
    [dados.em_andamento, busca],
  );

  const concluidos = useMemo(() => {
    const base = dados.concluido.filter((card) => cartaoCombina(card, busca));
    if (!filtroVencidos) return base;
    return base.filter(
      (card) =>
        card.data_finalizacao !== null &&
        diasParados(card.data_finalizacao, hoje) >= PRAZO_MAXIMO_DIAS,
    );
  }, [dados.concluido, busca, filtroVencidos, hoje]);

  function alternarVencidos() {
    setFiltroVencidos((atual) => !atual);
    setAba('concluido');
  }

  async function reabrirPorArrasto(card: Card) {
    if (
      !window.confirm(
        `Reabrir o serviço de ${card.cliente}? A data de finalização será limpa e o serviço volta para Em andamento.`,
      )
    ) {
      return;
    }
    try {
      const res = await fetch(`/api/cards/${card.id}/reabrir`, { method: 'POST' });
      const corpo = await res.json().catch(() => null);
      if (!res.ok) throw new Error(corpo?.error ?? 'Não foi possível reabrir o serviço.');
      await recarregar();
    } catch (err) {
      setErroLista(mensagemErro(err));
    }
  }

  function aoSoltar(status: 'em_andamento' | 'concluido') {
    setColunaSobre(null);
    const id = arrastandoId;
    setArrastandoId(null);
    if (!id) return;
    const card = [...dados.em_andamento, ...dados.concluido].find((c) => c.id === id);
    if (!card || card.status === status) return;
    if (status === 'concluido') {
      setDialogo({ tipo: 'card', id, acaoInicial: 'concluir' });
      return;
    }
    void reabrirPorArrasto(card);
  }

  function propsArrasto(card: Card) {
    return {
      arrastavel: true as const,
      onDragStart: (e: DragEvent<HTMLElement>) => {
        setArrastandoId(card.id);
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('text/plain', card.id);
      },
      onDragEnd: () => {
        setArrastandoId(null);
        setColunaSobre(null);
      },
    };
  }

  function renderColuna(status: 'em_andamento' | 'concluido', itens: Card[]) {
    const titulo = status === 'em_andamento' ? 'Em andamento' : 'Concluídos';
    const vazio = status === 'em_andamento'
      ? 'Nenhum serviço em andamento.'
      : filtroVencidos
        ? 'Nenhum serviço vencido.'
        : 'Nenhum serviço concluído na loja.';
    return (
      <section
        aria-label={titulo}
        onDragOver={(e) => {
          if (!arrastandoId) return;
          e.preventDefault();
          e.dataTransfer.dropEffect = 'move';
          setColunaSobre(status);
        }}
        onDragLeave={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
            setColunaSobre((atual) => (atual === status ? null : atual));
          }
        }}
        onDrop={(e) => {
          e.preventDefault();
          aoSoltar(status);
        }}
        className={cn(
          'flex flex-col gap-3 rounded-2xl border border-transparent p-1 transition-colors lg:min-h-[280px]',
          colunaSobre === status && 'border-brand-strong bg-brand-soft/40',
        )}
      >
        <header className="flex items-center justify-between gap-2 px-1">
          <h2 className="text-sm font-semibold tracking-tight text-ink">{titulo}</h2>
          <span className="rounded-full border border-line bg-surface px-2 py-0.5 text-xs font-medium text-muted">
            {itens.length}
          </span>
        </header>
        {itens.length === 0 ? (
          <p className="rounded-xl border border-dashed border-line bg-surface/60 px-4 py-8 text-center text-[13px] text-muted">
            {vazio}
          </p>
        ) : (
          itens.map((card) => (
            <CartaoItem
              key={card.id}
              card={card}
              hoje={hoje}
              arrastavel={propsArrasto(card).arrastavel}
              onDragStart={propsArrasto(card).onDragStart}
              onDragEnd={propsArrasto(card).onDragEnd}
              onOpen={() => setDialogo({ tipo: 'card', id: card.id })}
            />
          ))
        )}
      </section>
    );
  }

  const botaoNovo = (
    <Button onClick={() => setDialogo({ tipo: 'novo' })}>
      <Plus className="h-4 w-4" strokeWidth={1.75} />
      Novo serviço
    </Button>
  );

  return (
    <div className="flex flex-col gap-4">
      {/* Barra de busca e filtros */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted"
            strokeWidth={1.5}
            aria-hidden="true"
          />
          <Input
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            placeholder="Buscar por cliente, telefone, O.E., modelo ou serviço"
            aria-label="Buscar serviços"
            className="pl-9"
            autoComplete="off"
          />
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={alternarVencidos}
            aria-pressed={filtroVencidos}
            className={cn(
              'inline-flex h-10 shrink-0 items-center gap-1.5 rounded-lg border px-3 text-[13px] font-medium transition-colors',
              filtroVencidos
                ? 'border-ink bg-brand text-ink'
                : 'border-line-strong bg-surface text-ink hover:bg-paper',
            )}
          >
            <TriangleAlert className="h-4 w-4" strokeWidth={1.5} />
            Vencidos{vencidos.length > 0 ? ` (${vencidos.length})` : ''}
          </button>
          <div className="hidden sm:block">{botaoNovo}</div>
        </div>
      </div>

      {erroLista ? (
        <p
          role="alert"
          className="rounded-lg border border-danger/25 bg-danger-soft px-3 py-2 text-[13px] text-danger"
        >
          {erroLista}
        </p>
      ) : null}

      {/* Abas no mobile */}
      <div
        role="tablist"
        aria-label="Status dos serviços"
        className="grid grid-cols-2 gap-1 rounded-xl border border-line bg-surface p-1 lg:hidden"
      >
        {(
          [
            { id: 'concluido', rotulo: 'Concluídos', itens: concluidos.length },
            { id: 'em_andamento', rotulo: 'Em andamento', itens: emAndamento.length },
          ] as const
        ).map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={aba === item.id}
            onClick={() => setAba(item.id)}
            className={cn(
              'flex h-9 items-center justify-center gap-1.5 rounded-lg border text-[13px] transition-colors',
              aba === item.id
                ? 'border-ink bg-brand font-semibold text-ink'
                : 'border-transparent font-medium text-muted hover:text-ink',
            )}
          >
            {item.rotulo}
            <span className="text-xs opacity-70">({item.itens})</span>
          </button>
        ))}
      </div>

      {/* Lista no mobile */}
      <div className="lg:hidden">
        {aba === 'concluido'
          ? renderColuna('concluido', concluidos)
          : renderColuna('em_andamento', emAndamento)}
      </div>

      {/* Quadro no desktop */}
      <div className="hidden gap-5 lg:grid lg:grid-cols-2">
        {renderColuna('em_andamento', emAndamento)}
        {renderColuna('concluido', concluidos)}
      </div>

      {/* Botão flutuante no mobile */}
      <Button
        onClick={() => setDialogo({ tipo: 'novo' })}
        className="fixed bottom-5 left-4 z-20 h-12 rounded-full px-5 shadow-lg shadow-ink/20 sm:hidden"
      >
        <Plus className="h-4 w-4" strokeWidth={1.75} />
        Novo serviço
      </Button>

      {dialogo?.tipo === 'novo' ? (
        <DialogShell
          titulo="Novo serviço"
          subtitulo="Cliente, telefone, serviço e pelo menos uma O.E."
          onClose={fecharDialogo}
        >
          <CartaoForm
            onCancel={fecharDialogo}
            onSaved={(card) => {
              void recarregar();
              setDialogo({ tipo: 'card', id: card.id });
            }}
          />
        </DialogShell>
      ) : null}

      {dialogo?.tipo === 'card' ? (
        <CartaoDialog
          key={dialogo.id}
          cardId={dialogo.id}
          acaoInicial={dialogo.acaoInicial}
          onClose={fecharDialogo}
          onChanged={recarregar}
        />
      ) : null}
    </div>
  );
}
