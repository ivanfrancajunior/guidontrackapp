/**
 * Limite simples de tentativas de PIN, por IP, em memória do processo.
 * É uma barreira best-effort (em serverless cada instância tem a sua memória),
 * suficiente para travar quem fica chutando o PIN pelo navegador.
 */

export const MAX_TENTATIVAS = 5;
export const JANELA_MS = 60_000;
export const BLOQUEIO_MS = 60_000;

interface Registro {
  falhas: number[];
  bloqueadoAte: number;
}

const registros = new Map<string, Registro>();

export function estaBloqueado(ip: string, agora: number = Date.now()): boolean {
  const registro = registros.get(ip);
  if (!registro) return false;
  if (registro.bloqueadoAte > agora) return true;
  registro.falhas = registro.falhas.filter((t) => agora - t < JANELA_MS);
  if (registro.falhas.length === 0 && registro.bloqueadoAte <= agora) registros.delete(ip);
  return false;
}

export function registrarFalha(ip: string, agora: number = Date.now()): void {
  const registro = registros.get(ip) ?? { falhas: [], bloqueadoAte: 0 };
  registro.falhas = registro.falhas.filter((t) => agora - t < JANELA_MS);
  registro.falhas.push(agora);
  if (registro.falhas.length >= MAX_TENTATIVAS) {
    registro.bloqueadoAte = agora + BLOQUEIO_MS;
    registro.falhas = [];
  }
  registros.set(ip, registro);
}

export function limparTentativas(ip: string): void {
  registros.delete(ip);
}

export function resetarLimites(): void {
  registros.clear();
}
