import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';

const { planoFalso } = vi.hoisted(() => ({ planoFalso: {} as any }));
vi.mock('../hooks/usePlanData', () => ({ usePlan: () => planoFalso }));
vi.mock('./shared/CartaoDaTrilha', () => ({ default: () => null }));
vi.mock('recharts', () => Object.fromEntries(
    ['ResponsiveContainer', 'LineChart', 'Line', 'XAxis', 'YAxis', 'CartesianGrid', 'Tooltip', 'Legend', 'AreaChart', 'Area'].map(n => [n, () => null]),
));

import Dashboard from './Dashboard';

afterEach(cleanup);

const resumo = (extra: Record<string, unknown> = {}) => ({
    receitaTotal: 1000000, receitaBrutaTotal: 1100000, margemEbitda: 15, ebitda: 150000, cac: 1000,
    ltv: 360000, relacaoLtvCac: 1.5, pontoEquilibrioContabil: 50000, despesasTotal: 300000, custosVariaveisTotal: 200000,
    custosFixosTotal: 300000, ticketMedio: 1000, novosClientesTotal: 100, investimentoMarketingTotal: 100000,
    custoColaboradorAno: 90000, monthlySummary: [], faturamentoPorPessoa: 110000, headcountMedio: 10,
    ...extra,
});

const usar = (extra: Record<string, unknown> = {}) => Object.assign(planoFalso, {
    summary2025: resumo(extra),
    planData: { companyProfile: { industry: '' }, analysis: {} },
    generateBenchmarkAnalysis: vi.fn(), anoPlano: 2027, anoBase: 2026,
});

describe('Dashboard — LTV/CAC não medido', () => {
    it('sem base de retenção (null): o cartão diz "não medido", sem "0x" nem "NaN", e leva à Coleta', () => {
        usar({ ltv: null, relacaoLtvCac: null });
        const onIrPara = vi.fn();
        const { container } = render(<Dashboard onIrPara={onIrPara} />);
        expect(container.textContent).not.toMatch(/0x|NaN|null/);
        const cartao = screen.getByText('LTV / CAC', { selector: 'p' }).parentElement!;
        expect(within(cartao).getByText('não medido')).toBeTruthy();
        fireEvent.click(within(cartao).getByRole('button', { name: 'Informar clientes perdidos' }));
        expect(onIrPara).toHaveBeenCalledWith('data-collection');
    });

    it('sem base de retenção: os alertas de LTV/CAC não disparam', () => {
        usar({ ltv: null, relacaoLtvCac: null });
        render(<Dashboard />);
        expect(screen.queryByText(/LTV\/CAC Insustentavel|LTV\/CAC Precisa Melhorar/)).toBeNull();
    });

    it('com base: o número aparece e o alerta abaixo de 2x continua', () => {
        usar();
        render(<Dashboard />);
        expect(screen.getByText('LTV/CAC Insustentavel')).toBeTruthy();
        expect(screen.getAllByText('1,5x').length).toBeGreaterThan(0);
    });

    it('Desempenho vs. Mercado: LTV/CAC null aparece como "não medido"', () => {
        usar({ ltv: null, relacaoLtvCac: null });
        render(<Dashboard />);
        const bloco = screen.getByRole('heading', { name: 'Desempenho vs. Mercado' }).parentElement!;
        expect(within(bloco).getByText('não medido')).toBeTruthy();
    });
});
