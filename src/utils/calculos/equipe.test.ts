import { describe, expect, it } from 'vitest';
import { custoDoTurnover, pessoasDoAnoDoPlano, pessoasHojeEContratacoes } from './equipe';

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

    it('sem turnover medido hoje (null): mostra a meta sem comparar', () => {
        const r = custoDoTurnover({ ...base, turnoverAtualPct: null, metaPct: 12 });
        expect(r).toMatchObject({ tipo: 'conta', saidasHoje: null, custoHoje: null, diferenca: null, comparacao: null, saidasMeta: 6 });
    });

    it('sem custo por pessoa: saídas sim, reais não', () => {
        const r = custoDoTurnover({ ...base, custoPorSaida: 0, metaPct: 12 });
        expect(r).toMatchObject({ tipo: 'conta', saidasMeta: 6, custoMeta: null, diferenca: null, comparacao: 'pior' });
    });
});

describe('pessoas de hoje: setores informados na aba de contratações; sem nenhum informado, a Coleta', () => {
    it('Coleta 50, um setor contratando 2 sem "hoje" → 52 no ano do plano', () => {
        const hoje = pessoasHojeEContratacoes([{ department: 'TI', currentHeadcount: null, newHires: 2 }], 50);
        expect(hoje).toEqual({ hoje: 50, contratacoes: 2, origemHoje: 'coleta' });
        expect(pessoasDoAnoDoPlano({ metaHeadcount: null, pessoasHoje: hoje.hoje, contratacoes: hoje.contratacoes })).toEqual({ pessoas: 52, origem: 'contratacoes' });
    });

    it('setores com "hoje" informado valem no lugar da Coleta (0 digitado é informado)', () => {
        expect(pessoasHojeEContratacoes([{ currentHeadcount: 8, newHires: 2 }, { currentHeadcount: '', newHires: 1 }], 50)).toEqual({ hoje: 8, contratacoes: 3, origemHoje: 'setores' });
        expect(pessoasHojeEContratacoes([{ currentHeadcount: 0, newHires: 2 }], 50)).toEqual({ hoje: 0, contratacoes: 2, origemHoje: 'setores' });
    });

    it('sem setores informados e sem Coleta: hoje é null; lista estragada não derruba', () => {
        expect(pessoasHojeEContratacoes(null, null)).toEqual({ hoje: null, contratacoes: 0, origemHoje: null });
        expect(pessoasHojeEContratacoes([null, { newHires: {} }], null)).toEqual({ hoje: null, contratacoes: 0, origemHoje: null });
    });
});

describe('custoDoTurnover: 0% medido hoje não é ausência', () => {
    it('50 pessoas, hoje 0% medido, meta 12%, R$ 93.000 por saída → pior, R$ 558.000 a mais', () => {
        expect(custoDoTurnover({ turnoverAtualPct: 0, metaPct: 12, pessoas: 50, custoPorSaida: 93000 }))
            .toMatchObject({ tipo: 'conta', saidasHoje: 0, custoHoje: 0, custoMeta: 558000, diferenca: 558000, comparacao: 'pior' });
    });
});
