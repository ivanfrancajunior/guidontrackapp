import type { APIRoute } from 'astro';
import { executar, jsonResponse } from '@/lib/api';
import { desarquivarCard } from '@/lib/cards';
import { getClient } from '@/lib/db';

export const POST: APIRoute = ({ params }) =>
  executar(async () => jsonResponse({ card: await desarquivarCard(getClient(), params.id!) }));
