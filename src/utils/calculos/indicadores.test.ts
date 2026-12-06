import { describe, it, expect } from 'vitest';
import { TaxesData } from '../../types';
import { nopat, paybackCacMeses, porPessoa } from './indicadores';

const simples: Partial<TaxesData> = { regimeTributario: 'Simples Nacional', simplesNacional: 6 };
const real: Partial<TaxesData> = { regimeTributario: 'Lucro Real' };

describe('nopat', () => {
    it('Simples: EBITDA 600 mil continua 600 mil (o DAS já inclui o IR)', () => {
        expect(nopat(simples, 1200000, 600000)).toBeCloseTo(600000);
    });

    it('Real: EBITDA 600 mil dá 420 mil (e não 456 mil do × 0,76)', () => {
        expect(nopat(real, 1200000, 600000)).toBeCloseTo(420000);
    });
});

describe('paybackCacMeses', () => {
    it('CAC 1.200, ticket mensal 1.000 e margem 40%: 3 meses', () => {
        expect(paybackCacMeses(1200, 1000, 40)).toBeCloseTo(3);
    });

    it('ticket 0: 0, sem divisão por zero', () => {
        expect(paybackCacMeses(1200, 0, 40)).toBe(0);
    });
});

describe('porPessoa', () => {
    it('receita 20.000.000 e média de 48 pessoas: 416.666,67 por pessoa no ano', () => {
        expect(porPessoa(20000000, 48)).toBeCloseTo(416666.67, 2);
        expect(porPessoa(20000000, 48)! / 12).toBeCloseTo(34722.22, 2);
    });

    it('sem pessoas (0, vazio, negativo, texto): null, nunca Infinity nem NaN', () => {
        [0, null, undefined, -3, 'abc'].forEach(p => expect(porPessoa(20000000, p as any)).toBeNull());
    });

    it('valor estragado vale 0', () => {
        expect(porPessoa('abc' as any, 10)).toBe(0);
    });
});
