import { describe, expect, it } from 'vitest';
import { cicloFinanceiro, notaDoCiclo, situacaoDoCiclo } from './cicloFinanceiro';

const prazos = (r: unknown, e: unknown, p: unknown) =>
  ({ prazoMedioRecebimento: r, prazoMedioEstocagem: e, prazoMedioPagamento: p }) as never;

describe('cicloFinanceiro — recebimento + estoque − pagamento, lido na hora', () => {
  it('30, 10 e 28 dias: 12 dias', () => {
    expect(cicloFinanceiro(prazos(30, 10, 28))).toBe(12);
  });

  it('os três ausentes (null, undefined, texto vazio): não informado (null), nunca 0', () => {
    expect(cicloFinanceiro(prazos(null, null, null))).toBeNull();
    expect(cicloFinanceiro(prazos(undefined, undefined, undefined))).toBeNull();
    expect(cicloFinanceiro(prazos('', '', ''))).toBeNull();
  });

  it('plano antigo sem o bloco de capital de giro: não informado', () => {
    expect(cicloFinanceiro(undefined)).toBeNull();
    expect(cicloFinanceiro(null)).toBeNull();
  });

  it('0 digitado é resposta: os três em 0 dão 0 dias', () => {
    expect(cicloFinanceiro(prazos(0, 0, 0))).toBe(0);
  });

  it('texto não numérico, objeto estragado, NaN ou infinito gravado: ausente, nunca NaN', () => {
    expect(cicloFinanceiro(prazos('abc', { toString: null }, NaN))).toBeNull();
    expect(cicloFinanceiro(prazos(Infinity, 'x', {}))).toBeNull();
    expect(cicloFinanceiro(prazos('abc', 10, 4))).toBe(6);
  });

  it('número gravado como texto ("30") conta como número', () => {
    expect(cicloFinanceiro(prazos('30', 10, 28))).toBe(12);
  });

  it('um ou dois ausentes: contam como 0', () => {
    expect(cicloFinanceiro(prazos(45, null, null))).toBe(45);
    expect(cicloFinanceiro(prazos(null, 0, 30))).toBe(-30);
  });

  it('recebe à vista e paga em 30 dias: ciclo negativo, que é legítimo', () => {
    expect(cicloFinanceiro(prazos(0, 0, 30))).toBe(-30);
  });

  it('prazo negativo não existe: vale 0', () => {
    expect(cicloFinanceiro(prazos(-10, 0, 5))).toBe(-5);
  });
});

describe('notaDoCiclo — o que dizer junto do número', () => {
  it('os três em 0: à vista, sem estoque, e pede para informar se ainda não informou', () => {
    expect(notaDoCiclo(situacaoDoCiclo(prazos(0, 0, 0)), 'aqui')).toBe(
      'Recebe e paga à vista, sem estoque. Se você ainda não informou os prazos, informe aqui.',
    );
  });

  it('um ausente: diz qual falta', () => {
    expect(notaDoCiclo(situacaoDoCiclo(prazos(30, null, 28)), 'aqui')).toBe('Falta informar o prazo de estocagem.');
  });

  it('dois ausentes: diz os dois', () => {
    expect(notaDoCiclo(situacaoDoCiclo(prazos(null, 10, '')), 'aqui')).toBe('Falta informar o prazo de recebimento e o de pagamento.');
  });

  it('os três ausentes ou os três informados (não todos 0): sem nota', () => {
    expect(notaDoCiclo(situacaoDoCiclo(prazos(null, null, null)), 'aqui')).toBeNull();
    expect(notaDoCiclo(situacaoDoCiclo(prazos(30, 0, 28)), 'aqui')).toBeNull();
  });
});
