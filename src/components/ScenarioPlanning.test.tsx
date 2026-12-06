import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';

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

    it('o resultado da meta aparece uma vez, também com todos os cenários em %; o quadro foi para Fechar a meta', () => {
        usar(todosEmPercentual);
        const irPara = vi.fn();
        render(<ScenarioPlanning onIrPara={irPara} />);
        expect(screen.queryByRole('heading', { name: 'De onde vem a receita de 2027' })).toBeNull();
        expect(screen.getAllByRole('region', { name: 'Resultado da meta' })).toHaveLength(1);
        // A meta do plano de teste não fecha: o botão está na faixa, não na linha do resultado.
        fireEvent.click(screen.getByRole('button', { name: 'Fechar a meta' }));
        expect(irPara).toHaveBeenCalledWith('fechar-a-meta');
    });

    it('meta que não fecha (falta 54 mil): faixa âmbar no topo com o atalho para Fechar a meta', () => {
        usar(todosEmPercentual);
        render(<ScenarioPlanning />);
        expect(screen.getByText('A meta ainda não fecha com o que você planejou. Decida como fechar.')).toBeTruthy();
        // Com a faixa na tela, a linha do resultado não repete o botão.
        cleanup();
        render(<ScenarioPlanning onIrPara={vi.fn()} />);
        expect(screen.getAllByRole('button', { name: 'Fechar a meta' })).toHaveLength(1);
        expect(within(screen.getByRole('region', { name: 'Resultado da meta' })).queryByRole('button', { name: 'Fechar a meta' })).toBeNull();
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

describe('ScenarioPlanning — levar as ações do cenário para o Plano de Ação', () => {
    const comTexto = (texto: string, acoes: unknown[] = []) => {
        const adicionarAcoesSugeridas = vi.fn();
        usar(todosEmPercentual, { adicionarAcoesSugeridas });
        const rel = planoFalso.planData.scenarioRelatedData;
        planoFalso.planData = { ...planoFalso.planData, actionPlan: acoes,
            scenarioRelatedData: { ...rel, Otimista: { ...rel.Otimista, strategicActions: texto } } };
        return adicionarAcoesSugeridas;
    };

    it('cada linha vira proposta; aceita uma a uma; linha já no plano é marcada; HTML continua texto', () => {
        const adicionar = comTexto('- Abrir filial\n<img src=x onerror=alert(1)>\n\nContratar vendedor', [{ id: 'a', what: 'contratar VENDEDOR' }]);
        const { container } = render(<ScenarioPlanning />);
        fireEvent.click(screen.getAllByRole('button', { name: 'Levar para o Plano de Ação' })[0]);
        const caixa = screen.getByRole('region', { name: 'Ações do cenário Otimista para o Plano de Ação' });
        expect(caixa.querySelector('img')).toBeNull();
        expect(container.querySelector('img[src="x"]')).toBeNull();
        expect(caixa.textContent).toMatch(/Contratar vendedor.*já está no Plano de Ação/);
        expect(adicionar).not.toHaveBeenCalled();
        fireEvent.click(screen.getByRole('button', { name: 'Adicionar ao Plano de Ação: Abrir filial' }));
        expect(adicionar).toHaveBeenCalledTimes(1);
        expect(adicionar).toHaveBeenCalledWith([expect.objectContaining({ what: 'Abrir filial', category: 'Estratégico' })]);
        fireEvent.click(screen.getByRole('button', { name: 'Ignorar: <img src=x onerror=alert(1)>' }));
        expect(screen.queryByText('<img src=x onerror=alert(1)>')).toBeNull();
        // O texto digitado não é apagado.
        expect(planoFalso.planData.scenarioRelatedData.Otimista.strategicActions).toContain('Abrir filial');
    });

    it('mais de 15 linhas: mostra 15 de cada vez; aceitar ou ignorar traz a 16ª', () => {
        const linhas = Array.from({ length: 17 }, (_, i) => `Ação ${i + 1}`);
        comTexto(linhas.join('\n'));
        const r = render(<ScenarioPlanning />);
        fireEvent.click(screen.getAllByRole('button', { name: 'Levar para o Plano de Ação' })[0]);
        expect(screen.getByText('Mostrando 15 de 17; aceite ou ignore para ver as próximas.')).toBeTruthy();
        expect(screen.queryByText('Ação 16')).toBeNull();
        fireEvent.click(screen.getByRole('button', { name: 'Ignorar: Ação 1' }));
        expect(screen.getByText('Ação 16')).toBeTruthy();
        // Aceita (já no plano): sai do lote e abre vaga para a 17ª.
        planoFalso.planData = { ...planoFalso.planData, actionPlan: [{ id: 'x', what: 'Ação 2' }] };
        r.rerender(<ScenarioPlanning />);
        expect(screen.getByText('Ação 17')).toBeTruthy();
        expect(screen.queryByText(/Mostrando 15 de/)).toBeNull();
    });

    it('rótulos dos botões de IA dizem o que fazem, e que não criam ações', () => {
        comTexto('');
        render(<ScenarioPlanning />);
        expect(screen.getAllByRole('button', { name: 'Sugerir gatilhos de decisão com IA' })).toHaveLength(3);
        expect(screen.getAllByRole('button', { name: 'Explicar o efeito da nota estratégica com IA' })).toHaveLength(3);
        expect(screen.getAllByText('Isto não cria ações; para ações, use o botão acima.')).toHaveLength(3);
        expect(screen.queryByText(/orcamento|cenarios|acoes/)).toBeNull();
    });
});
