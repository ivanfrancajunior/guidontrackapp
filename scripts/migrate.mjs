// Aplica as migrações SQL em db/migrations na ordem alfabética.
// Usa TURSO_DATABASE_URL / TURSO_AUTH_TOKEN quando definidos; senão, file:local.db.
// Uso: npm run db:migrate  (carrega o .env da raiz do projeto)
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createClient } from '@libsql/client';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const migrationsDir = join(root, 'db', 'migrations');

const urlConfigurada = (process.env.TURSO_DATABASE_URL || '').trim();
const authToken = (process.env.TURSO_AUTH_TOKEN || '').trim();
const url = urlConfigurada || 'file:local.db';
const remoto = !url.startsWith('file:');

if (remoto && !authToken) {
  console.error(
    'TURSO_DATABASE_URL definido, mas falta TURSO_AUTH_TOKEN no .env. ' +
      'Gere um token com: turso db tokens create guidon-tracker',
  );
  process.exit(1);
}

let destino = url;
if (remoto) {
  try {
    destino = `Turso (${new URL(url).hostname})`;
  } catch {
    destino = 'Turso (remoto)';
  }
}

const client = createClient({ url, authToken: authToken || undefined });

try {
  const files = readdirSync(migrationsDir)
    .filter((name) => name.endsWith('.sql'))
    .sort();

  for (const file of files) {
    const sql = readFileSync(join(migrationsDir, file), 'utf8');
    await client.executeMultiple(sql);
    console.log(`Migração aplicada: ${file}`);
  }

  const resultado = await client.execute(
    "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name",
  );
  const tabelas = resultado.rows.map((linha) => String(linha.name));
  console.log(`${files.length} migração(ões) aplicada(s) em ${destino}.`);
  console.log(`Tabelas: ${tabelas.length > 0 ? tabelas.join(', ') : '(nenhuma)'}`);
} catch (erro) {
  console.error(`Falha ao aplicar migrações em ${destino}:`, erro instanceof Error ? erro.message : erro);
  process.exitCode = 1;
} finally {
  client.close();
}
