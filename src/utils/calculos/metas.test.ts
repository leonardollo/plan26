import { describe, expect, it } from 'vitest';
import { MONTHS, MonthlyData } from '../../types';
import { clientesAtivosNoFimDoAnoBase, conferirMetas } from './metas';

const todoMes = (v: number): MonthlyData => MONTHS.reduce((acc, m) => ({ ...acc, [m]: v }), {} as MonthlyData);

const metas = (o: { receita?: number; lucro?: number | null; clientes?: MonthlyData; ticket?: number | null } = {}) => ({
    inflacaoPrevista: null,
    financeiras: { metaReceita: todoMes((o.receita ?? 0) / 12), metaMargemEbitda: null, metaLucroLiquido: o.lucro ?? null },
    comerciais: { metaNumClientes: o.clientes ?? {}, metaTicketMedio: o.ticket ?? null, metaTaxaConversao: null },
    pessoas: { metaHeadcount: null, metaTurnover: null, metaInvestimentoTD: null, metaRoiTreinamento: null, metaAbsenteismo: null },
    objetivosEstrategicos: { objective1: '', objective2: '', objective3: '' },
});

describe('conferirMetas', () => {
    it('1.000 ativos hoje + 12 novos por mês × ticket mensal de 1.100 = 14.229.600; contra a meta de 14.000.000 sobram 229.600', () => {
        const c = conferirMetas(metas({ receita: 14_000_000, clientes: todoMes(12), ticket: 1100 }), { receitaBrutaTotal: 0 }, 1000);
        expect(c.receitaPelasMetasComerciais).toBeCloseTo(14_229_600, 2);
        expect(c.diferenca).toBeCloseTo(-229_600, 2);
        expect(c.clientesAtivosBase).toBe(1000);
        expect(c.ticket).toBe(1100);
    });

    it('novos acumulam mês a mês: 10 em janeiro e 20 em dezembro', () => {
        const clientes = { ...todoMes(0), jan: 10, dez: 20 } as MonthlyData;
        const c = conferirMetas(metas({ receita: 100_000, clientes, ticket: 500 }), { receitaBrutaTotal: 0 }, 100);
        // (100 + 10) × 500 × 11 meses + (100 + 30) × 500 em dezembro
        expect(c.receitaPelasMetasComerciais).toBe(110 * 500 * 11 + 130 * 500);
    });

    it('sem clientes novos, a base de hoje ainda conta', () => {
        const c = conferirMetas(metas({ receita: 1_000, ticket: 100 }), { receitaBrutaTotal: 0 }, 10);
        expect(c.receitaPelasMetasComerciais).toBe(12_000);
    });

    it('sem ticket ou sem clientes ativos no ano base não há conferência', () => {
        expect(conferirMetas(metas({ receita: 1_000, clientes: todoMes(10) }), { receitaBrutaTotal: 0 }, 100).receitaPelasMetasComerciais).toBeNull();
        const semAtivos = conferirMetas(metas({ receita: 1_000, clientes: todoMes(10), ticket: 100 }), { receitaBrutaTotal: 0 }, null);
        expect(semAtivos.receitaPelasMetasComerciais).toBeNull();
        expect(semAtivos.diferenca).toBeNull();
        expect(semAtivos.clientesAtivosBase).toBeNull();
    });

    it('margem que a meta dá: lucro 150.000 sobre receita 1.500.000 = 10%', () => {
        const c = conferirMetas(metas({ receita: 1_500_000, lucro: 150_000 }), { receitaBrutaTotal: 1_000_000, lucroLiquido: 80_000 }, null);
        expect(c.margemPct).toBeCloseTo(10, 6);
        expect(c.margemBasePct).toBeCloseTo(8, 6);
    });

    it('sem lucro ou sem receita, a margem é null; ano base sem receita também', () => {
        expect(conferirMetas(metas({ receita: 1_500_000 }), { receitaBrutaTotal: 0 }, null).margemPct).toBeNull();
        expect(conferirMetas(metas({ lucro: 100 }), { receitaBrutaTotal: 0 }, null).margemPct).toBeNull();
        expect(conferirMetas(metas(), { receitaBrutaTotal: 0, lucroLiquido: 10 }, null).margemBasePct).toBeNull();
        expect(conferirMetas(metas(), { receitaBrutaTotal: 100 }, null).margemBasePct).toBeNull();
    });

    it('números absurdos não viram Infinity nem NaN', () => {
        const enorme = conferirMetas(metas({ receita: 12, lucro: 1e307, clientes: todoMes(1e307), ticket: 1e307 }),
            { receitaBrutaTotal: 1e-300, lucroLiquido: 1e307 }, 1e307);
        expect(enorme.margemPct).toBeNull();
        expect(enorme.margemBasePct).toBeNull();
        expect(enorme.receitaPelasMetasComerciais).toBeNull();
        expect(enorme.diferenca).toBeNull();
        const grande = conferirMetas(metas({ receita: 12, lucro: 1e200, clientes: todoMes(1), ticket: 1e200 }),
            { receitaBrutaTotal: 1, lucroLiquido: 1e200 }, 1);
        expect(grande.margemPct).toBe(1000);
        expect(grande.margemBasePct).toBe(1000);
        expect(Number.isFinite(grande.receitaPelasMetasComerciais)).toBe(true);
        expect(Number.isFinite(grande.diferenca)).toBe(true);
        const negativo = conferirMetas(metas({ receita: 12 }), { receitaBrutaTotal: 1, lucroLiquido: -1e200 }, null);
        expect(negativo.margemBasePct).toBe(-1000);
    });

    it('plano antigo com campos faltando não quebra', () => {
        const c = conferirMetas({} as any, {} as any, undefined as any);
        expect(c).toEqual({ receitaMeta: 0, receitaPelasMetasComerciais: null, diferenca: null, margemPct: null, margemBasePct: null, clientesAtivosBase: null, ticket: null });
    });
});

describe('clientesAtivosNoFimDoAnoBase', () => {
    it('é o último mês preenchido dos clientes ativos da Coleta', () => {
        const ativos = { jan: 900, fev: 950, mar: null, abr: 1000 } as any;
        expect(clientesAtivosNoFimDoAnoBase({ commercial: { clientes: { totalClientesAtivos: ativos } } } as any)).toBe(1000);
    });

    it('sem dado (ou só zeros e lixo) devolve null', () => {
        expect(clientesAtivosNoFimDoAnoBase(undefined)).toBeNull();
        expect(clientesAtivosNoFimDoAnoBase({ commercial: { clientes: { totalClientesAtivos: {} } } } as any)).toBeNull();
        expect(clientesAtivosNoFimDoAnoBase({ commercial: { clientes: { totalClientesAtivos: { jan: 0, fev: 'x' } } } } as any)).toBeNull();
    });
});
