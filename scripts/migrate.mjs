// Aplica as migrações SQL em db/migrations na ordem alfabética.
// Usa TURSO_DATABASE_URL / TURSO_AUTH_TOKEN quando definidos; senão, file:local.db.
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createClient } from '@libsql/client';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const migrationsDir = join(root, 'db', 'migrations');

const url = process.env.TURSO_DATABASE_URL || 'file:local.db';
const authToken = process.env.TURSO_AUTH_TOKEN || undefined;

const client = createClient({ url, authToken });

const files = readdirSync(migrationsDir)
  .filter((name) => name.endsWith('.sql'))
  .sort();

for (const file of files) {
  const sql = readFileSync(join(migrationsDir, file), 'utf8');
  await client.executeMultiple(sql);
  console.log(`Migração aplicada: ${file}`);
}

const origem = url.startsWith('file:') ? url : 'Turso (remoto)';
console.log(`${files.length} migração(ões) aplicada(s) em ${origem}.`);
client.close();
