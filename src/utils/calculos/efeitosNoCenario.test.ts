import { describe, it, expect } from 'vitest';
import { MONTHS, MonthlyData, FinancialSheetData, ScenarioName, ScenarioInputMode } from '../../types';
import { projetarCenario } from './cenario';
import { totalDoAno } from './orcamentoPelaMeta';
import { efeitoDaNotaEstrategica, efeitoDaProdutividade } from './efeitosNoCenario';

const meses = (v: number): MonthlyData => MONTHS.reduce((a, m) => ({ ...a, [m]: v }), {} as MonthlyData);
const folha = (receitaMensal: number) => ({
    financialSheet: { receitaBruta: { values2025: meses(receitaMensal) } } as unknown as FinancialSheetData,
});
const plano = (receitaMensal: number, nota: number, bonus: number) => ({
    ...folha(receitaMensal),
    analysis: { strategicScore: { total: nota }, peopleAnalytics: { productivityGainFactor: bonus } },
}) as never;
const modos = (modo: ScenarioInputMode): Record<ScenarioName, ScenarioInputMode> =>
    ({ Otimista: modo, Conservador: modo, Disruptivo: modo });
const goals = (meta?: number) => ({ financeiras: { metaReceita: meta === undefined ? undefined : meses(meta) } }) as never;

describe('efeitoDaNotaEstrategica', () => {
    it('receita base 1.200.000 e nota 5: +5 pontos, +R$ 60.000 no ano', () => {
        const e = efeitoDaNotaEstrategica(plano(100000, 5, 0), 'Conservador', modos('percentage'), goals());
        expect(e).toMatchObject({ pontosPct: 5, reaisNoAno: 60000, vale: true });
    });

    it('é exatamente o que o cenário soma: tirar a nota baixa a receita projetada nesse valor', () => {
        const p = plano(100000, 5, 2.5);
        const sheet = (p as { financialSheet: FinancialSheetData }).financialSheet;
        const com = projetarCenario(sheet, 10 + 5 + 2.5, 0, {}, 2027);
        const sem = projetarCenario(sheet, 10 + 0 + 2.5, 0, {}, 2027);
        const dif = totalDoAno(com.receitaBruta) - totalDoAno(sem.receitaBruta);
        expect(efeitoDaNotaEstrategica(p, 'Conservador', modos('percentage'), goals()).reaisNoAno).toBeCloseTo(dif, 2);
    });

    it('nota negativa vira queda em reais', () => {
        const e = efeitoDaNotaEstrategica(plano(100000, -2, 0), 'Conservador', modos('percentage'), goals());
        expect(e).toMatchObject({ pontosPct: -2, reaisNoAno: -24000, vale: true });
    });

    it('cenário base manual: não vale, e diz por quê', () => {
        const e = efeitoDaNotaEstrategica(plano(100000, 5, 0), 'Conservador', modos('manual'), goals());
        expect(e.vale).toBe(false);
        expect(e.reaisNoAno).toBeNull();
        expect(e.porQueNaoVale).toBe('o cenário está em modo manual: a receita é a que você digitou');
    });

    it('modo meta com meta definida: não vale, e diz por quê', () => {
        const e = efeitoDaNotaEstrategica(plano(100000, 5, 0), 'Conservador', modos('meta'), goals(120000));
        expect(e.vale).toBe(false);
        expect(e.porQueNaoVale).toBe('a receita vem da sua meta; a nota mostra quanto do crescimento a estratégia explica');
    });

    it('modo meta sem meta cai no percentual: vale', () => {
        expect(efeitoDaNotaEstrategica(plano(100000, 5, 0), 'Conservador', modos('meta'), goals()).vale).toBe(true);
    });

    it('sem receita no ano base: sem reais, sem quebrar', () => {
        const e = efeitoDaNotaEstrategica(plano(0, 5, 0), 'Conservador', modos('percentage'), goals());
        expect(e).toMatchObject({ pontosPct: 5, reaisNoAno: null, vale: true });
    });

    it('plano vazio não quebra', () => {
        const e = efeitoDaNotaEstrategica({} as never, 'Conservador', undefined, undefined);
        expect(e).toMatchObject({ pontosPct: 0, reaisNoAno: null });
    });
});

describe('efeitoDaProdutividade', () => {
    it('bônus 2,5 sobre 1.200.000: +R$ 30.000', () => {
        const e = efeitoDaProdutividade(plano(100000, 5, 2.5), 'Conservador', modos('percentage'), goals());
        expect(e).toMatchObject({ pontosPct: 2.5, reaisNoAno: 30000, vale: true });
    });

    it('cenário manual e modo meta: mesmo aviso da nota', () => {
        expect(efeitoDaProdutividade(plano(100000, 0, 2.5), 'Otimista', modos('manual'), goals()).vale).toBe(false);
        expect(efeitoDaProdutividade(plano(100000, 0, 2.5), 'Otimista', modos('meta'), goals(1)).vale).toBe(false);
    });

    it('sem receita: sem reais', () => {
        expect(efeitoDaProdutividade(plano(0, 0, 2.5), 'Conservador', modos('percentage'), goals()).reaisNoAno).toBeNull();
    });
});
