import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';

const { planoFalso } = vi.hoisted(() => ({ planoFalso: {} as any }));

vi.mock('../hooks/usePlanData', () => ({ usePlan: () => planoFalso }));

import OkrsAndKpis from './OkrsAndKpis';
import { mesclarOkrs, okrsDasMetasDoPlano } from '../utils/calculos/okrsDasMetas';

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
        expect(screen.getByRole('button', { name: 'Gerar sugestões com IA' })).toBeTruthy();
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

    it('plano antigo (sem valor de origem) com alvo diferente: "A meta hoje dá Y; este resultado está com Z", e só o clique atualiza', () => {
        planoFalso.atualizarResultadosDaMeta = vi.fn();
        render(<OkrsAndKpis />);
        expect(screen.queryByText(/A meta mudou/)).toBeNull();
        expect(screen.getByText(/A meta hoje dá R\$\s?1\.500\.000,00; este resultado está com R\$\s?1\.500,00/)).toBeTruthy();
        expect(planoFalso.atualizarResultadosDaMeta).not.toHaveBeenCalled();
        fireEvent.click(screen.getByRole('button', { name: 'Atualizar' }));
        expect(planoFalso.atualizarResultadosDaMeta).toHaveBeenLastCalledWith(['meta-comercial-receita']);
    });

    it('plano antigo com o alvo igual ao da meta de hoje: nenhum selo, nenhum "Atualizar todos"', () => {
        planoFalso.planData.okrsAndKpis.okrs = [{ ...okrComercial, keyResults: [{ ...okrComercial.keyResults[0], targetValue: 1_500_000 }] }];
        render(<OkrsAndKpis />);
        expect(screen.queryByText(/A meta hoje dá/)).toBeNull();
        expect(screen.queryByRole('button', { name: /Atualizar todos/ })).toBeNull();
    });

    it('a meta de onde o número veio não existe mais: selo, sem "vem da meta", sem "Atualizar", alvo intacto', () => {
        planoFalso.atualizarResultadosDaMeta = vi.fn();
        planoFalso.planData.okrsAndKpis.okrs = [{ ...okrComercial, keyResults: [
            { id: 'meta-comercial-ticket', name: 'Ticket', startValue: null, currentValue: null, targetValue: 900, unit: 'currency', origemDaMeta: 'ticket', valorDeOrigem: 900 },
        ] }];
        render(<OkrsAndKpis />);
        expect(screen.getByText('A meta de onde este número veio não existe mais')).toBeTruthy();
        expect(screen.queryByText('vem da meta')).toBeNull();
        expect(screen.queryByRole('button', { name: 'Atualizar' })).toBeNull();
        expect(screen.queryByRole('button', { name: /Atualizar todos/ })).toBeNull();
        expect(screen.getByDisplayValue('900')).toBeTruthy();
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

    it('o OKR de faturamento gerado de verdade (início = ano base 1.000.000, alvo 1.200.000): 270.000 lançados dão 23%, e o início aparece como "Ano passado"', () => {
        planoFalso.tracking2026 = lancados;
        planoFalso.goals2026 = { financeiras: { metaReceita: todoMes(100_000) } };
        planoFalso.planData = {
            ...planoFalso.planData,
            financialSheet: { receitaBruta: { values2025: todoMes(1_000_000 / 12) } },
        };
        const okrs = mesclarOkrs([], okrsDasMetasDoPlano({ planData: planoFalso.planData, goals2026: planoFalso.goals2026 }, 2027));
        const receita = okrs.flatMap(o => o.keyResults).find(k => k.id === 'meta-comercial-receita')!;
        expect(receita.startValue).toBeCloseTo(1_000_000, 2);
        planoFalso.planData.okrsAndKpis = { ...planoFalso.planData.okrsAndKpis, okrs: okrs.filter(o => o.id === 'meta-comercial') };
        render(<OkrsAndKpis />);
        expect(screen.getByText('23%')).toBeTruthy();
        expect(screen.getByText('Ano passado')).toBeTruthy();
    });

    it('apagar o "Atual" e sair do campo envia vazio; com o valor gravado como NaN, o automático assume e não aparece "NaN%"', () => {
        comReceita(300_000, lancados);
        const { rerender } = render(<OkrsAndKpis />);
        const atual = screen.getByDisplayValue('300.000');
        fireEvent.focus(atual);
        fireEvent.change(atual, { target: { value: '' } });
        fireEvent.blur(atual);
        expect(planoFalso.updateKeyResult).toHaveBeenLastCalledWith('meta-comercial', 'meta-comercial-receita', 'currentValue', '');
        planoFalso.planData.okrsAndKpis.okrs[0].keyResults[0].currentValue = NaN;
        rerender(<OkrsAndKpis />);
        expect(screen.queryByText(/NaN/)).toBeNull();
        expect(screen.getByText(/vem do Lançar o mês \(até março\)/)).toBeTruthy();
        expect(screen.getByText('23%')).toBeTruthy();
    });

    it('dado estragado no banco (objeto sem toString usável) nas metas e no resultado: a tela abre', () => {
        const estranho = { toString: null };
        planoFalso.goals2026 = { financeiras: { metaReceita: todoMes(125_000), metaLucroLiquido: estranho }, comerciais: { metaTicketMedio: estranho, metaNumClientes: { jan: estranho } }, pessoas: { metaHeadcount: estranho } };
        planoFalso.planData.hiringProjection = [{ newHires: estranho }];
        planoFalso.planData.okrsAndKpis.okrs = [{ ...okrComercial, keyResults: [{ ...okrComercial.keyResults[0], startValue: estranho, currentValue: estranho, targetValue: estranho }] }];
        render(<OkrsAndKpis />);
        expect(screen.getByText(/OKRs Estratégicos 2027/)).toBeTruthy();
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

describe('OkrsAndKpis — KPIs com valor real', () => {
    const kpiManual = { id: 'kp1', name: 'NPS', value2025: 40, target2026: 70, unit: 'number' };
    const kpiLigado = { id: 'kp2', name: 'Faturamento', value2025: 5, target2026: 2_000_000, unit: 'currency', indicador: 'receita' };
    const kpiMargem = { id: 'kp3', name: 'Margem', value2025: null, target2026: 20, unit: 'percentage', indicador: 'margemEbitda' };
    const kpiTicket = { id: 'kp4', name: 'Ticket', value2025: null, target2026: 3000, unit: 'currency', indicador: 'ticketMedio' };
    const comKpis = (financeiro: unknown[], extra: Record<string, unknown> = {}) => {
        planoFalso.planData = { ...planoFalso.planData, okrsAndKpis: { okrs: [], kpis: { financeiro, comercial: [], pessoas: [], operacoes: [] } } };
        Object.assign(planoFalso, { summary2025: { receitaBrutaTotal: 1_000_000, ebitda: 150_000, ticketMedio: 0 }, ...extra });
    };
    afterEach(cleanup);

    it('KPI sem ligação (plano antigo): o real do ano base é digitável e grava; passar sem digitar não grava', () => {
        comKpis([kpiManual]);
        render(<OkrsAndKpis />);
        const campo = screen.getByLabelText('Real 2026 de NPS') as HTMLInputElement;
        expect(campo.value).toBe('40');
        fireEvent.focus(campo); fireEvent.blur(campo);
        expect(planoFalso.updateKpi).not.toHaveBeenCalled();
        fireEvent.focus(campo);
        fireEvent.change(campo, { target: { value: '45' } });
        fireEvent.blur(campo);
        expect(planoFalso.updateKpi).toHaveBeenCalledWith('financeiro', 'kp1', 'value2025', '45');
        expect((screen.getByLabelText('Ligar NPS a um número do sistema') as HTMLSelectElement).value).toBe('');
    });

    it('KPI percentual sem ligação: 12.5 e 12,5 gravam 12.5, nunca 125 (real e meta)', () => {
        for (const digitado of ['12.5', '12,5']) {
            planoFalso.updateKpi.mockClear();
            comKpis([{ id: 'kp9', name: 'Churn', value2025: null, target2026: null, unit: 'percentage' }]);
            render(<OkrsAndKpis />);
            for (const rotulo of ['Real 2026 de Churn', 'Meta 2027 de Churn']) {
                const campo = screen.getByLabelText(rotulo) as HTMLInputElement;
                fireEvent.focus(campo);
                fireEvent.change(campo, { target: { value: digitado } });
                fireEvent.blur(campo);
            }
            expect(planoFalso.updateKpi.mock.calls.map((c: unknown[]) => Number(c[3]))).toEqual([12.5, 12.5]);
            cleanup();
        }
    });

    it('ligado a faturamento: real lido do resumo (não o gravado) e realizado do Lançar o mês até o último mês', () => {
        comKpis([kpiLigado, kpiMargem], { tracking2026: { jan: { receitaRealizada: 100_000 }, fev: { receitaRealizada: 100_000 } } });
        const { container } = render(<OkrsAndKpis />);
        const linha = (nome: string) => Array.from(container.querySelectorAll('tr')).find(tr => (tr.querySelector('input') as HTMLInputElement | null)?.value === nome)!;
        expect(linha('Faturamento').textContent).toMatch(/R\$\s1,0M/);
        expect(linha('Faturamento').textContent).toMatch(/R\$\s200k \(até fevereiro\)/);
        expect(screen.queryByLabelText('Real 2026 de Faturamento')).toBeNull();
        // Margem sobre o faturamento bruto: 150.000 ÷ 1.000.000 = 15%; no ano do plano, sem custos lançados, 100%.
        expect(linha('Margem').textContent).toMatch(/15,0%/);
    });

    it('ligado a ticket: real sem base diz "não medido"; ano do plano diz "ainda não medido"', () => {
        comKpis([kpiTicket]);
        const { container } = render(<OkrsAndKpis />);
        expect(container.textContent).toMatch(/não medido em 2026/);
        expect(container.textContent).toMatch(/ainda não medido em 2027/);
        expect(container.textContent).not.toMatch(/NaN/);
    });

    it('escolher a ligação chama o hook com o indicador; indicador gravado estranho abre como não ligado', () => {
        comKpis([{ ...kpiManual, indicador: 'qualquer' }]);
        render(<OkrsAndKpis />);
        const sel = screen.getByLabelText('Ligar NPS a um número do sistema') as HTMLSelectElement;
        expect(sel.value).toBe('');
        expect(screen.getByLabelText('Real 2026 de NPS')).toBeTruthy();
        fireEvent.change(sel, { target: { value: 'turnover' } });
        expect(planoFalso.updateKpi).toHaveBeenCalledWith('financeiro', 'kp1', 'indicador', 'turnover');
    });

    it('resultado-chave de ticket e clientes novos: "ainda não medido" no ano do plano', () => {
        planoFalso.planData = { ...planoFalso.planData, okrsAndKpis: { okrs: [{ id: 'o', objective: 'X', keyResults: [
            { id: 'k', name: 'Ticket', startValue: null, currentValue: null, targetValue: 3000, unit: 'currency', origemDaMeta: 'ticket' },
        ] }], kpis: { financeiro: [], comercial: [], pessoas: [], operacoes: [] } } };
        const { container } = render(<OkrsAndKpis />);
        expect(container.textContent).toMatch(/Realizado: ainda não medido em 2027/);
    });
});

describe('OkrsAndKpis — guia de preenchimento', () => {
    it('todo ponto do roteiro existe na tela', async () => {
        const { roteiroDosOkrs } = await import('../guia/roteiros/okrs-kpis');
        const { alvosQueFaltam } = await import('../guia/alvos');
        // O plano falso tem um resultado com o alvo diferente da meta de hoje: é o que faz "Atualizar todos" aparecer.
        const { container } = render(<OkrsAndKpis />);
        expect(alvosQueFaltam(roteiroDosOkrs, container)).toEqual([]);
    });
});
