import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';

const { planoFalso } = vi.hoisted(() => ({ planoFalso: {} as any }));
vi.mock('../hooks/usePlanData', () => ({ usePlan: () => planoFalso }));
// As análises têm a sua própria conta; aqui só importa a faixa do topo e a nota consolidada.
vi.mock('./MarketAnalysis', () => ({ default: () => null }));
vi.mock('./ProductPortfolio', () => ({ default: () => null }));
vi.mock('recharts', () => Object.fromEntries(
    ['ResponsiveContainer', 'XAxis', 'YAxis', 'CartesianGrid', 'Tooltip', 'Legend', 'RadarChart', 'PolarGrid', 'PolarAngleAxis',
        'PolarRadiusAxis', 'Radar', 'ScatterChart', 'Scatter', 'ReferenceArea', 'Label', 'LabelList'].map(n => [n, () => null]),
));

import { StrategicAnalysis } from './StrategicAnalysis';

const mes = (v: number) => Object.fromEntries(['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'].map(m => [m, v]));

const montar = (modo: string, nota = 5) => {
    for (const k of Object.keys(planoFalso)) delete planoFalso[k];
    Object.assign(planoFalso, {
        baseScenario: 'Conservador',
        goals2026: { financeiras: { metaReceita: {} } },
        planData: {
            financialSheet: { receitaBruta: { values2025: mes(100000) } },
            scenariosInputMode: { Otimista: modo, Conservador: modo, Disruptivo: modo },
            analysis: { strategicScore: { total: nota, components: [] }, peopleAnalytics: { productivityGainFactor: 0 } },
            marketAnalysis: { swot: {}, blueOcean: { factors: [], fourActions: {} }, marketCompetition: {}, bowmanClockProducts: [] },
            productPortfolio: [],
        },
    });
};

afterEach(cleanup);

describe('StrategicAnalysis — para que serve', () => {
    it('diz o que a nota faz e mostra o efeito em reais, o mesmo que o cenário soma', () => {
        montar('percentage');
        const { container } = render(<StrategicAnalysis />);
        expect(container.textContent).toMatch(/dá uma nota à sua posição no mercado\. A nota aumenta ou diminui o crescimento dos cenários em modo % de crescimento\./i);
        expect(container.textContent).toMatch(/crescimento do mercado/);
        // 5 pontos sobre 1.200.000 de receita no ano base = R$ 60.000.
        expect(container.textContent).toMatch(/A nota soma 5 pontos ao crescimento do cenário base: \+R\$\s?60\.000,00/);
    });

    it('cenário base manual: não promete efeito que não existe', () => {
        montar('manual');
        const { container } = render(<StrategicAnalysis />);
        expect(container.textContent).toMatch(/Neste cenário a nota não muda a receita: o cenário está em modo manual/);
        expect(container.textContent).not.toMatch(/\+R\$/);
    });

    it('plano sem receita no ano base: a faixa aparece sem número e sem quebrar', () => {
        montar('percentage');
        planoFalso.planData.financialSheet = { receitaBruta: { values2025: {} } };
        const { container } = render(<StrategicAnalysis />);
        expect(container.textContent).toMatch(/preencha a receita do ano base/);
    });

    it('o atalho leva aos cenários', () => {
        montar('percentage');
        const irPara = vi.fn();
        render(<StrategicAnalysis onIrPara={irPara} />);
        fireEvent.click(screen.getByRole('button', { name: 'Ver Cenários' }));
        expect(irPara).toHaveBeenCalledWith('scenario-planning');
    });
});
