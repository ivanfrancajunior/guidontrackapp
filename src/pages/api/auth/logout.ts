import type { APIRoute } from 'astro';
import { COOKIE_SESSAO } from '@/lib/auth';

export const POST: APIRoute = (context) => {
  context.cookies.delete(COOKIE_SESSAO, { path: '/' });
  return context.redirect('/login', 303);
};
