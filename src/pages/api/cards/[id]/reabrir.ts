import type { APIRoute } from 'astro';
import { executar, jsonResponse } from '@/lib/api';
import { reabrirCard } from '@/lib/cards';
import { getClient } from '@/lib/db';

export const POST: APIRoute = ({ params }) =>
  executar(async () => jsonResponse({ card: await reabrirCard(getClient(), params.id!) }));
