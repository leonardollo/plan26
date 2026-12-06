import { describe, expect, it } from 'vitest';
import { custoDoTurnover, pessoasDoAnoDoPlano } from './equipe';

describe('pessoasDoAnoDoPlano: a meta de headcount; sem ela, hoje + contratações; sem nada, null', () => {
    it.each([
        [{ metaHeadcount: 50, pessoasHoje: 30, contratacoes: 5 }, { pessoas: 50, origem: 'meta' }],
        [{ metaHeadcount: 0, pessoasHoje: 30, contratacoes: 5 }, { pessoas: 35, origem: 'contratacoes' }],
        [{ metaHeadcount: null, pessoasHoje: 30, contratacoes: 0 }, { pessoas: 30, origem: 'contratacoes' }],
        [{ metaHeadcount: '', pessoasHoje: 0, contratacoes: 0 }, null],
        [{ metaHeadcount: 'abc', pessoasHoje: NaN, contratacoes: undefined }, null],
    ])('%o → %o', (e, esperado) => {
        expect(pessoasDoAnoDoPlano(e)).toEqual(esperado);
    });
});

describe('custoDoTurnover: a meta comparada com hoje, sobre as pessoas do ano do plano', () => {
    const base = { turnoverAtualPct: 8.33, pessoas: 50, custoPorSaida: 93000 };

    it('meta de 12% contra 8,33% de hoje é PIOR: 6 saídas contra 4, R$ 558.000, R$ 186.000 a mais', () => {
        const r = custoDoTurnover({ ...base, metaPct: 12 });
        expect(r).toMatchObject({ tipo: 'conta', saidasHoje: 4, saidasMeta: 6, custoHoje: 372000, custoMeta: 558000, diferenca: 186000, comparacao: 'pior' });
    });

    it('meta de 6%: 3 saídas, economia de R$ 93.000', () => {
        const r = custoDoTurnover({ ...base, metaPct: 6 });
        expect(r).toMatchObject({ tipo: 'conta', saidasMeta: 3, custoMeta: 279000, diferenca: -93000, comparacao: 'melhor' });
    });

    it('meta igual a hoje: nem custo a mais nem economia', () => {
        expect(custoDoTurnover({ ...base, metaPct: 8.33 })).toMatchObject({ comparacao: 'igual', diferenca: 0 });
    });

    it('meta vazia ou 0: "falta definir a meta" (0 não é meta)', () => {
        expect(custoDoTurnover({ ...base, metaPct: 0 })).toEqual({ tipo: 'semMeta' });
        expect(custoDoTurnover({ ...base, metaPct: null })).toEqual({ tipo: 'semMeta' });
        expect(custoDoTurnover({ ...base, metaPct: '' })).toEqual({ tipo: 'semMeta' });
    });

    it('sem pessoas no ano do plano: "falta informar"', () => {
        expect(custoDoTurnover({ ...base, pessoas: null, metaPct: 12 })).toEqual({ tipo: 'semPessoas' });
    });

    it('sem turnover medido hoje: mostra a meta sem comparar', () => {
        const r = custoDoTurnover({ ...base, turnoverAtualPct: 0, metaPct: 12 });
        expect(r).toMatchObject({ tipo: 'conta', saidasHoje: null, custoHoje: null, diferenca: null, comparacao: null, saidasMeta: 6 });
    });

    it('sem custo por pessoa: saídas sim, reais não', () => {
        const r = custoDoTurnover({ ...base, custoPorSaida: 0, metaPct: 12 });
        expect(r).toMatchObject({ tipo: 'conta', saidasMeta: 6, custoMeta: null, diferenca: null, comparacao: 'pior' });
    });
});
