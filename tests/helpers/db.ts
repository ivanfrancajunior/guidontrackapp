import { randomUUID } from 'node:crypto';
import { mkdirSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { createClient, type Client } from '@libsql/client';

const MIGRATION = readFileSync(
  join(process.cwd(), 'db', 'migrations', '0001_init.sql'),
  'utf8',
);

export const TMP_DIR = join(process.cwd(), 'tests', '.tmp');

/** Cria um banco SQLite temporário com as migrações aplicadas. */
export async function criarBancoTeste(): Promise<{
  db: Client;
  url: string;
  limpar: () => void;
}> {
  mkdirSync(TMP_DIR, { recursive: true });
  const nome = `${randomUUID()}.db`;
  const caminho = join(TMP_DIR, nome);
  // URL relativa com barras normais funciona no Windows e no Linux.
  const url = `file:tests/.tmp/${nome}`;
  const db = createClient({ url });
  await db.executeMultiple(MIGRATION);
  return {
    db,
    url,
    limpar: () => {
      try {
        db.close();
      } catch {
        // já fechado
      }
      // No Windows o libsql pode segurar o arquivo por alguns instantes após o close;
      // o arquivo fica em tests/.tmp (ignorado pelo git) e não atrapalha o teste.
      for (const sufixo of ['', '-wal', '-shm', '-journal']) {
        try {
          rmSync(`${caminho}${sufixo}`, { force: true });
        } catch {
          // arquivo ainda bloqueado pelo SO
        }
      }
    },
  };
}

export const CARD_BASE = {
  cliente: 'João da Silva',
  telefone: '(21) 99999-9182',
  servico: 'Pintura',
  oes: ['6150'],
};
