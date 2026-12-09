import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render } from '@testing-library/react';

const { planoFalso } = vi.hoisted(() => ({ planoFalso: {} as any }));
vi.mock('../hooks/usePlanData', () => ({ usePlan: () => planoFalso }));
// Só os gráficos ficam de fora: as caixas filhas (Mercado, Portfólio, Canvas...) entram de verdade.
vi.mock('recharts', () => Object.fromEntries(
    ['ResponsiveContainer', 'XAxis', 'YAxis', 'CartesianGrid', 'Tooltip', 'Legend', 'RadarChart', 'PolarGrid', 'PolarAngleAxis',
        'PolarRadiusAxis', 'Radar', 'ScatterChart', 'Scatter', 'ReferenceArea', 'Label', 'LabelList'].map(n => [n, () => null]),
));

import { StrategicAnalysis } from './StrategicAnalysis';
import { roteiroDaAnalise } from '../guia/roteiros/strategic-analysis';
import { alvosQueFaltam } from '../guia/alvos';

const mes = (v: number) => Object.fromEntries(['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'].map(m => [m, v]));

afterEach(cleanup);

describe('StrategicAnalysis — guia de preenchimento', () => {
    it('todo ponto do roteiro existe na tela', () => {
        for (const k of Object.keys(planoFalso)) delete planoFalso[k];
        Object.assign(planoFalso, {
            anoPlano: 2027, anoBase: 2026, baseScenario: 'Conservador',
            goals2026: { financeiras: { metaReceita: {} } },
            summary2025: { receitaBrutaTotal: 1_200_000, ebitda: 300_000 },
            scenarios2026: { Conservador: { projection: { receitaBruta: mes(120_000) } } },
            planData: {
                companyProfile: {},
                financialSheet: { receitaBruta: { values2025: mes(100_000) } },
                scenariosInputMode: { Otimista: 'percentage', Conservador: 'percentage', Disruptivo: 'percentage' },
                investment: { financing: {} },
                // Com múltiplo, a tabela do valor aparece; com receita no produto, o resultado da Curva ABC aparece.
                analysis: { strategicScore: { total: 3, components: [] }, peopleAnalytics: { productivityGainFactor: 0 }, valuation: { multiplo: 5 } },
                marketAnalysis: {
                    swot: { strengths: '', weaknesses: '', opportunities: '', threats: '', strengthsImpact: 1, weaknessesImpact: 0, opportunitiesImpact: 0, threatsImpact: 0 },
                    blueOcean: { factors: [{ id: 'f1', name: 'Prazo', yourCompanyScore: 4, competitorScore: 2 }], fourActions: { eliminate: '', reduce: '', raise: '', create: '' } },
                    marketCompetition: { tamanhoMercado: 20_000_000, taxaCrescimentoMercado: 8, suaParticipacao: 0, numConcorrentesDiretos: 12, principalConcorrente: 'Rival', seuDiferencial: '' },
                    bowmanClockProducts: [{ id: 'b1', name: 'Plano anual', priceLevel: 3, perceivedValue: 4 }],
                },
                productPortfolio: [{ id: 'p1', name: 'Plano mensal', revenue2025: 600_000, cost2025: 240_000, quantitySold2025: 4000 }],
            },
        });
        const { container } = render(<StrategicAnalysis />);
        expect(roteiroDaAnalise.passos.length).toBeGreaterThanOrEqual(10);
        expect(alvosQueFaltam(roteiroDaAnalise, container)).toEqual([]);
    });
});
