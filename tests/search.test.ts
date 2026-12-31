import { describe, expect, it } from 'vitest';
import { cartaoCombina } from '@/lib/search';

const card = { cliente: 'João da Silva', telefone: '(21) 99999-9182', oes: ['6150'] };

describe('busca', () => {
  it('casa nome sem acento e sem caixa', () => {
    expect(cartaoCombina(card, 'joao')).toBe(true);
  });

  it('casa telefone comparando só dígitos', () => {
    expect(cartaoCombina(card, '9999')).toBe(true);
  });

  it('casa número de O.E.', () => {
    expect(cartaoCombina(card, '6150')).toBe(true);
  });

  it('busca vazia casa tudo', () => {
    expect(cartaoCombina(card, '')).toBe(true);
    expect(cartaoCombina(card, '   ')).toBe(true);
  });

  it('casa serviço e modelo sem acento e sem caixa', () => {
    const completo = { ...card, servico: 'Pintura e polimento', modelo: 'Mavic CXP 22' };
    expect(cartaoCombina(completo, 'polimento')).toBe(true);
    expect(cartaoCombina(completo, 'mavic')).toBe(true);
  });

  it('não casa quem não tem relação', () => {
    expect(cartaoCombina(card, 'Mavic')).toBe(false);
  });
});
