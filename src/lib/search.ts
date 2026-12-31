export function normalizarBusca(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

export function telefoneDigitos(s: string): string {
  return s.replace(/\D/g, '');
}

/** Busca por cliente (sem acento/caixa), nº de O.E., telefone (só dígitos), serviço ou modelo. */
export function cartaoCombina(
  card: {
    cliente: string;
    telefone: string;
    oes: string[];
    servico?: string | null;
    modelo?: string | null;
  },
  query: string,
): boolean {
  const q = normalizarBusca(query);
  if (!q) return true;
  if (normalizarBusca(card.cliente).includes(q)) return true;
  if (card.oes.some((oe) => normalizarBusca(oe).includes(q))) return true;
  if (card.servico && normalizarBusca(card.servico).includes(q)) return true;
  if (card.modelo && normalizarBusca(card.modelo).includes(q)) return true;
  const qDigitos = telefoneDigitos(query);
  if (qDigitos && telefoneDigitos(card.telefone).includes(qDigitos)) return true;
  return false;
}
