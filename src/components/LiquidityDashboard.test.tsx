import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';

const { planoFalso } = vi.hoisted(() => ({ planoFalso: {} as any }));

vi.mock('../hooks/usePlanData', () => ({ usePlan: () => planoFalso }));
// O gráfico não importa aqui e precisa de medidas que o jsdom não tem.
vi.mock('recharts', async (importOriginal) => ({
    ...(await importOriginal<typeof import('recharts')>()),
    ResponsiveContainer: () => null,
}));

import LiquidityDashboard from './LiquidityDashboard';

const comCiclo = (financialCycle: number | null, prazos = { pmr: 30, pme: 10, pmp: 28 }, prazosFaltando: string[] = []) => Object.assign(planoFalso, {
    calculateFinancialPlan2026: vi.fn(),
    financialIndicators: {
        liquidity: {
            monthlyNCG: {}, cashBurnRate: 0, runwayMonths: 999, cashBalanceProjection: {},
            cycleSummary: { ...prazos, financialCycle, prazosFaltando },
        },
    },
});

afterEach(cleanup);

describe('LiquidityDashboard — ciclo financeiro', () => {
    it('30 + 10 − 28: mostra 12 dias', () => {
        comCiclo(12);
        const { container } = render(<LiquidityDashboard />);
        expect(container.textContent).toMatch(/12 diasCiclo Financeiro/);
    });

    it('sem prazo informado: "Não informado", e não 0 dias', () => {
        comCiclo(null);
        const { container } = render(<LiquidityDashboard />);
        expect(container.textContent).toMatch(/Não informadoCiclo Financeiro/);
        expect(container.textContent).not.toMatch(/0 diasCiclo Financeiro/);
    });

    it('os três em 0: "0 dias" com a nota de à vista e o atalho para informar os prazos na Coleta', () => {
        comCiclo(0, { pmr: 0, pme: 0, pmp: 0 });
        const onIrPara = vi.fn();
        const { container } = render(<LiquidityDashboard onIrPara={onIrPara} />);
        expect(container.textContent).toMatch(/0 diasCiclo Financeiro/);
        expect(container.textContent).toMatch(/Recebe e paga à vista, sem estoque\. Se você ainda não informou os prazos, informe na Coleta\./);
        fireEvent.click(screen.getByRole('button', { name: 'Informar os prazos' }));
        expect(onIrPara).toHaveBeenCalledWith('data-collection', 'investment');
    });

    it('um prazo ausente: diz qual falta', () => {
        comCiclo(2, { pmr: 30, pme: 0, pmp: 28 }, ['estocagem']);
        const { container } = render(<LiquidityDashboard />);
        expect(container.textContent).toMatch(/Falta informar o prazo de estocagem\./);
    });
});
