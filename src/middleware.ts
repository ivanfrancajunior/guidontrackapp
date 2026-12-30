import type { MiddlewareHandler } from 'astro';
import { jsonResponse } from '@/lib/api';
import {
  COOKIE_SESSAO,
  getAuthConfig,
  sanitizarDestino,
  verificarTokenSessao,
} from '@/lib/auth';

/** Rotas que não exigem sessão (login, logout e assets). */
const ROTAS_PUBLICAS = new Set(['/login', '/api/auth/login', '/api/auth/logout']);

/** Prefixos servidos pelo Vite/Astro (assets com hash, imagens, módulos em dev). */
const PREFIXOS_ESTATICOS = [
  '/_astro/',
  '/_image',
  '/@vite/',
  '/@fs/',
  '/@id/',
  '/src/',
  '/node_modules/',
  '/favicon.ico',
  '/robots.txt',
];

export function ehRotaPublica(pathname: string): boolean {
  if (ROTAS_PUBLICAS.has(pathname)) return true;
  return PREFIXOS_ESTATICOS.some((prefixo) => pathname.startsWith(prefixo));
}

/**
 * Protege todas as páginas e rotas /api.
 * - Página sem sessão → redireciona para /login?next=<caminho>.
 * - /api sem sessão → 401 JSON.
 * - Sem APP_PIN/SESSION_SECRET configurados → ninguém entra (falha fechada).
 */
export const onRequest = async (
  context: Parameters<MiddlewareHandler>[0],
  next: Parameters<MiddlewareHandler>[1],
): Promise<Response> => {
  const { pathname, search } = context.url;
  const config = getAuthConfig();
  const token = context.cookies.get(COOKIE_SESSAO)?.value;
  const autenticado = config ? await verificarTokenSessao(token, config.segredo) : false;

  if (pathname === '/login') {
    if (autenticado) {
      return context.redirect(sanitizarDestino(context.url.searchParams.get('next')));
    }
    return next();
  }

  if (ehRotaPublica(pathname)) return next();

  if (!autenticado) {
    if (pathname.startsWith('/api/')) {
      return jsonResponse({ error: 'Não autorizado.' }, 401);
    }
    const destino = pathname === '/' && !search ? '' : `?next=${encodeURIComponent(`${pathname}${search}`)}`;
    return context.redirect(`/login${destino}`);
  }

  return next();
};
