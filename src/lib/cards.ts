import { randomUUID } from 'node:crypto';
import { ZodError } from 'zod';
import type { Client, InStatement } from '@libsql/client';
import { AppError } from './errors';
import { formatarData } from './prazo';
import type {
  Card,
  CardHistoricoItem,
  CardInput,
  CardsPorStatus,
  CardStatus,
} from './types';
import {
  parseCardInput,
  parseDataFinalizacao,
  parseMotivo,
  parseNotaRetirada,
} from './validation';

type Row = Record<string, unknown>;

/** Converte erros de validação (Zod) em AppError 400 com a primeira mensagem. */
function validar<T>(fn: () => T): T {
  try {
    return fn();
  } catch (erro) {
    if (erro instanceof ZodError) {
      throw new AppError(erro.issues[0]?.message ?? 'Dados inválidos.', 400);
    }
    throw erro;
  }
}

function textoOuNulo(valor: unknown): string | null {
  return valor === null || valor === undefined ? null : String(valor);
}

function mapCardRow(row: Row): Card {
  return {
    id: String(row.id),
    cliente: String(row.cliente),
    telefone: String(row.telefone),
    servico: String(row.servico),
    itens: textoOuNulo(row.itens),
    modelo: textoOuNulo(row.modelo),
    aro_tala: textoOuNulo(row.aro_tala),
    observacao: textoOuNulo(row.observacao),
    responsavel: textoOuNulo(row.responsavel),
    status: String(row.status) as CardStatus,
    data_finalizacao: textoOuNulo(row.data_finalizacao),
    motivo_arquivo: textoOuNulo(row.motivo_arquivo),
    arquivado_em: textoOuNulo(row.arquivado_em),
    criado_em: String(row.criado_em),
    atualizado_em: String(row.atualizado_em),
    oes: [],
    fotos: [],
    historico: [],
  };
}

function insercaoOes(cardId: string, oes: string[]): InStatement[] {
  return oes.map((numero, posicao) => ({
    sql: 'INSERT INTO card_oes (card_id, numero, posicao) VALUES (?, ?, ?)',
    args: [cardId, numero, posicao],
  }));
}

function insercaoHistorico(
  cardId: string,
  tipo: string,
  nota: string | null,
  criadoEm: string,
): InStatement {
  return {
    sql: 'INSERT INTO card_historico (card_id, tipo, nota, criado_em) VALUES (?, ?, ?, ?)',
    args: [cardId, tipo, nota, criadoEm],
  };
}

export async function getCard(db: Client, id: string): Promise<Card> {
  const resultado = await db.execute({ sql: 'SELECT * FROM cards WHERE id = ?', args: [id] });
  if (resultado.rows.length === 0) throw new AppError('Serviço não encontrado.', 404);

  const card = mapCardRow(resultado.rows[0] as unknown as Row);
  const [oes, fotos, historico] = await Promise.all([
    db.execute({
      sql: 'SELECT numero FROM card_oes WHERE card_id = ? ORDER BY posicao ASC, id ASC',
      args: [id],
    }),
    db.execute({
      sql: 'SELECT id, criado_em FROM card_fotos WHERE card_id = ? ORDER BY criado_em ASC, rowid ASC',
      args: [id],
    }),
    db.execute({
      sql: 'SELECT id, tipo, nota, criado_em FROM card_historico WHERE card_id = ? ORDER BY id ASC',
      args: [id],
    }),
  ]);

  card.oes = oes.rows.map((r) => String(r.numero));
  card.fotos = fotos.rows.map((r) => ({ id: String(r.id), criado_em: String(r.criado_em) }));
  card.historico = historico.rows.map(
    (r): CardHistoricoItem => ({
      id: Number(r.id),
      tipo: String(r.tipo),
      nota: textoOuNulo(r.nota),
      criado_em: String(r.criado_em),
    }),
  );
  return card;
}

export async function getAllCards(db: Client): Promise<CardsPorStatus> {
  const [cardsRes, oesRes, fotosRes] = await Promise.all([
    db.execute('SELECT * FROM cards'),
    db.execute('SELECT card_id, numero FROM card_oes ORDER BY card_id, posicao, id'),
    db.execute('SELECT id, card_id, criado_em FROM card_fotos ORDER BY card_id, criado_em, rowid'),
  ]);

  const porId = new Map<string, Card>();
  for (const row of cardsRes.rows) {
    const card = mapCardRow(row as unknown as Row);
    porId.set(card.id, card);
  }
  for (const row of oesRes.rows) {
    porId.get(String(row.card_id))?.oes.push(String(row.numero));
  }
  for (const row of fotosRes.rows) {
    porId.get(String(row.card_id))?.fotos.push({
      id: String(row.id),
      criado_em: String(row.criado_em),
    });
  }

  const todos = [...porId.values()];
  const porStatus = (status: CardStatus) => todos.filter((c) => c.status === status);

  const concluido = porStatus('concluido').sort(
    (a, b) =>
      (a.data_finalizacao ?? '').localeCompare(b.data_finalizacao ?? '') ||
      a.criado_em.localeCompare(b.criado_em),
  );
  const em_andamento = porStatus('em_andamento').sort(
    (a, b) => a.criado_em.localeCompare(b.criado_em) || a.id.localeCompare(b.id),
  );
  const arquivado = porStatus('arquivado').sort(
    (a, b) =>
      (b.arquivado_em ?? '').localeCompare(a.arquivado_em ?? '') ||
      b.criado_em.localeCompare(a.criado_em),
  );

  return { em_andamento, concluido, arquivado };
}

export async function createCard(
  db: Client,
  rawInput: unknown,
  now: Date = new Date(),
): Promise<Card> {
  const input: CardInput = parseCardInput(rawInput);
  const id = randomUUID();
  const agora = now.toISOString();

  const stmts: InStatement[] = [
    {
      sql: `INSERT INTO cards
        (id, cliente, telefone, servico, itens, modelo, aro_tala, observacao, responsavel, status, criado_em, atualizado_em)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'em_andamento', ?, ?)`,
      args: [
        id,
        input.cliente,
        input.telefone,
        input.servico,
        input.itens,
        input.modelo,
        input.aro_tala,
        input.observacao,
        input.responsavel,
        agora,
        agora,
      ],
    },
    ...insercaoOes(id, input.oes),
    insercaoHistorico(id, 'criado', null, agora),
  ];
  await db.batch(stmts, 'write');
  return getCard(db, id);
}

export async function updateCard(
  db: Client,
  id: string,
  rawInput: unknown,
  now: Date = new Date(),
): Promise<Card> {
  const input: CardInput = parseCardInput(rawInput);
  await getCard(db, id); // garante 404
  const agora = now.toISOString();

  const stmts: InStatement[] = [
    {
      sql: `UPDATE cards SET cliente = ?, telefone = ?, servico = ?, itens = ?, modelo = ?,
        aro_tala = ?, observacao = ?, responsavel = ?, atualizado_em = ? WHERE id = ?`,
      args: [
        input.cliente,
        input.telefone,
        input.servico,
        input.itens,
        input.modelo,
        input.aro_tala,
        input.observacao,
        input.responsavel,
        agora,
        id,
      ],
    },
    { sql: 'DELETE FROM card_oes WHERE card_id = ?', args: [id] },
    ...insercaoOes(id, input.oes),
  ];
  await db.batch(stmts, 'write');
  return getCard(db, id);
}

export async function concluirCard(
  db: Client,
  id: string,
  rawDataFinalizacao: unknown,
  now: Date = new Date(),
): Promise<Card> {
  const dataIso = validar(() => parseDataFinalizacao(rawDataFinalizacao));
  const card = await getCard(db, id);
  if (card.status !== 'em_andamento') {
    throw new AppError('Só é possível concluir serviços em andamento.', 409);
  }
  if (card.fotos.length === 0) {
    throw new AppError('Adicione pelo menos uma foto antes de concluir o serviço.', 400);
  }
  const agora = now.toISOString();
  await db.batch(
    [
      {
        sql: `UPDATE cards SET status = 'concluido', data_finalizacao = ?, atualizado_em = ? WHERE id = ?`,
        args: [dataIso, agora, id],
      },
      insercaoHistorico(id, 'concluido', `Pronto em ${formatarData(dataIso)}`, agora),
    ],
    'write',
  );
  return getCard(db, id);
}

export async function arquivarCard(
  db: Client,
  id: string,
  rawMotivo?: unknown,
  now: Date = new Date(),
): Promise<Card> {
  const motivo = validar(() => parseMotivo(rawMotivo));
  const card = await getCard(db, id);
  if (card.status === 'arquivado') {
    throw new AppError('Este serviço já está arquivado.', 409);
  }
  const agora = now.toISOString();
  await db.batch(
    [
      {
        sql: `UPDATE cards SET status = 'arquivado', motivo_arquivo = ?, arquivado_em = ?, atualizado_em = ? WHERE id = ?`,
        args: [motivo, agora, agora, id],
      },
      insercaoHistorico(id, 'arquivado', motivo, agora),
    ],
    'write',
  );
  return getCard(db, id);
}

export async function desarquivarCard(
  db: Client,
  id: string,
  now: Date = new Date(),
): Promise<Card> {
  const card = await getCard(db, id);
  if (card.status !== 'arquivado') throw new AppError('Este serviço não está arquivado.', 409);

  const voltaConcluido = Boolean(card.data_finalizacao) && card.fotos.length >= 1;
  const novoStatus: CardStatus = voltaConcluido ? 'concluido' : 'em_andamento';
  const agora = now.toISOString();

  await db.batch(
    [
      {
        sql: `UPDATE cards SET status = ?, motivo_arquivo = NULL, arquivado_em = NULL, atualizado_em = ? WHERE id = ?`,
        args: [novoStatus, agora, id],
      },
      insercaoHistorico(
        id,
        'desarquivado',
        `Voltou como ${voltaConcluido ? 'concluído' : 'em andamento'}`,
        agora,
      ),
    ],
    'write',
  );
  return getCard(db, id);
}

export async function reabrirCard(
  db: Client,
  id: string,
  now: Date = new Date(),
): Promise<Card> {
  const card = await getCard(db, id);
  if (card.status !== 'concluido') {
    throw new AppError('Só é possível reabrir serviços concluídos.', 409);
  }
  const agora = now.toISOString();
  const nota = card.data_finalizacao
    ? `Estava pronto desde ${formatarData(card.data_finalizacao)}`
    : null;
  await db.batch(
    [
      {
        sql: `UPDATE cards SET status = 'em_andamento', data_finalizacao = NULL, atualizado_em = ? WHERE id = ?`,
        args: [agora, id],
      },
      insercaoHistorico(id, 'reaberto', nota, agora),
    ],
    'write',
  );
  return getCard(db, id);
}

export async function registrarRetiradaParcial(
  db: Client,
  id: string,
  rawNota?: unknown,
  now: Date = new Date(),
): Promise<Card> {
  const nota = validar(() => parseNotaRetirada(rawNota));
  const card = await getCard(db, id);
  if (card.status !== 'concluido') {
    throw new AppError(
      'Só é possível registrar retirada parcial em serviços concluídos.',
      409,
    );
  }
  const agora = now.toISOString();
  await db.batch(
    [
      { sql: 'UPDATE cards SET atualizado_em = ? WHERE id = ?', args: [agora, id] },
      insercaoHistorico(id, 'retirada_parcial', nota, agora),
    ],
    'write',
  );
  return getCard(db, id);
}
