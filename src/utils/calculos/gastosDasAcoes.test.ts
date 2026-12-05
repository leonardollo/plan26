import { describe, expect, it } from 'vitest';
import { gastosDasAcoes } from './gastosDasAcoes';
import { projetarCenario } from './cenario';
import { projetarPelaMeta } from './orcamentoPelaMeta';
import { MONTHS } from '../../types';

const acao = (x: Record<string, any> = {}) => ({
    id: 'a1', what: 'Campanha de lançamento', why: '', who: '', when: '', where: '', how: '', howMuch: 10000,
    status: 'Não Iniciado', category: 'Marketing', priority: 'Média', expectedResult: '',
    tipoDoCusto: 'gasto', levadaComoGasto: true, mesDoGasto: 'mar', ...x,
});
const soma = (v: Record<string, number | null | undefined>) => MONTHS.reduce((s, m) => s + (v[m] || 0), 0);

describe('gastosDasAcoes', () => {
    it('ação de R$ 10.000 levada como gasto em março: uma linha, id estável, valor só em março', () => {
        const [linha, ...resto] = gastosDasAcoes([acao()] as any);
        expect(resto).toEqual([]);
        expect(linha.id).toBe('acao-a1');
        expect(linha.name).toBe('Campanha de lançamento');
        expect(linha.values.mar).toBe(10000);
        expect(soma(linha.values)).toBe(10000);
    });

    it('sem mês escolhido (ou mês inválido): janeiro, como em Investimentos', () => {
        expect(gastosDasAcoes([acao({ mesDoGasto: undefined })] as any)[0].values.jan).toBe(10000);
        expect(gastosDasAcoes([acao({ mesDoGasto: 'xyz' })] as any)[0].values.jan).toBe(10000);
    });

    it('não entra: tipo bem, tipo vazio (ação antiga), gasto não levado, valor zero, negativo ou inválido', () => {
        const fora = [
            acao({ tipoDoCusto: 'bem' }), acao({ tipoDoCusto: undefined, investimentoId: 'i1' }), acao({ levadaComoGasto: false }),
            acao({ howMuch: 0 }), acao({ howMuch: -5 }), acao({ howMuch: 'abc' }), acao({ howMuch: null }),
        ];
        expect(gastosDasAcoes(fora as any)).toEqual([]);
    });

    it('lista que não é lista, ação nula ou sem id: ignorada, sem erro', () => {
        expect(gastosDasAcoes(undefined)).toEqual([]);
        expect(gastosDasAcoes({} as any)).toEqual([]);
        expect(gastosDasAcoes([null, acao({ id: '' })] as any)).toEqual([]);
    });

    it('valor absurdo fica no limite; nome que não é texto vira texto', () => {
        const [linha] = gastosDasAcoes([acao({ howMuch: 1e300, what: 12345 })] as any);
        expect(linha.values.mar).toBe(1e12);
        expect(linha.name).toBe('12345');
    });
});

describe('gastos das ações na projeção', () => {
    const base: any = {
        receitaBruta: { values2025: Object.fromEntries(MONTHS.map(m => [m, 100000])) },
        administrativo: { values2025: Object.fromEntries(MONTHS.map(m => [m, 1000])) },
        customCustosFixos: [{ id: 'c1', name: 'Software', values2025: Object.fromEntries(MONTHS.map(m => [m, 500])) }],
        customCustosVariaveis: [],
    };
    const taxes = { regimeTributario: 'Simples Nacional', simplesNacional: 6 } as any;
    const ANO = 2027;
    const meta = Object.fromEntries(MONTHS.map(m => [m, 120000]));
    const despesasFixas = (p: any, m: string) => (p.customCustosFixos || []).reduce((s: number, i: any) => s + (i.values?.[m] || 0), 0);

    it('plano sem ação de gasto: a projeção é idêntica à de antes (modo % e modo meta)', () => {
        expect(projetarCenario(base, 10, 5, taxes, ANO, undefined, [])).toEqual(projetarCenario(base, 10, 5, taxes, ANO));
        expect(projetarPelaMeta(base, meta, 5, taxes, ANO, undefined, 0, [])).toEqual(projetarPelaMeta(base, meta, 5, taxes, ANO, undefined, 0));
    });

    it('modo %: gasto de 10.000 em março soma nos custos fixos de março, sem inflação', () => {
        const gastos = gastosDasAcoes([acao()] as any);
        const sem = projetarCenario(base, 10, 5, taxes, ANO);
        const com = projetarCenario(base, 10, 5, taxes, ANO, undefined, gastos);
        expect(despesasFixas(com, 'mar') - despesasFixas(sem, 'mar')).toBeCloseTo(10000, 6);
        expect(despesasFixas(com, 'abr')).toBeCloseTo(despesasFixas(sem, 'abr'), 6);
        expect(com.customCustosFixos.find(i => i.id === 'acao-a1')).toBeTruthy();
    });

    it('modo meta: o mesmo gasto entra igual', () => {
        const gastos = gastosDasAcoes([acao()] as any);
        const sem = projetarPelaMeta(base, meta, 5, taxes, ANO);
        const com = projetarPelaMeta(base, meta, 5, taxes, ANO, undefined, 0, gastos);
        expect(despesasFixas(com, 'mar') - despesasFixas(sem, 'mar')).toBeCloseTo(10000, 6);
    });

    it('duas ações de gasto no mesmo mês somam', () => {
        const gastos = gastosDasAcoes([acao(), acao({ id: 'a2', howMuch: 2500 })] as any);
        const sem = projetarCenario(base, 0, 0, taxes, ANO);
        const com = projetarCenario(base, 0, 0, taxes, ANO, undefined, gastos);
        expect(despesasFixas(com, 'mar') - despesasFixas(sem, 'mar')).toBeCloseTo(12500, 6);
    });
});
