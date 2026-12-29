import { createClient, type Client } from '@libsql/client';

let client: Client | null = null;

/**
 * Cliente Turso/libSQL do servidor.
 * Em produção/turso usa TURSO_DATABASE_URL + TURSO_AUTH_TOKEN (variáveis do Netlify).
 * Sem elas, usa o arquivo local file:local.db.
 */
export function getClient(): Client {
  if (!client) {
    const url =
      process.env.TURSO_DATABASE_URL || import.meta.env.TURSO_DATABASE_URL || 'file:local.db';
    const authToken =
      process.env.TURSO_AUTH_TOKEN || import.meta.env.TURSO_AUTH_TOKEN || undefined;
    client = createClient({ url, authToken });
  }
  return client;
}

/** Usado pelos testes para injetar um banco temporário. */
export function setClientForTests(testClient: Client | null): void {
  client = testClient;
}
