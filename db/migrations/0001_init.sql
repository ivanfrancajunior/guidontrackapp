-- Fase 1 — Área de Clientes
-- Datas de calendário (data_finalizacao) em YYYY-MM-DD; timestamps em ISO 8601 UTC.

CREATE TABLE IF NOT EXISTS cards (
  id TEXT PRIMARY KEY,
  cliente TEXT NOT NULL,
  telefone TEXT NOT NULL,
  servico TEXT NOT NULL,
  itens TEXT,
  modelo TEXT,
  aro_tala TEXT,
  observacao TEXT,
  responsavel TEXT,
  status TEXT NOT NULL DEFAULT 'em_andamento'
    CHECK (status IN ('em_andamento', 'concluido', 'arquivado')),
  data_finalizacao TEXT,
  motivo_arquivo TEXT,
  arquivado_em TEXT,
  criado_em TEXT NOT NULL,
  atualizado_em TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_cards_status ON cards (status);

CREATE TABLE IF NOT EXISTS card_oes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  card_id TEXT NOT NULL REFERENCES cards (id) ON DELETE CASCADE,
  numero TEXT NOT NULL,
  posicao INTEGER NOT NULL DEFAULT 0,
  UNIQUE (card_id, numero)
);

CREATE INDEX IF NOT EXISTS idx_card_oes_card ON card_oes (card_id);
CREATE INDEX IF NOT EXISTS idx_card_oes_numero ON card_oes (numero);

CREATE TABLE IF NOT EXISTS card_fotos (
  id TEXT PRIMARY KEY,
  card_id TEXT NOT NULL REFERENCES cards (id) ON DELETE CASCADE,
  mime TEXT NOT NULL,
  dados BLOB NOT NULL,
  tamanho INTEGER NOT NULL,
  criado_em TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_card_fotos_card ON card_fotos (card_id);

CREATE TABLE IF NOT EXISTS card_historico (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  card_id TEXT NOT NULL REFERENCES cards (id) ON DELETE CASCADE,
  tipo TEXT NOT NULL,
  nota TEXT,
  criado_em TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_card_historico_card ON card_historico (card_id);
