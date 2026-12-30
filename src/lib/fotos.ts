import { randomUUID } from 'node:crypto';
import type { Client } from '@libsql/client';
import { AppError } from './errors';
import { getCard } from './cards';
import type { Card } from './types';

export const MIME_PERMITIDOS = ['image/jpeg', 'image/png', 'image/webp'] as const;
export const TAMANHO_MAX_FOTO = 2_000_000;

export interface FotoConteudo {
  mime: string;
  dados: Uint8Array;
  tamanho: number;
}

function paraBytes(valor: unknown): Uint8Array {
  if (valor instanceof Uint8Array) return valor;
  if (valor instanceof ArrayBuffer) return new Uint8Array(valor);
  if (ArrayBuffer.isView(valor)) {
    return new Uint8Array(valor.buffer, valor.byteOffset, valor.byteLength);
  }
  return new Uint8Array();
}

export async function addFoto(
  db: Client,
  cardId: string,
  arquivo: { mime: string; dados: Uint8Array },
  now: Date = new Date(),
): Promise<Card> {
  await getCard(db, cardId); // 404 se o serviço não existir
  if (!(MIME_PERMITIDOS as readonly string[]).includes(arquivo.mime)) {
    throw new AppError('Formato de imagem não suportado. Use JPEG, PNG ou WebP.', 400);
  }
  if (!arquivo.dados || arquivo.dados.length === 0) {
    throw new AppError('A imagem está vazia.', 400);
  }
  if (arquivo.dados.length > TAMANHO_MAX_FOTO) {
    throw new AppError('Imagem muito grande (máx. 2 MB).', 400);
  }

  const id = randomUUID();
  const agora = now.toISOString();
  await db.batch(
    [
      {
        sql: `INSERT INTO card_fotos (id, card_id, mime, dados, tamanho, criado_em) VALUES (?, ?, ?, ?, ?, ?)`,
        args: [id, cardId, arquivo.mime, arquivo.dados, arquivo.dados.length, agora],
      },
      { sql: 'UPDATE cards SET atualizado_em = ? WHERE id = ?', args: [agora, cardId] },
    ],
    'write',
  );
  return getCard(db, cardId);
}

export async function getFoto(db: Client, id: string): Promise<FotoConteudo | null> {
  const resultado = await db.execute({
    sql: 'SELECT mime, dados, tamanho FROM card_fotos WHERE id = ?',
    args: [id],
  });
  if (resultado.rows.length === 0) return null;
  const row = resultado.rows[0];
  return {
    mime: String(row.mime),
    dados: paraBytes(row.dados),
    tamanho: Number(row.tamanho),
  };
}

export async function deleteFoto(db: Client, id: string, now: Date = new Date()): Promise<void> {
  const resultado = await db.execute({
    sql: `SELECT f.id, f.card_id, c.status
          FROM card_fotos f JOIN cards c ON c.id = f.card_id
          WHERE f.id = ?`,
    args: [id],
  });
  if (resultado.rows.length === 0) throw new AppError('Foto não encontrada.', 404);

  const cardId = String(resultado.rows[0].card_id);
  const status = String(resultado.rows[0].status);

  if (status === 'concluido') {
    const total = await db.execute({
      sql: 'SELECT COUNT(*) AS total FROM card_fotos WHERE card_id = ?',
      args: [cardId],
    });
    if (Number(total.rows[0].total) <= 1) {
      throw new AppError('Um serviço concluído precisa de pelo menos uma foto.', 409);
    }
  }

  await db.batch(
    [
      { sql: 'DELETE FROM card_fotos WHERE id = ?', args: [id] },
      {
        sql: 'UPDATE cards SET atualizado_em = ? WHERE id = ?',
        args: [now.toISOString(), cardId],
      },
    ],
    'write',
  );
}
