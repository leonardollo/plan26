import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';

const { planoFalso } = vi.hoisted(() => ({ planoFalso: {} as any }));

vi.mock('../hooks/usePlanData', () => ({ usePlan: () => planoFalso }));
const { iaFalsa } = vi.hoisted(() => ({ iaFalsa: { configurada: true, sugerir: null as any } }));
vi.mock('../services/geminiService', () => ({
    iaConfigurada: () => iaFalsa.configurada,
    sugerirResultadosChave: (...a: unknown[]) => iaFalsa.sugerir(...a),
}));

import GoalSetting from './GoalSetting';

Object.assign(planoFalso, {
    anoPlano: 2027,
    anoBase: 2026,
    goals2026: {
        financeiras: { metaReceita: {} },
        comerciais: { metaNumClientes: {} },
        pessoas: {},
        objetivosEstrategicos: {},
    },
    summary2025: { receitaTotal: 0, margemEbitda: 0, novosClientesTotal: 0, ticketMedio: 0, turnoverPercent: 0, headcountFinal: 0 },
    generateGoalSuggestions: vi.fn(),
    updateGoal: vi.fn(),
    updateObjective: vi.fn(),
    updateInflation: vi.fn(),
});

// Sem globals no Vitest, o Testing Library não desmonta sozinho entre os testes.
afterEach(cleanup);

const metasVazias = planoFalso.goals2026;
const todoMes = (v: number) => Object.fromEntries(['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'].map(m => [m, v]));
const texto = (el: HTMLElement) => (el.textContent ?? '').replace(/\s/g, ' ');

describe('GoalSetting — margem mostrada e conferência das metas comerciais', () => {
    const comAtivos = (n: number | null) => {
        planoFalso.planData = { commercial: { clientes: { totalClientesAtivos: n === null ? {} : { jan: n - 50, dez: n } } } };
    };
    afterEach(() => { planoFalso.goals2026 = metasVazias; delete planoFalso.planData; });

    it('lucro 150.000 sobre meta 1.500.000 mostra margem de 10,0%; 1.000 ativos + 12 novos por mês × 1.100 contra 14.000.000: sobram', () => {
        comAtivos(1000);
        planoFalso.goals2026 = {
            financeiras: { metaReceita: todoMes(125_000), metaLucroLiquido: 150_000, metaMargemEbitda: 0 },
            comerciais: { metaNumClientes: {}, metaTicketMedio: null },
            pessoas: {}, objetivosEstrategicos: {},
        };
        const { container } = render(<GoalSetting />);
        expect(texto(container)).toMatch(/Margem que essa meta dá: 10,0%/);
        cleanup();
        planoFalso.goals2026 = {
            financeiras: { metaReceita: todoMes(14_000_000 / 12) },
            comerciais: { metaNumClientes: todoMes(12), metaTicketMedio: 1100 },
            pessoas: {}, objetivosEstrategicos: {},
        };
        const r = render(<GoalSetting />);
        expect(texto(r.container)).toMatch(/Com os 1\.000 clientes de hoje, mais os novos de cada mês, pagando R\$ 1\.100,00 por mês cada \(sem contar clientes perdidos\): R\$ 14\.229\.600,00\. A meta de faturamento é R\$ 14\.000\.000,00; sobram R\$ 229\.600,00\./);
        expect(texto(r.container)).toMatch(/Clientes novos por mês/);
    });

    it('meta de faturamento zero: pede a meta antes de conferir', () => {
        comAtivos(1000);
        planoFalso.goals2026 = {
            financeiras: { metaReceita: {} },
            comerciais: { metaNumClientes: todoMes(12), metaTicketMedio: 1100 },
            pessoas: {}, objetivosEstrategicos: {},
        };
        const { container } = render(<GoalSetting />);
        expect(texto(container)).toMatch(/Defina a meta de faturamento para conferir\./);
        expect(texto(container)).not.toMatch(/sobram/);
    });

    it('sem clientes ativos do ano base: não afirma faltam nem sobram, pede o dado da Coleta', () => {
        comAtivos(null);
        planoFalso.goals2026 = {
            financeiras: { metaReceita: todoMes(100_000) },
            comerciais: { metaNumClientes: todoMes(12), metaTicketMedio: 1100 },
            pessoas: {}, objetivosEstrategicos: {},
        };
        const { container } = render(<GoalSetting />);
        expect(texto(container)).toMatch(/Informe os clientes ativos de 2026 na Coleta de Dados para conferir\./);
        expect(texto(container)).not.toMatch(/faltam|sobram/);
    });

    it('faltam: meta acima do que os clientes dão', () => {
        comAtivos(1000);
        planoFalso.goals2026 = {
            financeiras: { metaReceita: todoMes(15_000_000 / 12) },
            comerciais: { metaNumClientes: todoMes(12), metaTicketMedio: 1100 },
            pessoas: {}, objetivosEstrategicos: {},
        };
        const { container } = render(<GoalSetting />);
        expect(texto(container)).toMatch(/faltam R\$ 770\.400,00\./);
    });

    it('sem valor salvo, a margem EBITDA fica recolhida em "Detalhes"', () => {
        planoFalso.goals2026 = {
            financeiras: { metaReceita: todoMes(125_000), metaLucroLiquido: 150_000, metaMargemEbitda: 0 },
            comerciais: { metaNumClientes: {} }, pessoas: {}, objetivosEstrategicos: {},
        };
        const { container } = render(<GoalSetting />);
        // Sem valor salvo, a margem EBITDA fica recolhida em "Detalhes".
        const detalhes = container.querySelector('details');
        expect(detalhes).not.toBeNull();
        expect(detalhes!.open).toBe(false);
        expect(detalhes!.textContent).toMatch(/Meta de Margem EBITDA/);
    });

    it('plano antigo com margem EBITDA digitada: "Detalhes" abre sozinho e o valor continua lá', () => {
        planoFalso.goals2026 = {
            financeiras: { metaReceita: {}, metaMargemEbitda: 25 },
            comerciais: { metaNumClientes: {} }, pessoas: {}, objetivosEstrategicos: {},
        };
        const { container } = render(<GoalSetting />);
        const detalhes = container.querySelector('details')!;
        expect(detalhes.open).toBe(true);
        expect((detalhes.querySelector('input') as HTMLInputElement).value).toMatch(/25/);
    });

    it('sem ticket, pede para preencher', () => {
        comAtivos(1000);
        planoFalso.goals2026 = {
            financeiras: { metaReceita: todoMes(100_000) },
            comerciais: { metaNumClientes: todoMes(12) }, pessoas: {}, objetivosEstrategicos: {},
        };
        const { container } = render(<GoalSetting />);
        expect(texto(container)).toMatch(/Preencha clientes e ticket para conferir com a meta\./);
    });

    it('diferença abaixo de 1% da meta: as metas batem', () => {
        comAtivos(1000);
        planoFalso.goals2026 = {
            financeiras: { metaReceita: todoMes(14_200_000 / 12) },
            comerciais: { metaNumClientes: todoMes(12), metaTicketMedio: 1100 },
            pessoas: {}, objetivosEstrategicos: {},
        };
        const { container } = render(<GoalSetting />);
        expect(texto(container)).toMatch(/A meta de faturamento é R\$ 14\.200\.000,00; as metas batem\./);
    });
});

describe('GoalSetting — conta por extenso e "Virar OKR"', () => {
    afterEach(() => { planoFalso.goals2026 = metasVazias; delete planoFalso.planData; delete planoFalso.criarOkrDoObjetivo; });

    it('mostra a conta: 1.000 clientes de hoje + 12 novos por mês × ticket R$ 1.100,00 = R$ 14.229.600,00 no ano', () => {
        planoFalso.planData = { commercial: { clientes: { totalClientesAtivos: { dez: 1000 } } } };
        planoFalso.goals2026 = {
            financeiras: { metaReceita: todoMes(14_000_000 / 12) },
            comerciais: { metaNumClientes: todoMes(12), metaTicketMedio: 1100 },
            pessoas: {}, objetivosEstrategicos: {},
        };
        const { container } = render(<GoalSetting />);
        expect(texto(container)).toMatch(/Conta: 1\.000 clientes de hoje \+ 12 novos por mês × ticket R\$ 1\.100,00 = R\$ 14\.229\.600,00 no ano\./);
    });

    it('novos diferentes a cada mês: a conta diz que é a média', () => {
        planoFalso.planData = { commercial: { clientes: { totalClientesAtivos: { dez: 100 } } } };
        planoFalso.goals2026 = {
            financeiras: { metaReceita: todoMes(10_000) },
            comerciais: { metaNumClientes: { ...todoMes(0), jan: 10, dez: 20 }, metaTicketMedio: 500 },
            pessoas: {}, objetivosEstrategicos: {},
        };
        const { container } = render(<GoalSetting />);
        expect(texto(container)).toMatch(/100 clientes de hoje \+ 2,5 novos por mês \(em média\) × ticket/);
    });

    it('"Virar OKR" abre o quadro; sem IA, cria pelo hook com o setor e um resultado em branco; já virou: "Já é OKR"', () => {
        const criar = vi.fn(() => true);
        planoFalso.criarOkrDoObjetivo = criar;
        planoFalso.planData = {
            okrsAndKpis: { okrs: [{ id: 'o', objective: 'Atingir NPS 80', keyResults: [{ id: 'k1' }, { id: 'k2' }] }] },
            actionPlan: [{ id: 'a', okrId: 'o', keyResultId: 'k1' }],
        };
        planoFalso.goals2026 = { ...metasVazias, objetivosEstrategicos: { objective1: 'Expandir para o Sudeste', objective2: '', objective3: ' atingir nps 80' } };
        const irPara = vi.fn();
        const { container } = render(<GoalSetting onIrPara={irPara} />);
        expect(texto(container)).toMatch(/Já é OKR: 2 resultados, 1 ação\./);
        fireEvent.click(screen.getByRole('button', { name: 'Abrir em OKRs' }));
        expect(irPara).toHaveBeenLastCalledWith('okrs-kpis');
        const botoes = screen.getAllByRole('button', { name: 'Virar OKR' });
        expect(botoes).toHaveLength(1);
        fireEvent.click(botoes[0]);
        expect(criar).not.toHaveBeenCalled();
        fireEvent.change(screen.getByLabelText('Setor do OKR'), { target: { value: 'comercial' } });
        fireEvent.click(screen.getByRole('button', { name: 'Criar OKR com um resultado-chave em branco' }));
        expect(criar).toHaveBeenCalledWith('Expandir para o Sudeste', 'comercial', []);
        expect(screen.getAllByText(/Já é OKR/)).toHaveLength(2);
        expect(screen.queryByRole('button', { name: 'Virar OKR' })).toBeNull();
    });
});

describe('GoalSetting — retorno esperado do treinamento', () => {
    afterEach(() => { planoFalso.goals2026 = metasVazias; planoFalso.updateGoal.mockClear(); });

    it('tem o campo, em vezes o investido, ao lado de T&D, e diz o que faz no bônus da equipe', () => {
        render(<GoalSetting />);
        const campo = screen.getByLabelText('Retorno esperado do treinamento (vezes o investido)');
        expect(screen.getByText(/2 quer dizer que cada R\$ 1 investido em treinamento volta R\$ 2/)).toBeTruthy();
        expect(screen.getByText(/bônus de produtividade da equipe/)).toBeTruthy();
        fireEvent.focus(campo);
        fireEvent.change(campo, { target: { value: '2,5' } });
        fireEvent.blur(campo);
        expect(planoFalso.updateGoal).toHaveBeenCalledWith('pessoas', 'metaRoiTreinamento', '2.5');
    });

    it('"2.5" é 2,5 (ponto com 1 ou 2 casas é decimal), não 25', () => {
        render(<GoalSetting />);
        const campo = screen.getByLabelText('Retorno esperado do treinamento (vezes o investido)');
        fireEvent.focus(campo);
        fireEvent.change(campo, { target: { value: '2.5' } });
        fireEvent.blur(campo);
        expect(planoFalso.updateGoal).toHaveBeenLastCalledWith('pessoas', 'metaRoiTreinamento', '2.5');
    });

    it('negativo grava 0', () => {
        render(<GoalSetting />);
        const campo = screen.getByLabelText('Retorno esperado do treinamento (vezes o investido)');
        fireEvent.focus(campo);
        fireEvent.change(campo, { target: { value: '-3' } });
        fireEvent.blur(campo);
        expect(planoFalso.updateGoal).toHaveBeenLastCalledWith('pessoas', 'metaRoiTreinamento', '0');
    });

    it('a frase diz o que acontece vazio e preenchido, sem prometer mais bônus', () => {
        const { container } = render(<GoalSetting />);
        const t = texto(container);
        expect(t).toMatch(/Vazio, o bônus vem do retorno de hoje: metade dele, até 2 pontos/);
        expect(t).toMatch(/Preencher a meta nunca diminui o bônus/);
        expect(t).toMatch(/1,5 ponto para cada 1x de diferença entre a meta e o retorno de hoje, até 3 pontos/);
        expect(t).not.toMatch(/rende menos bônus do que deixar vazio/);
    });

    it('mostra o valor salvo', () => {
        planoFalso.goals2026 = { ...metasVazias, pessoas: { metaRoiTreinamento: 3 } };
        render(<GoalSetting />);
        expect((screen.getByLabelText('Retorno esperado do treinamento (vezes o investido)') as HTMLInputElement).value).toBe('3');
    });
});

describe('GoalSetting — anos do plano aberto', () => {
    it('no plano 2027, as metas são de 2027, o diagnóstico de 2026, e nada cita 2025', () => {
        const { container } = render(<GoalSetting />);
        expect(container.textContent).toMatch(/Metas & Objetivos para 2027/);
        expect(container.textContent).toMatch(/Diagnóstico Rápido 2026/);
        expect(container.textContent).not.toMatch(/2025/);
    });
});

describe('GoalSetting — de onde vem e para onde vai', () => {
    it('diz o que as metas alimentam e de onde vem a inflação, com atalhos', () => {
        const irPara = vi.fn();
        const { container } = render(<GoalSetting onIrPara={irPara} />);
        expect(container.textContent).toMatch(/Aqui você diz o que quer do ano\. O orçamento e os OKRs partem daqui\./);
        expect(container.textContent).toMatch(/inflação que o Calendário e economia sugere, se você aceitar/);
        expect(container.textContent).toMatch(/a inflação entra nos cenários que não estão em modo manual/);
        expect(container.textContent).toMatch(/soma ao crescimento dos cenários em modo % de crescimento/);
        expect(container.textContent).not.toMatch(/todos os cenários/);
        for (const [nome, view] of [['Abrir Calendário e economia', 'calendario-economia'], ['Ver Cenários', 'scenario-planning'], ['Ver OKRs', 'okrs-kpis'], ['Ver Ritmo por dia', 'ritmo-diario']]) {
            fireEvent.click(screen.getByRole('button', { name: nome }));
            expect(irPara).toHaveBeenLastCalledWith(view);
        }
    });
});

describe('GoalSetting — sugestão calculada ao lado de cada campo', () => {
    afterEach(() => {
        planoFalso.goals2026 = metasVazias; delete planoFalso.planData;
        planoFalso.summary2025 = { receitaTotal: 0, margemEbitda: 0, novosClientesTotal: 0, ticketMedio: 0, turnoverPercent: 0, headcountFinal: 0 };
        planoFalso.updateGoal.mockClear();
    });

    it('receita 20.000.000 e 200 clientes: sugere ticket de R$ 8.333,33 e só grava no clique em "Usar"', () => {
        planoFalso.summary2025 = { ...planoFalso.summary2025, ticketMedio: 20_000_000 / 12 / 200 };
        const { container } = render(<GoalSetting />);
        expect(texto(container)).toMatch(/Sugestão: R\$ 8\.333,33 \(receita de 2026 ÷ 12 meses ÷ clientes ativos/);
        expect(planoFalso.updateGoal).not.toHaveBeenCalled();
        fireEvent.click(screen.getByRole('button', { name: 'Usar a sugestão em ticket médio' }));
        expect(planoFalso.updateGoal).toHaveBeenCalledTimes(1);
        expect(planoFalso.updateGoal).toHaveBeenCalledWith('comerciais', 'metaTicketMedio', '8333.33');
    });

    it('sem leads no ano base: conversão diz o que falta e leva à Coleta › Comercial', () => {
        const irPara = vi.fn();
        const { container } = render(<GoalSetting onIrPara={irPara} />);
        expect(texto(container)).toMatch(/Sem sugestão: falta informar leads e vendas em Coleta › Comercial\./);
        expect(texto(container)).not.toMatch(/NaN/);
    });

    it('"Usar" em clientes novos grava o mesmo número nos 12 meses', () => {
        planoFalso.planData = {
            financialSheet: { receitaBruta: { values2025: todoMes(20_000_000 / 12) } },
            commercial: { clientes: { totalClientesAtivos: todoMes(200) } },
        };
        planoFalso.goals2026 = {
            financeiras: { metaReceita: todoMes(27_800_000 / 12) },
            comerciais: { metaNumClientes: {}, metaTicketMedio: 10_000 },
            pessoas: {}, objetivosEstrategicos: {},
        };
        render(<GoalSetting />);
        fireEvent.click(screen.getByRole('button', { name: 'Usar a sugestão em clientes novos por mês' }));
        expect(planoFalso.updateGoal).toHaveBeenCalledTimes(12);
        expect(planoFalso.updateGoal).toHaveBeenCalledWith('comerciais', 'metaNumClientes', '10', 'dez');
    });

    it('campo de absenteísmo: grava o que foi digitado; passar pelo campo sem digitar não grava', () => {
        render(<GoalSetting />);
        const campo = screen.getByLabelText('Meta de absenteísmo (%)');
        fireEvent.focus(campo);
        fireEvent.blur(campo);
        expect(planoFalso.updateGoal).not.toHaveBeenCalled();
        fireEvent.focus(campo);
        fireEvent.change(campo, { target: { value: '3,5' } });
        fireEvent.blur(campo);
        expect(planoFalso.updateGoal).toHaveBeenCalledWith('pessoas', 'metaAbsenteismo', '3.5');
    });

    it('mostra "Como preencher" com o que vai para onde', () => {
        const { container } = render(<GoalSetting />);
        expect(texto(container)).toMatch(/Como preencher/);
        expect(texto(container)).toMatch(/1\. Receita e lucro\..*2\. Comercial\..*3\. Pessoas\..*4\. Objetivos\./);
        expect(texto(container)).not.toMatch(/Sugestoes|estrategicos|Inflacao|Liquido/);
    });
});

describe('GoalSetting — sugestões da IA campo a campo', () => {
    afterEach(() => { planoFalso.goals2026 = metasVazias; planoFalso.updateGoal.mockClear(); planoFalso.generateGoalSuggestions = vi.fn(); });

    const comMetas = () => {
        planoFalso.goals2026 = {
            financeiras: { metaReceita: todoMes(100_000), metaLucroLiquido: 150_000 },
            comerciais: { metaNumClientes: {}, metaTicketMedio: 3000 },
            pessoas: { metaHeadcount: 20, metaRoiTreinamento: 2.5, metaAbsenteismo: 3 },
            objetivosEstrategicos: {},
        };
    };
    const resposta = {
        financeiras: { metaReceita: { jan: 120_000 } },
        pessoas: { metaHeadcount: 25, metaTurnover: 8 },
        motivos: { metaHeadcount: '<b>acompanhar</b> as vendas' },
    };

    it('mostra hoje, sugestão e motivo; nada grava antes do clique', async () => {
        comMetas();
        planoFalso.generateGoalSuggestions = vi.fn().mockResolvedValue(resposta);
        const { container } = render(<GoalSetting />);
        fireEvent.click(screen.getByRole('button', { name: 'Gerar sugestões com IA' }));
        await screen.findByRole('region', { name: 'Sugestões da IA' });
        expect(texto(container)).toMatch(/Pessoas na equipe\s*Hoje: 20 → sugestão: 25/);
        expect(texto(container)).toMatch(/Motivo: <b>acompanhar<\/b> as vendas/);
        expect(container.querySelector('section[aria-label="Sugestões da IA"] b')).toBeNull();
        expect(planoFalso.updateGoal).not.toHaveBeenCalled();
    });

    it('"Usar todas" troca só o que a IA devolveu: ROI do treinamento e absenteísmo digitados sobrevivem', async () => {
        comMetas();
        planoFalso.generateGoalSuggestions = vi.fn().mockResolvedValue(resposta);
        render(<GoalSetting />);
        fireEvent.click(screen.getByRole('button', { name: 'Gerar sugestões com IA' }));
        fireEvent.click(await screen.findByRole('button', { name: 'Usar todas' }));
        const chamadas = planoFalso.updateGoal.mock.calls;
        expect(chamadas).toEqual(expect.arrayContaining([
            ['financeiras', 'metaReceita', '120000', 'jan'],
            ['pessoas', 'metaHeadcount', '25'],
            ['pessoas', 'metaTurnover', '8'],
        ]));
        expect(chamadas).toHaveLength(3);
        expect(chamadas.some((c: unknown[]) => c[1] === 'metaRoiTreinamento' || c[1] === 'metaAbsenteismo')).toBe(false);
        expect(screen.queryByRole('region', { name: 'Sugestões da IA' })).toBeNull();
    });

    it('usado ou ignorado sai da lista; mudar o campo à mão depois não traz a resposta antiga de volta', async () => {
        comMetas();
        planoFalso.generateGoalSuggestions = vi.fn().mockResolvedValue(resposta);
        const r = render(<GoalSetting />);
        fireEvent.click(screen.getByRole('button', { name: 'Gerar sugestões com IA' }));
        fireEvent.click(await screen.findByRole('button', { name: 'Usar: Pessoas na equipe' }));
        fireEvent.click(screen.getByRole('button', { name: 'Ignorar: Rotatividade (turnover)' }));
        expect(planoFalso.updateGoal).toHaveBeenCalledTimes(1);
        // O aluno muda o headcount à mão para 22: a proposta de 25 não reaparece.
        planoFalso.goals2026 = { ...planoFalso.goals2026, pessoas: { ...planoFalso.goals2026.pessoas, metaHeadcount: 22 } };
        r.rerender(<GoalSetting />);
        expect(screen.queryByRole('button', { name: 'Usar: Pessoas na equipe' })).toBeNull();
        expect(screen.queryByRole('button', { name: 'Usar: Rotatividade (turnover)' })).toBeNull();
        fireEvent.click(screen.getByRole('button', { name: 'Usar todas' }));
        expect(planoFalso.updateGoal).toHaveBeenCalledTimes(2);
        expect(planoFalso.updateGoal).toHaveBeenLastCalledWith('financeiras', 'metaReceita', '120000', 'jan');
    });

    it('o valor de hoje acompanha o plano: se a meta mudar antes do aceite, a proposta mostra o novo valor', async () => {
        comMetas();
        planoFalso.generateGoalSuggestions = vi.fn().mockResolvedValue({ pessoas: { metaHeadcount: 25 } });
        const r = render(<GoalSetting />);
        fireEvent.click(screen.getByRole('button', { name: 'Gerar sugestões com IA' }));
        await screen.findByRole('region', { name: 'Sugestões da IA' });
        planoFalso.goals2026 = { ...planoFalso.goals2026, pessoas: { ...planoFalso.goals2026.pessoas, metaHeadcount: 23 } };
        r.rerender(<GoalSetting />);
        expect(texto(r.container)).toMatch(/Hoje: 23 → sugestão: 25/);
    });

    it('proposta mensal que redistribui os meses mostra cada mês que muda, e o aceite grava só esses', async () => {
        planoFalso.goals2026 = {
            financeiras: { metaReceita: { jan: 100_000, fev: 100_000 }, metaLucroLiquido: 0 },
            comerciais: { metaNumClientes: {} }, pessoas: {}, objetivosEstrategicos: {},
        };
        planoFalso.generateGoalSuggestions = vi.fn().mockResolvedValue({ financeiras: { metaReceita: { jan: 0, fev: 200_000, mar: 0 } } });
        const { container } = render(<GoalSetting />);
        fireEvent.click(screen.getByRole('button', { name: 'Gerar sugestões com IA' }));
        await screen.findByRole('region', { name: 'Sugestões da IA' });
        const t = texto(container);
        expect(t).toMatch(/Janeiro: R\$\s100\.000,00 → R\$\s0,00/);
        expect(t).toMatch(/Fevereiro: R\$\s100\.000,00 → R\$\s200\.000,00/);
        expect(t).not.toMatch(/Março:/);
        fireEvent.click(screen.getByRole('button', { name: 'Usar: Meta de receita (ano)' }));
        expect(planoFalso.updateGoal.mock.calls).toEqual([
            ['financeiras', 'metaReceita', '0', 'jan'], ['financeiras', 'metaReceita', '200000', 'fev'],
        ]);
    });

    it('erro da IA aparece e nada é gravado', async () => {
        comMetas();
        planoFalso.generateGoalSuggestions = vi.fn().mockRejectedValue(new Error('Falha ao gerar sugestões com a IA: chave'));
        render(<GoalSetting />);
        fireEvent.click(screen.getByRole('button', { name: 'Gerar sugestões com IA' }));
        expect((await screen.findByRole('alert')).textContent).toMatch(/Falha ao gerar sugestões/);
        expect(planoFalso.updateGoal).not.toHaveBeenCalled();
    });
});

describe('GoalSetting — "Virar OKR" com resultados-chave da IA', () => {
    afterEach(() => {
        planoFalso.goals2026 = metasVazias; delete planoFalso.planData; delete planoFalso.criarOkrDoObjetivo;
        iaFalsa.configurada = true; iaFalsa.sugerir = null;
    });
    const abrir = () => {
        planoFalso.criarOkrDoObjetivo = vi.fn(() => true);
        planoFalso.planData = { okrsAndKpis: { okrs: [] }, actionPlan: [] };
        planoFalso.goals2026 = { ...metasVazias, objetivosEstrategicos: { objective1: 'Atingir NPS 80', objective2: '', objective3: '' } };
        const r = render(<GoalSetting onIrPara={vi.fn()} />);
        fireEvent.click(screen.getByRole('button', { name: 'Virar OKR' }));
        return r;
    };
    const daIa = [
        { nome: 'NPS <script>x</script>', unidade: 'number', valorAtual: 60, meta: 80 },
        { nome: 'Indicações', unidade: 'percentage', valorAtual: null, meta: 30 },
    ];

    it('propostas aparecem como texto; só as aceitas vão para o OKR, e só no "Criar OKR"', async () => {
        iaFalsa.sugerir = vi.fn().mockResolvedValue(daIa);
        const { container } = abrir();
        fireEvent.change(screen.getByLabelText('Setor do OKR'), { target: { value: 'operacao' } });
        fireEvent.click(screen.getByRole('button', { name: 'Pedir resultados-chave à IA' }));
        await screen.findByText('NPS <script>x</script>');
        expect(container.querySelector('script')).toBeNull();
        expect(iaFalsa.sugerir.mock.calls[0][0]).toBe('Atingir NPS 80');
        expect(iaFalsa.sugerir.mock.calls[0][1]).toBe('Operação');
        expect(planoFalso.criarOkrDoObjetivo).not.toHaveBeenCalled();
        fireEvent.click(screen.getAllByRole('button', { name: 'Aceitar' })[1]);
        fireEvent.click(screen.getByRole('button', { name: 'Criar OKR com 1 resultado-chave' }));
        expect(planoFalso.criarOkrDoObjetivo).toHaveBeenCalledWith('Atingir NPS 80', 'operacao', [daIa[1]]);
    });

    it('trocar o setor depois do pedido descarta as propostas (foram pedidas para outro setor)', async () => {
        iaFalsa.sugerir = vi.fn().mockResolvedValue(daIa);
        abrir();
        fireEvent.click(screen.getByRole('button', { name: 'Pedir resultados-chave à IA' }));
        fireEvent.click((await screen.findAllByRole('button', { name: 'Aceitar' }))[0]);
        fireEvent.change(screen.getByLabelText('Setor do OKR'), { target: { value: 'pessoas' } });
        expect(screen.queryByText('Indicações')).toBeNull();
        fireEvent.click(screen.getByRole('button', { name: 'Criar OKR com um resultado-chave em branco' }));
        expect(planoFalso.criarOkrDoObjetivo).toHaveBeenCalledWith('Atingir NPS 80', 'pessoas', []);
    });

    it('sem IA configurada: não chama a IA e leva a Configurações', () => {
        iaFalsa.configurada = false;
        iaFalsa.sugerir = vi.fn();
        abrir();
        fireEvent.click(screen.getByRole('button', { name: 'Pedir resultados-chave à IA' }));
        expect(iaFalsa.sugerir).not.toHaveBeenCalled();
        expect(screen.getByText(/cole a sua chave em Configurações/)).toBeTruthy();
        expect(screen.getByRole('button', { name: 'Ir para Configurações' })).toBeTruthy();
    });
});

describe('GoalSetting — Comercial e Pessoas sem digitar duas vezes', () => {
    afterEach(() => {
        planoFalso.goals2026 = metasVazias; delete planoFalso.planData;
        planoFalso.updateGoal.mockClear();
    });
    const funil = (taxas: [number, number, number], canal = { leads: 1000, expectedRevenue: 100_000, budget: 0 }) => ({
        commercialPlanning: {
            demandPlanning: { channels: [{ id: 'c1', name: 'Site', ...canal }] },
            salesFunnel: { conversionRateLeadToMql: taxas[0], conversionRateMqlToSql: taxas[1], conversionRateSqlToSale: taxas[2] },
        },
    });
    const metas = (comerciais: Record<string, unknown>, pessoas: Record<string, unknown> = {}, metaReceita: Record<string, number> = {}) => ({
        financeiras: { metaReceita }, comerciais: { metaNumClientes: {}, ...comerciais }, pessoas, objetivosEstrategicos: {},
    });

    it('cada campo de Comercial e de Pessoas diz para que serve', () => {
        const { container } = render(<GoalSetting />);
        const t = texto(container);
        expect(t.match(/Para que serve:/g)?.length).toBeGreaterThanOrEqual(6);
        expect(t).toMatch(/Para que serve: a comparação Metas × Funil, o KPI de conversão e o relatório/);
        expect(t).toMatch(/Para que serve: o OKR de treinamento e o relatório\. Não entra no bônus/);
    });

    it('conversão: mostra a do Comercial (50% × 30% × 5% = 0,75%), avisa a diferença acima de 5% e só grava no clique', () => {
        planoFalso.planData = funil([50, 30, 5]);
        planoFalso.goals2026 = metas({ metaTaxaConversao: 2 });
        const { container } = render(<GoalSetting />);
        expect(texto(container)).toMatch(/No Planejamento Comercial está 0,75%/);
        expect(texto(container)).toMatch(/Aqui está 2,00%, no Comercial está 0,75%: qual vale\?/);
        expect(planoFalso.updateGoal).not.toHaveBeenCalled();
        fireEvent.click(screen.getByRole('button', { name: 'Usar 0,75%' }));
        expect(planoFalso.updateGoal).toHaveBeenCalledWith('comerciais', 'metaTaxaConversao', '0.75');
    });

    it('conversão a menos de 5% da do Comercial: sem aviso', () => {
        planoFalso.planData = funil([50, 30, 5]);
        planoFalso.goals2026 = metas({ metaTaxaConversao: 0.77 });
        const { container } = render(<GoalSetting />);
        expect(texto(container)).not.toMatch(/qual vale\?/);
    });

    it('ticket: mostra o do Comercial, por venda, sem botão de usar (aqui é por cliente por mês)', () => {
        planoFalso.planData = funil([100, 100, 10]);
        planoFalso.goals2026 = metas({ metaTicketMedio: 500 });
        const { container } = render(<GoalSetting />);
        expect(texto(container)).toMatch(/No Planejamento Comercial está R\$ 1\.000,00 por venda/);
        expect(screen.queryByRole('button', { name: /Usar R\$ 1\.000,00/ })).toBeNull();
    });

    it('clientes novos: o Comercial pede 1.200 vendas no ano; "Usar" grava 100 em cada mês', () => {
        // Meta 1.200.000, sem receita no ano base; canais: ticket 1.000 por venda → 1.200 vendas.
        planoFalso.planData = funil([100, 100, 10]);
        planoFalso.goals2026 = metas({}, {}, todoMes(100_000));
        const { container } = render(<GoalSetting />);
        expect(texto(container)).toMatch(/No Planejamento Comercial está 1\.200 no ano/);
        fireEvent.click(screen.getByRole('button', { name: 'Usar 1.200 no ano' }));
        expect(planoFalso.updateGoal).toHaveBeenCalledTimes(12);
        expect(planoFalso.updateGoal).toHaveBeenCalledWith('comerciais', 'metaNumClientes', '100', 'jan');
    });

    it('headcount: a equipe no fim do ano das contratações (8 + 2); diverge e "Usar 10 pessoas" grava 10', () => {
        planoFalso.planData = { hiringProjection: [{ id: 'h', department: 'TI', currentHeadcount: 8, newHires: 2 }] };
        planoFalso.goals2026 = metas({}, { metaHeadcount: 25 });
        const { container } = render(<GoalSetting />);
        expect(texto(container)).toMatch(/No Planejamento Comercial está 10 pessoas/);
        expect(texto(container)).toMatch(/Aqui está 25 pessoas, no Comercial está 10 pessoas: qual vale\?/);
        fireEvent.click(screen.getByRole('button', { name: 'Usar 10 pessoas' }));
        expect(planoFalso.updateGoal).toHaveBeenCalledWith('pessoas', 'metaHeadcount', '10');
    });

    it('sem dado no Comercial: nenhuma linha "No Planejamento Comercial"', () => {
        const { container } = render(<GoalSetting />);
        expect(texto(container)).not.toMatch(/No Planejamento Comercial/);
    });
});

describe('GoalSetting — "Usar" grava a conversão inteira', () => {
    afterEach(() => { planoFalso.goals2026 = metasVazias; delete planoFalso.planData; planoFalso.updateGoal.mockClear(); });
    const funil = { commercialPlanning: { demandPlanning: { channels: [] }, salesFunnel: { conversionRateLeadToMql: 50, conversionRateMqlToSql: 30, conversionRateSqlToSale: 2.5 } } };

    it('50% × 30% × 2,5% = 0,375%: grava 0,375 (não 0,38) e, gravado, o aviso e o botão somem', () => {
        planoFalso.planData = funil;
        planoFalso.goals2026 = { financeiras: { metaReceita: {} }, comerciais: { metaNumClientes: {}, metaTaxaConversao: 1 }, pessoas: {}, objetivosEstrategicos: {} };
        render(<GoalSetting />);
        fireEvent.click(screen.getByRole('button', { name: /^Usar 0,3[78]%$/ }));
        const gravado = planoFalso.updateGoal.mock.calls[0][2];
        expect(parseFloat(gravado)).toBeCloseTo(0.375, 10);
        cleanup();
        planoFalso.goals2026 = { ...planoFalso.goals2026, comerciais: { metaNumClientes: {}, metaTaxaConversao: parseFloat(gravado) } };
        const { container } = render(<GoalSetting />);
        expect(texto(container)).not.toMatch(/qual vale\?/);
        expect(screen.queryByRole('button', { name: /^Usar 0,3[78]%$/ })).toBeNull();
    });
});

describe('GoalSetting — meta de receita ao lado da economia', () => {
    const FOTO = {
        buscadoEm: '2026-12-06T15:00:00.000Z', selicHoje: 15, ipca12m: 4.5, dolar: 5.4,
        focus: { ano: 2027, ipca: 4.2, selic: 12, pib: 1.8, cambio: 5.5 },
    };
    afterEach(() => { planoFalso.goals2026 = metasVazias; delete planoFalso.planData; planoFalso.summary2025 = { ...planoFalso.summary2025, receitaBrutaTotal: undefined }; });

    it('meta 26.000.000 sobre 20.000.000 com IPCA 4,2 e PIB 1,8: cresce 30%; a economia 1,8% com inflação de 4,2%', () => {
        planoFalso.planData = { economia: FOTO };
        planoFalso.summary2025 = { ...planoFalso.summary2025, receitaBrutaTotal: 20_000_000 };
        planoFalso.goals2026 = { ...metasVazias, financeiras: { metaReceita: todoMes(26_000_000 / 12) } };
        const { container } = render(<GoalSetting />);
        expect(texto(container)).toMatch(/Sua meta cresce 30% sobre 2026; a economia deve crescer 1,8% \(PIB\) com inflação de 4,2%\./);
    });

    it('sem foto da economia: nenhuma frase', () => {
        planoFalso.planData = {};
        planoFalso.summary2025 = { ...planoFalso.summary2025, receitaBrutaTotal: 20_000_000 };
        planoFalso.goals2026 = { ...metasVazias, financeiras: { metaReceita: todoMes(26_000_000 / 12) } };
        const { container } = render(<GoalSetting />);
        expect(texto(container)).not.toMatch(/Sua meta cresce/);
    });
});

describe('GoalSetting — números para se basear, atalho do ano e por que tudo se conecta', () => {
    const todoMes = (v: number) => ({ jan: v, fev: v, mar: v, abr: v, mai: v, jun: v, jul: v, ago: v, set: v, out: v, nov: v, dez: v });
    const projecao = {
        receitaBruta: todoMes(100), impostosSobreFaturamento: todoMes(10), cmv: todoMes(30), comissoes: todoMes(0), fretes: todoMes(0),
        folhaPagamento: todoMes(20), aluguel: todoMes(5), despesasOperacionais: todoMes(5), marketingFixo: todoMes(0), administrativo: todoMes(0),
    };
    const anterior = { ...planoFalso };
    const montar = (extra: Record<string, unknown> = {}) => {
        Object.assign(planoFalso, {
            summary2025: { ...anterior.summary2025, receitaBrutaTotal: 1000, receitaTotal: 900, ebitda: 180, margemEbitda: 20 },
            baseScenario: 'Conservador',
            scenarios2026: { Conservador: { projection: projecao } },
            planData: { scenariosInputMode: { Conservador: 'percentage' }, financialSheet: { receitaBruta: { values2025: {} } } },
            goals2026: { ...anterior.goals2026, financeiras: { metaReceita: {} } },
            updateGoal: vi.fn(),
            ...extra,
        });
        const irPara = vi.fn();
        return { irPara, ...render(<GoalSetting onIrPara={irPara} />) };
    };
    afterEach(() => { Object.keys(planoFalso).forEach(k => delete planoFalso[k]); Object.assign(planoFalso, anterior); });

    it('mostra o ano base e o cenário base do orçamento, lado a lado, sem gravar nada', () => {
        montar();
        const quadro = screen.getByRole('region', { name: 'Números para se basear' });
        expect(texto(quadro)).toContain('O que aconteceu em 2026');
        expect(texto(quadro)).toContain('R$ 1.000,00');
        expect(texto(quadro)).toContain('R$ 180,00');
        expect(texto(quadro)).toContain('O que o orçamento de 2027 projeta (cenário Conservador)');
        expect(texto(quadro)).toContain('R$ 1.200,00');
        expect(texto(quadro)).toContain('R$ 360,00');
        expect(planoFalso.updateGoal).not.toHaveBeenCalled();
    });

    it('sem Coleta e sem orçamento: diz o que falta, não mostra zero como se fosse dado', () => {
        montar({ summary2025: { ...anterior.summary2025 }, scenarios2026: {}, planData: {} });
        const quadro = screen.getByRole('region', { name: 'Números para se basear' });
        expect(texto(quadro)).toContain('Ainda não há faturamento de 2026 na Coleta de Dados.');
        expect(texto(quadro)).toContain('O orçamento ainda não tem receita projetada.');
        expect(texto(quadro)).not.toContain('R$ 0,00');
    });

    it('com meta: diz o crescimento sobre o ano base e a distância do orçamento', () => {
        montar({ goals2026: { ...anterior.goals2026, financeiras: { metaReceita: todoMes(125) } } });
        const lido = texto(screen.getByRole('region', { name: 'Números para se basear' }));
        expect(lido).toContain('Sua meta de receita hoje: R$ 1.500,00');
        expect(lido).toContain('crescimento de 50,0%');
        expect(lido).toContain('R$ 300,00 acima do que o orçamento projeta');
    });

    it('cenário em "Partir da meta": explica que o faturamento dele é a própria meta', () => {
        montar({
            goals2026: { ...anterior.goals2026, financeiras: { metaReceita: todoMes(100) } },
            planData: { scenariosInputMode: { Conservador: 'meta' }, financialSheet: { receitaBruta: { values2025: {} } } },
        });
        const lido = texto(screen.getByRole('region', { name: 'Números para se basear' }));
        expect(lido).toContain('Este cenário está em "Partir da meta"');
        expect(lido).not.toContain('do que o orçamento projeta');
    });

    it('os atalhos do quadro abrem a Coleta e o Orçamento', () => {
        const { irPara } = montar();
        const quadro = screen.getByRole('region', { name: 'Números para se basear' });
        fireEvent.click(Array.from(quadro.querySelectorAll('button')).find(b => b.textContent === 'Abrir a Coleta de Dados')!);
        fireEvent.click(Array.from(quadro.querySelectorAll('button')).find(b => b.textContent === 'Abrir o Orçamento e Cenários')!);
        expect(irPara.mock.calls.map(c => c[0])).toEqual(['data-collection', 'scenario-planning']);
    });

    it('atalho do ano: botão desligado sem valor; com 1.200 e sem ano base, grava 100 em cada mês só no clique', () => {
        montar();
        const botao = screen.getByRole('button', { name: 'Distribuir pelos 12 meses' }) as HTMLButtonElement;
        expect(botao.disabled).toBe(true);
        const campo = screen.getByLabelText('Meta de receita do ano inteiro');
        fireEvent.focus(campo);
        fireEvent.change(campo, { target: { value: '1200' } });
        fireEvent.blur(campo);
        expect(planoFalso.updateGoal).not.toHaveBeenCalled();
        fireEvent.click(screen.getByRole('button', { name: 'Distribuir pelos 12 meses' }));
        expect(planoFalso.updateGoal).toHaveBeenCalledTimes(12);
        expect(planoFalso.updateGoal).toHaveBeenCalledWith('financeiras', 'metaReceita', '100', 'jan');
        expect(planoFalso.updateGoal).toHaveBeenCalledWith('financeiras', 'metaReceita', '100', 'dez');
    });

    it('atalho do ano: segue o peso dos meses do ano base e a soma bate com o digitado, até o centavo', () => {
        montar({ planData: { scenariosInputMode: { Conservador: 'percentage' }, financialSheet: { receitaBruta: { values2025: { ...todoMes(1), jan: 2, fev: 3 } } } } });
        const campo = screen.getByLabelText('Meta de receita do ano inteiro');
        fireEvent.focus(campo);
        fireEvent.change(campo, { target: { value: '1000' } });
        fireEvent.blur(campo);
        fireEvent.click(screen.getByRole('button', { name: 'Distribuir pelos 12 meses' }));
        const gravados = planoFalso.updateGoal.mock.calls.map((c: unknown[]) => Number(c[2]));
        expect(Math.round(gravados.reduce((a: number, b: number) => a + b, 0) * 100) / 100).toBe(1000);
        expect(gravados[1]).toBeGreaterThan(gravados[0]);
        expect(gravados[0]).toBeGreaterThan(gravados[2]);
        gravados.forEach((v: number) => expect(Math.round(v * 100) / 100).toBe(v));
    });

    it('atalho do ano: mês quase sem peso no ano base não recebe meta negativa (660,07 com dezembro em R$ 0,01)', () => {
        montar({ planData: { scenariosInputMode: { Conservador: 'percentage' }, financialSheet: { receitaBruta: { values2025: { ...todoMes(10000), dez: 0.01 } } } } });
        const campo = screen.getByLabelText('Meta de receita do ano inteiro');
        fireEvent.focus(campo);
        fireEvent.change(campo, { target: { value: '660,07' } });
        fireEvent.blur(campo);
        fireEvent.click(screen.getByRole('button', { name: 'Distribuir pelos 12 meses' }));
        const gravados = planoFalso.updateGoal.mock.calls.map((c: unknown[]) => Number(c[2]));
        expect(gravados).toHaveLength(12);
        gravados.forEach((v: number) => expect(v).toBeGreaterThanOrEqual(0));
        expect(Math.round(gravados.reduce((x: number, y: number) => x + y, 0) * 100)).toBe(66007);
    });

    it('avisa que o atalho troca os meses só quando já há meta digitada', () => {
        montar();
        expect(document.body.textContent).not.toContain('troca os valores que já estão nos meses');
        cleanup();
        montar({ goals2026: { ...anterior.goals2026, financeiras: { metaReceita: todoMes(10) } } });
        expect(document.body.textContent).toContain('troca os valores que já estão nos meses');
    });

    it('"Por que tudo se conecta" mostra os 6 passos e leva ao Fechar a meta', () => {
        const { irPara } = montar();
        const secao = screen.getByRole('region', { name: 'Por que tudo se conecta' });
        expect(secao.querySelectorAll('li')).toHaveLength(6);
        fireEvent.click(Array.from(secao.querySelectorAll('button')).find(b => b.textContent === 'Abrir o Fechar a meta')!);
        expect(irPara).toHaveBeenCalledWith('fechar-a-meta');
    });
});

describe('GoalSetting — guia de preenchimento', () => {
    afterEach(() => { planoFalso.goals2026 = metasVazias; delete planoFalso.criarOkrDoObjetivo; });

    it('todo ponto do roteiro existe na tela', async () => {
        const { roteiroDasMetas } = await import('../guia/roteiros/goal-setting');
        const { alvosQueFaltam } = await import('../guia/alvos');
        // "Virar OKR" só aparece em objetivo com texto.
        planoFalso.goals2026 = { ...metasVazias, objetivosEstrategicos: { objective1: 'Abrir a filial de Gramado', objective2: '', objective3: '' } };
        planoFalso.criarOkrDoObjetivo = vi.fn();
        const { container } = render(<GoalSetting />);
        expect(alvosQueFaltam(roteiroDasMetas, container)).toEqual([]);
    });
});
