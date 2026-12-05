import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';

const { planoFalso } = vi.hoisted(() => ({ planoFalso: {} as any }));

vi.mock('../hooks/usePlanData', () => ({ usePlan: () => planoFalso }));

import OkrsAndKpis from './OkrsAndKpis';

const todoMes = (v: number) => Object.fromEntries(['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'].map(m => [m, v]));

const okrComercial = {
    id: 'meta-comercial', objective: 'Bater a meta de faturamento de 2027', setor: 'comercial', origem: 'metas', responsavel: 'Ana',
    keyResults: [{ id: 'meta-comercial-receita', name: 'Faturamento de 2027', startValue: 1000, currentValue: null, targetValue: 1500, unit: 'currency', origemDaMeta: 'receita' }],
};
const okrOperacao = { id: 'meta-operacao', objective: 'Entregar o que foi vendido sem perder qualidade', setor: 'operacao', origem: 'metas', keyResults: [] };
const okrManual = {
    id: 'm1', objective: 'Abrir loja nova',
    keyResults: [{ id: 'k1', name: 'Loja aberta', startValue: 0, currentValue: 0, targetValue: 1, unit: 'number' }],
};

beforeEach(() => {
    for (const k of Object.keys(planoFalso)) delete planoFalso[k];
    Object.assign(planoFalso, {
        anoPlano: 2027,
        anoBase: 2026,
        goals2026: { financeiras: { metaReceita: todoMes(125_000) } },
        planData: {
            okrsAndKpis: { okrs: [okrManual, okrComercial, okrOperacao], kpis: { financeiro: [], comercial: [], pessoas: [], operacoes: [] } },
        },
        generateOkrKpiSuggestions: vi.fn(),
        mesclarOkrsDasMetas: vi.fn(),
        updateOkrDetalhe: vi.fn(),
        addOkr: vi.fn(), updateOkr: vi.fn(), removeOkr: vi.fn(),
        addKeyResult: vi.fn(), updateKeyResult: vi.fn(), removeKeyResult: vi.fn(),
        addKpi: vi.fn(), updateKpi: vi.fn(), removeKpi: vi.fn(),
    });
});

// Sem globals no Vitest, o Testing Library não desmonta sozinho entre os testes.
afterEach(cleanup);

describe('OkrsAndKpis — OKRs a partir das metas', () => {
    it('"Montar a partir das metas" fica ao lado do botão de IA e monta pelo hook', () => {
        render(<OkrsAndKpis />);
        expect(screen.getByRole('button', { name: 'Gerar Sugestões com IA' })).toBeTruthy();
        fireEvent.click(screen.getByRole('button', { name: 'Montar a partir das metas' }));
        expect(planoFalso.mesclarOkrsDasMetas).toHaveBeenCalledTimes(1);
    });

    it('sem meta de faturamento: botão desabilitado, o aviso e o atalho para Metas', () => {
        planoFalso.goals2026 = { financeiras: { metaReceita: {} } };
        const irPara = vi.fn();
        render(<OkrsAndKpis onIrPara={irPara} />);
        const botao = screen.getByRole('button', { name: 'Montar a partir das metas' }) as HTMLButtonElement;
        expect(botao.disabled).toBe(true);
        expect(screen.getByText(/defina a meta de faturamento primeiro/i)).toBeTruthy();
        fireEvent.click(screen.getByRole('button', { name: 'Ir para Metas' }));
        expect(irPara).toHaveBeenCalledWith('goal-setting');
    });

    it('resultado nascido da meta mostra "vem da meta"; o manual não', () => {
        const irPara = vi.fn();
        render(<OkrsAndKpis onIrPara={irPara} />);
        expect(screen.getAllByText('vem da meta')).toHaveLength(1);
        fireEvent.click(screen.getByRole('button', { name: 'ver em Metas' }));
        expect(irPara).toHaveBeenCalledWith('goal-setting');
    });

    it('"+ Ação para este resultado" cria a ação ligada e leva ao Plano de Ação', () => {
        planoFalso.adicionarAcaoDoOkr = vi.fn(() => 'nova');
        const irPara = vi.fn();
        render(<OkrsAndKpis onIrPara={irPara} />);
        const botoes = screen.getAllByRole('button', { name: '+ Ação para este resultado' });
        expect(botoes).toHaveLength(2);
        fireEvent.click(botoes[1]);
        expect(planoFalso.adicionarAcaoDoOkr).toHaveBeenCalledWith('meta-comercial', 'meta-comercial-receita');
        expect(irPara).toHaveBeenCalledWith('action-plan');
    });

    it('setor sem resultado pede um resultado', () => {
        render(<OkrsAndKpis />);
        expect(screen.getByText(/acrescente um resultado para este setor/i)).toBeTruthy();
    });

    it('filtro por setor mostra só os objetivos daquele setor', () => {
        const { container } = render(<OkrsAndKpis />);
        const objetivos = () => Array.from(container.querySelectorAll('textarea')).map(t => (t as HTMLTextAreaElement).value);
        expect(objetivos()).toHaveLength(3);
        fireEvent.change(screen.getByLabelText('Filtrar por setor'), { target: { value: 'comercial' } });
        expect(objetivos()).toEqual(['Bater a meta de faturamento de 2027']);
        fireEvent.change(screen.getByLabelText('Filtrar por setor'), { target: { value: 'sem-setor' } });
        expect(objetivos()).toEqual(['Abrir loja nova']);
    });

    it('filtro ligado: objetivo novo nasce no setor; "Montar" e trocar o setor de um cartão voltam o filtro para todos', () => {
        const { container } = render(<OkrsAndKpis />);
        const filtro = screen.getByLabelText('Filtrar por setor') as HTMLSelectElement;
        fireEvent.change(filtro, { target: { value: 'comercial' } });
        fireEvent.click(screen.getByRole('button', { name: '+ Adicionar Objetivo' }));
        expect(planoFalso.addOkr).toHaveBeenLastCalledWith('comercial');
        fireEvent.change(screen.getByLabelText('Setor do objetivo'), { target: { value: 'marketing' } });
        expect(planoFalso.updateOkrDetalhe).toHaveBeenCalledWith('meta-comercial', 'setor', 'marketing');
        expect(filtro.value).toBe('todos');
        expect(container.querySelectorAll('textarea')).toHaveLength(3);
        fireEvent.change(filtro, { target: { value: 'sem-setor' } });
        fireEvent.click(screen.getByRole('button', { name: '+ Adicionar Objetivo' }));
        expect(planoFalso.addOkr).toHaveBeenLastCalledWith(undefined);
        fireEvent.click(screen.getByRole('button', { name: 'Montar a partir das metas' }));
        expect(filtro.value).toBe('todos');
        fireEvent.click(screen.getByRole('button', { name: '+ Adicionar Objetivo' }));
        expect(planoFalso.addOkr).toHaveBeenLastCalledWith(undefined);
    });

    it('rotatividade sem início: não desenha progresso, pede o início', () => {
        planoFalso.planData.okrsAndKpis.okrs = [{
            id: 'meta-pessoas', objective: 'Time', setor: 'pessoas', origem: 'metas',
            keyResults: [
                { id: 'meta-pessoas-turnover', name: 'Rotatividade', startValue: null, currentValue: 5, targetValue: 10, unit: 'percentage', origemDaMeta: 'turnover' },
                { id: 'meta-pessoas-t2', name: 'Rotatividade com início', startValue: 20, currentValue: 15, targetValue: 10, unit: 'percentage', origemDaMeta: 'turnover' },
            ],
        }];
        render(<OkrsAndKpis />);
        expect(screen.getAllByText('informe o início para ver o progresso')).toHaveLength(1);
        expect(screen.getAllByText('50%')).toHaveLength(1);
    });

    it('"quanto menos, melhor" sem o atual preenchido: progresso 0%, não 100%', () => {
        planoFalso.planData.okrsAndKpis.okrs = [{
            id: 'meta-pessoas', objective: 'Time', setor: 'pessoas', origem: 'metas',
            keyResults: [{ id: 'meta-pessoas-turnover', name: 'Rotatividade', startValue: 18, currentValue: null, targetValue: 10, unit: 'percentage', origemDaMeta: 'turnover' }],
        }];
        render(<OkrsAndKpis />);
        expect(screen.getByText('0%')).toBeTruthy();
        expect(screen.queryByText('100%')).toBeNull();
    });

    it('ação só leva ao Plano de Ação quando foi criada', () => {
        planoFalso.adicionarAcaoDoOkr = vi.fn(() => '');
        const irPara = vi.fn();
        render(<OkrsAndKpis onIrPara={irPara} />);
        fireEvent.click(screen.getAllByRole('button', { name: '+ Ação para este resultado' })[0]);
        expect(irPara).not.toHaveBeenCalled();
    });

    it('setor e responsável editáveis em cada objetivo; responsável aparado ao sair do campo', () => {
        render(<OkrsAndKpis />);
        const setores = screen.getAllByLabelText('Setor do objetivo') as HTMLSelectElement[];
        expect(setores.map(s => s.value)).toEqual(['', 'comercial', 'operacao']);
        fireEvent.change(setores[0], { target: { value: 'marketing' } });
        expect(planoFalso.updateOkrDetalhe).toHaveBeenCalledWith('m1', 'setor', 'marketing');
        const responsaveis = screen.getAllByLabelText('Responsável') as HTMLInputElement[];
        expect(responsaveis[1].value).toBe('Ana');
        expect(responsaveis[0].maxLength).toBe(200);
        fireEvent.change(responsaveis[0], { target: { value: 'João ' } });
        expect(planoFalso.updateOkrDetalhe).toHaveBeenCalledWith('m1', 'responsavel', 'João ');
        fireEvent.blur(responsaveis[1], { target: { value: ' Bia  ' } });
        expect(planoFalso.updateOkrDetalhe).toHaveBeenCalledWith('meta-comercial', 'responsavel', 'Bia');
    });
});

describe('OkrsAndKpis — a meta mudou', () => {
    // A meta do plano falso é 125.000 × 12 = 1.500.000; o resultado foi montado quando ela era 1.200.000.
    const comOrigem = (alvo: number) => {
        planoFalso.atualizarResultadosDaMeta = vi.fn();
        planoFalso.planData.okrsAndKpis.okrs = [{
            ...okrComercial,
            keyResults: [{ ...okrComercial.keyResults[0], targetValue: alvo, valorDeOrigem: 1_200_000 }],
        }];
    };

    it('selo "A meta mudou: era X, agora Y", "Atualizar" no resultado e "Atualizar todos (N)" no topo', () => {
        comOrigem(1_200_000);
        render(<OkrsAndKpis />);
        expect(screen.getByText(/A meta mudou: era R\$\s?1\.200\.000,00, agora R\$\s?1\.500\.000,00/)).toBeTruthy();
        expect(screen.queryByText(/você digitou/)).toBeNull();
        fireEvent.click(screen.getByRole('button', { name: 'Atualizar' }));
        expect(planoFalso.atualizarResultadosDaMeta).toHaveBeenLastCalledWith(['meta-comercial-receita']);
        fireEvent.click(screen.getByRole('button', { name: 'Atualizar todos (1)' }));
        expect(planoFalso.atualizarResultadosDaMeta).toHaveBeenLastCalledWith();
    });

    it('alvo digitado à mão: o selo mostra o que foi digitado e o novo; nada muda sem o clique', () => {
        comOrigem(1_300_000);
        render(<OkrsAndKpis />);
        expect(screen.getByText(/você digitou R\$\s?1\.300\.000,00/)).toBeTruthy();
        expect(planoFalso.atualizarResultadosDaMeta).not.toHaveBeenCalled();
        expect(planoFalso.mesclarOkrsDasMetas).not.toHaveBeenCalled();
    });

    it('plano antigo (sem valor de origem): nenhum selo, nenhum "Atualizar todos"', () => {
        render(<OkrsAndKpis />);
        expect(screen.queryByText(/A meta mudou/)).toBeNull();
        expect(screen.queryByRole('button', { name: /Atualizar todos/ })).toBeNull();
    });
});

describe('OkrsAndKpis — o progresso lê o Lançar o mês', () => {
    // Alvo 1.200.000, sem início; lançados jan–mar somando 270.000 → 22,5% (a barra arredonda para 23%).
    const comReceita = (atual: number | null, tracking: any) => {
        planoFalso.tracking2026 = tracking;
        planoFalso.planData.okrsAndKpis.okrs = [{
            ...okrComercial,
            keyResults: [{ ...okrComercial.keyResults[0], startValue: null, currentValue: atual, targetValue: 1_200_000 }],
        }];
    };
    const lancados = { jan: { receitaBruta: 90_000 }, fev: { receitaBruta: 90_000 }, mar: { receitaBruta: 90_000 } };

    it('"Atual" vazio e meses lançados: usa o realizado no progresso, com o selo "até março"', () => {
        comReceita(null, lancados);
        render(<OkrsAndKpis />);
        expect(screen.getByText(/vem do Lançar o mês \(até março\)/)).toBeTruthy();
        expect(screen.getByText(/R\$\s?270\.000,00/)).toBeTruthy();
        expect(screen.getByText('23%')).toBeTruthy();
        expect(planoFalso.updateKeyResult).not.toHaveBeenCalled();
    });

    it('"Atual" digitado vence: progresso pelo digitado e a linha do que o Lançar o mês mostra, com atalho', () => {
        comReceita(300_000, lancados);
        const irPara = vi.fn();
        render(<OkrsAndKpis onIrPara={irPara} />);
        expect(screen.getByText('25%')).toBeTruthy();
        expect(screen.getByText(/o Lançar o mês mostra R\$\s?270\.000,00/)).toBeTruthy();
        fireEvent.click(screen.getByRole('button', { name: 'Abrir Lançar o mês' }));
        expect(irPara).toHaveBeenCalledWith('dre-comparison');
    });

    it('nenhum mês lançado: sem selo, progresso 0%', () => {
        comReceita(null, {});
        render(<OkrsAndKpis />);
        expect(screen.queryByText(/vem do Lançar o mês/)).toBeNull();
        expect(screen.getByText('0%')).toBeTruthy();
    });
});

describe('OkrsAndKpis — ações do resultado-chave', () => {
    it('"Ações (N)" com o nome e a situação de cada uma, e atalho para o Plano de Ação', () => {
        planoFalso.planData.actionPlan = [
            { id: 'a1', what: 'Contratar CRM', status: 'Em Andamento', okrId: 'meta-comercial', keyResultId: 'meta-comercial-receita' },
            { id: 'a2', what: '', status: 'Não Iniciado', okrId: 'meta-comercial', keyResultId: 'meta-comercial-receita' },
            { id: 'a3', what: 'Outra', status: 'Concluído', okrId: 'm1', keyResultId: 'k1' },
            null,
        ];
        const irPara = vi.fn();
        render(<OkrsAndKpis onIrPara={irPara} />);
        expect(screen.getByText('Ações (2)')).toBeTruthy();
        expect(screen.getByText('Contratar CRM')).toBeTruthy();
        expect(screen.getByText('Em Andamento')).toBeTruthy();
        expect(screen.getByText('(ação sem nome)')).toBeTruthy();
        expect(screen.getByText('Ações (1)')).toBeTruthy();
        fireEvent.click(screen.getAllByRole('button', { name: 'Ver no Plano de Ação' })[0]);
        expect(irPara).toHaveBeenCalledWith('action-plan');
    });

    it('sem ação ligada: não mostra a lista', () => {
        render(<OkrsAndKpis />);
        expect(screen.queryByText(/^Ações \(/)).toBeNull();
    });
});

describe('OkrsAndKpis — o que falta para montar', () => {
    it('lista o que não deu para montar, com atalho para a tela e a aba certas', () => {
        const irPara = vi.fn();
        render(<OkrsAndKpis onIrPara={irPara} />);
        expect(screen.getByText(/Não deu para montar: vendas, leads, verba, vendedores \(falta preencher a receita esperada/)).toBeTruthy();
        expect(screen.getByText(/Não deu para montar: contratações \(falta preencher as contratações do ano/)).toBeTruthy();
        expect(screen.getByText(/Não deu para montar: margem bruta, custo variável sobre a receita \(falta preencher o orçamento do cenário base/)).toBeTruthy();
        const atalhos = screen.getAllByRole('button', { name: 'Preencher' });
        fireEvent.click(atalhos[0]);
        expect(irPara).toHaveBeenLastCalledWith('commercial-planning', 'demand');
        fireEvent.click(atalhos[1]);
        expect(irPara).toHaveBeenLastCalledWith('commercial-planning', 'hiring');
        fireEvent.click(atalhos[2]);
        expect(irPara).toHaveBeenLastCalledWith('scenario-planning', undefined);
    });

    it('sem meta de faturamento, não lista nada', () => {
        planoFalso.goals2026 = { financeiras: { metaReceita: {} } };
        render(<OkrsAndKpis />);
        expect(screen.queryByText(/Não deu para montar/)).toBeNull();
    });

    it('vendas e clientes novos divergem no mesmo objetivo: a linha avisa e aponta para o quadro das metas × funil', () => {
        const irPara = vi.fn();
        planoFalso.planData.okrsAndKpis.okrs = [{ ...okrComercial, keyResults: [
            { id: 'v', name: 'Vendas no ano', startValue: null, currentValue: null, targetValue: 84, unit: 'number', origemDaMeta: 'vendas' },
            { id: 'c', name: 'Clientes novos no ano', startValue: null, currentValue: null, targetValue: 120, unit: 'number', origemDaMeta: 'clientes' },
        ] }];
        render(<OkrsAndKpis onIrPara={irPara} />);
        expect(screen.getByText(/Vendas no ano \(84\) e clientes novos \(120\) não batem/)).toBeTruthy();
        fireEvent.click(screen.getByRole('button', { name: 'Ver metas × funil' }));
        expect(irPara).toHaveBeenCalledWith('goal-setting');
    });
});

describe('OkrsAndKpis — de onde vem e para onde vai', () => {
    it('diz que é o que cada setor entrega para a meta, de onde vêm os números e para onde vão, com atalhos', () => {
        const irPara = vi.fn();
        render(<OkrsAndKpis onIrPara={irPara} />);
        expect(screen.getByText('O que cada setor precisa entregar para a meta acontecer.')).toBeTruthy();
        fireEvent.click(screen.getByRole('button', { name: 'Ver Metas' }));
        expect(irPara).toHaveBeenLastCalledWith('goal-setting');
        fireEvent.click(screen.getByRole('button', { name: 'Ver Plano de Ação' }));
        expect(irPara).toHaveBeenLastCalledWith('action-plan');
    });
});
