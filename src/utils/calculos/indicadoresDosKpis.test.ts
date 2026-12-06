import { describe, expect, it } from 'vitest';
import { kpisDasMetas, realDoAnoBase, realizadoDoIndicador } from './indicadoresDosKpis';

const resumo = (o: Record<string, unknown> = {}) => ({
    receitaBrutaTotal: 1_000_000, ebitda: 150_000, receitaTotal: 900_000, margemEbitda: 16.67,
    ticketMedio: 2000, temBaseConversao: true, taxaConversaoLeadCliente: 4, turnoverPercent: 12, headcountMedio: 10,
    faturamentoPorPessoa: 100_000, cac: 500, novosClientesTotal: 40, ...o,
}) as any;

describe('realDoAnoBase', () => {
    it('lê cada indicador do resumo; margem EBITDA sobre o faturamento bruto (150.000 ÷ 1.000.000 = 15%)', () => {
        expect(realDoAnoBase('receita', resumo())).toBe(1_000_000);
        expect(realDoAnoBase('margemEbitda', resumo())).toBe(15);
        expect(realDoAnoBase('ticketMedio', resumo())).toBe(2000);
        expect(realDoAnoBase('taxaConversao', resumo())).toBe(4);
        expect(realDoAnoBase('turnover', resumo())).toBe(12);
        expect(realDoAnoBase('faturamentoPorPessoa', resumo())).toBe(100_000);
        expect(realDoAnoBase('cac', resumo())).toBe(500);
    });

    it('sem base para a conta: null ("não medido"), nunca 0 nem NaN', () => {
        expect(realDoAnoBase('receita', resumo({ receitaBrutaTotal: 0 }))).toBeNull();
        expect(realDoAnoBase('margemEbitda', resumo({ receitaBrutaTotal: 0 }))).toBeNull();
        expect(realDoAnoBase('taxaConversao', resumo({ temBaseConversao: false, taxaConversaoLeadCliente: 0 }))).toBeNull();
        expect(realDoAnoBase('turnover', resumo({ headcountMedio: 0, turnoverPercent: 0 }))).toBeNull();
        expect(realDoAnoBase('faturamentoPorPessoa', resumo({ faturamentoPorPessoa: null }))).toBeNull();
        expect(realDoAnoBase('cac', resumo({ novosClientesTotal: 0, cac: 0 }))).toBeNull();
        expect(realDoAnoBase('ticketMedio', resumo({ ticketMedio: 'x' }))).toBeNull();
    });

    it('turnover zero com equipe é zero medido', () => {
        expect(realDoAnoBase('turnover', resumo({ turnoverPercent: 0 }))).toBe(0);
    });

    it('indicador desconhecido ou resumo ausente: null', () => {
        expect(realDoAnoBase('outro', resumo())).toBeNull();
        expect(realDoAnoBase(undefined, resumo())).toBeNull();
        expect(realDoAnoBase('receita', null)).toBeNull();
    });
});

describe('realizadoDoIndicador', () => {
    const r = { receita: 300_000, lucroLiquido: 20_000, resultado: 45_000, ultimoMes: 'mar' as const };

    it('faturamento e margem (resultado ÷ faturamento, mesma base bruta) até o último mês', () => {
        expect(realizadoDoIndicador('receita', r)).toBe(300_000);
        expect(realizadoDoIndicador('margemEbitda', r)).toBe(15);
    });

    it('os outros não são medidos no ano do plano; sem mês lançado ou sem faturamento, null', () => {
        for (const i of ['ticketMedio', 'taxaConversao', 'turnover', 'faturamentoPorPessoa', 'cac']) {
            expect(realizadoDoIndicador(i, r)).toBeNull();
        }
        expect(realizadoDoIndicador('receita', null)).toBeNull();
        expect(realizadoDoIndicador('margemEbitda', { ...r, receita: 0 })).toBeNull();
        expect(realizadoDoIndicador('margemEbitda', { ...r, resultado: NaN })).toBeNull();
    });
});

describe('kpisDasMetas', () => {
    const id = () => 'novo';
    const vazias = { receitaDoAno: 0, margemEbitda: null, ticketMedio: null, taxaConversao: null, turnover: null, headcount: null };

    it('sem meta, ou meta vazia, zero, texto ou NaN: nada a acrescentar', () => {
        expect(kpisDasMetas(vazias, null, id)).toBeNull();
        expect(kpisDasMetas({ ...vazias, receitaDoAno: NaN, ticketMedio: 'abc', taxaConversao: 0, turnover: Infinity, headcount: 5 }, null, id)).toBeNull();
    });

    it('nome igual sem acento nem maiúscula conta como existente; lista estragada não quebra', () => {
        const r = kpisDasMetas({ ...vazias, turnover: 8 }, { pessoas: [{ id: 'a', name: '  TURNOVER ', value2025: 1, target2026: 2, unit: 'number' }], financeiro: 'x' as any }, id);
        expect(r).toBeNull();
        const r2 = kpisDasMetas({ ...vazias, turnover: 8 }, { pessoas: [null as any] }, id);
        expect(r2?.pessoas.filter(Boolean)).toEqual([{ id: 'novo', name: 'Turnover', value2025: null, target2026: 8, unit: 'percentage', indicador: 'turnover' }]);
    });
});
