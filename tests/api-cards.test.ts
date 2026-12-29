import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { APIContext } from 'astro';
import type { Client } from '@libsql/client';
import { setClientForTests } from '@/lib/db';
import { GET as getCards, POST as postCard } from '@/pages/api/cards/index';
import {
  GET as getCardRoute,
  PATCH as patchCard,
} from '@/pages/api/cards/[id]/index';
import { POST as postConcluir } from '@/pages/api/cards/[id]/concluir';
import { POST as postArquivar } from '@/pages/api/cards/[id]/arquivar';
import { POST as postDesarquivar } from '@/pages/api/cards/[id]/desarquivar';
import { POST as postReabrir } from '@/pages/api/cards/[id]/reabrir';
import { POST as postRetirada } from '@/pages/api/cards/[id]/retirada-parcial';
import { POST as postFoto } from '@/pages/api/cards/[id]/fotos';
import { DELETE as deleteFotoRoute, GET as getFotoRoute } from '@/pages/api/fotos/[id]';
import { getCard } from '@/lib/cards';
import { CARD_BASE, criarBancoTeste } from './helpers/db';

let db: Client;
let limpar: () => void;

beforeEach(async () => {
  const banco = await criarBancoTeste();
  db = banco.db;
  limpar = banco.limpar;
  setClientForTests(db);
});

afterEach(() => {
  setClientForTests(null);
  limpar();
});

beforeAll(() => setClientForTests(null));
afterAll(() => setClientForTests(null));

function contexto(opcoes: { body?: unknown; params?: Record<string, string> } = {}): APIContext {
  const request = new Request('http://localhost/api/teste', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: opcoes.body === undefined ? undefined : JSON.stringify(opcoes.body),
  });
  return { request, params: opcoes.params ?? {} } as unknown as APIContext;
}

async function criarViaApi(extra: Record<string, unknown> = {}) {
  const res = await postCard(contexto({ body: { ...CARD_BASE, ...extra } }));
  expect(res.status).toBe(201);
  return (await res.json()).card as { id: string };
}

async function uploadFoto(cardId: string, bytes = new Uint8Array([9, 8, 7])) {
  const form = new FormData();
  form.append('foto', new File([bytes], 'roda.jpg', { type: 'image/jpeg' }));
  const request = new Request('http://localhost/api/teste', { method: 'POST', body: form });
  return postFoto({ request, params: { id: cardId } } as unknown as APIContext);
}

describe('API de cartões', () => {
  it('POST cria (201) e GET lista agrupado', async () => {
    const card = await criarViaApi();
    const lista = await getCards(contexto());
    expect(lista.status).toBe(200);
    const dados = await lista.json();
    expect(dados.em_andamento).toHaveLength(1);
    expect(dados.em_andamento[0].id).toBe(card.id);
    expect(dados.concluido).toEqual([]);
    expect(dados.arquivado).toEqual([]);
  });

  it('POST inválido → 400 com mensagem', async () => {
    const res = await postCard(contexto({ body: { ...CARD_BASE, oes: [] } }));
    expect(res.status).toBe(400);
    expect((await res.json()).error).toBe('Informe pelo menos uma O.E.');
  });

  it('JSON quebrado → 400', async () => {
    const request = new Request('http://localhost/api/teste', { method: 'POST', body: '{oops' });
    const res = await postCard({ request, params: {} } as unknown as APIContext);
    expect(res.status).toBe(400);
  });

  it('GET e PATCH por id', async () => {
    const card = await criarViaApi();
    const detalhe = await getCardRoute(contexto({ params: { id: card.id } }));
    expect(detalhe.status).toBe(200);

    const editado = await patchCard(
      contexto({ params: { id: card.id }, body: { ...CARD_BASE, cliente: 'Editado' } }),
    );
    expect(editado.status).toBe(200);
    expect((await editado.json()).card.cliente).toBe('Editado');
  });

  it('concluir sem foto → 400; com foto → 200', async () => {
    const card = await criarViaApi();
    const semFoto = await postConcluir(
      contexto({ params: { id: card.id }, body: { data_finalizacao: '28-12-2026' } }),
    );
    expect(semFoto.status).toBe(400);

    const upload = await uploadFoto(card.id);
    expect(upload.status).toBe(201);
    const comFoto = await postConcluir(
      contexto({ params: { id: card.id }, body: { data_finalizacao: '28-12-2026' } }),
    );
    expect(comFoto.status).toBe(200);
    expect((await comFoto.json()).card.status).toBe('concluido');
  });

  it('arquivar, desarquivar, reabrir e retirada parcial', async () => {
    const card = await criarViaApi();
    const arq = await postArquivar(
      contexto({ params: { id: card.id }, body: { motivo: 'Cliente desistiu' } }),
    );
    expect(arq.status).toBe(200);
    expect((await arq.json()).card.status).toBe('arquivado');

    const desarq = await postDesarquivar(contexto({ params: { id: card.id } }));
    expect((await desarq.json()).card.status).toBe('em_andamento');

    const retiradaEmAndamento = await postRetirada(
      contexto({ params: { id: card.id }, body: { nota: 'x' } }),
    );
    expect(retiradaEmAndamento.status).toBe(409);

    await uploadFoto(card.id);
    await postConcluir(contexto({ params: { id: card.id }, body: { data_finalizacao: '28-12-2026' } }));

    const retirada = await postRetirada(
      contexto({ params: { id: card.id }, body: { nota: 'Levou 1 roda' } }),
    );
    expect(retirada.status).toBe(200);
    expect((await retirada.json()).card.historico.at(-1).tipo).toBe('retirada_parcial');

    const reaberto = await postReabrir(contexto({ params: { id: card.id } }));
    const cardReaberto = (await reaberto.json()).card;
    expect(cardReaberto.status).toBe('em_andamento');
    expect(cardReaberto.data_finalizacao).toBeNull();
  });

  it('foto: GET devolve bytes e content-type; DELETE da última de concluído → 409', async () => {
    const card = await criarViaApi();
    await uploadFoto(card.id, new Uint8Array([1, 2, 3, 4]));
    await postConcluir(contexto({ params: { id: card.id }, body: { data_finalizacao: '28-12-2026' } }));
    const detalhe = await getCard(db, card.id);
    const fotoId = detalhe.fotos[0].id;

    const res = await getFotoRoute(contexto({ params: { id: fotoId } }));
    expect(res.status).toBe(200);
    expect(res.headers.get('Content-Type')).toBe('image/jpeg');
    expect(res.headers.get('Cache-Control')).toContain('immutable');
    expect(Array.from(new Uint8Array(await res.arrayBuffer()))).toEqual([1, 2, 3, 4]);

    const del = await deleteFotoRoute(contexto({ params: { id: fotoId } }));
    expect(del.status).toBe(409);
    expect(await getFotoRoute(contexto({ params: { id: fotoId } }))).not.toBeNull();
  });

  it('foto inexistente → 404', async () => {
    const res = await getFotoRoute(contexto({ params: { id: 'nope' } }));
    expect(res.status).toBe(404);
  });
});
