import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';

const { planoFalso } = vi.hoisted(() => ({ planoFalso: {} as any }));
vi.mock('../hooks/usePlanData', () => ({ usePlan: () => planoFalso }));

import MarketingFunnel from './MarketingFunnel';
import { formatCurrency as moeda, formatNumber } from '../utils/formatters';
import { doze, folhaDeTeste, planoDeTeste } from './orcamento/planoDeTeste.test.apoio';

const formatCurrency = (v: number) => moeda(v).replace(/ /g, ' ');

function usar(modoConservador: string, receitaBase = doze(100000)) {
    Object.keys(planoFalso).forEach(k => delete planoFalso[k]);
    const base = planoDeTeste();
    Object.assign(planoFalso, base, {
        baseScenario: 'Conservador',
        // Ano base: 1,2 mi de receita, 1.000 impressões por mês.
        summary2025: { investimentoMarketingTotal: 0, receitaBrutaTotal: 1_200_000, cac: 0 },
        planData: {
            ...base.planData,
            financialSheet: folhaDeTeste({ receitaBruta: { values2025: receitaBase } }),
            scenariosInputMode: { Otimista: 'percentage', Conservador: modoConservador, Disruptivo: 'percentage' },
            marketing: { performance: { impressoes: doze(1000), cliques: doze(100), conversoes: doze(10) } },
            commercial: { ...base.planData.commercial, funilComercial: { vendasFechadas: doze(2) } },
            commercialPlanning: { ...base.planData.commercialPlanning, demandPlanning: { channels: [] } },
            analysis: { ...base.planData.analysis, strategicScore: { total: 1.5, components: [] }, marketingFunnelAnalysis: '' },
        },
        generateMarketingFunnelAnalysis: vi.fn(),
    });
}

afterEach(cleanup);

describe('MarketingFunnel — crescimento da projeção', () => {
    it('modo percentual: o número de hoje (crescimento 10 + score 1,5 = 11,5%)', () => {
        usar('percentage');
        render(<MarketingFunnel />);
        expect(screen.getByText(formatCurrency(1_200_000 * 1.115))).toBeTruthy();
        expect(screen.getByText(formatNumber(12000 * 1.115))).toBeTruthy();
    });

    it('modo meta: cresce como a meta (1,5 mi ÷ 1,2 mi = 25%)', () => {
        usar('meta');
        render(<MarketingFunnel />);
        expect(screen.getByText(formatCurrency(1_500_000))).toBeTruthy();
        expect(screen.getByText(formatNumber(15000))).toBeTruthy();
    });
});

describe('MarketingFunnel — guia de preenchimento', () => {
    it('todo ponto do roteiro existe na tela', async () => {
        const { roteiroDoFunil } = await import('../guia/roteiros/marketing-funnel');
        const { alvosQueFaltam } = await import('../guia/alvos');
        usar('percentage');
        const { container } = render(<MarketingFunnel />);
        expect(alvosQueFaltam(roteiroDoFunil, container)).toEqual([]);
        expect(planoFalso.generateMarketingFunnelAnalysis).not.toHaveBeenCalled();
    });
});
