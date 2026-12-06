import { describe, it, expect } from 'vitest';
import { MONTHS } from '../../types';
import { anualDoMensal, custoContratacoesMensal, custoDasNovasNoAno, custoMensalPorPessoa } from './contratacoes';

describe('custoContratacoesMensal', () => {
    it('2 contratações × 60 mil/ano a partir de julho somam 10 mil de jul a dez', () => {
        const c = custoContratacoesMensal([{ id: '1', department: 'X', currentHeadcount: 0, newHires: 2, avgAnnualCost: 60000, mesEntrada: 'jul' }]);
        expect(c.jun).toBe(0);
        expect(c.jul).toBeCloseTo(10000);
        expect(c.dez).toBeCloseTo(10000);
    });

    it('sem mesEntrada (plano antigo) entra em janeiro', () => {
        const c = custoContratacoesMensal([{ id: '1', department: 'X', currentHeadcount: 0, newHires: 1, avgAnnualCost: 24000 }]);
        MONTHS.forEach(m => expect(c[m]).toBeCloseTo(2000));
    });

    it('newHires ou avgAnnualCost vazio dá 0, sem NaN', () => {
        const c = custoContratacoesMensal([
            { id: '1', department: 'X', currentHeadcount: 0, newHires: null as any, avgAnnualCost: 60000, mesEntrada: 'jan' },
            { id: '2', department: 'Y', currentHeadcount: 0, newHires: 2, avgAnnualCost: NaN, mesEntrada: null },
        ]);
        MONTHS.forEach(m => expect(c[m]).toBe(0));
    });

    it('lista ausente dá 12 meses zerados', () => {
        expect(Object.keys(custoContratacoesMensal(undefined))).toHaveLength(12);
    });

    it('soma vários itens da tabela', () => {
        const c = custoContratacoesMensal([
            { id: '1', department: 'X', currentHeadcount: 0, newHires: 1, avgAnnualCost: 24000, mesEntrada: 'jan' },
            { id: '2', department: 'Y', currentHeadcount: 0, newHires: 2, avgAnnualCost: 60000, mesEntrada: 'jul' },
        ]);
        expect(c.jan).toBeCloseTo(2000);
        expect(c.jul).toBeCloseTo(12000);
    });
});

describe('custoDasNovasNoAno', () => {
    it('3 pessoas, R$ 7.500 por mês, entrada em fevereiro: 3 × 7.500 × 11 = 247.500', () => {
        const item = { id: '1', department: 'X', currentHeadcount: 5, newHires: 3, avgAnnualCost: 7500 * 12, mesEntrada: 'fev' as const };
        expect(custoDasNovasNoAno(item)).toBeCloseTo(247500, 6);
        // É o mesmo número que entra na folha do orçamento, mês a mês.
        const mensal = custoContratacoesMensal([item]);
        expect(MONTHS.reduce((s, m) => s + mensal[m]!, 0)).toBeCloseTo(247500, 6);
    });

    it('sem mês (plano antigo) conta os 12 meses; dezembro conta 1', () => {
        expect(custoDasNovasNoAno({ id: '1', department: 'X', currentHeadcount: 0, newHires: 1, avgAnnualCost: 24000 })).toBeCloseTo(24000);
        expect(custoDasNovasNoAno({ id: '1', department: 'X', currentHeadcount: 0, newHires: 1, avgAnnualCost: 24000, mesEntrada: 'dez' })).toBeCloseTo(2000);
    });

    it('vazio ou estragado: 0, sem NaN', () => {
        expect(custoDasNovasNoAno({ id: '1', department: 'X', currentHeadcount: 0, newHires: null as any, avgAnnualCost: 'abc' as any })).toBe(0);
    });
});

describe('custo por pessoa por mês e por ano', () => {
    it('lê o anual ÷ 12 e grava o mensal × 12', () => {
        expect(custoMensalPorPessoa(90000)).toBe(7500);
        expect(custoMensalPorPessoa(null)).toBeNull();
        expect(anualDoMensal('7500')).toBe('90000');
        expect(anualDoMensal('')).toBe('');
        expect(anualDoMensal('abc')).toBe('');
    });
});
