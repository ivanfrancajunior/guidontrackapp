import type { APIRoute } from 'astro';
import { campoDoCorpo, executar, jsonResponse, lerJson } from '@/lib/api';
import { arquivarCard } from '@/lib/cards';
import { getClient } from '@/lib/db';

export const POST: APIRoute = ({ params, request }) =>
  executar(async () => {
    const body = await lerJson(request);
    const card = await arquivarCard(getClient(), params.id!, campoDoCorpo(body, 'motivo'));
    return jsonResponse({ card });
  });
