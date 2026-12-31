import { useState, type SubmitEvent } from 'react';
import { Plus, X } from 'lucide-react';

import { RESPONSAVEIS } from '@/lib/constants';
import type { Card, CardInput } from '@/lib/types';
import { Button } from './ui/Button';
import { Field, Input, Textarea } from './ui/Input';

const LISTA_RESPONSAVEIS = 'responsaveis-sugeridos';

export function CartaoForm({
  card,
  onSaved,
  onCancel,
}: {
  card?: Card;
  onSaved: (card: Card) => void;
  onCancel: () => void;
}) {
  const [cliente, setCliente] = useState(card?.cliente ?? '');
  const [telefone, setTelefone] = useState(card?.telefone ?? '');
  const [servico, setServico] = useState(card?.servico ?? '');
  const [oes, setOes] = useState<string[]>(card?.oes.length ? [...card.oes, ''] : ['']);
  const [itens, setItens] = useState(card?.itens ?? '');
  const [modelo, setModelo] = useState(card?.modelo ?? '');
  const [aroTala, setAroTala] = useState(card?.aro_tala ?? '');
  const [observacao, setObservacao] = useState(card?.observacao ?? '');
  const [responsavel, setResponsavel] = useState(card?.responsavel ?? '');
  const [erro, setErro] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  function alterarOe(indice: number, valor: string) {
    setOes((atuais) => atuais.map((oe, i) => (i === indice ? valor : oe)));
  }

  function adicionarOe() {
    setOes((atuais) => [...atuais, '']);
  }

  function removerOe(indice: number) {
    setOes((atuais) => atuais.filter((_, i) => i !== indice));
  }

  async function enviar(e: SubmitEvent<HTMLFormElement>) {
    e.preventDefault();
    setErro(null);

    const payload: CardInput = {
      cliente,
      telefone,
      servico,
      oes: oes.map((oe) => oe.trim()).filter(Boolean),
      itens,
      modelo,
      aro_tala: aroTala,
      observacao,
      responsavel,
    };
    if (payload.oes.length === 0) {
      setErro('Informe pelo menos uma O.E.');
      return;
    }

    setEnviando(true);
    try {
      const res = await fetch(card ? `/api/cards/${card.id}` : '/api/cards', {
        method: card ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const dados = await res.json().catch(() => null);
      if (!res.ok) throw new Error(dados?.error ?? 'Não foi possível salvar o serviço.');
      onSaved(dados.card as Card);
    } catch (err) {
      setErro(err instanceof Error ? err.message : 'Erro inesperado ao salvar.');
    } finally {
      setEnviando(false);
    }
  }

  return (
    <form onSubmit={enviar} className="flex flex-col gap-4" noValidate>
      {erro ? (
        <p
          role="alert"
          className="rounded-lg border border-danger/25 bg-danger-soft px-3 py-2 text-[13px] text-danger"
        >
          {erro}
        </p>
      ) : null}

      <Field label="Cliente" htmlFor="cliente" required>
        <Input
          id="cliente"
          value={cliente}
          onChange={(e) => setCliente(e.target.value)}
          placeholder="Nome do cliente"
          autoComplete="off"
          autoFocus
        />
      </Field>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Field label="Telefone" htmlFor="telefone" required>
          <Input
            id="telefone"
            type="tel"
            value={telefone}
            onChange={(e) => setTelefone(e.target.value)}
            placeholder="(21) 99999-9999"
            autoComplete="off"
          />
        </Field>
        <Field label="Serviço" htmlFor="servico" required>
          <Input
            id="servico"
            value={servico}
            onChange={(e) => setServico(e.target.value)}
            placeholder="Pintura, polimento, troca de raios…"
            autoComplete="off"
          />
        </Field>
      </div>

      <div className="flex flex-col gap-1.5">
        <span className="text-[13px] font-medium text-ink">
          O.E.<span className="ml-0.5 text-danger">*</span>
        </span>
        <div className="flex flex-col gap-2">
          {oes.map((oe, indice) => (
            <div key={indice} className="flex items-center gap-2">
              <Input
                value={oe}
                onChange={(e) => alterarOe(indice, e.target.value)}
                placeholder="Número da O.E."
                aria-label={`O.E. ${indice + 1}`}
                className="font-mono uppercase"
                autoComplete="off"
              />
              {oes.length > 1 ? (
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() => removerOe(indice)}
                  aria-label={`Remover O.E. ${indice + 1}`}
                  className="shrink-0 text-muted hover:text-danger"
                >
                  <X className="h-4 w-4" strokeWidth={1.5} />
                </Button>
              ) : null}
            </div>
          ))}
        </div>
        <div>
          <Button variant="ghost" size="sm" onClick={adicionarOe} className="-ml-2 text-muted">
            <Plus className="h-4 w-4" strokeWidth={1.5} />
            Adicionar O.E.
          </Button>
        </div>
      </div>

      <Field label="Itens / descrição" htmlFor="itens">
        <Textarea
          id="itens"
          value={itens}
          onChange={(e) => setItens(e.target.value)}
          placeholder="O que entrou: par de rodas, aros, cubos…"
        />
      </Field>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Field label="Modelo" htmlFor="modelo">
          <Input
            id="modelo"
            value={modelo}
            onChange={(e) => setModelo(e.target.value)}
            placeholder="Ex.: Mavic CXP 22"
            autoComplete="off"
          />
        </Field>
        <Field label="Aro x Tala" htmlFor="aro-tala">
          <Input
            id="aro-tala"
            value={aroTala}
            onChange={(e) => setAroTala(e.target.value)}
            placeholder="Ex.: 700 x 25"
            autoComplete="off"
          />
        </Field>
      </div>

      <Field label="Responsável" htmlFor="responsavel" hint="Texto livre — escolha uma sugestão ou digite outro nome.">
        <Input
          id="responsavel"
          value={responsavel}
          onChange={(e) => setResponsavel(e.target.value)}
          placeholder="FP, Tiago, Bruno…"
          list={LISTA_RESPONSAVEIS}
          autoComplete="off"
        />
      </Field>
      <datalist id={LISTA_RESPONSAVEIS}>
        {RESPONSAVEIS.map((nome) => (
          <option key={nome} value={nome} />
        ))}
      </datalist>

      <Field label="Observação" htmlFor="observacao">
        <Textarea
          id="observacao"
          value={observacao}
          onChange={(e) => setObservacao(e.target.value)}
          placeholder="Detalhes, combinados, avarias…"
        />
      </Field>

      <div className="flex flex-wrap items-center justify-start gap-2 border-t border-line pt-4 sm:justify-end">
        <Button variant="ghost" onClick={onCancel} disabled={enviando}>
          Cancelar
        </Button>
        <Button type="submit" disabled={enviando}>
          {enviando ? 'Salvando…' : card ? 'Salvar alterações' : 'Criar serviço'}
        </Button>
      </div>
    </form>
  );
}
