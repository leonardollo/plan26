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

    it('Oceano Azul: "Levar para o Plano de Ação" mostra a proposta inteira e só grava no clique', () => {
        montar('percentage');
        planoFalso.planData.marketAnalysis.blueOcean.fourActions = { eliminate: '', reduce: '', raise: '- Atendimento', create: '' };
        planoFalso.adicionarAcoesSugeridas = vi.fn();
        planoFalso.updateBlueOceanFourActions = vi.fn();
        const { rerender } = render(<StrategicAnalysis />);
        const botoes = screen.getAllByRole('button', { name: 'Levar para o Plano de Ação' });
        expect(botoes).toHaveLength(4);
        // Sem texto, nada a levar.
        expect((botoes[0] as HTMLButtonElement).disabled).toBe(true);
        fireEvent.click(botoes[2]);
        expect(planoFalso.adicionarAcoesSugeridas).not.toHaveBeenCalled();
        expect(screen.getByText('Elevar: Atendimento')).toBeTruthy();
        expect(screen.getByText('Estratégico')).toBeTruthy();
        // O texto mudou antes do clique: a proposta é refeita com o texto novo.
        planoFalso.planData.marketAnalysis.blueOcean.fourActions = { eliminate: '', reduce: '', raise: 'Velocidade', create: '' };
        rerender(<StrategicAnalysis />);
        expect(screen.queryByText('Elevar: Atendimento')).toBeNull();
        fireEvent.click(screen.getByRole('button', { name: 'Adicionar ao plano de ação' }));
        expect(planoFalso.adicionarAcoesSugeridas).toHaveBeenCalledTimes(1);
        expect(planoFalso.adicionarAcoesSugeridas.mock.calls[0][0][0]).toMatchObject({ what: 'Elevar: Velocidade', category: 'Estratégico' });
        expect(screen.queryByRole('button', { name: 'Adicionar ao plano de ação' })).toBeNull();
        expect(screen.getByText(/Ação adicionada ao Plano de Ação/)).toBeTruthy();
    });

    it('Oceano Azul: "Ignorar" fecha a proposta sem gravar', () => {
        montar('percentage');
        planoFalso.planData.marketAnalysis.blueOcean.fourActions = { eliminate: 'Burocracia', reduce: '', raise: '', create: '' };
        planoFalso.adicionarAcoesSugeridas = vi.fn();
        render(<StrategicAnalysis />);
        fireEvent.click(screen.getAllByRole('button', { name: 'Levar para o Plano de Ação' })[0]);
        fireEvent.click(screen.getByRole('button', { name: 'Ignorar' }));
        expect(planoFalso.adicionarAcoesSugeridas).not.toHaveBeenCalled();
        expect(screen.queryByText('Eliminar: Burocracia')).toBeNull();
    });

    it('o atalho leva aos cenários', () => {
        montar('percentage');
        const irPara = vi.fn();
        render(<StrategicAnalysis onIrPara={irPara} />);
        fireEvent.click(screen.getByRole('button', { name: 'Ver Cenários' }));
        expect(irPara).toHaveBeenCalledWith('scenario-planning');
    });
});

describe('StrategicAnalysis — o que entra na nota estratégica', () => {
    it('mostra as cinco parcelas, o total igual à soma e as quatro linhas do "não entra"', () => {
        montar('percentage');
        // SWOT (4-1+3-2)*1,5 = 6; Oceano Azul (4-2)*1,2 = 2,4; mercado 12% = 2*1,5 = 3; ABC 60% no 1º = -2; Bowman 5-3 = 2 → 2,4.
        planoFalso.planData.marketAnalysis = {
            swot: { strengthsImpact: 4, weaknessesImpact: 1, opportunitiesImpact: 3, threatsImpact: 2 },
            blueOcean: { factors: [{ yourCompanyScore: 4, competitorScore: 2 }], fourActions: {} },
            marketCompetition: { taxaCrescimentoMercado: 12 },
            bowmanClockProducts: [{ perceivedValue: 5, priceLevel: 3 }],
        };
        planoFalso.planData.productPortfolio = [{ revenue2025: 600 }, { revenue2025: 400 }];
        render(<StrategicAnalysis />);
        const entra = screen.getByTestId('entra-na-nota');
        expect(entra.textContent).toContain('Análise SWOT+6,0');
        expect(entra.textContent).toContain('Oceano Azul+2,4');
        expect(entra.textContent).toContain('Tendência de mercado+3,0');
        expect(entra.textContent).toContain('Curva ABC (concentração dos produtos)-2,0');
        expect(entra.textContent).toContain('Bowman (valor × preço)+2,4');
        // 6 + 2,4 + 3 - 2 + 2,4 = 11,8: o total do componente, não o 5 gravado.
        expect(entra.textContent).toContain('Nota de hoje: +11,8 pontos');
        const nao = screen.getByTestId('nao-entra-na-nota').textContent ?? '';
        expect(nao).toContain('Canvas do modelo de negócio: serve para a IA e para o relatório.');
        expect(nao).toContain('Como crescer (caminhos da IA): vira ação no Plano de Ação, por clique.');
        expect(nao).toContain('Quanto a empresa vale: é só uma conta de referência.');
        expect(nao).toContain('Pesquisa de mercado da IA: apoia a sua leitura; a nota usa só a taxa de crescimento do mercado que você confirma.');
        expect(screen.getByTestId('o-que-entra-na-nota').textContent).toContain('o percentual que você digita + esta nota + o bônus de produtividade da equipe');
    });

    it('plano vazio: parcelas pequenas aparecem como 0', () => {
        montar('percentage');
        render(<StrategicAnalysis />);
        // Mercado sem taxa = -1 * 1,5; o resto 0.
        expect(screen.getByTestId('entra-na-nota').textContent).toContain('Análise SWOT0');
    });
});
