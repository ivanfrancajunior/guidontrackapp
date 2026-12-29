import type { APIRoute } from 'astro';
import { AppError } from '@/lib/errors';
import { executar, jsonResponse } from '@/lib/api';
import { getClient } from '@/lib/db';
import { addFoto } from '@/lib/fotos';

export const POST: APIRoute = ({ params, request }) =>
  executar(async () => {
    let form: FormData;
    try {
      form = await request.formData();
    } catch {
      throw new AppError('Envie a imagem como formulário multipart.', 400);
    }
    const arquivo = form.get('foto');
    if (!arquivo || typeof arquivo === 'string') {
      throw new AppError('Envie uma imagem no campo "foto".', 400);
    }
    const dados = new Uint8Array(await arquivo.arrayBuffer());
    const card = await addFoto(getClient(), params.id!, { mime: arquivo.type, dados });
    return jsonResponse({ card }, 201);
  });
