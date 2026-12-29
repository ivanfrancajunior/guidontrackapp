import type { APIRoute } from 'astro';
import { executar, jsonResponse, lerJson } from '@/lib/api';
import { createCard, getAllCards } from '@/lib/cards';
import { getClient } from '@/lib/db';

export const GET: APIRoute = () => executar(async () => jsonResponse(await getAllCards(getClient())));

export const POST: APIRoute = ({ request }) =>
  executar(async () => {
    const body = await lerJson(request);
    const card = await createCard(getClient(), body);
    return jsonResponse({ card }, 201);
  });
