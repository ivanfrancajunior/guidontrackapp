import type { APIRoute } from 'astro';
import { campoDoCorpo, jsonResponse, lerJson } from '@/lib/api';
import {
  COOKIE_SESSAO,
  DURACAO_SESSAO_SEGUNDOS,
  compararPin,
  criarTokenSessao,
  getAuthConfig,
  sanitizarDestino,
} from '@/lib/auth';
import {
  estaBloqueado,
  limparTentativas,
  registrarFalha,
} from '@/lib/rate-limit';

const ATRASO_FALHA_MS = 250;
const MENSAGEM_BLOQUEIO = 'Muitas tentativas. Aguarde um minuto e tente de novo.';

export const POST: APIRoute = async (context) => {
  const config = getAuthConfig();
  if (!config) {
    console.error('[auth] APP_PIN ou SESSION_SECRET não configurados.');
    return jsonResponse(
      { error: 'Acesso não configurado no servidor (defina APP_PIN e SESSION_SECRET).' },
      503,
    );
  }

  let ip = 'desconhecido';
  try {
    ip = context.clientAddress || 'desconhecido';
  } catch {
    // adapter sem clientAddress
  }

  if (estaBloqueado(ip)) return jsonResponse({ error: MENSAGEM_BLOQUEIO }, 429);

  let corpo: unknown;
  try {
    corpo = await lerJson(context.request);
  } catch {
    return jsonResponse({ error: 'Requisição inválida.' }, 400);
  }

  const pinBruto = campoDoCorpo(corpo, 'pin');
  const pin = typeof pinBruto === 'string' ? pinBruto.trim() : '';
  if (!pin) return jsonResponse({ error: 'Informe o PIN.' }, 400);

  if (!(await compararPin(pin, config.pin))) {
    registrarFalha(ip);
    await new Promise((resolver) => setTimeout(resolver, ATRASO_FALHA_MS));
    if (estaBloqueado(ip)) return jsonResponse({ error: MENSAGEM_BLOQUEIO }, 429);
    return jsonResponse({ error: 'PIN incorreto.' }, 401);
  }

  limparTentativas(ip);
  const token = await criarTokenSessao(config.segredo);
  context.cookies.set(COOKIE_SESSAO, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: context.url.protocol === 'https:',
    path: '/',
    maxAge: DURACAO_SESSAO_SEGUNDOS,
  });

  const nextBruto = campoDoCorpo(corpo, 'next');
  const next = sanitizarDestino(typeof nextBruto === 'string' ? nextBruto : null);
  return jsonResponse({ ok: true, next });
};
