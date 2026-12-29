import { describe, expect, it } from 'vitest';
import {
  classificarPrazo,
  diffDias,
  diasParados,
  formatarData,
  formatarDataHora,
  hojeSP,
  mascararData,
  parseDataInput,
} from '@/lib/prazo';

describe('datas DD-MM-YYYY', () => {
  it('formata ISO para DD-MM-YYYY', () => {
    expect(formatarData('2026-12-28')).toBe('28-12-2026');
  });

  it('converte DD-MM-YYYY para ISO', () => {
    expect(parseDataInput('28-12-2026')).toBe('2026-12-28');
  });

  it('recusa datas que não existem no calendário', () => {
    expect(parseDataInput('31-02-2026')).toBeNull();
    expect(parseDataInput('29-02-2025')).toBeNull();
    expect(parseDataInput('29-02-2024')).toBe('2024-02-29');
    expect(parseDataInput('texto livre')).toBeNull();
  });

  it('aplica máscara progressiva dd-mm-aaaa', () => {
    expect(mascararData('28122026')).toBe('28-12-2026');
    expect(mascararData('28')).toBe('28');
    expect(mascararData('2812')).toBe('28-12');
  });
});

describe('prazo de 90 dias', () => {
  it('calcula a diferença em dias de calendário', () => {
    expect(diffDias('2026-12-01', '2026-12-31')).toBe(30);
    expect(diasParados('2026-12-31', '2026-12-01')).toBe(0);
  });

  it('classifica 0–30 ok, 31–89 atenção, ≥90 vencido', () => {
    expect(classificarPrazo(0)).toBe('ok');
    expect(classificarPrazo(30)).toBe('ok');
    expect(classificarPrazo(31)).toBe('warn');
    expect(classificarPrazo(89)).toBe('warn');
    expect(classificarPrazo(90)).toBe('vencido');
    expect(classificarPrazo(120)).toBe('vencido');
  });
});

describe('fuso de São Paulo', () => {
  it('considera o dia de calendário em SP, não em UTC', () => {
    expect(hojeSP(new Date('2026-12-29T01:30:00Z'))).toBe('2026-12-28');
  });

  it('formata data/hora em SP', () => {
    expect(formatarDataHora('2026-12-29T01:30:00Z')).toBe('28-12-2026 22:30');
  });
});
