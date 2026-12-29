export type CardStatus = 'em_andamento' | 'concluido' | 'arquivado';

export interface CardFotoMeta {
  id: string;
  /** ISO 8601 UTC */
  criado_em: string;
}

export interface CardHistoricoItem {
  id: number;
  tipo: string;
  nota: string | null;
  /** ISO 8601 UTC */
  criado_em: string;
}

export interface Card {
  id: string;
  cliente: string;
  telefone: string;
  servico: string;
  itens: string | null;
  modelo: string | null;
  aro_tala: string | null;
  observacao: string | null;
  responsavel: string | null;
  status: CardStatus;
  /** Data de calendário em ISO YYYY-MM-DD (exibida como DD-MM-YYYY). */
  data_finalizacao: string | null;
  motivo_arquivo: string | null;
  arquivado_em: string | null;
  criado_em: string;
  atualizado_em: string;
  oes: string[];
  fotos: CardFotoMeta[];
  historico: CardHistoricoItem[];
}

export type CardsPorStatus = Record<CardStatus, Card[]>;

export interface CardInput {
  cliente: string;
  telefone: string;
  servico: string;
  oes: string[];
  itens: string | null;
  modelo: string | null;
  aro_tala: string | null;
  observacao: string | null;
  responsavel: string | null;
}
