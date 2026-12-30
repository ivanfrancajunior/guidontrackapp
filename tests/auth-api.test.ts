import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { APIContext } from 'astro';
import { POST as login } from '@/pages/api/auth/login';
import { POST as logout } from '@/pages/api/auth/logout';
import { onRequest } from '@/middleware';
import { COOKIE_SESSAO, criarTokenSessao, verificarTokenSessao } from '@/lib/auth';
import { resetarLimites } from '@/lib/rate-limit';

const PIN = '7052';
const SEGREDO = 'segredo-de-teste';
const envOriginal = { pin: process.env.APP_PIN, segredo: process.env.SESSION_SECRET };

interface ContextoFake {
  origem?: string;
  path?: string;
  metodo?: string;
  cookie?: string;
  ip?: string;
  body?: unknown;
  rawBody?: string;
}

function montarContexto(opcoes: ContextoFake = {}) {
  const url = new URL(opcoes.path ?? '/', opcoes.origem ?? 'http://localhost:4321');
  const cookies = new Map<string, string>();
  if (opcoes.cookie) cookies.set(COOKIE_SESSAO, opcoes.cookie);
  const setCookies: { nome: string; valor: string; opcoes: Record<string, unknown> | undefined }[] =
    [];
  const deletes: string[] = [];

  const request = new Request(url, {
    method: opcoes.metodo ?? 'POST',
    headers: { 'Content-Type': 'application/json' },
    body:
      opcoes.rawBody !== undefined
        ? opcoes.rawBody
        : opcoes.body !== undefined
          ? JSON.stringify(opcoes.body)
          : undefined,
  });

  const redirect = (destino: string, status = 302) =>
    new Response(null, { status, headers: { Location: destino } });

  const ctx = {
    url,
    request,
    clientAddress: opcoes.ip ?? '10.0.0.1',
    redirect,
    cookies: {
      get: (nome: string) => (cookies.has(nome) ? { value: cookies.get(nome)! } : undefined),
      set: (nome: string, valor: string, op?: Record<string, unknown>) => {
        cookies.set(nome, valor);
        setCookies.push({ nome, valor, opcoes: op });
      },
      delete: (nome: string) => {
        cookies.delete(nome);
        deletes.push(nome);
      },
    },
  };

  return {
    ctx: ctx as unknown as APIContext,
    cookies,
    setCookies,
    deletes,
    request,
  };
}

const next = async () => new Response('ok', { status: 200 });

beforeEach(() => {
  process.env.APP_PIN = PIN;
  process.env.SESSION_SECRET = SEGREDO;
  resetarLimites();
});

afterEach(() => {
  if (envOriginal.pin === undefined) delete process.env.APP_PIN;
  else process.env.APP_PIN = envOriginal.pin;
  if (envOriginal.segredo === undefined) delete process.env.SESSION_SECRET;
  else process.env.SESSION_SECRET = envOriginal.segredo;
});

describe('POST /api/auth/login', () => {
  it('PIN certo → 200, grava cookie de sessão válido e devolve o next sanitizado', async () => {
    const { ctx, setCookies } = montarContexto({ body: { pin: PIN, next: '/arquivados' } });
    const res = await login(ctx);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true, next: '/arquivados' });

    expect(setCookies).toHaveLength(1);
    const cookie = setCookies[0];
    expect(cookie.nome).toBe(COOKIE_SESSAO);
    expect(cookie.opcoes).toMatchObject({
      httpOnly: true,
      sameSite: 'lax',
      secure: false,
      path: '/',
      maxAge: 90 * 24 * 60 * 60,
    });
    expect(await verificarTokenSessao(cookie.valor, SEGREDO)).toBe(true);
  });

  it('marca o cookie como Secure quando a requisição é HTTPS', async () => {
    process.env.APP_PIN = ` ${PIN} `; // espaços no env não atrapalham
    const https = montarContexto({
      origem: 'https://tracker.example',
      path: '/api/auth/login',
      body: { pin: PIN },
    });
    const res = await login(https.ctx);
    expect(res.status).toBe(200);
    expect(https.setCookies[0].opcoes).toMatchObject({ secure: true, httpOnly: true });
  });

  it('sanitiza next externo para "/"', async () => {
    const { ctx } = montarContexto({ body: { pin: PIN, next: 'https://evil.example' } });
    const res = await login(ctx);
    expect((await res.json()).next).toBe('/');
  });

  it('PIN errado → 401 e não grava cookie', async () => {
    const { ctx, setCookies } = montarContexto({ body: { pin: '0000' } });
    const res = await login(ctx);
    expect(res.status).toBe(401);
    expect((await res.json()).error).toBe('PIN incorreto.');
    expect(setCookies).toHaveLength(0);
  });

  it('bloqueia após 5 tentativas erradas (429), mesmo com o PIN certo depois', async () => {
    const ip = '10.0.0.99';
    let ultimoStatus = 0;
    for (let i = 0; i < 5; i += 1) {
      const { ctx } = montarContexto({ ip, body: { pin: '0000' } });
      ultimoStatus = (await login(ctx)).status;
    }
    expect(ultimoStatus).toBe(429);

    const { ctx: bloqueado } = montarContexto({ ip, body: { pin: PIN } });
    const resBloqueado = await login(bloqueado);
    expect(resBloqueado.status).toBe(429);

    // outro IP não é afetado
    const { ctx: outroIp } = montarContexto({ ip: '10.0.0.100', body: { pin: PIN } });
    expect((await login(outroIp)).status).toBe(200);
  });

  it('sem PIN no corpo → 400; JSON quebrado → 400', async () => {
    const semPin = await login(montarContexto({ body: { next: '/' } }).ctx);
    expect(semPin.status).toBe(400);

    const quebrado = await login(montarContexto({ rawBody: '{oops' }).ctx);
    expect(quebrado.status).toBe(400);
  });

  it('sem APP_PIN ou SESSION_SECRET → 503 (falha fechada)', async () => {
    delete process.env.APP_PIN;
    const semPin = await login(montarContexto({ body: { pin: PIN } }).ctx);
    expect(semPin.status).toBe(503);

    process.env.APP_PIN = PIN;
    delete process.env.SESSION_SECRET;
    const semSegredo = await login(montarContexto({ body: { pin: PIN } }).ctx);
    expect(semSegredo.status).toBe(503);
  });
});

describe('POST /api/auth/logout', () => {
  it('apaga o cookie e redireciona 303 para /login', async () => {
    const { ctx, deletes } = montarContexto({ path: '/api/auth/logout', metodo: 'POST' });
    const res = await logout(ctx);
    expect(res.status).toBe(303);
    expect(res.headers.get('Location')).toBe('/login');
    expect(deletes).toEqual([COOKIE_SESSAO]);
  });
});

describe('middleware de proteção', () => {
  it('página sem sessão → redireciona para /login (com next quando não é a raiz)', async () => {
    const raiz = await onRequest(montarContexto({ path: '/', metodo: 'GET' }).ctx, next);
    expect(raiz.status).toBe(302);
    expect(raiz.headers.get('Location')).toBe('/login');

    const arquivados = await onRequest(
      montarContexto({ path: '/arquivados?busca=joao', metodo: 'GET' }).ctx,
      next,
    );
    expect(arquivados.status).toBe(302);
    expect(arquivados.headers.get('Location')).toBe(
      '/login?next=%2Farquivados%3Fbusca%3Djoao',
    );
  });

  it('API sem sessão → 401 JSON', async () => {
    const res = await onRequest(montarContexto({ path: '/api/cards', metodo: 'GET' }).ctx, next);
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({ error: 'Não autorizado.' });

    const foto = await onRequest(
      montarContexto({ path: '/api/fotos/abc', metodo: 'GET' }).ctx,
      next,
    );
    expect(foto.status).toBe(401);
  });

  it('cookie válido libera páginas e API', async () => {
    const token = await criarTokenSessao(SEGREDO);
    for (const path of ['/', '/arquivados', '/api/cards']) {
      const res = await onRequest(
        montarContexto({ path, metodo: 'GET', cookie: token }).ctx,
        next,
      );
      expect(res.status).toBe(200);
      expect(await res.text()).toBe('ok');
    }
  });

  it('cookie adulterado, expirado ou ausente → bloqueia', async () => {
    const token = await criarTokenSessao(SEGREDO);
    const [expira, assinatura] = token.split('.');
    const adulterado = `${expira}.${assinatura[0] === 'A' ? 'B' : 'A'}${assinatura.slice(1)}`;
    const res = await onRequest(
      montarContexto({ path: '/api/cards', metodo: 'GET', cookie: adulterado }).ctx,
      next,
    );
    expect(res.status).toBe(401);

    const expirado = await criarTokenSessao(SEGREDO, Date.now() - 91 * 24 * 60 * 60 * 1000);
    const res2 = await onRequest(
      montarContexto({ path: '/', metodo: 'GET', cookie: expirado }).ctx,
      next,
    );
    expect(res2.status).toBe(302);
    expect(res2.headers.get('Location')).toBe('/login');
  });

  it('sem APP_PIN/SESSION_SECRET ninguém entra, mesmo com token', async () => {
    const token = await criarTokenSessao(SEGREDO);
    delete process.env.SESSION_SECRET;
    const res = await onRequest(
      montarContexto({ path: '/api/cards', metodo: 'GET', cookie: token }).ctx,
      next,
    );
    expect(res.status).toBe(401);
  });

  it('/login é público; com sessão válida redireciona para o next seguro', async () => {
    const publico = await onRequest(
      montarContexto({ path: '/login', metodo: 'GET' }).ctx,
      next,
    );
    expect(await publico.text()).toBe('ok');

    const token = await criarTokenSessao(SEGREDO);
    const logado = await onRequest(
      montarContexto({ path: '/login?next=%2Farquivados', metodo: 'GET', cookie: token }).ctx,
      next,
    );
    expect(logado.status).toBe(302);
    expect(logado.headers.get('Location')).toBe('/arquivados');

    const logadoNextMalicioso = await onRequest(
      montarContexto({
        path: '/login?next=https%3A%2F%2Fevil.example',
        metodo: 'GET',
        cookie: token,
      }).ctx,
      next,
    );
    expect(logadoNextMalicioso.headers.get('Location')).toBe('/');
  });

  it('rotas de auth e assets são públicas', async () => {
    for (const path of ['/api/auth/login', '/api/auth/logout', '/_astro/app.js']) {
      const res = await onRequest(montarContexto({ path, metodo: 'POST' }).ctx, next);
      expect(await res.text()).toBe('ok');
    }
  });
});
