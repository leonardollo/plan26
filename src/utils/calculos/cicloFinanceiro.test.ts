import { describe, expect, it } from 'vitest';
import { cicloFinanceiro } from './cicloFinanceiro';

const prazos = (r: unknown, e: unknown, p: unknown) =>
  ({ prazoMedioRecebimento: r, prazoMedioEstocagem: e, prazoMedioPagamento: p }) as never;

describe('cicloFinanceiro — recebimento + estoque − pagamento, lido na hora', () => {
  it('30, 10 e 28 dias: 12 dias', () => {
    expect(cicloFinanceiro(prazos(30, 10, 28))).toBe(12);
  });

  it('prazos vazios: não informado (null), nunca 0', () => {
    expect(cicloFinanceiro(prazos(null, null, null))).toBeNull();
    expect(cicloFinanceiro(prazos(undefined, undefined, undefined))).toBeNull();
    expect(cicloFinanceiro(prazos('', '', ''))).toBeNull();
  });

  it('os três em zero (como o plano nasce): não informado', () => {
    expect(cicloFinanceiro(prazos(0, 0, 0))).toBeNull();
  });

  it('plano antigo sem o bloco de capital de giro: não informado', () => {
    expect(cicloFinanceiro(undefined)).toBeNull();
    expect(cicloFinanceiro(null)).toBeNull();
  });

  it('texto, objeto estragado ou NaN gravado: vale vazio, nunca NaN', () => {
    expect(cicloFinanceiro(prazos('abc', { toString: null }, NaN))).toBeNull();
    expect(cicloFinanceiro(prazos('abc', 10, 4))).toBe(6);
    expect(Number.isNaN(cicloFinanceiro(prazos(Infinity, 'x', {})) as number)).toBe(false);
  });

  it('número gravado como texto ("30") conta como número', () => {
    expect(cicloFinanceiro(prazos('30', 10, 28))).toBe(12);
  });

  it('só um prazo informado: os outros valem 0', () => {
    expect(cicloFinanceiro(prazos(45, null, null))).toBe(45);
  });

  it('recebe à vista e paga em 30 dias: ciclo negativo, que é legítimo', () => {
    expect(cicloFinanceiro(prazos(0, 0, 30))).toBe(-30);
  });

  it('prazo negativo não existe: vale 0', () => {
    expect(cicloFinanceiro(prazos(-10, 0, 5))).toBe(-5);
  });
});
