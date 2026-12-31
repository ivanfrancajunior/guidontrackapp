import {
  useCallback,
  useEffect,
  useState,
  type ChangeEvent,
  type ReactNode,
  type SubmitEvent,
} from 'react';
import {
  Archive,
  Calendar,
  Camera,
  Clock,
  MessageCircle,
  Pencil,
  RotateCcw,
  Truck,
  X,
} from 'lucide-react';

import type { Card } from '@/lib/types';
import {
  classificarPrazo,
  dataSP,
  diasParados,
  formatarData,
  formatarDataHora,
  hojeSP,
  mascararData,
} from '@/lib/prazo';
import { telefoneDigitos } from '@/lib/search';
import { redimensionarImagem } from '@/lib/image-client';
import { cn } from '@/lib/utils';
import { CartaoForm } from './CartaoForm';
import { Badge, textoDias } from './ui/Badge';
import { Button } from './ui/Button';
import { DialogShell } from './ui/Dialog';
import { Field, Input } from './ui/Input';

type Painel = 'detalhe' | 'editar' | 'concluir' | 'retirada' | 'arquivar';

export type AcaoInicial = 'detalhe' | 'concluir';

const NOMES_HISTORICO: Record<string, string> = {
  criado: 'Serviço criado',
  concluido: 'Concluído',
  retirada_parcial: 'Retirada parcial',
  arquivado: 'Arquivado',
  desarquivado: 'Desarquivado',
  reaberto: 'Reaberto',
};

function mensagemErro(erro: unknown): string {
  return erro instanceof Error ? erro.message : 'Erro inesperado.';
}

export function CartaoDialog({
  cardId,
  acaoInicial = 'detalhe',
  onClose,
  onChanged,
}: {
  cardId: string;
  acaoInicial?: AcaoInicial;
  onClose: () => void;
  onChanged: () => void;
}) {
  const [card, setCard] = useState<Card | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState<string | null>(null);
  const [painel, setPainel] = useState<Painel>(acaoInicial === 'concluir' ? 'concluir' : 'detalhe');
  const [enviando, setEnviando] = useState(false);
  const [enviandoFoto, setEnviandoFoto] = useState(false);
  const [data, setData] = useState(() => formatarData(hojeSP()));
  const [nota, setNota] = useState('');
  const [motivo, setMotivo] = useState('');

  const carregar = useCallback(async () => {
    try {
      const res = await fetch(`/api/cards/${cardId}`);
      const dados = await res.json().catch(() => null);
      if (!res.ok) throw new Error(dados?.error ?? 'Não foi possível carregar o serviço.');
      setCard(dados.card as Card);
    } catch (err) {
      setErro(mensagemErro(err));
    } finally {
      setCarregando(false);
    }
  }, [cardId]);

  useEffect(() => {
    void carregar();
  }, [carregar]);

  async function chamar(
    url: string,
    options?: { method?: string; body?: unknown },
  ): Promise<Card | null> {
    setErro(null);
    setEnviando(true);
    try {
      const temCorpo = options?.body !== undefined;
      const res = await fetch(url, {
        method: options?.method ?? 'POST',
        headers: temCorpo ? { 'Content-Type': 'application/json' } : undefined,
        body: temCorpo ? JSON.stringify(options?.body) : undefined,
      });
      const dados = await res.json().catch(() => null);
      if (!res.ok) throw new Error(dados?.error ?? 'Não foi possível concluir a ação.');
      const atualizado = dados.card as Card | undefined;
      if (atualizado) setCard(atualizado);
      onChanged();
      return atualizado ?? ({} as Card);
    } catch (err) {
      setErro(mensagemErro(err));
      return null;
    } finally {
      setEnviando(false);
    }
  }

  async function aoSelecionarFotos(e: ChangeEvent<HTMLInputElement>) {
    const arquivos = Array.from(e.target.files ?? []);
    e.target.value = '';
    if (arquivos.length === 0) return;

    setErro(null);
    setEnviandoFoto(true);
    try {
      for (const arquivo of arquivos) {
        const blob = await redimensionarImagem(arquivo);
        const form = new FormData();
        form.append('foto', blob, 'foto.jpg');
        const res = await fetch(`/api/cards/${cardId}/fotos`, { method: 'POST', body: form });
        const dados = await res.json().catch(() => null);
        if (!res.ok) throw new Error(dados?.error ?? 'Não foi possível enviar a foto.');
        setCard(dados.card as Card);
      }
      onChanged();
    } catch (err) {
      setErro(mensagemErro(err));
    } finally {
      setEnviandoFoto(false);
    }
  }

  async function removerFoto(fotoId: string) {
    if (!window.confirm('Remover esta foto?')) return;
    setErro(null);
    setEnviando(true);
    try {
      const res = await fetch(`/api/fotos/${fotoId}`, { method: 'DELETE' });
      const dados = await res.json().catch(() => null);
      if (!res.ok) throw new Error(dados?.error ?? 'Não foi possível remover a foto.');
      await carregar();
      onChanged();
    } catch (err) {
      setErro(mensagemErro(err));
    } finally {
      setEnviando(false);
    }
  }

  async function aoConcluir(e: SubmitEvent<HTMLFormElement>) {
    e.preventDefault();
    const atualizado = await chamar(`/api/cards/${cardId}/concluir`, {
      body: { data_finalizacao: data },
    });
    if (atualizado) setPainel('detalhe');
  }

  async function aoRegistrarRetirada(e: SubmitEvent<HTMLFormElement>) {
    e.preventDefault();
    const atualizado = await chamar(`/api/cards/${cardId}/retirada-parcial`, { body: { nota } });
    if (atualizado) {
      setNota('');
      setPainel('detalhe');
    }
  }

  async function aoArquivar(e: SubmitEvent<HTMLFormElement>) {
    e.preventDefault();
    const atualizado = await chamar(`/api/cards/${cardId}/arquivar`, { body: { motivo } });
    if (atualizado) onClose();
  }

  async function aoReabrir() {
    if (
      !window.confirm(
        `Reabrir o serviço de ${card?.cliente ?? ''}? A data de finalização será limpa e o serviço volta para Em andamento.`,
      )
    ) {
      return;
    }
    const atualizado = await chamar(`/api/cards/${cardId}/reabrir`);
    if (atualizado) setPainel('detalhe');
  }

  async function aoDesarquivar() {
    const atualizado = await chamar(`/api/cards/${cardId}/desarquivar`);
    if (atualizado) onClose();
  }

  const titulo = painel === 'editar' ? 'Editar serviço' : (card?.cliente ?? 'Serviço');
  const subtitulo = card ? card.oes.map((oe) => `O.E. ${oe}`).join(' · ') : undefined;

  return (
    <DialogShell titulo={titulo} subtitulo={subtitulo} onClose={onClose}>
      {erro ? (
        <p
          role="alert"
          className="mb-4 rounded-lg border border-danger/25 bg-danger-soft px-3 py-2 text-[13px] text-danger"
        >
          {erro}
        </p>
      ) : null}

      {carregando ? (
        <p className="py-10 text-center text-sm text-muted">Carregando serviço…</p>
      ) : !card ? (
        <div className="flex flex-col items-center gap-3 py-10 text-center">
          <p className="text-sm text-muted">Não foi possível abrir este serviço.</p>
          <Button variant="outline" onClick={onClose}>
            Fechar
          </Button>
        </div>
      ) : painel === 'editar' ? (
        <CartaoForm
          card={card}
          onCancel={() => setPainel('detalhe')}
          onSaved={(atualizado) => {
            setCard(atualizado);
            setPainel('detalhe');
            onChanged();
          }}
        />
      ) : (
        <DetalheCartao
          card={card}
          painel={painel}
          enviando={enviando}
          enviandoFoto={enviandoFoto}
          data={data}
          nota={nota}
          motivo={motivo}
          setData={setData}
          setNota={setNota}
          setMotivo={setMotivo}
          setPainel={setPainel}
          setErro={setErro}
          aoSelecionarFotos={aoSelecionarFotos}
          removerFoto={removerFoto}
          aoConcluir={aoConcluir}
          aoRegistrarRetirada={aoRegistrarRetirada}
          aoArquivar={aoArquivar}
          aoReabrir={aoReabrir}
          aoDesarquivar={aoDesarquivar}
        />
      )}
    </DialogShell>
  );
}

function DetalheCartao({
  card,
  painel,
  enviando,
  enviandoFoto,
  data,
  nota,
  motivo,
  setData,
  setNota,
  setMotivo,
  setPainel,
  setErro,
  aoSelecionarFotos,
  removerFoto,
  aoConcluir,
  aoRegistrarRetirada,
  aoArquivar,
  aoReabrir,
  aoDesarquivar,
}: {
  card: Card;
  painel: Painel;
  enviando: boolean;
  enviandoFoto: boolean;
  data: string;
  nota: string;
  motivo: string;
  setData: (v: string) => void;
  setNota: (v: string) => void;
  setMotivo: (v: string) => void;
  setPainel: (p: Painel) => void;
  setErro: (e: string | null) => void;
  aoSelecionarFotos: (e: ChangeEvent<HTMLInputElement>) => void;
  removerFoto: (id: string) => void;
  aoConcluir: (e: SubmitEvent<HTMLFormElement>) => void;
  aoRegistrarRetirada: (e: SubmitEvent<HTMLFormElement>) => void;
  aoArquivar: (e: SubmitEvent<HTMLFormElement>) => void;
  aoReabrir: () => void;
  aoDesarquivar: () => void;
}) {
  const hoje = hojeSP();
  const concluido = card.status === 'concluido' && card.data_finalizacao;
  const dias = concluido ? diasParados(card.data_finalizacao as string, hoje) : 0;
  const prazo = classificarPrazo(dias);
  const digitos = telefoneDigitos(card.telefone);
  const linkWhats = digitos.length >= 10 ? `https://wa.me/55${digitos}` : null;

  function abrirPainel(p: Painel) {
    setErro(null);
    setPainel(p);
  }

  const campos: { rotulo: string; valor: ReactNode }[] = [
    { rotulo: 'Cliente', valor: card.cliente },
    {
      rotulo: 'Telefone',
      valor: linkWhats ? (
        <a
          href={linkWhats}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 font-medium text-ink underline decoration-line-strong underline-offset-2 transition-colors hover:decoration-ink"
        >
          {card.telefone}
          <MessageCircle className="h-3.5 w-3.5" strokeWidth={1.5} />
        </a>
      ) : (
        card.telefone
      ),
    },
    { rotulo: 'Serviço', valor: card.servico },
  ];
  if (card.itens) campos.push({ rotulo: 'Itens / descrição', valor: card.itens });
  if (card.modelo) campos.push({ rotulo: 'Modelo', valor: card.modelo });
  if (card.aro_tala) campos.push({ rotulo: 'Aro x Tala', valor: card.aro_tala });
  if (card.responsavel) campos.push({ rotulo: 'Responsável', valor: card.responsavel });
  if (card.observacao) campos.push({ rotulo: 'Observação', valor: card.observacao });

  return (
    <div className="flex flex-col gap-5">
      {/* Fotos */}
      <section aria-label="Fotos" className="flex flex-col gap-2">
        {card.fotos.length > 0 ? (
          <div className="overflow-hidden rounded-xl border border-line bg-paper">
            <img
              src={`/api/fotos/${card.fotos[0].id}`}
              alt={`Foto principal do serviço de ${card.cliente}`}
              className="mx-auto max-h-[300px] w-full object-contain"
            />
          </div>
        ) : null}
        <div className="flex flex-wrap items-center gap-2">
          {card.fotos.map((foto, indice) => (
            <div key={foto.id} className="relative">
              <img
                src={`/api/fotos/${foto.id}`}
                alt={`Foto ${indice + 1} do serviço de ${card.cliente}`}
                className="h-16 w-16 rounded-lg border border-line object-cover"
              />
              <button
                type="button"
                onClick={() => removerFoto(foto.id)}
                disabled={enviando}
                aria-label={`Remover foto ${indice + 1}`}
                className="absolute -right-1.5 -top-1.5 flex h-5 w-5 items-center justify-center rounded-full border border-line bg-surface text-muted shadow-sm transition-colors hover:text-danger"
              >
                <X className="h-3 w-3" strokeWidth={2} />
              </button>
            </div>
          ))}
          <label
            className={cn(
              'inline-flex h-16 cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-dashed border-line-strong bg-paper px-3 text-xs font-medium text-muted transition-colors hover:border-ink hover:text-ink',
              enviandoFoto && 'pointer-events-none opacity-60',
            )}
          >
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              multiple
              className="sr-only"
              onChange={aoSelecionarFotos}
              disabled={enviandoFoto}
            />
            <Camera className="h-4 w-4" strokeWidth={1.5} />
            {enviandoFoto ? 'Enviando…' : 'Adicionar foto'}
          </label>
        </div>
        <p className="text-xs leading-relaxed text-muted">
          {card.fotos.length === 0
            ? card.status === 'concluido'
              ? 'Serviço concluído sem foto. Use "Adicionar foto" para anexar a foto do item.'
              : 'A primeira foto é obrigatória para concluir o serviço.'
            : 'A primeira foto é a principal do serviço.'}
        </p>
      </section>

      {/* Status e ações */}
      <section aria-label="Status e ações" className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-2 text-[13px] text-muted">
          {card.status === 'em_andamento' ? (
            <>
              <Badge tom="neutro">Em andamento</Badge>
              <span className="inline-flex items-center gap-1">
                <Clock className="h-3.5 w-3.5" strokeWidth={1.5} />
                Desde {formatarData(dataSP(card.criado_em))}
              </span>
            </>
          ) : null}
          {concluido ? (
            <>
              <Badge tom={prazo}>
                {textoDias(dias)}
                {prazo === 'vencido' ? ' · prazo vencido' : ''}
              </Badge>
              <span className="inline-flex items-center gap-1">
                <Calendar className="h-3.5 w-3.5" strokeWidth={1.5} />
                Pronto em {formatarData(card.data_finalizacao)}
              </span>
            </>
          ) : null}
          {card.status === 'arquivado' ? (
            <>
              <Badge tom="neutro">Arquivado</Badge>
              {card.arquivado_em ? (
                <span className="inline-flex items-center gap-1">
                  <Archive className="h-3.5 w-3.5" strokeWidth={1.5} />
                  Arquivado em {formatarDataHora(card.arquivado_em)}
                </span>
              ) : null}
            </>
          ) : null}
        </div>

        {card.status === 'arquivado' && card.motivo_arquivo ? (
          <p className="rounded-lg border border-line bg-paper px-3 py-2 text-[13px] text-ink">
            <span className="font-medium text-muted">Motivo: </span>
            {card.motivo_arquivo}
          </p>
        ) : null}

        {painel === 'detalhe' ? (
          <div className="flex flex-wrap gap-2">
            {card.status === 'em_andamento' ? (
              <>
                <Button onClick={() => abrirPainel('concluir')}>
                  <Calendar className="h-4 w-4" strokeWidth={1.5} />
                  Concluir
                </Button>
                <Button variant="outline" onClick={() => abrirPainel('editar')}>
                  <Pencil className="h-4 w-4" strokeWidth={1.5} />
                  Editar
                </Button>
                <Button variant="ghost" onClick={() => abrirPainel('arquivar')}>
                  <Archive className="h-4 w-4" strokeWidth={1.5} />
                  Arquivar
                </Button>
              </>
            ) : null}
            {card.status === 'concluido' ? (
              <>
                <Button onClick={() => abrirPainel('retirada')}>
                  <Truck className="h-4 w-4" strokeWidth={1.5} />
                  Retirada parcial
                </Button>
                <Button variant="outline" onClick={() => abrirPainel('editar')}>
                  <Pencil className="h-4 w-4" strokeWidth={1.5} />
                  Editar
                </Button>
                <Button variant="outline" onClick={aoReabrir} disabled={enviando}>
                  <RotateCcw className="h-4 w-4" strokeWidth={1.5} />
                  Reabrir
                </Button>
                <Button variant="ghost" onClick={() => abrirPainel('arquivar')}>
                  <Archive className="h-4 w-4" strokeWidth={1.5} />
                  Arquivar
                </Button>
              </>
            ) : null}
            {card.status === 'arquivado' ? (
              <Button onClick={aoDesarquivar} disabled={enviando}>
                <RotateCcw className="h-4 w-4" strokeWidth={1.5} />
                Desarquivar
              </Button>
            ) : null}
          </div>
        ) : null}

        {painel === 'concluir' ? (
          <form
            onSubmit={aoConcluir}
            className="flex flex-col gap-3 rounded-xl border border-line bg-paper/70 p-4"
          >
            <p className="text-sm font-semibold text-ink">Concluir serviço</p>
            {card.fotos.length === 0 ? (
              <p className="rounded-lg border border-warn/25 bg-warn-soft px-3 py-2 text-[13px] text-warn">
                Adicione pelo menos uma foto acima antes de concluir.
              </p>
            ) : null}
            <Field
              label="Data de finalização"
              htmlFor="data-finalizacao"
              required
              hint="Formato DD-MM-AAAA. O prazo de 90 dias conta a partir desta data."
            >
              <Input
                id="data-finalizacao"
                value={data}
                onChange={(e) => setData(mascararData(e.target.value))}
                placeholder="dd-mm-aaaa"
                inputMode="numeric"
                autoComplete="off"
                className="max-w-44 font-mono"
              />
            </Field>
            <div className="flex flex-wrap gap-2">
              <Button type="submit" disabled={enviando || card.fotos.length === 0}>
                {enviando ? 'Concluindo…' : 'Marcar como concluído'}
              </Button>
              <Button
                variant="ghost"
                onClick={() => abrirPainel('detalhe')}
                disabled={enviando}
              >
                Voltar
              </Button>
            </div>
          </form>
        ) : null}

        {painel === 'retirada' ? (
          <form
            onSubmit={aoRegistrarRetirada}
            className="flex flex-col gap-3 rounded-xl border border-line bg-paper/70 p-4"
          >
            <p className="text-sm font-semibold text-ink">Retirada parcial</p>
            <Field
              label="Nota (opcional)"
              htmlFor="nota-retirada"
              hint="Só registra no histórico. O serviço continua na loja até a retirada total."
            >
              <Input
                id="nota-retirada"
                value={nota}
                onChange={(e) => setNota(e.target.value)}
                placeholder="Ex.: Levou 1 das 2 rodas"
                autoComplete="off"
              />
            </Field>
            <div className="flex flex-wrap gap-2">
              <Button type="submit" disabled={enviando}>
                {enviando ? 'Registrando…' : 'Registrar retirada parcial'}
              </Button>
              <Button
                variant="ghost"
                onClick={() => abrirPainel('detalhe')}
                disabled={enviando}
              >
                Voltar
              </Button>
            </div>
          </form>
        ) : null}

        {painel === 'arquivar' ? (
          <form
            onSubmit={aoArquivar}
            className="flex flex-col gap-3 rounded-xl border border-line bg-paper/70 p-4"
          >
            <p className="text-sm font-semibold text-ink">Arquivar serviço</p>
            <Field
              label="Motivo (opcional)"
              htmlFor="motivo-arquivo"
              hint="O serviço sai do quadro e vai para Arquivados. Dá para desarquivar depois."
            >
              <Input
                id="motivo-arquivo"
                value={motivo}
                onChange={(e) => setMotivo(e.target.value)}
                placeholder="Ex.: Retirado, descartado, cliente desistiu…"
                autoComplete="off"
              />
            </Field>
            <div className="flex flex-wrap gap-2">
              <Button type="submit" disabled={enviando}>
                {enviando ? 'Arquivando…' : 'Arquivar serviço'}
              </Button>
              <Button
                variant="ghost"
                onClick={() => abrirPainel('detalhe')}
                disabled={enviando}
              >
                Voltar
              </Button>
            </div>
          </form>
        ) : null}
      </section>

      {/* Dados */}
      <section aria-label="Dados do serviço">
        <dl className="grid grid-cols-1 gap-x-5 gap-y-3 sm:grid-cols-2">
          {campos.map((campo) => (
            <div key={campo.rotulo} className={cn(campo.rotulo === 'Observação' || campo.rotulo === 'Itens / descrição' ? 'sm:col-span-2' : '')}>
              <dt className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted">
                {campo.rotulo}
              </dt>
              <dd className="mt-0.5 whitespace-pre-line text-sm text-ink">{campo.valor}</dd>
            </div>
          ))}
        </dl>
      </section>

      {/* Histórico */}
      <section aria-label="Histórico">
        <h3 className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted">
          Histórico
        </h3>
        <ol className="mt-2 flex flex-col gap-2 border-l-2 border-line pl-3">
          {[...card.historico].reverse().map((item) => (
            <li key={item.id} className="relative text-[13px]">
              <span className="font-medium text-ink">
                {NOMES_HISTORICO[item.tipo] ?? item.tipo}
              </span>
              <span className="ml-2 text-xs text-muted">{formatarDataHora(item.criado_em)}</span>
              {item.nota ? <p className="mt-0.5 text-muted">{item.nota}</p> : null}
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}
