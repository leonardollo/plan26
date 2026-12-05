import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';

const { planoFalso } = vi.hoisted(() => ({ planoFalso: {} as any }));
vi.mock('../../hooks/usePlanData', () => ({ usePlan: () => planoFalso }));

import MetasXFunil from './MetasXFunil';

const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const doze = (v: number) => Object.fromEntries(MESES.map(m => [m, v]));

// Base 1.000.000, meta 1.600.000; canal 1.000 leads e 500.000 de receita; funil 50 × 40 × 50 = 10%:
// ticket por venda 5.000 e a descida pede 120 vendas.
function usar(o: { conversao?: number | null; clientes?: number; receitaDoCanal?: number; vazio?: boolean } = {}) {
    Object.keys(planoFalso).forEach(k => delete planoFalso[k]);
    if (o.vazio) {
        Object.assign(planoFalso, { planData: {}, goals2026: {} });
        return;
    }
    Object.assign(planoFalso, {
        planData: {
            financialSheet: { receitaBruta: { values2025: { jan: 1_000_000 } } },
            commercialPlanning: {
                demandPlanning: { analysis: '', channels: [{ id: 'c', name: 'Site', budget: 10_000, leads: 1000, expectedRevenue: o.receitaDoCanal ?? 500_000 }] },
                salesFunnel: { conversionRateLeadToMql: 50, conversionRateMqlToSql: 40, conversionRateSqlToSale: 50, activitiesPerRep: 4, workingDays: 250 },
            },
        },
        goals2026: {
            financeiras: { metaReceita: { jan: 1_600_000 }, metaMargemEbitda: null, metaLucroLiquido: null },
            comerciais: { metaNumClientes: doze(o.clientes ?? 10), metaTicketMedio: 900, metaTaxaConversao: o.conversao === undefined ? 10 : o.conversao },
        },
    });
}
const linha = (campo: string) => within(document.querySelector(`[data-campo="${campo}"]`) as HTMLElement);

afterEach(cleanup);

describe('MetasXFunil', () => {
    it('mostra a frase fixa, as duas pontas de cada linha e nenhum botão que grave', () => {
        usar();
        render(<MetasXFunil onde="metas" onIrPara={vi.fn()} />);
        expect(screen.getByText(/O orçamento, a descida da meta e o ritmo diário usam os números do funil\. As metas comerciais servem para conferir se o funil chega aonde você quer\./)).toBeTruthy();
        expect(linha('conversao').getByText('batem')).toBeTruthy();
        expect(linha('ticket').getByText(/por cliente por mês/)).toBeTruthy();
        expect(linha('ticket').getByText(/por venda/)).toBeTruthy();
        expect(linha('ticket').getByText(/São contas diferentes: um cliente pode comprar mais de uma vez por mês, ou uma venda pode valer por vários meses\./)).toBeTruthy();
        expect(linha('ticket').queryByText('batem')).toBeNull();
        expect(linha('ticket').queryByText('diferentes')).toBeNull();
        expect(linha('clientesNovos').getByText('batem')).toBeTruthy();
        expect(screen.queryAllByRole('button')).toHaveLength(0);
    });

    it('conversão diferente: "Ajustar no funil" leva à aba do funil em Comercial e RH', () => {
        usar({ conversao: 12 });
        const onIrPara = vi.fn();
        render(<MetasXFunil onde="metas" onIrPara={onIrPara} />);
        expect(linha('conversao').getByText('diferentes')).toBeTruthy();
        fireEvent.click(linha('conversao').getByRole('button', { name: 'Ajustar no funil' }));
        expect(onIrPara).toHaveBeenCalledWith('commercial-planning', 'funnel');
        expect(screen.queryByRole('button', { name: /Usar este número|Trazer do funil/ })).toBeNull();
    });

    it('clientes novos diferentes: nas Metas o atalho vai à descida; na descida, às Metas', () => {
        usar({ receitaDoCanal: 300_000 });
        const onIrPara = vi.fn();
        render(<MetasXFunil onde="metas" onIrPara={onIrPara} />);
        fireEvent.click(linha('clientesNovos').getByRole('button', { name: 'Ver a descida da meta' }));
        expect(onIrPara).toHaveBeenLastCalledWith('scenario-planning');
        cleanup();
        render(<MetasXFunil onde="descida" onIrPara={onIrPara} />);
        fireEvent.click(linha('clientesNovos').getByRole('button', { name: 'Ver as metas' }));
        expect(onIrPara).toHaveBeenLastCalledWith('goal-setting');
    });

    it('meta de conversão vazia: nas Metas pede ali mesmo; na descida, atalho para Metas', () => {
        usar({ conversao: null });
        const onIrPara = vi.fn();
        render(<MetasXFunil onde="metas" onIrPara={onIrPara} />);
        expect(linha('conversao').getByText('preencha a meta de taxa de conversão aqui em cima')).toBeTruthy();
        cleanup();
        render(<MetasXFunil onde="descida" onIrPara={onIrPara} />);
        fireEvent.click(linha('conversao').getByRole('button', { name: 'Ir para Metas' }));
        expect(onIrPara).toHaveBeenLastCalledWith('goal-setting');
    });

    it('tudo vazio: cada linha pede preenchimento, sem NaN nem Infinity', () => {
        usar({ vazio: true });
        const { container } = render(<MetasXFunil onde="metas" />);
        expect(screen.getAllByText('falta preencher')).toHaveLength(3);
        expect(container.textContent).not.toMatch(/NaN|Infinity/);
    });
});
