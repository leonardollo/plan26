import { describe, it, expect } from 'vitest';
import { MONTHS, Month, MonthlyData } from '../../types';
import { dividir, ritmoDoAno, ritmoDoQueFalta } from './ritmo';

const todos = <T,>(v: T) => MONTHS.reduce((acc, m) => ({ ...acc, [m]: v }), {} as Record<Month, T>);
const entrada = (e: Partial<Parameters<typeof ritmoDoAno>[0]> = {}) => ({
    meta: undefined as MonthlyData | undefined, orcamento: undefined as MonthlyData | undefined, diasUteis: todos(21), horasPorDia: 8,
    ticketMedio: null as number | null, taxaConversaoPct: null as number | null, vendedores: null as number | null, ...e,
});

describe('ritmoDoAno', () => {
    it('exemplo da spec: meta de março 132.000, 21 dias, 8 h', () => {
        const r = ritmoDoAno(entrada({ meta: { mar: 132000 }, ticketMedio: 1000, taxaConversaoPct: 20, vendedores: 3 }));
        const mar = r.find(x => x.mes === 'mar')!;
        expect(mar).toMatchObject({ alvo: 132000, origem: 'meta', diasUteis: 21 });
        expect(mar.porDia).toBeCloseTo(6285.71, 2);
        expect(mar.porHora).toBeCloseTo(785.71, 2);
        expect(mar.vendasPorDia).toBeCloseTo(6.29, 2);
        expect(mar.leadsPorDia).toBeCloseTo(31.43, 2);
        expect(mar.porVendedorPorDia).toBeCloseTo(2095.24, 2);
    });

    it('12 meses, na ordem', () => {
        expect(ritmoDoAno(entrada()).map(x => x.mes)).toEqual(MONTHS);
    });

    it('mês sem meta usa o orçamento e diz isso; sem os dois, nenhuma e sem conta', () => {
        const r = ritmoDoAno(entrada({ meta: { jan: 100000 }, orcamento: { jan: 90000, fev: 84000 } }));
        expect(r[0]).toMatchObject({ alvo: 100000, origem: 'meta' });
        expect(r[1]).toMatchObject({ alvo: 84000, origem: 'orcamento', porDia: 4000 });
        expect(r[2]).toMatchObject({ alvo: 0, origem: 'nenhuma', porDia: null, porHora: null, vendasPorDia: null, leadsPorDia: null, porVendedorPorDia: null });
    });

    it('meta negativa, texto ou NaN não vale como meta', () => {
        const r = ritmoDoAno(entrada({ meta: { jan: -5, fev: 'abc' as unknown as number, mar: NaN }, orcamento: { jan: 2100 } }));
        expect(r[0]).toMatchObject({ origem: 'orcamento', alvo: 2100, porDia: 100 });
        expect(r[1].origem).toBe('nenhuma');
        expect(r[2].origem).toBe('nenhuma');
    });

    it('divisor ausente ou zero: null, nunca Infinity nem NaN', () => {
        const dias = { ...todos(21), jan: 0 };
        const r = ritmoDoAno(entrada({ meta: todos(21000), diasUteis: dias, horasPorDia: 0, ticketMedio: 0, taxaConversaoPct: 0, vendedores: 0 }));
        expect(r[0]).toMatchObject({ porDia: null, porHora: null, vendasPorDia: null, leadsPorDia: null, porVendedorPorDia: null });
        expect(r[1]).toMatchObject({ porDia: 1000, porHora: null, vendasPorDia: null, leadsPorDia: null, porVendedorPorDia: null });
        const r2 = ritmoDoAno(entrada({ meta: todos(21000), horasPorDia: NaN, ticketMedio: NaN, taxaConversaoPct: Infinity, vendedores: -1 }));
        expect(r2[0]).toMatchObject({ porDia: 1000, porHora: null, vendasPorDia: null, leadsPorDia: null, porVendedorPorDia: null });
    });

    it('resultado que não é finito (divisor minúsculo): null', () => {
        const r = ritmoDoAno(entrada({ meta: { jan: 1e12 }, diasUteis: { ...todos(21), jan: 5e-324 } }));
        expect(r[0].porDia).toBeNull();
        expect(dividir(1e300, 1e-300)).toBeNull();
        expect(dividir(10, 4)).toBe(2.5);
        expect(dividir(null, 4)).toBeNull();
        expect(dividir(10, 0)).toBeNull();
    });

    it('sem ticket não há vendas nem leads; sem conversão não há leads', () => {
        const r = ritmoDoAno(entrada({ meta: todos(21000), taxaConversaoPct: 20, vendedores: 2 }));
        expect(r[0]).toMatchObject({ vendasPorDia: null, leadsPorDia: null, porVendedorPorDia: 500 });
        const r2 = ritmoDoAno(entrada({ meta: todos(21000), ticketMedio: 500 }));
        expect(r2[0]).toMatchObject({ vendasPorDia: 2, leadsPorDia: null });
    });
});

describe('ritmoDoAno — atendimentos por vendedor por dia', () => {
    // 21 dias, meta 21.000 → 1.000 por dia; ticket 100 → 10 vendas; conversão 25% → 40 leads por dia.
    const base = { meta: todos(21000), ticketMedio: 100, taxaConversaoPct: 25 };

    it('40 leads por dia, 4 vendedores → 10', () => {
        const r = ritmoDoAno(entrada({ ...base, vendedores: 4 }));
        expect(r[0].leadsPorDia).toBe(40);
        expect(r[0].atendimentosPorVendedorPorDia).toBe(10);
        // A coluna de R$ por vendedor continua.
        expect(r[0].porVendedorPorDia).toBe(250);
    });

    it('0 vendedores ou sem vendedores: null, sem dividir por zero', () => {
        expect(ritmoDoAno(entrada({ ...base, vendedores: 0 }))[0].atendimentosPorVendedorPorDia).toBeNull();
        expect(ritmoDoAno(entrada({ ...base, vendedores: null }))[0].atendimentosPorVendedorPorDia).toBeNull();
        expect(ritmoDoAno(entrada({ ...base, vendedores: NaN }))[0].atendimentosPorVendedorPorDia).toBeNull();
    });

    it('sem leads (sem conversão, sem ticket ou mês sem alvo): null', () => {
        expect(ritmoDoAno(entrada({ ...base, taxaConversaoPct: null, vendedores: 4 }))[0].atendimentosPorVendedorPorDia).toBeNull();
        expect(ritmoDoAno(entrada({ ...base, ticketMedio: null, vendedores: 4 }))[0].atendimentosPorVendedorPorDia).toBeNull();
        expect(ritmoDoAno(entrada({ ticketMedio: 100, taxaConversaoPct: 25, vendedores: 4 }))[0].atendimentosPorVendedorPorDia).toBeNull();
    });
});

describe('ritmoDoQueFalta', () => {
    it('alvo 132.000, realizado 80.000, 6 dias: 52.000 e 8.666,67 por dia', () => {
        const r = ritmoDoQueFalta(132000, 80000, 6);
        expect(r.falta).toBe(52000);
        expect(r.porDia).toBeCloseTo(8666.67, 2);
    });

    it('0 dias: porDia null', () => {
        expect(ritmoDoQueFalta(132000, 80000, 0)).toEqual({ falta: 52000, porDia: null });
    });

    it('realizado acima do alvo: falta 0', () => {
        expect(ritmoDoQueFalta(132000, 150000, 6)).toEqual({ falta: 0, porDia: 0 });
    });

    it('número quebrado não vira NaN', () => {
        expect(ritmoDoQueFalta(NaN, NaN, NaN)).toEqual({ falta: 0, porDia: null });
    });
});
