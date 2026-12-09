import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';

const { planoFalso } = vi.hoisted(() => ({ planoFalso: {} as any }));
vi.mock('../hooks/usePlanData', () => ({ usePlan: () => planoFalso }));

import ScenarioPlanning from './ScenarioPlanning';
import { doze, folhaDeTeste, planoDeTeste } from './orcamento/planoDeTeste.test.apoio';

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
        expect(screen.getAllByRole('button', { name: '% Crescimento', hidden: true })).toHaveLength(3);
        expect(screen.getAllByRole('button', { name: 'Manual', hidden: true })).toHaveLength(3);
        const meta = screen.getAllByRole('button', { name: 'Partir da meta', hidden: true });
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
        fireEvent.click(screen.getByRole('tab', { name: /^Otimista/ }));
        fireEvent.click(screen.getByRole('button', { name: 'Levar para o Plano de Ação' }));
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
        fireEvent.click(screen.getByRole('tab', { name: /^Otimista/ }));
        fireEvent.click(screen.getByRole('button', { name: 'Levar para o Plano de Ação' }));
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
        expect(screen.getAllByRole('button', { name: 'Sugerir gatilhos de decisão com IA', hidden: true })).toHaveLength(3);
        expect(screen.getAllByRole('button', { name: 'Explicar o efeito da nota estratégica com IA', hidden: true })).toHaveLength(3);
        expect(screen.getAllByText('Isto não cria ações; para ações, use o botão acima.')).toHaveLength(3);
        expect(screen.queryByText(/orcamento|cenarios|acoes/)).toBeNull();
    });
});

describe('ScenarioPlanning — escolher o cenário base entre os 3', () => {
    const quadro = () => screen.getByRole('region', { name: 'Comparativo de Cenários' });

    it('diz para que serve a escolha e marca o cenário base de hoje', () => {
        usar(todosEmPercentual, { baseScenario: 'Conservador' });
        render(<ScenarioPlanning />);
        expect(within(quadro()).getByText(/Escolha qual dos 3 vira o orçamento de 2027\./)).toBeTruthy();
        // Uma marca no quadro e outra no título do cenário, mais abaixo.
        expect(screen.getAllByText('Cenário base')).toHaveLength(2);
        expect(within(quadro()).getByText('É este que o resto do plano usa.')).toBeTruthy();
        expect(within(quadro()).queryByRole('button', { name: 'Usar o Conservador como base' })).toBeNull();
        expect(within(quadro()).getByRole('button', { name: 'Usar o Otimista como base' })).toBeTruthy();
        expect(within(quadro()).getByRole('button', { name: 'Usar o Disruptivo como base' })).toBeTruthy();
    });

    it('o clique troca o cenário base e avisa de atualizar o planejamento financeiro', () => {
        const setBaseScenario = vi.fn();
        const irPara = vi.fn();
        usar(todosEmPercentual, { baseScenario: 'Conservador', setBaseScenario });
        render(<ScenarioPlanning onIrPara={irPara} />);
        expect(screen.queryByText(/O cenário base agora é o/)).toBeNull();
        fireEvent.click(screen.getByRole('button', { name: 'Usar o Otimista como base' }));
        expect(setBaseScenario).toHaveBeenCalledTimes(1);
        expect(setBaseScenario).toHaveBeenCalledWith('Otimista');
        expect(screen.getByText(/O cenário base agora é o Otimista\./)).toBeTruthy();
        fireEvent.click(screen.getByRole('button', { name: 'Abrir o Planejamento Financeiro' }));
        expect(irPara).toHaveBeenCalledWith('financial-planning');
    });

    it('sem clique nada é trocado', () => {
        const setBaseScenario = vi.fn();
        usar(todosEmPercentual, { baseScenario: 'Disruptivo', setBaseScenario });
        render(<ScenarioPlanning />);
        expect(setBaseScenario).not.toHaveBeenCalled();
    });

    it('cada cartão explica o cenário em uma frase e leva até ele', () => {
        usar(todosEmPercentual, { baseScenario: 'Conservador' });
        render(<ScenarioPlanning />);
        expect(within(quadro()).getByText('O ano com o pé no chão. Bom para decidir o caixa.')).toBeTruthy();
        expect(within(quadro()).getByText('O ano em que as coisas dão certo.')).toBeTruthy();
        expect(within(quadro()).getByText('O ano de uma aposta grande, como produto ou mercado novo.')).toBeTruthy();
        for (const nome of ['Otimista', 'Conservador', 'Disruptivo']) {
            expect(within(quadro()).getByRole('button', { name: `Ver e editar o ${nome}` })).toBeTruthy();
            expect(document.getElementById(`cenario-${nome}`)).toBeTruthy();
        }
    });

    it('a sobra é dita em reais a cada R$ 100, e cenário sem receita não tem a frase', () => {
        usar(todosEmPercentual, { baseScenario: 'Conservador' });
        render(<ScenarioPlanning />);
        // Só o Conservador do plano de teste tem receita: margem de 26%.
        const frases = within(quadro()).getAllByText(/De cada R\$ 100 que entram/);
        expect(frases).toHaveLength(1);
        expect(frases[0].textContent).toBe('De cada R$ 100 que entram, sobram R$ 26 na operação.');
    });

    it('operação no prejuízo: a frase diz quanto falta', () => {
        const base = planoDeTeste();
        const cenarios = { ...base.scenarios2026, Otimista: { growthPercentage: 20, projection: { ...base.scenarios2026.Conservador.projection, folhaPagamento: doze(75000) } } };
        usar(todosEmPercentual, { baseScenario: 'Conservador', scenarios2026: cenarios });
        render(<ScenarioPlanning />);
        // 125.000 − 62.500 − 75.000 = −12.500 por mês: −10%.
        expect(within(quadro()).getByText('De cada R$ 100 que entram, faltam R$ 10 na operação.')).toBeTruthy();
    });

    it('o que já estava no quadro continua: receita, EBITDA e margem dos 3', () => {
        usar(todosEmPercentual, { baseScenario: 'Conservador' });
        render(<ScenarioPlanning />);
        expect(within(quadro()).getAllByText('Receita Líquida Projetada')).toHaveLength(3);
        expect(within(quadro()).getAllByText('EBITDA')).toHaveLength(3);
        expect(within(quadro()).getAllByText('Margem EBITDA')).toHaveLength(3);
        expect(within(quadro()).getByText('Visão rápida dos 3 cenários lado a lado')).toBeTruthy();
    });
});

describe('ScenarioPlanning — um cenário por vez (abas)', () => {
    const painel = (nome: string) => document.getElementById(`cenario-${nome}`) as HTMLElement;
    const aVista = () => ['Otimista', 'Conservador', 'Disruptivo'].filter(n => !painel(n).hidden);

    it('abre no cenário base, e os outros dois continuam no documento (a impressão sai com os três)', () => {
        usar(todosEmPercentual, { baseScenario: 'Disruptivo' });
        render(<ScenarioPlanning />);
        expect(aVista()).toEqual(['Disruptivo']);
        expect(screen.getByRole('tab', { name: 'Disruptivo (base)' }).getAttribute('aria-selected')).toBe('true');
        expect(painel('Otimista')).toBeTruthy();
        expect(painel('Conservador').className).toContain('cenario-fora-da-aba');
        expect(painel('Disruptivo').className).not.toContain('cenario-fora-da-aba');
    });

    it('clicar na aba troca o cenário à vista, sem gravar nada no plano', () => {
        const setBaseScenario = vi.fn();
        const updateScenarioInputMode = vi.fn();
        usar(todosEmPercentual, { baseScenario: 'Conservador', setBaseScenario, updateScenarioInputMode });
        render(<ScenarioPlanning />);
        fireEvent.click(screen.getByRole('tab', { name: 'Otimista' }));
        expect(aVista()).toEqual(['Otimista']);
        expect(screen.getByRole('heading', { name: 'Cenário Otimista' })).toBeTruthy();
        expect(screen.queryByRole('heading', { name: 'Cenário Conservador' })).toBeNull();
        expect(setBaseScenario).not.toHaveBeenCalled();
        expect(updateScenarioInputMode).not.toHaveBeenCalled();
    });

    it('"Ver e editar o Disruptivo", no cartão, abre a aba dele', () => {
        usar(todosEmPercentual, { baseScenario: 'Conservador' });
        render(<ScenarioPlanning />);
        fireEvent.click(screen.getByRole('button', { name: 'Ver e editar o Disruptivo' }));
        expect(aVista()).toEqual(['Disruptivo']);
    });

    it('trocar o cenário base depois de escolher uma aba não tira a pessoa da aba em que está', () => {
        usar(todosEmPercentual, { baseScenario: 'Conservador' });
        const r = render(<ScenarioPlanning />);
        fireEvent.click(screen.getByRole('tab', { name: 'Otimista' }));
        planoFalso.baseScenario = 'Disruptivo';
        r.rerender(<ScenarioPlanning />);
        expect(aVista()).toEqual(['Otimista']);
        expect(screen.getByRole('tab', { name: 'Disruptivo (base)' })).toBeTruthy();
    });

    it('plano antigo sem cenário base válido: abre no Conservador', () => {
        usar(todosEmPercentual, { baseScenario: undefined });
        render(<ScenarioPlanning />);
        expect(aVista()).toEqual(['Conservador']);
    });
});

describe('ScenarioPlanning — guia de preenchimento', () => {
    it('todo ponto do roteiro existe na tela', async () => {
        const { roteiroDoOrcamento } = await import('../guia/roteiros/scenario-planning');
        const { alvosQueFaltam } = await import('../guia/alvos');
        usar(todosEmPercentual);
        const { container } = render(<ScenarioPlanning />);
        expect(alvosQueFaltam(roteiroDoOrcamento, container)).toEqual([]);
    });
});
