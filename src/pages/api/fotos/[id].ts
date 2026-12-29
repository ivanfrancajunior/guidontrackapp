import type { APIRoute } from 'astro';
import { AppError } from '@/lib/errors';
import { executar, jsonResponse } from '@/lib/api';
import { getClient } from '@/lib/db';
import { deleteFoto, getFoto } from '@/lib/fotos';

export const GET: APIRoute = ({ params }) =>
  executar(async () => {
    const foto = await getFoto(getClient(), params.id!);
    if (!foto) throw new AppError('Foto não encontrada.', 404);
    return new Response(new Blob([foto.dados as unknown as BlobPart], { type: foto.mime }), {
      status: 200,
      headers: {
        'Content-Type': foto.mime,
        'Content-Length': String(foto.tamanho),
        'Cache-Control': 'public, max-age=31536000, immutable',
      },
    });
  });

export const DELETE: APIRoute = ({ params }) =>
  executar(async () => {
    await deleteFoto(getClient(), params.id!);
    return jsonResponse({ ok: true });
  });
