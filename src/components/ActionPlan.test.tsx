import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';

const { planoFalso } = vi.hoisted(() => ({ planoFalso: {} as any }));

vi.mock('../hooks/usePlanData', () => ({ usePlan: () => planoFalso }));
const { iaFalsa } = vi.hoisted(() => ({ iaFalsa: { configurada: true, sugerir: null as any } }));
vi.mock('../services/geminiService', () => ({
    iaConfigurada: () => iaFalsa.configurada,
    sugerirAcoesParaResultados: (...a: unknown[]) => iaFalsa.sugerir(...a),
}));

import ActionPlan from './ActionPlan';

const acao = (o: Record<string, unknown>) => ({
    id: 'x', what: '', why: '', who: '', when: '', where: '', how: '', howMuch: 0, status: 'Não Iniciado',
    category: 'Estratégico', priority: 'Média', expectedResult: '', ...o,
});

beforeEach(() => {
    for (const k of Object.keys(planoFalso)) delete planoFalso[k];
    Object.assign(planoFalso, {
        anoPlano: 2027,
        planData: {
            okrsAndKpis: { okrs: [{ id: 'meta-comercial', objective: 'Bater a meta de faturamento de 2027', setor: 'comercial', keyResults: [] }] },
            actionPlan: [
                acao({ id: 'a1', what: 'Contratar CRM', howMuch: 12000, okrId: 'meta-comercial', category: 'Comercial' }),
                acao({ id: 'a2', what: 'Treinar time', okrId: 'okr-apagado' }),
                acao({ id: 'a3', what: 'Pintar a fachada' }),
                acao({ id: 'a4', what: 'Comprar notebook', howMuch: 5000, investimentoId: 'inv1' }),
            ],
            investment2026: { investimentos: [{ id: 'inv1', descricao: 'Comprar notebook', valor: 4000, mes: 'jan', vidaUtilAnos: null }], emprestimos: [], aportes: [], jurosDividaAtualPct: null },
        },
        addActionPlanItem: vi.fn(), removeActionPlanItem: vi.fn(), updateActionPlanItem: vi.fn(),
        levarAcaoParaInvestimentos: vi.fn(), removeItemInvestimento2026: vi.fn(),
    });
});

// Sem globals no Vitest, o Testing Library não desmonta sozinho entre os testes.
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

const titulos = (container: HTMLElement) => Array.from(container.querySelectorAll('h4')).map(h => h.textContent);

describe('ActionPlan — ações nascem dos objetivos', () => {
    it('a frase do topo e o objetivo de cada ação (ou "objetivo removido")', () => {
        render(<ActionPlan />);
        expect(screen.getByText('As ações nascem dos objetivos. Ação sem objetivo é permitida, mas pergunte para que ela serve.')).toBeTruthy();
        expect(screen.getByText('Objetivo: Bater a meta de faturamento de 2027')).toBeTruthy();
        expect(screen.getByText('objetivo removido')).toBeTruthy();
    });

    it('filtro por setor usa o setor do objetivo', () => {
        const { container } = render(<ActionPlan />);
        expect(titulos(container)).toHaveLength(4);
        fireEvent.change(screen.getByLabelText('Setor:'), { target: { value: 'comercial' } });
        expect(titulos(container)).toEqual(['Contratar CRM']);
        fireEvent.change(screen.getByLabelText('Setor:'), { target: { value: 'sem-setor' } });
        expect(titulos(container).sort()).toEqual(['Comprar notebook', 'Pintar a fachada', 'Treinar time']);
    });

    it('ação com custo pode ir para os investimentos do ano', () => {
        render(<ActionPlan />);
        fireEvent.click(screen.getByText('Contratar CRM'));
        fireEvent.click(screen.getByRole('button', { name: 'Levar para os investimentos de 2027' }));
        expect(planoFalso.levarAcaoParaInvestimentos).toHaveBeenCalledWith('a1');
    });

    it('ação sem custo não mostra o botão', () => {
        render(<ActionPlan />);
        fireEvent.click(screen.getByText('Pintar a fachada'));
        expect(screen.queryByRole('button', { name: /Levar para os investimentos/ })).toBeNull();
    });

    it('já levada: mostra o valor de lá, oferece atualizar quando o custo mudou e o atalho', () => {
        const irPara = vi.fn();
        render(<ActionPlan onIrPara={irPara} />);
        fireEvent.click(screen.getByText('Comprar notebook'));
        expect(screen.getByText(/Já está nos investimentos/).textContent?.replace(/\s/g, ' ')).toMatch(/R\$ 4\.000,00/);
        expect(screen.queryByRole('button', { name: /Levar para os investimentos/ })).toBeNull();
        fireEvent.click(screen.getByRole('button', { name: 'Atualizar o investimento' }));
        expect(planoFalso.levarAcaoParaInvestimentos).toHaveBeenCalledWith('a4');
        fireEvent.click(screen.getByRole('button', { name: 'ver investimentos' }));
        // Abre a aba de investimentos, não a DRE.
        expect(irPara).toHaveBeenCalledWith('financial-planning', 'investimentos');
    });

    it('apagar ação levada: primeiro confirma a remoção (cancelar desiste de tudo), depois pergunta pelo investimento', () => {
        const confirmar = vi.spyOn(window, 'confirm');
        render(<ActionPlan />);
        fireEvent.click(screen.getByText('Comprar notebook'));
        const remover = () => fireEvent.click(screen.getByRole('button', { name: /Remover Ação/ }));

        confirmar.mockReturnValueOnce(false);
        remover();
        expect(confirmar).toHaveBeenLastCalledWith('Remover esta ação?');
        expect(planoFalso.removeActionPlanItem).not.toHaveBeenCalled();
        expect(planoFalso.removeItemInvestimento2026).not.toHaveBeenCalled();

        confirmar.mockReturnValueOnce(true).mockReturnValueOnce(true);
        remover();
        expect((confirmar.mock.lastCall?.[0] ?? '').replace(/\s/g, ' ')).toBe('Ela está nos investimentos de 2027 (R$ 4.000,00). Apagar o investimento também?');
        expect(planoFalso.removeItemInvestimento2026).toHaveBeenCalledWith('investimentos', 'inv1');
        expect(planoFalso.removeActionPlanItem).toHaveBeenCalledWith('a4');

        confirmar.mockReturnValueOnce(true).mockReturnValueOnce(false);
        remover();
        expect(planoFalso.removeItemInvestimento2026).toHaveBeenCalledTimes(1);
        expect(planoFalso.removeActionPlanItem).toHaveBeenCalledTimes(2);
    });

    it('OKR sem id não "adota" as ações sem objetivo no filtro de setor', () => {
        planoFalso.planData.okrsAndKpis.okrs.push({ objective: 'Sem id', setor: 'pessoas', keyResults: [] });
        const { container } = render(<ActionPlan />);
        fireEvent.change(screen.getByLabelText('Setor:'), { target: { value: 'pessoas' } });
        expect(titulos(container)).toEqual([]);
    });

    it('apagar ação sem investimento não pergunta nada', () => {
        const confirmar = vi.spyOn(window, 'confirm');
        render(<ActionPlan />);
        fireEvent.click(screen.getByText('Pintar a fachada'));
        fireEvent.click(screen.getByRole('button', { name: /Remover Ação/ }));
        expect(confirmar).not.toHaveBeenCalled();
        expect(planoFalso.removeActionPlanItem).toHaveBeenCalledWith('a3');
    });
});

describe('ActionPlan — custo da ação: compra de um bem ou gasto do ano', () => {
    beforeEach(() => {
        Object.assign(planoFalso, { levarAcaoComoGasto: vi.fn(), escolherTipoDoCusto: vi.fn(), tirarAcaoDoOrcamento: vi.fn() });
    });

    it('pergunta "Este custo é:" com as duas opções e diz o efeito; ação antiga sem tipo marca bem', () => {
        render(<ActionPlan />);
        fireEvent.click(screen.getByText('Contratar CRM'));
        expect(screen.getByText('Este custo é:')).toBeTruthy();
        const bem = screen.getByLabelText('Compra de um bem (máquina, equipamento, reforma)') as HTMLInputElement;
        const gasto = screen.getByLabelText('Gasto do ano (campanha, treinamento, consultoria)') as HTMLInputElement;
        expect(bem.checked).toBe(true);
        expect(gasto.checked).toBe(false);
        expect(screen.getByText(/Compra de um bem vai para Investimentos e não derruba o lucro de uma vez\. Gasto do ano sai do lucro no mês escolhido\./)).toBeTruthy();
        fireEvent.click(gasto);
        expect(planoFalso.escolherTipoDoCusto).toHaveBeenCalledWith('a1', 'gasto');
    });

    it('gasto ainda não levado: escolhe o mês e leva para os gastos do ano', () => {
        planoFalso.planData.actionPlan[0] = { ...planoFalso.planData.actionPlan[0], tipoDoCusto: 'gasto' };
        render(<ActionPlan />);
        fireEvent.click(screen.getByText('Contratar CRM'));
        expect(screen.queryByRole('button', { name: /Levar para os investimentos/ })).toBeNull();
        fireEvent.change(screen.getByLabelText('Mês do gasto'), { target: { value: 'mar' } });
        expect(planoFalso.updateActionPlanItem).toHaveBeenCalledWith('a1', 'mesDoGasto', 'mar');
        fireEvent.click(screen.getByRole('button', { name: 'Levar para os gastos de 2027' }));
        expect(planoFalso.levarAcaoComoGasto).toHaveBeenCalledWith('a1');
    });

    it('gasto levado: diz o valor e o mês, e "Tirar do orçamento" desfaz', () => {
        planoFalso.planData.actionPlan[0] = { ...planoFalso.planData.actionPlan[0], tipoDoCusto: 'gasto', levadaComoGasto: true, mesDoGasto: 'mar' };
        render(<ActionPlan />);
        fireEvent.click(screen.getByText('Contratar CRM'));
        expect(screen.getByText(/Já está nos gastos de 2027/).textContent?.replace(/\s/g, ' ')).toMatch(/R\$ 12\.000,00 em Março/);
        fireEvent.click(screen.getByRole('button', { name: 'Tirar do orçamento' }));
        expect(planoFalso.tirarAcaoDoOrcamento).toHaveBeenCalledWith('a1');
    });

    it('bem já levado também pode sair do orçamento', () => {
        render(<ActionPlan />);
        fireEvent.click(screen.getByText('Comprar notebook'));
        fireEvent.click(screen.getByRole('button', { name: 'Tirar do orçamento' }));
        expect(planoFalso.tirarAcaoDoOrcamento).toHaveBeenCalledWith('a4');
    });
});

describe('ActionPlan — ação ↔ resultado-chave', () => {
    beforeEach(() => {
        planoFalso.ligarAcaoAoResultado = vi.fn();
        planoFalso.planData.okrsAndKpis.okrs = [
            { id: 'meta-comercial', objective: 'Bater a meta de faturamento de 2027', setor: 'comercial', keyResults: [
                { id: 'meta-comercial-vendas', name: 'Vendas no ano', startValue: null, currentValue: null, targetValue: 84, unit: 'number' },
            ] },
            { id: 'm1', objective: 'Abrir loja nova', keyResults: [{ id: 'k1', name: 'Loja aberta', startValue: 0, currentValue: 0, targetValue: 1, unit: 'number' }] },
        ];
    });

    it('o cartão mostra objetivo e resultado-chave, com atalho "Ver nos OKRs"', () => {
        planoFalso.planData.actionPlan[0] = { ...planoFalso.planData.actionPlan[0], keyResultId: 'meta-comercial-vendas' };
        const irPara = vi.fn();
        render(<ActionPlan onIrPara={irPara} />);
        expect(screen.getByText('Resultado-chave: Vendas no ano')).toBeTruthy();
        fireEvent.click(screen.getByRole('button', { name: 'Ver nos OKRs' }));
        expect(irPara).toHaveBeenCalledWith('okrs-kpis');
    });

    it('resultado-chave apagado: a ação continua e avisa', () => {
        planoFalso.planData.actionPlan[0] = { ...planoFalso.planData.actionPlan[0], keyResultId: 'sumiu' };
        const { container } = render(<ActionPlan />);
        expect(screen.getByText('resultado-chave apagado')).toBeTruthy();
        expect(titulos(container)).toContain('Contratar CRM');
    });

    it('qualquer ação liga a um resultado-chave (agrupados por objetivo) e desliga', () => {
        render(<ActionPlan />);
        fireEvent.click(screen.getByText('Pintar a fachada'));
        const seletor = screen.getByLabelText('Ligar a um resultado-chave') as HTMLSelectElement;
        expect(Array.from(seletor.querySelectorAll('optgroup')).map(g => g.label)).toEqual(['Bater a meta de faturamento de 2027', 'Abrir loja nova']);
        fireEvent.change(seletor, { target: { value: 'm1::k1' } });
        expect(planoFalso.ligarAcaoAoResultado).toHaveBeenCalledWith('a3', 'm1', 'k1');
        cleanup();
        planoFalso.planData.actionPlan[2] = { ...planoFalso.planData.actionPlan[2], okrId: 'm1', keyResultId: 'k1' };
        render(<ActionPlan />);
        fireEvent.click(screen.getByText('Pintar a fachada'));
        fireEvent.click(screen.getByRole('button', { name: 'Desligar' }));
        expect(planoFalso.ligarAcaoAoResultado).toHaveBeenLastCalledWith('a3', null, null);
    });

    it('compra de um bem também escolhe o mês (vazio = janeiro)', () => {
        render(<ActionPlan />);
        fireEvent.click(screen.getByText('Contratar CRM'));
        const mes = screen.getByLabelText('Mês da compra') as HTMLSelectElement;
        expect(mes.value).toBe('jan');
        fireEvent.change(mes, { target: { value: 'mai' } });
        expect(planoFalso.updateActionPlanItem).toHaveBeenCalledWith('a1', 'mesDoGasto', 'mai');
    });
});

describe('ActionPlan — de onde vem e para onde vai', () => {
    it('diz que as ações vêm dos OKRs e que ação com custo pode ir para os investimentos, com atalhos', () => {
        const irPara = vi.fn();
        render(<ActionPlan onIrPara={irPara} />);
        expect(screen.getByText(/Ação com custo pode ir para os investimentos de 2027/)).toBeTruthy();
        fireEvent.click(screen.getByRole('button', { name: 'Ver OKRs' }));
        expect(irPara).toHaveBeenLastCalledWith('okrs-kpis');
        fireEvent.click(screen.getByRole('button', { name: 'Ver Investimentos de 2027' }));
        expect(irPara).toHaveBeenLastCalledWith('financial-planning', 'investimentos');
    });
});

describe('ActionPlan — as metas estão cobertas?', () => {
    const okrs = [
        { id: 'o1', objective: 'Vender mais', keyResults: [
            { id: 'k1', name: 'Faturamento', unit: 'currency', startValue: 100, targetValue: 200 },
            { id: 'k2', name: 'Clientes novos', unit: 'number', targetValue: 50 },
        ] },
    ];
    const comOkrs = (acoes: unknown[]) => {
        planoFalso.planData = { ...planoFalso.planData, okrsAndKpis: { okrs }, actionPlan: acoes };
        planoFalso.anoBase = 2026;
        planoFalso.adicionarAcaoSugeridaAoResultado = vi.fn(() => true);
    };
    const quadro = () => screen.getByRole('region', { name: 'As metas estão cobertas?' });
    afterEach(() => { iaFalsa.configurada = true; iaFalsa.sugerir = null; });

    it('conta ações por resultado e destaca o que está sem ação; ação solta e ligada a OKR apagado contam como sem meta', () => {
        comOkrs([acao({ id: 'a', what: 'Campanha', okrId: 'o1', keyResultId: 'k1' }), acao({ id: 'b', what: 'Solta' }), acao({ id: 'c', what: 'Órfã', okrId: 'apagado', keyResultId: 'z' })]);
        render(<ActionPlan />);
        const t = quadro().textContent ?? '';
        expect(t).toMatch(/1 resultado-chave está sem nenhuma ação\./);
        expect(t).toMatch(/Faturamento.*1 ação/);
        expect(t).toMatch(/Clientes novos.*sem ação/);
        expect(t).toMatch(/2 ações não estão ligadas a nenhuma meta\./);
        expect(screen.getAllByText(/Não está ligada a nenhuma meta/)).toHaveLength(1);
    });

    it('a IA propõe ações já ligadas ao resultado; nada grava sem o clique; aceita uma a uma', async () => {
        comOkrs([]);
        iaFalsa.sugerir = vi.fn().mockResolvedValue([
            { acao: { what: '<b>Campanha</b>', why: '', who: '', when: '', where: '', how: '', howMuch: null, category: 'Marketing', priority: 'Alta', expectedResult: '' }, okrId: 'o1', keyResultId: 'k2' },
            { acao: { what: 'Indicação', why: '', who: '', when: '', where: '', how: '', howMuch: 0, category: 'Comercial', priority: 'Média', expectedResult: '' }, okrId: 'o1', keyResultId: 'k1' },
        ]);
        const { container } = render(<ActionPlan />);
        fireEvent.click(screen.getByRole('button', { name: 'Sugerir ações para o que está sem ação' }));
        await screen.findByRole('region', { name: 'Ações sugeridas pela IA' });
        const pedidos = iaFalsa.sugerir.mock.calls[0][0];
        expect(pedidos.map((p: any) => [p.ref, p.okrId, p.keyResultId])).toEqual([['R1', 'o1', 'k1'], ['R2', 'o1', 'k2']]);
        expect(container.querySelector('[aria-label="Ações sugeridas pela IA"] b')).toBeNull();
        expect(screen.getByText('<b>Campanha</b>')).toBeTruthy();
        expect(screen.getByText('Para: Vender mais › Clientes novos')).toBeTruthy();
        expect(planoFalso.adicionarAcaoSugeridaAoResultado).not.toHaveBeenCalled();
        fireEvent.click(screen.getAllByRole('button', { name: 'Adicionar ao plano de ação' })[0]);
        expect(planoFalso.adicionarAcaoSugeridaAoResultado).toHaveBeenCalledTimes(1);
        expect(planoFalso.adicionarAcaoSugeridaAoResultado).toHaveBeenCalledWith(expect.objectContaining({ what: '<b>Campanha</b>' }), 'o1', 'k2');
        expect(screen.queryByText('<b>Campanha</b>')).toBeNull();
        expect(screen.getByText('Indicação')).toBeTruthy();
    });

    it('"Adicionar todas" grava cada proposta visível num clique só, conta as que entraram e fecha a lista', async () => {
        comOkrs([]);
        const acao = (what: string) => ({ what, why: '', who: '', when: '', where: '', how: '', howMuch: null, category: 'Comercial', priority: 'Média', expectedResult: '' });
        iaFalsa.sugerir = vi.fn().mockResolvedValue([
            { acao: acao('Campanha'), okrId: 'o1', keyResultId: 'k2' },
            { acao: acao('Indicação'), okrId: 'o1', keyResultId: 'k1' },
            // Resultado que não existe: não aparece e não é gravado.
            { acao: acao('Fantasma'), okrId: 'o1', keyResultId: 'nao-existe' },
        ]);
        // A segunda é recusada pelo plano (resultado sumiu): não conta como adicionada.
        planoFalso.adicionarAcaoSugeridaAoResultado = vi.fn().mockReturnValueOnce(true).mockReturnValueOnce(false);
        render(<ActionPlan />);
        fireEvent.click(screen.getByRole('button', { name: 'Sugerir ações para o que está sem ação' }));
        await screen.findByRole('region', { name: 'Ações sugeridas pela IA' });
        expect(planoFalso.adicionarAcaoSugeridaAoResultado).not.toHaveBeenCalled();
        fireEvent.click(screen.getByRole('button', { name: 'Adicionar todas (2)' }));
        expect(planoFalso.adicionarAcaoSugeridaAoResultado).toHaveBeenCalledTimes(2);
        expect(planoFalso.adicionarAcaoSugeridaAoResultado.mock.calls.map((c: any[]) => c[0].what)).toEqual(['Campanha', 'Indicação']);
        expect(screen.queryByRole('region', { name: 'Ações sugeridas pela IA' })).toBeNull();
        expect(document.body.textContent).toMatch(/1 ação adicionada ao plano de ação/);
    });

    it('resultado apagado depois do pedido: a proposta dele some', async () => {
        comOkrs([]);
        iaFalsa.sugerir = vi.fn().mockResolvedValue([
            { acao: { what: 'Indicação', why: '', who: '', when: '', where: '', how: '', howMuch: 0, category: 'Comercial', priority: 'Média', expectedResult: '' }, okrId: 'o1', keyResultId: 'k2' },
        ]);
        const r = render(<ActionPlan />);
        fireEvent.click(screen.getByRole('button', { name: 'Sugerir ações para o que está sem ação' }));
        await screen.findByText('Indicação');
        planoFalso.planData = { ...planoFalso.planData, okrsAndKpis: { okrs: [{ ...okrs[0], keyResults: [okrs[0].keyResults[0]] }] } };
        r.rerender(<ActionPlan />);
        expect(screen.queryByText('Indicação')).toBeNull();
    });

    it('sem IA configurada: não chama a IA e leva a Configurações', () => {
        comOkrs([]);
        iaFalsa.configurada = false;
        iaFalsa.sugerir = vi.fn();
        const irPara = vi.fn();
        render(<ActionPlan onIrPara={irPara} />);
        fireEvent.click(screen.getByRole('button', { name: 'Sugerir ações para o que está sem ação' }));
        expect(iaFalsa.sugerir).not.toHaveBeenCalled();
        fireEvent.click(screen.getByRole('button', { name: 'Ir para Configurações' }));
        expect(irPara).toHaveBeenCalledWith('settings');
    });

    it('plano sem OKR nenhum: "Monte os OKRs a partir das metas", com o atalho', () => {
        planoFalso.planData = { ...planoFalso.planData, okrsAndKpis: { okrs: [] }, actionPlan: [] };
        const irPara = vi.fn();
        render(<ActionPlan onIrPara={irPara} />);
        expect(quadro().textContent).toMatch(/Monte os OKRs a partir das metas/);
        fireEvent.click(screen.getByRole('button', { name: 'Ir para OKRs' }));
        expect(irPara).toHaveBeenCalledWith('okrs-kpis');
    });

    it('OKRs sem resultados-chave: diz e leva aos OKRs', () => {
        planoFalso.planData = { ...planoFalso.planData, okrsAndKpis: { okrs: [{ id: 'o', objective: 'Crescer', keyResults: [] }] }, actionPlan: [] };
        const irPara = vi.fn();
        render(<ActionPlan onIrPara={irPara} />);
        expect(quadro().textContent).toMatch(/Ainda não há resultados-chave nos OKRs/);
        fireEvent.click(screen.getByRole('button', { name: 'Ir para OKRs' }));
        expect(irPara).toHaveBeenCalledWith('okrs-kpis');
    });

    it('o botão da IA fica no topo do quadro, antes da lista, com a frase de como funciona', () => {
        comOkrs([acao({ id: 'a', what: 'Campanha', okrId: 'o1', keyResultId: 'k1' })]);
        render(<ActionPlan />);
        const t = quadro().textContent ?? '';
        expect(t).toMatch(/A IA propõe as ações; você aceita uma a uma ou todas de uma vez\./);
        expect(t.indexOf('Sugerir ações para o que está sem ação')).toBeGreaterThanOrEqual(0);
        expect(t.indexOf('Sugerir ações para o que está sem ação')).toBeLessThan(t.indexOf('Faturamento'));
    });

    it('a lista fica recolhida por objetivo, dizendo quantos estão sem ação, e abre no clique', () => {
        comOkrs([acao({ id: 'a', what: 'Campanha', okrId: 'o1', keyResultId: 'k1' })]);
        render(<ActionPlan />);
        const grupo = quadro().querySelector('details') as HTMLDetailsElement;
        expect(grupo.open).toBe(false);
        const resumo = grupo.querySelector('summary')!;
        expect(resumo.textContent).toMatch(/Vender mais/);
        expect(resumo.textContent).toMatch(/1 resultado sem ação/);
        fireEvent.click(resumo);
        expect(grupo.open).toBe(true);
    });

    it('objetivo com tudo coberto: o resumo diz "todos com ação"', () => {
        comOkrs([acao({ id: 'a', what: 'A', okrId: 'o1', keyResultId: 'k1' }), acao({ id: 'b', what: 'B', okrId: 'o1', keyResultId: 'k2' })]);
        render(<ActionPlan />);
        expect(quadro().querySelector('summary')!.textContent).toMatch(/todos com ação/);
    });
});

describe('ActionPlan — guia de preenchimento', () => {
    it('todo ponto do roteiro existe na tela', async () => {
        const { roteiroDoPlanoDeAcao } = await import('../guia/roteiros/action-plan');
        const { alvosQueFaltam } = await import('../guia/alvos');
        // Um resultado-chave sem ação faz aparecer o botão da IA; a primeira ação da lista tem custo, então tem o "Levar".
        planoFalso.planData.okrsAndKpis.okrs[0].keyResults = [{ id: 'kr1', name: 'Fechar 30 clientes novos', unit: 'number', start: 0, target: 30 }];
        const { container } = render(<ActionPlan />);
        // Com o cartão fechado os campos não existem: a primeira passada abre o cartão pelo cabeçalho (data-guia-abre),
        // como o guia faz, e o act deixa a tela redesenhar antes da conferência.
        expect(container.querySelector('[data-guia="aca-quanto"]')).toBeNull();
        await act(async () => { alvosQueFaltam(roteiroDoPlanoDeAcao, container); });
        expect(alvosQueFaltam(roteiroDoPlanoDeAcao, container)).toEqual([]);
    });
});
