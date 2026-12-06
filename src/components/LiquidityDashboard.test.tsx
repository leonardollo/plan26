import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render } from '@testing-library/react';

const { planoFalso } = vi.hoisted(() => ({ planoFalso: {} as any }));

vi.mock('../hooks/usePlanData', () => ({ usePlan: () => planoFalso }));
// O gráfico não importa aqui e precisa de medidas que o jsdom não tem.
vi.mock('recharts', async (importOriginal) => ({
    ...(await importOriginal<typeof import('recharts')>()),
    ResponsiveContainer: () => null,
}));

import LiquidityDashboard from './LiquidityDashboard';

const comCiclo = (financialCycle: number | null) => Object.assign(planoFalso, {
    calculateFinancialPlan2026: vi.fn(),
    financialIndicators: {
        liquidity: {
            monthlyNCG: {}, cashBurnRate: 0, runwayMonths: 999, cashBalanceProjection: {},
            cycleSummary: { pmr: 30, pme: 10, pmp: 28, financialCycle },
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
});
