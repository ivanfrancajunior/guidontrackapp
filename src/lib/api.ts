import { ZodError } from 'zod';
import { AppError } from './errors';

export function jsonResponse(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  });
}

export function errorResponse(error: unknown): Response {
  if (error instanceof AppError) {
    return jsonResponse({ error: error.message }, error.status);
  }
  if (error instanceof ZodError) {
    return jsonResponse({ error: error.issues[0]?.message ?? 'Dados inválidos.' }, 400);
  }
  console.error('[api] erro inesperado:', error);
  return jsonResponse({ error: 'Erro interno. Tente novamente.' }, 500);
}

export async function lerJson(request: Request): Promise<unknown> {
  try {
    return await request.json();
  } catch {
    throw new AppError('Requisição inválida.', 400);
  }
}

export function campoDoCorpo(corpo: unknown, campo: string): unknown {
  if (corpo && typeof corpo === 'object' && campo in corpo) {
    return (corpo as Record<string, unknown>)[campo];
  }
  return undefined;
}

/** Envolve o handler para transformar erros em respostas JSON padronizadas. */
export async function executar(handler: () => Promise<Response>): Promise<Response> {
  try {
    return await handler();
  } catch (error) {
    return errorResponse(error);
  }
}
