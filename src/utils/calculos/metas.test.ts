import { describe, expect, it } from 'vitest';
import { MONTHS, MonthlyData } from '../../types';
import { conferirMetas } from './metas';

const todoMes = (v: number): MonthlyData => MONTHS.reduce((acc, m) => ({ ...acc, [m]: v }), {} as MonthlyData);

const metas = (o: { receita?: number; lucro?: number | null; clientes?: MonthlyData; ticket?: number | null } = {}) => ({
    inflacaoPrevista: null,
    financeiras: { metaReceita: todoMes((o.receita ?? 0) / 12), metaMargemEbitda: null, metaLucroLiquido: o.lucro ?? null },
    comerciais: { metaNumClientes: o.clientes ?? {}, metaTicketMedio: o.ticket ?? null, metaTaxaConversao: null },
    pessoas: { metaHeadcount: null, metaTurnover: null, metaInvestimentoTD: null, metaRoiTreinamento: null, metaAbsenteismo: null },
    objetivosEstrategicos: { objective1: '', objective2: '', objective3: '' },
});

describe('conferirMetas', () => {
    it('100 clientes todo mês × ticket mensal de 1.000 = 1.200.000; contra a meta de 1.500.000 faltam 300.000', () => {
        const c = conferirMetas(metas({ receita: 1_500_000, clientes: todoMes(100), ticket: 1000 }), { receitaBrutaTotal: 0 });
        expect(c.receitaMeta).toBeCloseTo(1_500_000, 2);
        expect(c.receitaPelasMetasComerciais).toBe(1_200_000);
        expect(c.diferenca).toBeCloseTo(300_000, 2);
    });

    it('soma mês a mês: clientes que crescem ao longo do ano', () => {
        const clientes = { ...todoMes(0), jan: 10, dez: 20 } as MonthlyData;
        const c = conferirMetas(metas({ receita: 100_000, clientes, ticket: 500 }), { receitaBrutaTotal: 0 });
        expect(c.receitaPelasMetasComerciais).toBe(15_000);
    });

    it('sem ticket ou sem clientes não há conferência', () => {
        expect(conferirMetas(metas({ receita: 1_000, clientes: todoMes(10) }), { receitaBrutaTotal: 0 }).receitaPelasMetasComerciais).toBeNull();
        expect(conferirMetas(metas({ receita: 1_000, ticket: 100 }), { receitaBrutaTotal: 0 }).receitaPelasMetasComerciais).toBeNull();
        expect(conferirMetas(metas({ receita: 1_000, ticket: 100 }), { receitaBrutaTotal: 0 }).diferenca).toBeNull();
    });

    it('margem que a meta dá: lucro 150.000 sobre receita 1.500.000 = 10%', () => {
        const c = conferirMetas(metas({ receita: 1_500_000, lucro: 150_000 }), { receitaBrutaTotal: 1_000_000, lucroLiquido: 80_000 });
        expect(c.margemPct).toBeCloseTo(10, 6);
        expect(c.margemBasePct).toBeCloseTo(8, 6);
    });

    it('sem lucro ou sem receita, a margem é null; ano base sem receita também', () => {
        expect(conferirMetas(metas({ receita: 1_500_000 }), { receitaBrutaTotal: 0 }).margemPct).toBeNull();
        expect(conferirMetas(metas({ lucro: 100 }), { receitaBrutaTotal: 0 }).margemPct).toBeNull();
        expect(conferirMetas(metas(), { receitaBrutaTotal: 0, lucroLiquido: 10 }).margemBasePct).toBeNull();
        expect(conferirMetas(metas(), { receitaBrutaTotal: 100 }).margemBasePct).toBeNull();
    });

    it('plano antigo com campos faltando não quebra', () => {
        const c = conferirMetas({} as any, {} as any);
        expect(c).toEqual({ receitaMeta: 0, receitaPelasMetasComerciais: null, diferenca: null, margemPct: null, margemBasePct: null });
    });
});
