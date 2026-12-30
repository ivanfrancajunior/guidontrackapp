import { describe, expect, it } from 'vitest';
import {
  compararPin,
  criarTokenSessao,
  DURACAO_SESSAO_SEGUNDOS,
  sanitizarDestino,
  verificarTokenSessao,
} from '@/lib/auth';

describe('sessão assinada (cookie)', () => {
  const segredo = 'segredo-de-teste';
  const agora = 1_800_000_000_000;

  it('aceita token recém-criado e dentro da validade', async () => {
    const token = await criarTokenSessao(segredo, agora);
    expect(await verificarTokenSessao(token, segredo, agora)).toBe(true);
    expect(await verificarTokenSessao(token, segredo, agora + 1000)).toBe(true);
    expect(
      await verificarTokenSessao(token, segredo, agora + DURACAO_SESSAO_SEGUNDOS * 1000 - 1),
    ).toBe(true);
  });

  it('recusa token expirado', async () => {
    const token = await criarTokenSessao(segredo, agora);
    expect(
      await verificarTokenSessao(token, segredo, agora + DURACAO_SESSAO_SEGUNDOS * 1000),
    ).toBe(false);
  });

  it('recusa token adulterado, de outro segredo, vazio ou malformado', async () => {
    const token = await criarTokenSessao(segredo, agora);
    const [expira, assinatura] = token.split('.');

    expect(await verificarTokenSessao(token, 'outro-segredo', agora)).toBe(false);
    expect(await verificarTokenSessao(`${Number(expira) + 1}.${assinatura}`, segredo, agora)).toBe(
      false,
    );
    // adultera o primeiro caractere da assinatura (6 bits significativos, sem risco de cair no padding do base64url)
    const primeiro = assinatura[0] === 'A' ? 'B' : 'A';
    expect(
      await verificarTokenSessao(`${expira}.${primeiro}${assinatura.slice(1)}`, segredo, agora),
    ).toBe(false);
    expect(await verificarTokenSessao(`${expira}.${assinatura}.extra`, segredo, agora)).toBe(false);
    expect(await verificarTokenSessao('', segredo, agora)).toBe(false);
    expect(await verificarTokenSessao('lixo', segredo, agora)).toBe(false);
    expect(await verificarTokenSessao('abc.def', segredo, agora)).toBe(false);
    expect(await verificarTokenSessao(undefined, segredo, agora)).toBe(false);
    expect(await verificarTokenSessao(null, segredo, agora)).toBe(false);
  });
});

describe('comparação de PIN', () => {
  it('confere PIN igual e recusa diferente ou vazio', async () => {
    expect(await compararPin('7052', '7052')).toBe(true);
    expect(await compararPin('7053', '7052')).toBe(false);
    expect(await compararPin('70520', '7052')).toBe(false);
    expect(await compararPin('', '7052')).toBe(false);
  });
});

describe('sanitizarDestino (?next=)', () => {
  it('aceita caminho interno, inclusive com query', () => {
    expect(sanitizarDestino('/arquivados')).toBe('/arquivados');
    expect(sanitizarDestino('/arquivados?busca=joao')).toBe('/arquivados?busca=joao');
  });

  it('recusa destino externo, login e api', () => {
    expect(sanitizarDestino(null)).toBe('/');
    expect(sanitizarDestino(undefined)).toBe('/');
    expect(sanitizarDestino('')).toBe('/');
    expect(sanitizarDestino('https://evil.example')).toBe('/');
    expect(sanitizarDestino('//evil.example')).toBe('/');
    expect(sanitizarDestino('/\\evil.example')).toBe('/');
    expect(sanitizarDestino('/login')).toBe('/');
    expect(sanitizarDestino('/login?next=/x')).toBe('/');
    expect(sanitizarDestino('/api/cards')).toBe('/');
  });
});
