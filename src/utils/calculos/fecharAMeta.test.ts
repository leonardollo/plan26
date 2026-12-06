import { describe, expect, it } from 'vitest';
import { MONTHS } from '../../types';
import { entradaDaPonte, metaEstaExplicada, ponteDaMeta, totalDoAno } from './orcamentoPelaMeta';
import { casoDaMeta, comCanais, comMeta, metaEmMeses, propostaDaMeta, propostaDosCanais } from './fecharAMeta';

const doze = (v: number) => Object.fromEntries(MONTHS.map(m => [m, v]));
const canal = (id: string, expectedRevenue: unknown, nome = id) => ({ id, name: nome, budget: 0, leads: 10, expectedRevenue });

/** Base 20 mi, meta 26 mi, produtividade 1,9%; sem mercado, preço nem perdidos. */
function plano(canais: unknown[], meta = 26_000_000, base = 20_000_000, produtividade = 1.9) {
    return {
        planData: {
            financialSheet: { receitaBruta: { values2025: base > 0 ? doze(base / 12) : {} } },
            commercialPlanning: { demandPlanning: { channels: canais } },
            analysis: { peopleAnalytics: { productivityGainFactor: produtividade } },
        },
        goals2026: { financeiras: { metaReceita: meta > 0 ? doze(meta / 12) : {} } },
    } as any;
}
const ponte = (p: any) => ponteDaMeta(entradaDaPonte(p));

describe('caso da meta', () => {
    it('passa, falta, explicada, sem meta e sem ano base', () => {
        expect(casoDaMeta(ponte(plano([canal('a', 10_000_000), canal('b', 5_000_000)])))).toBe('passa');
        expect(casoDaMeta(ponte(plano([])))).toBe('falta');
        expect(casoDaMeta(ponte(plano([canal('a', 5_620_000)])))).toBe('explicada');
        expect(casoDaMeta(ponte(plano([], 0)))).toBe('sem-meta');
        expect(casoDaMeta(ponte(plano([], 26_000_000, 0)))).toBe('sem-historico');
    });
});

describe('meta em meses', () => {
    it('a soma dos meses é exatamente o total, em centavos; o arredondamento fica em dezembro', () => {
        const base = { jan: 1, fev: 2, mar: 3, abr: 1, mai: 1, jun: 1, jul: 1, ago: 1, set: 1, out: 1, nov: 1, dez: 7 } as any;
        const meses = metaEmMeses(35_380_000.01, base);
        expect(Math.round(totalDoAno(meses) * 100)).toBe(3_538_000_001);
        for (const m of MONTHS) expect(Math.round(meses[m] * 100)).toBeCloseTo(meses[m] * 100, 6);
    });
});

describe('subir ou baixar a meta', () => {
    it('passa da meta: propõe a soma (35.380.000), e depois dela a meta está explicada', () => {
        const p = plano([canal('a', 10_000_000), canal('b', 5_000_000)]);
        const proposta = propostaDaMeta(p)!;
        expect(proposta.total).toBe(35_380_000);
        expect(proposta.totalAtual).toBeCloseTo(26_000_000, 2);
        const depois = ponte(comMeta(p, proposta.meses));
        expect(depois.meta).toBeCloseTo(35_380_000, 2);
        expect(metaEstaExplicada(depois)).toBe(true);
    });

    it('canais vazios: propõe baixar a meta para 20.380.000', () => {
        const proposta = propostaDaMeta(plano([]))!;
        expect(proposta.total).toBe(20_380_000);
        expect(metaEstaExplicada(ponte(comMeta(plano([]), proposta.meses)))).toBe(true);
    });

    it('meta explicada, sem meta ou sem ano base: nada a propor', () => {
        expect(propostaDaMeta(plano([canal('a', 5_620_000)]))).toBeNull();
        expect(propostaDaMeta(plano([], 0))).toBeNull();
        expect(propostaDaMeta(plano([], 26_000_000, 0))).toBeNull();
    });
});

describe('baixar a receita dos canais', () => {
    it('dois canais (10 e 5 mi) caem na mesma proporção para 5.620.000: 3.746.666,67 e 1.873.333,33', () => {
        const p = plano([canal('a', 10_000_000), canal('b', 5_000_000)]);
        const proposta = propostaDosCanais(p)!;
        expect(proposta.totalAntes).toBe(15_000_000);
        expect(proposta.total).toBe(5_620_000);
        expect(proposta.canais.map(c => [c.antes, c.depois])).toEqual([[10_000_000, 3_746_666.67], [5_000_000, 1_873_333.33]]);
        const depois = ponte(comCanais(p, proposta));
        expect(metaEstaExplicada(depois)).toBe(true);
    });

    it('canais 3 mi e excesso 4 mi: não aparece', () => {
        // Base 20 mi + canais 3 mi + produtividade 380 mil = 23,38 mi; meta 19,38 mi: excesso 4 mi, maior que os canais.
        const p = plano([canal('a', 3_000_000)], 19_380_000, 20_000_000, 1.9);
        expect(-ponte(p).faltaExplicar).toBeCloseTo(4_000_000, 2);
        expect(propostaDosCanais(p)).toBeNull();
    });

    it('canal sem receita, com 0 ou com texto não entra na divisão e não muda', () => {
        const p = plano([canal('a', 10_000_000), canal('z', 0), canal('t', 'abc'), canal('b', 5_000_000), { id: 'n', name: 'Sem' }]);
        const proposta = propostaDosCanais(p)!;
        expect(proposta.canais.map(c => c.indice)).toEqual([0, 3]);
        const novo = comCanais(p, proposta).planData.commercialPlanning.demandPlanning.channels;
        expect(novo[1]).toBe(p.planData.commercialPlanning.demandPlanning.channels[1]);
        expect(novo[2]).toBe(p.planData.commercialPlanning.demandPlanning.channels[2]);
        expect(novo[4]).toBe(p.planData.commercialPlanning.demandPlanning.channels[4]);
        expect(novo.every((c: any) => !(typeof c.expectedRevenue === 'number' && c.expectedRevenue < 0))).toBe(true);
    });

    it('falta para a meta, ou canais que não são lista: não há proposta de canais', () => {
        expect(propostaDosCanais(plano([]))).toBeNull();
        const p = plano([]);
        p.planData.commercialPlanning.demandPlanning.channels = 'x';
        expect(propostaDosCanais(p)).toBeNull();
    });

    it('canais a zero com Drivers preenchidos: a ponte não fecharia depois do clique, então não propõe', () => {
        // Excesso igual aos canais: o alvo é 0 e a ponte passaria a ler os Drivers.
        const p = plano([canal('a', 15_000_000)], 20_380_000);
        p.planData.commercialPlanning.driverBasedPlanning = { leadsQualificados: { jan: 100 }, taxaConversao: { jan: 10 }, ticketMedio: { jan: 1_000_000 } };
        expect(propostaDosCanais(p)).toBeNull();
    });
});
