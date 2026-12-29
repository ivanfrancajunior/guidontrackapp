import type { APIRoute } from 'astro';
import { executar, jsonResponse, lerJson } from '@/lib/api';
import { getCard, updateCard } from '@/lib/cards';
import { getClient } from '@/lib/db';

export const GET: APIRoute = ({ params }) =>
  executar(async () => jsonResponse({ card: await getCard(getClient(), params.id!) }));

export const PATCH: APIRoute = ({ params, request }) =>
  executar(async () => {
    const body = await lerJson(request);
    const card = await updateCard(getClient(), params.id!, body);
    return jsonResponse({ card });
  });
