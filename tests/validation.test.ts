import { describe, expect, it } from 'vitest';
import { ZodError } from 'zod';
import { parseCardInput, parseDataFinalizacao, parseMotivo } from '@/lib/validation';

const base = {
  cliente: 'João da Silva',
  telefone: '(21) 99999-9182',
  servico: 'Pintura',
  oes: ['6150'],
};

describe('validação do cartão', () => {
  it('exige cliente, telefone, serviço e pelo menos uma O.E.', () => {
    expect(() => parseCardInput({ ...base, cliente: '  ' })).toThrow(ZodError);
    expect(() => parseCardInput({ ...base, telefone: '' })).toThrow(ZodError);
    expect(() => parseCardInput({ ...base, servico: '' })).toThrow(ZodError);
    expect(() => parseCardInput({ ...base, oes: [] })).toThrow(/Informe pelo menos uma O\.E\./);
  });

  it('normaliza O.E.s (trim, maiúsculas, sem duplicatas)', () => {
    const card = parseCardInput({ ...base, oes: [' 6150 ', '6150', 'abc'] });
    expect(card.oes).toEqual(['6150', 'ABC']);
  });

  it('transforma opcionais vazios em null', () => {
    const card = parseCardInput({ ...base, itens: '  ', modelo: 'Mavic', observacao: '' });
    expect(card.itens).toBeNull();
    expect(card.modelo).toBe('Mavic');
    expect(card.observacao).toBeNull();
  });
});

describe('data de finalização', () => {
  it('aceita DD-MM-YYYY e devolve ISO', () => {
    expect(parseDataFinalizacao('28-12-2026')).toBe('2026-12-28');
  });

  it('recusa data inválida', () => {
    expect(() => parseDataFinalizacao('31-02-2026')).toThrow();
    expect(() => parseDataFinalizacao('')).toThrow();
    expect(() => parseDataFinalizacao('2026-12-28')).toThrow();
  });
});

describe('motivo de arquivamento', () => {
  it('opcional e vazio vira null', () => {
    expect(parseMotivo(undefined)).toBeNull();
    expect(parseMotivo('  ')).toBeNull();
    expect(parseMotivo('Retirado')).toBe('Retirado');
  });
});
