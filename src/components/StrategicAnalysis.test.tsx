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

    it('título "Para que serve esta etapa" e a diferença entre Oceano Azul e Bowman sob o título novo', () => {
        montar('percentage');
        render(<StrategicAnalysis />);
        expect(screen.getByRole('heading', { name: 'Para que serve esta etapa' })).toBeTruthy();
        expect(screen.getByRole('heading', { name: /Qual a diferença entre as duas/ })).toBeTruthy();
        expect(screen.queryByRole('heading', { name: /^3\./ })).toBeNull();
    });

    it('cada ferramenta diz o que você ganha, o que o sistema faz e quantos pontos dá hoje (a mesma conta dos cenários)', () => {
        montar('percentage');
        // Mercado 12% → +3; SWOT forças alto (2) → +3; sem portfólio, Oceano Azul e Bowman → 0.
        planoFalso.planData.marketAnalysis = {
            swot: { strengths: '', weaknesses: '', opportunities: '', threats: '', strengthsImpact: 2, weaknessesImpact: 0, opportunitiesImpact: 0, threatsImpact: 0 },
            blueOcean: { factors: [], fourActions: { eliminate: '', reduce: '', raise: '', create: '' } },
            marketCompetition: { taxaCrescimentoMercado: 12 },
            bowmanClockProducts: [],
        };
        render(<StrategicAnalysis />);
        const notas = screen.getAllByRole('note', { name: 'O que você ganha com esta ferramenta' });
        expect(notas).toHaveLength(5);
        const textos = notas.map(n => n.textContent);
        expect(textos[0]).toMatch(/saber se você cresce junto, acima ou abaixo do mercado/);
        expect(textos[0]).toMatch(/Quantos pontos esta ferramenta dá hoje: soma 3 pontos à nota/);
        expect(textos[1]).toMatch(/de quais produtos vem o dinheiro/);
        expect(textos[1]).toMatch(/nenhum ponto/);
        expect(textos[2]).toMatch(/forças para apoiar o plano/);
        expect(textos[2]).toMatch(/soma 3 pontos à nota/);
        expect(textos[3]).toMatch(/briga de preço/);
        expect(textos[4]).toMatch(/caro, barato ou no ponto/);
    });

    it('mercado sem crescimento tira pontos e a frase diz isso', () => {
        montar('percentage');
        planoFalso.planData.marketAnalysis.marketCompetition = { taxaCrescimentoMercado: 0 };
        render(<StrategicAnalysis />);
        const [mercado] = screen.getAllByRole('note', { name: 'O que você ganha com esta ferramenta' });
        expect(mercado.textContent).toMatch(/tira 1,5 pontos da nota/);
    });

    it('o atalho leva aos cenários', () => {
        montar('percentage');
        const irPara = vi.fn();
        render(<StrategicAnalysis onIrPara={irPara} />);
        fireEvent.click(screen.getByRole('button', { name: 'Ver Cenários' }));
        expect(irPara).toHaveBeenCalledWith('scenario-planning');
    });
});
