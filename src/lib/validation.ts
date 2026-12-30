import { z } from 'zod';
import type { CardInput } from './types';
import { parseDataInput } from './prazo';

export function limparOes(oes: string[]): string[] {
  const vistas = new Set<string>();
  for (const bruta of oes) {
    const numero = bruta.trim().toUpperCase();
    if (numero) vistas.add(numero);
  }
  return [...vistas];
}

function textoOpcional(max: number, mensagem: string) {
  return z
    .string()
    .max(max, mensagem)
    .optional()
    .nullable()
    .transform((v) => {
      const t = (v ?? '').trim();
      return t ? t : null;
    });
}

export const cardInputSchema = z.object({
  cliente: z
    .string({ error: 'Informe o nome do cliente.' })
    .trim()
    .min(1, 'Informe o nome do cliente.')
    .max(120, 'Nome do cliente muito longo (máx. 120).'),
  telefone: z
    .string({ error: 'Informe o telefone.' })
    .trim()
    .min(8, 'Informe um telefone com DDD.')
    .max(20, 'Telefone muito longo (máx. 20).'),
  servico: z
    .string({ error: 'Informe o serviço.' })
    .trim()
    .min(1, 'Informe o serviço.')
    .max(120, 'Serviço muito longo (máx. 120).'),
  oes: z
    .array(z.string({ error: 'O.E. inválida.' }), { error: 'Informe pelo menos uma O.E.' })
    .transform(limparOes)
    .refine((a) => a.length >= 1, { message: 'Informe pelo menos uma O.E.' })
    .refine((a) => a.length <= 20, { message: 'Máximo de 20 O.E.s por serviço.' }),
  itens: textoOpcional(600, 'Itens/descrição muito longo (máx. 600).'),
  modelo: textoOpcional(80, 'Modelo muito longo (máx. 80).'),
  aro_tala: textoOpcional(40, 'Aro x Tala muito longo (máx. 40).'),
  observacao: textoOpcional(1000, 'Observação muito longa (máx. 1000).'),
  responsavel: textoOpcional(60, 'Responsável muito longo (máx. 60).'),
});

export function parseCardInput(raw: unknown): CardInput {
  return cardInputSchema.parse(raw) as CardInput;
}

const dataFinalizacaoSchema = z
  .string({ error: 'Informe a data de finalização.' })
  .trim()
  .min(1, 'Informe a data de finalização.')
  .refine((v) => parseDataInput(v) !== null, {
    message: 'Data inválida. Use DD-MM-AAAA.',
  })
  .transform((v) => parseDataInput(v) as string);

/** Valida DD-MM-YYYY e devolve ISO YYYY-MM-DD. */
export function parseDataFinalizacao(raw: unknown): string {
  return dataFinalizacaoSchema.parse(raw);
}

const textoCurtoOpcional = (max: number, erroTipo: string, erroTamanho: string) =>
  z
    .string({ error: erroTipo })
    .trim()
    .max(max, erroTamanho)
    .optional()
    .nullable()
    .transform((v) => (v ? v : null));

const motivoSchema = textoCurtoOpcional(300, 'Motivo inválido.', 'Motivo muito longo (máx. 300).');
const notaSchema = textoCurtoOpcional(300, 'Nota inválida.', 'Nota muito longa (máx. 300).');

export function parseMotivo(raw: unknown): string | null {
  return motivoSchema.parse(raw);
}

export function parseNotaRetirada(raw: unknown): string | null {
  return notaSchema.parse(raw);
}
