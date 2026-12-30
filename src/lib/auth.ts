/**
 * Acesso por PIN único da loja.
 * - PIN e segredo vêm do ambiente (APP_PIN / SESSION_SECRET), nunca do código.
 * - Sessão = cookie HttpOnly assinado com HMAC-SHA256 (Web Crypto, funciona em Node e Netlify).
 */

export const COOKIE_SESSAO = 'guidon_tracker_session';
export const DURACAO_SESSAO_DIAS = 90;
export const DURACAO_SESSAO_SEGUNDOS = DURACAO_SESSAO_DIAS * 24 * 60 * 60;

export interface AuthConfig {
  pin: string;
  segredo: string;
}

/** Lê APP_PIN e SESSION_SECRET do ambiente do servidor. Sem os dois, retorna null (falha fechada). */
export function getAuthConfig(): AuthConfig | null {
  const pin = String(process.env.APP_PIN || import.meta.env.APP_PIN || '').trim();
  const segredo = String(process.env.SESSION_SECRET || import.meta.env.SESSION_SECRET || '').trim();
  if (!pin || !segredo) return null;
  return { pin, segredo };
}

const encoder = new TextEncoder();
const PREFIXO_ASSINATURA = 'guidon-tracker:';

function paraBase64Url(bytes: Uint8Array): string {
  let binario = '';
  for (const byte of bytes) binario += String.fromCharCode(byte);
  return btoa(binario).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function deBase64Url(texto: string): Uint8Array | null {
  if (!/^[A-Za-z0-9_-]+$/.test(texto)) return null;
  try {
    const base64 = texto.replace(/-/g, '+').replace(/_/g, '/');
    const binario = atob(base64 + '='.repeat((4 - (base64.length % 4)) % 4));
    const bytes = new Uint8Array(binario.length);
    for (let i = 0; i < binario.length; i += 1) bytes[i] = binario.charCodeAt(i);
    return bytes;
  } catch {
    return null;
  }
}

function iguaisTempoConstante(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diferenca = 0;
  for (let i = 0; i < a.length; i += 1) diferenca |= a[i] ^ b[i];
  return diferenca === 0;
}

async function assinarHmac(segredo: string, dados: string): Promise<Uint8Array> {
  const chave = await crypto.subtle.importKey(
    'raw',
    encoder.encode(segredo),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const assinatura = await crypto.subtle.sign('HMAC', chave, encoder.encode(dados));
  return new Uint8Array(assinatura);
}

/** Gera o valor do cookie de sessão: `<expiraEmMs>.<assinatura>`. */
export async function criarTokenSessao(
  segredo: string,
  agoraMs: number = Date.now(),
): Promise<string> {
  const expiraEm = agoraMs + DURACAO_SESSAO_SEGUNDOS * 1000;
  const assinatura = await assinarHmac(segredo, `${PREFIXO_ASSINATURA}${expiraEm}`);
  return `${expiraEm}.${paraBase64Url(assinatura)}`;
}

export async function verificarTokenSessao(
  token: string | null | undefined,
  segredo: string,
  agoraMs: number = Date.now(),
): Promise<boolean> {
  if (!token) return false;
  const partes = token.split('.');
  if (partes.length !== 2) return false;
  const [expiraTexto, assinaturaTexto] = partes;
  if (!/^\d+$/.test(expiraTexto)) return false;
  const expiraEm = Number(expiraTexto);
  if (!Number.isSafeInteger(expiraEm) || expiraEm <= agoraMs) return false;

  const recebida = deBase64Url(assinaturaTexto);
  if (!recebida) return false;
  const esperada = await assinarHmac(segredo, `${PREFIXO_ASSINATURA}${expiraEm}`);
  return iguaisTempoConstante(recebida, esperada);
}

/** Compara PIN em tempo constante (compara os hashes, não o texto). */
export async function compararPin(informado: string, esperado: string): Promise<boolean> {
  const [a, b] = await Promise.all([
    crypto.subtle.digest('SHA-256', encoder.encode(informado)),
    crypto.subtle.digest('SHA-256', encoder.encode(esperado)),
  ]);
  return iguaisTempoConstante(new Uint8Array(a), new Uint8Array(b));
}

/** Só aceita caminho interno (evita open redirect em ?next=). */
export function sanitizarDestino(valor: string | null | undefined): string {
  if (!valor) return '/';
  const destino = valor.trim();
  if (!destino.startsWith('/') || destino.startsWith('//') || destino.startsWith('/\\')) return '/';
  if (destino === '/login' || destino.startsWith('/login?') || destino.startsWith('/login/')) return '/';
  if (destino.startsWith('/api/')) return '/';
  return destino;
}
