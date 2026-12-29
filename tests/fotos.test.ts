import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { Client } from '@libsql/client';
import { concluirCard, createCard } from '@/lib/cards';
import { addFoto, deleteFoto, getFoto, TAMANHO_MAX_FOTO } from '@/lib/fotos';
import { AppError } from '@/lib/errors';
import { CARD_BASE, criarBancoTeste } from './helpers/db';

let db: Client;
let limpar: () => void;

beforeEach(async () => {
  const banco = await criarBancoTeste();
  db = banco.db;
  limpar = banco.limpar;
});

afterEach(() => limpar());

async function esperaAppError(promessa: Promise<unknown>, status: number) {
  try {
    await promessa;
    throw new Error('Deveria ter lançado AppError');
  } catch (erro) {
    expect(erro).toBeInstanceOf(AppError);
    expect((erro as AppError).status).toBe(status);
  }
}

const JPEG = { mime: 'image/jpeg', dados: new Uint8Array([10, 20, 30, 40, 50]) };

describe('fotos', () => {
  it('adiciona JPEG e devolve os bytes idênticos', async () => {
    const card = await createCard(db, CARD_BASE);
    const atualizado = await addFoto(db, card.id, JPEG);
    expect(atualizado.fotos).toHaveLength(1);
    const foto = await getFoto(db, atualizado.fotos[0].id);
    expect(foto?.mime).toBe('image/jpeg');
    expect(foto?.tamanho).toBe(5);
    expect(Array.from(foto!.dados)).toEqual([10, 20, 30, 40, 50]);
  });

  it('recusa mime inválido, arquivo vazio ou grande demais', async () => {
    const card = await createCard(db, CARD_BASE);
    await esperaAppError(addFoto(db, card.id, { mime: 'image/gif', dados: JPEG.dados }), 400);
    await esperaAppError(addFoto(db, card.id, { mime: 'image/jpeg', dados: new Uint8Array() }), 400);
    await esperaAppError(
      addFoto(db, card.id, {
        mime: 'image/jpeg',
        dados: new Uint8Array(TAMANHO_MAX_FOTO + 1),
      }),
      400,
    );
  });

  it('cartão inexistente → 404 e getFoto inexistente → null', async () => {
    await esperaAppError(addFoto(db, 'nope', JPEG), 404);
    expect(await getFoto(db, 'nope')).toBeNull();
  });

  it('não apaga a última foto de cartão concluído', async () => {
    const card = await createCard(db, CARD_BASE);
    const comFoto = await addFoto(db, card.id, JPEG);
    const fotoId = comFoto.fotos[0].id;
    await concluirCard(db, card.id, '28-12-2026');
    await esperaAppError(deleteFoto(db, fotoId), 409);
    expect((await getFoto(db, fotoId))?.tamanho).toBe(5);
  });

  it('com 2 fotos em concluído, apaga uma; em andamento apaga a última', async () => {
    const card = await createCard(db, CARD_BASE);
    const f1 = await addFoto(db, card.id, JPEG);
    await addFoto(db, card.id, JPEG);
    await concluirCard(db, card.id, '28-12-2026');
    await deleteFoto(db, f1.fotos[0].id);
    expect(await getFoto(db, f1.fotos[0].id)).toBeNull();

    const outro = await createCard(db, CARD_BASE);
    const comFoto = await addFoto(db, outro.id, JPEG);
    await deleteFoto(db, comFoto.fotos[0].id);
    expect(await getFoto(db, comFoto.fotos[0].id)).toBeNull();
  });

  it('foto inexistente no delete → 404', async () => {
    await esperaAppError(deleteFoto(db, 'nope'), 404);
  });
});
