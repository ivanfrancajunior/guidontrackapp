import { DIAS_OK_ATE, PRAZO_MAXIMO_DIAS } from './constants';

const FUSO = 'America/Sao_Paulo';

export { PRAZO_MAXIMO_DIAS };

export type PrazoStatus = 'ok' | 'warn' | 'vencido';

function partesData(iso: string): [number, number, number] {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) throw new Error(`Data ISO inválida: ${iso}`);
  return [Number(m[1]), Number(m[2]), Number(m[3])];
}

function isoParaUTC(iso: string): number {
  const [ano, mes, dia] = partesData(iso);
  return Date.UTC(ano, mes - 1, dia);
}

/** Data de hoje (YYYY-MM-DD) no fuso de São Paulo. */
export function hojeSP(now: Date = new Date()): string {
  const partes = new Intl.DateTimeFormat('en-CA', {
    timeZone: FUSO,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);
  const valor = (tipo: string) => partes.find((p) => p.type === tipo)?.value ?? '';
  return `${valor('year')}-${valor('month')}-${valor('day')}`;
}

/** ISO YYYY-MM-DD -> DD-MM-YYYY. */
export function formatarData(iso: string | null | undefined): string {
  if (!iso) return '';
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) return '';
  return `${m[3]}-${m[2]}-${m[1]}`;
}

/** Timestamp ISO UTC -> data de calendário YYYY-MM-DD no fuso de São Paulo. */
export function dataSP(isoDatetime: string): string {
  return hojeSP(new Date(isoDatetime));
}

/** Timestamp ISO UTC -> "DD-MM-YYYY HH:mm" no fuso de São Paulo. */
export function formatarDataHora(isoDatetime: string): string {
  const data = new Date(isoDatetime);
  if (Number.isNaN(data.getTime())) return '';
  const partes = new Intl.DateTimeFormat('pt-BR', {
    timeZone: FUSO,
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(data);
  const valor = (tipo: string) => partes.find((p) => p.type === tipo)?.value ?? '';
  return `${valor('day')}-${valor('month')}-${valor('year')} ${valor('hour')}:${valor('minute')}`;
}

/**
 * Aceita DD-MM-YYYY (dia/mês com 1 ou 2 dígitos) e devolve ISO YYYY-MM-DD.
 * Retorna null se não for uma data de calendário válida.
 */
export function parseDataInput(valor: string): string | null {
  const m = /^(\d{1,2})-(\d{1,2})-(\d{4})$/.exec(valor.trim());
  if (!m) return null;
  const dia = Number(m[1]);
  const mes = Number(m[2]);
  const ano = Number(m[3]);
  if (ano < 1900 || ano > 2100) return null;
  const dt = new Date(Date.UTC(ano, mes - 1, dia));
  if (dt.getUTCFullYear() !== ano || dt.getUTCMonth() !== mes - 1 || dt.getUTCDate() !== dia) {
    return null;
  }
  return `${String(ano).padStart(4, '0')}-${String(mes).padStart(2, '0')}-${String(dia).padStart(2, '0')}`;
}

/** Máscara progressiva dd-mm-aaaa para o input de data. */
export function mascararData(valor: string): string {
  const digitos = valor.replace(/\D/g, '').slice(0, 8);
  if (digitos.length <= 2) return digitos;
  if (digitos.length <= 4) return `${digitos.slice(0, 2)}-${digitos.slice(2)}`;
  return `${digitos.slice(0, 2)}-${digitos.slice(2, 4)}-${digitos.slice(4)}`;
}

/** Diferença em dias de calendário: ref - data. */
export function diffDias(dataIso: string, refIso: string): number {
  return Math.round((isoParaUTC(refIso) - isoParaUTC(dataIso)) / 86_400_000);
}

/** Dias parados desde a data (nunca negativo). */
export function diasParados(dataIso: string, hojeIso: string): number {
  return Math.max(0, diffDias(dataIso, hojeIso));
}

export function classificarPrazo(dias: number): PrazoStatus {
  if (dias <= DIAS_OK_ATE) return 'ok';
  if (dias < PRAZO_MAXIMO_DIAS) return 'warn';
  return 'vencido';
}
