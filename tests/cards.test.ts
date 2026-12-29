import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { Client } from '@libsql/client';
import {
  arquivarCard,
  concluirCard,
  createCard,
  desarquivarCard,
  getAllCards,
  getCard,
  reabrirCard,
  registrarRetiradaParcial,
  updateCard,
} from '@/lib/cards';
import { addFoto } from '@/lib/fotos';
import { AppError } from '@/lib/errors';
import { CARD_BASE, criarBancoTeste } from './helpers/db';

const FOTO = { mime: 'image/jpeg', dados: new Uint8Array([1, 2, 3, 4]) };

let db: Client;
let limpar: () => void;

beforeEach(async () => {
  const banco = await criarBancoTeste();
  db = banco.db;
  limpar = banco.limpar;
});

afterEach(() => limpar());

async function esperaAppError(promessa: Promise<unknown>, status: number, trecho?: string) {
  try {
    await promessa;
    throw new Error('Deveria ter lançado AppError');
  } catch (erro) {
    expect(erro).toBeInstanceOf(AppError);
    expect((erro as AppError).status).toBe(status);
    if (trecho) expect((erro as AppError).message).toContain(trecho);
  }
}

describe('cards: criação e leitura', () => {
  it('cria em andamento com O.E.s normalizadas e histórico "criado"', async () => {
    const card = await createCard(
      db,
      { ...CARD_BASE, oes: [' 6150 ', '6150', 'abc'], itens: 'Par de rodas', responsavel: 'FP' },
      new Date('2026-12-01T12:00:00Z'),
    );
    expect(card.status).toBe('em_andamento');
    expect(card.oes).toEqual(['6150', 'ABC']);
    expect(card.itens).toBe('Par de rodas');
    expect(card.responsavel).toBe('FP');
    expect(card.historico.map((h) => h.tipo)).toEqual(['criado']);
    expect(card.fotos).toEqual([]);
  });

  it('getCard inexistente lança 404', async () => {
    await esperaAppError(getCard(db, 'nao-existe'), 404);
  });

  it('updateCard troca O.E.s e dados', async () => {
    const card = await createCard(db, CARD_BASE);
    const atualizado = await updateCard(db, card.id, {
      ...CARD_BASE,
      cliente: 'Maria',
      oes: ['9001', '9002'],
    });
    expect(atualizado.cliente).toBe('Maria');
    expect(atualizado.oes).toEqual(['9001', '9002']);
  });

  it('getAllCards agrupa e ordena', async () => {
    const a = await createCard(db, { ...CARD_BASE, cliente: 'A' }, new Date('2026-11-01T10:00:00Z'));
    const b = await createCard(db, { ...CARD_BASE, cliente: 'B' }, new Date('2026-11-02T10:00:00Z'));
    const c = await createCard(db, { ...CARD_BASE, cliente: 'C' }, new Date('2026-11-03T10:00:00Z'));
    await createCard(db, { ...CARD_BASE, cliente: 'D' }, new Date('2026-11-04T10:00:00Z'));

    await addFoto(db, a.id, FOTO);
    await concluirCard(db, a.id, '20-11-2026');
    await addFoto(db, b.id, FOTO);
    await concluirCard(db, b.id, '10-11-2026');
    await arquivarCard(db, c.id, 'Retirado', new Date('2026-11-10T10:00:00Z'));

    const todos = await getAllCards(db);
    expect(todos.em_andamento.map((x) => x.cliente)).toEqual(['D']);
    expect(todos.concluido.map((x) => x.cliente)).toEqual(['B', 'A']);
    expect(todos.arquivado.map((x) => x.cliente)).toEqual(['C']);
    expect(todos.concluido[0].data_finalizacao).toBe('2026-11-10');
    expect(todos.concluido[0].fotos).toHaveLength(1);
    expect(todos.arquivado[0].motivo_arquivo).toBe('Retirado');
  });
});

describe('cards: transições', () => {
  it('concluir sem foto → 400', async () => {
    const card = await createCard(db, CARD_BASE);
    await esperaAppError(concluirCard(db, card.id, '28-12-2026'), 400, 'foto');
  });

  it('concluir com data inválida → 400', async () => {
    const card = await createCard(db, CARD_BASE);
    await addFoto(db, card.id, FOTO);
    await esperaAppError(concluirCard(db, card.id, '31-02-2026'), 400);
  });

  it('concluir com foto e data válida → concluido + histórico', async () => {
    const card = await createCard(db, CARD_BASE);
    await addFoto(db, card.id, FOTO);
    const concluido = await concluirCard(db, card.id, '28-12-2026');
    expect(concluido.status).toBe('concluido');
    expect(concluido.data_finalizacao).toBe('2026-12-28');
    expect(concluido.historico.at(-1)?.tipo).toBe('concluido');
    expect(concluido.historico.at(-1)?.nota).toContain('28-12-2026');
  });

  it('concluir duas vezes → 409', async () => {
    const card = await createCard(db, CARD_BASE);
    await addFoto(db, card.id, FOTO);
    await concluirCard(db, card.id, '28-12-2026');
    await esperaAppError(concluirCard(db, card.id, '28-12-2026'), 409);
  });

  it('arquivar de qualquer status com motivo opcional, e não duas vezes', async () => {
    const card = await createCard(db, CARD_BASE);
    const arquivado = await arquivarCard(db, card.id, '  ');
    expect(arquivado.status).toBe('arquivado');
    expect(arquivado.motivo_arquivo).toBeNull();
    expect(arquivado.arquivado_em).not.toBeNull();
    await esperaAppError(arquivarCard(db, card.id, 'x'), 409);

    const concluido = await createCard(db, CARD_BASE);
    await addFoto(db, concluido.id, FOTO);
    await concluirCard(db, concluido.id, '28-12-2026');
    const arq = await arquivarCard(db, concluido.id, 'Descartado');
    expect(arq.status).toBe('arquivado');
    expect(arq.motivo_arquivo).toBe('Descartado');
  });

  it('desarquivar volta para concluido se tem data + foto, senão em_andamento', async () => {
    // sem foto/data → em andamento
    const emAndamento = await createCard(db, CARD_BASE);
    await arquivarCard(db, emAndamento.id, 'Cliente sumiu');
    const volta1 = await desarquivarCard(db, emAndamento.id);
    expect(volta1.status).toBe('em_andamento');
    expect(volta1.motivo_arquivo).toBeNull();
    expect(volta1.arquivado_em).toBeNull();

    // com foto/data → concluído
    const pronto = await createCard(db, CARD_BASE);
    await addFoto(db, pronto.id, FOTO);
    await concluirCard(db, pronto.id, '28-12-2026');
    await arquivarCard(db, pronto.id, 'Retirado');
    const volta2 = await desarquivarCard(db, pronto.id);
    expect(volta2.status).toBe('concluido');
    expect(volta2.data_finalizacao).toBe('2026-12-28');

    await esperaAppError(desarquivarCard(db, pronto.id), 409);
  });

  it('reabrir só concluído; limpa data e guarda a antiga no histórico', async () => {
    const card = await createCard(db, CARD_BASE);
    await esperaAppError(reabrirCard(db, card.id), 409);

    await addFoto(db, card.id, FOTO);
    await concluirCard(db, card.id, '28-12-2026');
    const reaberto = await reabrirCard(db, card.id);
    expect(reaberto.status).toBe('em_andamento');
    expect(reaberto.data_finalizacao).toBeNull();
    const ultimo = reaberto.historico.at(-1);
    expect(ultimo?.tipo).toBe('reaberto');
    expect(ultimo?.nota).toContain('28-12-2026');
  });

  it('retirada parcial só em concluído e grava histórico', async () => {
    const card = await createCard(db, CARD_BASE);
    await esperaAppError(registrarRetiradaParcial(db, card.id, 'meia'), 409);

    await addFoto(db, card.id, FOTO);
    await concluirCard(db, card.id, '28-12-2026');
    const depois = await registrarRetiradaParcial(db, card.id, 'Levou 1 roda');
    expect(depois.status).toBe('concluido');
    const ultimo = depois.historico.at(-1);
    expect(ultimo?.tipo).toBe('retirada_parcial');
    expect(ultimo?.nota).toBe('Levou 1 roda');
  });
});
