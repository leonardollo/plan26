import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';

const { planoFalso } = vi.hoisted(() => ({ planoFalso: {} as any }));
vi.mock('../hooks/usePlanData', () => ({ usePlan: () => planoFalso }));

import ScenarioPlanning from './ScenarioPlanning';
import { folhaDeTeste, planoDeTeste } from './orcamento/planoDeTeste.test.apoio';

function usar(modos: Record<string, string>, extra: Record<string, any> = {}) {
    Object.keys(planoFalso).forEach(k => delete planoFalso[k]);
    const base = planoDeTeste(extra);
    Object.assign(planoFalso, base, { planData: { ...base.planData, scenariosInputMode: modos } });
}
const todosEmPercentual = { Otimista: 'percentage', Conservador: 'percentage', Disruptivo: 'percentage' };

afterEach(cleanup);

describe('ScenarioPlanning — modo de projeção', () => {
    it('cada cenário tem os três modos, e "Partir da meta" troca o modo', () => {
        const updateScenarioInputMode = vi.fn();
        usar(todosEmPercentual, { updateScenarioInputMode });
        render(<ScenarioPlanning />);
        expect(screen.getAllByRole('button', { name: '% Crescimento' })).toHaveLength(3);
        expect(screen.getAllByRole('button', { name: 'Manual' })).toHaveLength(3);
        const meta = screen.getAllByRole('button', { name: 'Partir da meta' });
        expect(meta).toHaveLength(3);
        fireEvent.click(meta[1]);
        expect(updateScenarioInputMode).toHaveBeenCalledWith('Conservador', 'meta');
    });

    it('fora do modo meta, a ponte e o "fecha?" não aparecem', () => {
        usar(todosEmPercentual);
        render(<ScenarioPlanning />);
        expect(screen.queryByText('Falta explicar')).toBeNull();
        expect(screen.queryByText(/o lucro de 2027 é/)).toBeNull();
    });

    it('cenário em modo meta mostra a ajuda, a ponte e o "fecha?"', () => {
        usar({ Otimista: 'percentage', Conservador: 'meta', Disruptivo: 'percentage' });
        render(<ScenarioPlanning />);
        expect(screen.getByText('A receita deste cenário passa a ser a sua meta de receita.')).toBeTruthy();
        expect(screen.getByText('Falta explicar')).toBeTruthy();
        expect(screen.getByText(/o lucro de 2027 é/)).toBeTruthy();
    });

    it('no plano de um cliente, fala da meta do plano', () => {
        usar({ Otimista: 'percentage', Conservador: 'meta', Disruptivo: 'percentage' }, { planoDeCliente: { uid: 'c1' } });
        render(<ScenarioPlanning />);
        expect(screen.getByText('A receita deste cenário passa a ser a meta de receita do plano.')).toBeTruthy();
    });

    it("selo de crescimento: no percentual é o de hoje; no modo meta, o da meta", () => {
        usar({ Otimista: "percentage", Conservador: "meta", Disruptivo: "percentage" });
        render(<ScenarioPlanning />);
        // Otimista 20 + score 0 + bônus 2; Disruptivo −5 + 0 + 2; Conservador: 1,5 mi ÷ 1,2 mi − 1.
        expect(screen.getByText("22,0% crescimento")).toBeTruthy();
        expect(screen.getByText("-3,0% crescimento")).toBeTruthy();
        expect(screen.getByText("25,0% crescimento")).toBeTruthy();
        expect(screen.queryByText("12,0% crescimento")).toBeNull();
    });

    it("selo no modo meta sem receita no ano base: pela meta", () => {
        usar({ Otimista: "percentage", Conservador: "meta", Disruptivo: "percentage" }, { planData: { financialSheet: folhaDeTeste({ receitaBruta: { values2025: {} } }) } });
        render(<ScenarioPlanning />);
        expect(screen.getByText("pela meta")).toBeTruthy();
    });
});

describe('ScenarioPlanning — de onde vem e para onde vai', () => {
    it('diz o que é o cenário base, de onde vêm os números e quem usa o orçamento, com atalhos para a tela e a aba certas', () => {
        usar(todosEmPercentual);
        const irPara = vi.fn();
        render(<ScenarioPlanning onIrPara={irPara} />);
        expect(screen.getByText('Três versões do ano. O cenário base é o orçamento que o resto do plano usa.')).toBeTruthy();
        expect(screen.getByText(/o cenário base é o que você escolhe em Planejamento Financeiro/i)).toBeTruthy();
        const casos: [string, unknown[]][] = [
            ['Abrir Coleta de Dados', ['data-collection']],
            ['Abrir Metas', ['goal-setting']],
            ['Abrir Análise Estratégica', ['strategic-analysis']],
            ['Abrir a aba Equipe', ['commercial-planning', 'people-analytics']],
            ['Abrir os canais', ['commercial-planning', 'demand']],
            ['Abrir as contratações', ['commercial-planning', 'hiring']],
            ['Ver Planejamento Financeiro', ['financial-planning']],
            ['Ver Lançar o mês', ['dre-comparison']],
            ['Ver Previsão de fechamento', ['forecast']],
            ['Ver Ritmo por dia', ['ritmo-diario']],
        ];
        for (const [nome, args] of casos) {
            fireEvent.click(screen.getByRole('button', { name: nome }));
            expect(irPara).toHaveBeenLastCalledWith(...args);
        }
    });
});
