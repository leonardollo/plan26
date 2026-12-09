import React from 'react';
import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, within, act } from '@testing-library/react';

const { planoFalso } = vi.hoisted(() => ({ planoFalso: {} as any }));

vi.mock('../hooks/usePlanData', () => ({ usePlan: () => planoFalso }));

import CommercialPlanning from './CommercialPlanning';
import DeOndeVemAReceita from './orcamento/DeOndeVemAReceita';
import { diasUteisPorMes } from '../utils/calculos/calendario';
import { formatCurrency } from '../utils/formatters';

const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];

// "TI" e não "Comercial": a conta dos vendedores só olha o departamento Comercial.
const contratacao = { id: 'h1', department: 'TI', currentHeadcount: 2, newHires: 1, avgAnnualCost: 60000 };

const montarPlano = (item: Record<string, any> = contratacao) => {
    Object.assign(planoFalso, {
        planData: {
            commercialPlanning: {
                demandPlanning: { channels: [] },
                salesFunnel: {},
                driverBasedPlanning: { leadsQualificados: {}, taxaConversao: {}, clientesRecorrentes: {}, ticketMedio: {} },
            },
            hiringProjection: [item],
        },
        goals2026: { financeiras: { metaReceita: {} }, pessoas: {} },
        summary2025: { custoColaboradorAno: 0, monthlySummary: [], ticketMedio: 0, receitaTotal: 0 },
        updateCommercialPlanning: vi.fn(),
        addDemandChannel: vi.fn(),
        removeDemandChannel: vi.fn(),
        updateDemandChannel: vi.fn(),
        generateChannelAnalysis: vi.fn(),
        updateHiringProjectionItem: vi.fn(),
        addHiringProjectionItem: vi.fn(),
        removeHiringProjectionItem: vi.fn(),
        generateFunnelSuggestions: vi.fn(),
        updateDriverBasedPlanning: vi.fn(),
    });
};

const abrirContratacoes = () => {
    render(<CommercialPlanning />);
    fireEvent.click(screen.getByRole('button', { name: '3. Vendedores e contratações' }));
};

describe('CommercialPlanning — mês de entrada das contratações', () => {
    beforeEach(() => { for (const k of Object.keys(planoFalso)) delete planoFalso[k]; });
    // Sem globals no Vitest, o Testing Library não desmonta sozinho entre os testes.
    afterEach(cleanup);

    it('mostra a coluna Mês de entrada e a dica', () => {
        montarPlano();
        abrirContratacoes();
        expect(screen.getByRole('columnheader', { name: 'Mês de entrada' })).toBeTruthy();
        expect(screen.getByText('O custo das novas contratações entra na folha a partir deste mês')).toBeTruthy();
    });

    it('item sem mesEntrada aparece como Jan', () => {
        montarPlano();
        abrirContratacoes();
        expect((screen.getByLabelText('Mês de entrada') as HTMLSelectElement).value).toBe('jan');
    });

    it('trocar o mês chama updateHiringProjectionItem', () => {
        montarPlano({ ...contratacao, mesEntrada: 'mar' });
        abrirContratacoes();
        const seletor = screen.getByLabelText('Mês de entrada') as HTMLSelectElement;
        expect(seletor.value).toBe('mar');
        fireEvent.change(seletor, { target: { value: 'jul' } });
        expect(planoFalso.updateHiringProjectionItem).toHaveBeenCalledWith('h1', 'mesEntrada', 'jul');
    });
});

describe('CommercialPlanning — aba Contratações clara', () => {
    beforeEach(() => { for (const k of Object.keys(planoFalso)) delete planoFalso[k]; });
    afterEach(cleanup);

    // 5 pessoas hoje, 3 novas a R$ 7.500 por mês a partir de fevereiro: 3 × 7.500 × 11 = 247.500.
    const montarEquipe = (extras: Record<string, any> = {}) => {
        montarPlano({ id: 'h1', department: 'TI', currentHeadcount: 5, newHires: 3, avgAnnualCost: 90000, mesEntrada: 'fev' });
        Object.assign(planoFalso, { anoPlano: 2027, anoBase: 2026, ...extras });
        planoFalso.summary2025 = { ...planoFalso.summary2025, custoColaboradorAno: 84000, faturamentoPorPessoa: 400000, ...(extras.summary2025 || {}) };
        abrirContratacoes();
    };
    // O rótulo do cartão é um <p>; "Pessoas hoje" também é cabeçalho da tabela.
    const cartao = (rotulo: string) => screen.getAllByText(rotulo).find(el => el.tagName === 'P')!.parentElement!.textContent;

    it('título do ano, sem palavras em inglês nem palavras sem acento', () => {
        montarEquipe();
        expect(screen.getByRole('heading', { name: 'Contratações de 2027' })).toBeTruthy();
        const texto = document.body.textContent!;
        ['Headcount', 'Budget', 'Custo Medio', 'Contratacoes', 'Referencia', 'Unitario', 'Salario', 'Beneficios'].forEach(p =>
            expect(texto, p).not.toContain(p));
    });

    it('os quatro cartões do topo: pessoas hoje, vai contratar, equipe no fim e o que entra a mais na folha', () => {
        montarEquipe();
        expect(cartao('Pessoas hoje')).toContain('5');
        expect(cartao('Vai contratar em 2027')).toContain('3');
        expect(cartao('Equipe no fim de 2027')).toContain('8');
        expect(cartao('Quanto entra a mais na folha em 2027')).toContain(formatCurrency(247500));
    });

    it('produtividade: faturamento por pessoa hoje e no plano (meta ÷ equipe no fim), com a variação', () => {
        // Meta de 4.000.000 no ano ÷ 8 pessoas = 500.000; hoje 400.000 → +25,0%.
        montarEquipe({ goals2026: { financeiras: { metaReceita: Object.fromEntries(MESES.map(m => [m, 4000000 / 12])) }, pessoas: {} } });
        expect(cartao('Faturamento por pessoa hoje')).toContain(formatCurrency(400000));
        expect(cartao('Faturamento por pessoa no plano')).toContain(formatCurrency(500000));
        expect(cartao('Faturamento por pessoa no plano')).toContain('+25,0%');
    });

    it('sem equipe informada ou sem meta: "não informado", sem NaN nem Infinity', () => {
        montarEquipe({ summary2025: { faturamentoPorPessoa: null } });
        expect(cartao('Faturamento por pessoa hoje')).toMatch(/informe a equipe em Coleta › Pessoas/);
        expect(cartao('Faturamento por pessoa no plano')).toMatch(/não informado/i);
        expect(document.body.textContent).not.toMatch(/NaN|Infinity/);
    });

    it('folha de Pessoas que não bate com a do financeiro (mais de 5%): a tela avisa com os dois números', () => {
        montarEquipe({ summary2025: { divergenciaDaFolha: { pessoas: 1000000, financeiro: 900000 } } });
        expect(document.body.textContent).toContain(`A folha em Pessoas (${formatCurrency(1000000)}) não bate com a do financeiro (${formatCurrency(900000)}).`);
    });

    it('folhas que batem: sem aviso', () => {
        montarEquipe({ summary2025: { divergenciaDaFolha: null } });
        expect(screen.queryByText(/não bate com a do financeiro/)).toBeNull();
    });

    it('as colunas da tabela, nesta ordem', () => {
        montarEquipe();
        expect(screen.getAllByRole('columnheader').map(c => c.textContent).filter(Boolean)).toEqual([
            'Setor', 'Pessoas hoje', 'Vai contratar', 'Mês de entrada', 'Custo por pessoa por mês (R$)',
            'Custo por pessoa por ano (R$)', 'Custo das novas em 2027', 'Equipe no fim do ano',
            'Custo da equipe inteira em um ano cheio (referência)',
        ]);
    });

    it('custo por mês mostra o anual ÷ 12 e, ao digitar, grava o anual (× 12) no mesmo dado', () => {
        montarEquipe();
        const mensal = screen.getByLabelText('Custo por pessoa por mês (R$)');
        expect((mensal as HTMLInputElement).value).toBe('7.500');
        fireEvent.focus(mensal);
        fireEvent.change(mensal, { target: { value: '8000' } });
        fireEvent.blur(mensal);
        expect(planoFalso.updateHiringProjectionItem).toHaveBeenCalledWith('h1', 'avgAnnualCost', '96000');
        const anual = screen.getByLabelText('Custo por pessoa por ano (R$)');
        fireEvent.focus(anual);
        fireEvent.change(anual, { target: { value: '120000' } });
        fireEvent.blur(anual);
        expect(planoFalso.updateHiringProjectionItem).toHaveBeenCalledWith('h1', 'avgAnnualCost', '120000');
    });

    it('focar e sair do custo por mês sem digitar não regrava o anual (100.000 não vira 99.999,96)', () => {
        montarPlano({ id: 'h1', department: 'TI', currentHeadcount: 5, newHires: 3, avgAnnualCost: 100000, mesEntrada: 'fev' });
        Object.assign(planoFalso, { anoPlano: 2027, anoBase: 2026 });
        abrirContratacoes();
        const mensal = screen.getByLabelText('Custo por pessoa por mês (R$)');
        fireEvent.focus(mensal);
        fireEvent.blur(mensal);
        expect(planoFalso.updateHiringProjectionItem).not.toHaveBeenCalledWith('h1', 'avgAnnualCost', expect.anything());
    });

    it('custo das novas só nos meses trabalhados, o total igual e a frase de que é este que vai para o orçamento', () => {
        montarEquipe();
        const linha = screen.getByDisplayValue('TI').closest('tr')!;
        expect(linha.textContent).toContain(formatCurrency(247500));
        // Equipe inteira em um ano cheio: 8 × 90.000.
        expect(linha.textContent).toContain(formatCurrency(720000));
        const total = screen.getByText('Total').closest('tr')!;
        expect(total.textContent).toContain(formatCurrency(247500));
        expect(total.textContent).toContain(formatCurrency(720000));
        expect(document.body.textContent).toMatch(/É este número que vai para o orçamento/);
    });

    it('a caixa azul em três frases: o que digitar, o que o sistema faz e a referência do ano base', () => {
        montarEquipe();
        const texto = document.body.textContent!;
        expect(texto).toMatch(/Digite o custo de uma pessoa por mês: salário \+ encargos \+ benefícios\./);
        expect(texto).toMatch(/O sistema soma na folha só as novas contratações, a partir do mês de entrada; quem já trabalha entra pela folha de 2026 corrigida\./);
        expect(texto).toContain(`Em 2026, cada pessoa custou em média ${formatCurrency(7000)} por mês (${formatCurrency(84000)} por ano).`);
    });
});

// 1.000 leads + 50 SQL (10% × 50%) = 1.050 atividades; 10,5 × 20 dias = 210 por vendedor → a conta pede 5; tem 2 → contratar 3.
const comFunil = (newHires: number, aba?: string) => {
    montarPlano({ ...contratacao, department: 'Comercial', currentHeadcount: 2, newHires });
    planoFalso.planData.commercialPlanning.demandPlanning.channels = [{ id: 'c1', name: 'Site', budget: 0, leads: 1000, expectedRevenue: 0 }];
    planoFalso.planData.commercialPlanning.salesFunnel = { conversionRateLeadToMql: 10, conversionRateMqlToSql: 50, activitiesPerRep: 10.5, workingDays: 20, rampUpTime: 0 };
    render(<CommercialPlanning abaInicial={aba} />);
};

describe('CommercialPlanning — a conta dos vendedores só muda o plano no clique', () => {
    beforeEach(() => { for (const k of Object.keys(planoFalso)) delete planoFalso[k]; });
    afterEach(cleanup);

    it('plano existente abre com os mesmos números: nada é gravado sem clique', () => {
        comFunil(1, 'hiring');
        expect(planoFalso.updateHiringProjectionItem).not.toHaveBeenCalled();
        expect(screen.getByText('A conta pede 5 vendedores. Você tem 2 e o plano está com 1 para contratar.')).toBeTruthy();
    });

    it('"Usar: contratar 3" grava o que a conta pede', () => {
        comFunil(1, 'hiring');
        fireEvent.click(screen.getByRole('button', { name: 'Usar: contratar 3' }));
        expect(planoFalso.updateHiringProjectionItem).toHaveBeenCalledTimes(1);
        expect(planoFalso.updateHiringProjectionItem).toHaveBeenCalledWith('h1', 'newHires', '3');
    });

    it('plano já igual à conta: sem botão', () => {
        comFunil(3, 'funnel');
        expect(screen.getByText('A conta pede 5 vendedores. Você tem 2 e o plano está com 3 para contratar.')).toBeTruthy();
        expect(screen.queryByRole('button', { name: /Usar: contratar/ })).toBeNull();
    });

    it('taxa do funil em branco: falta a conversão, sem número e sem "Usar" (antes anunciava 2 só com os leads)', () => {
        montarPlano({ ...contratacao, department: 'Comercial', currentHeadcount: 2, newHires: 0 });
        planoFalso.planData.commercialPlanning.demandPlanning.channels = [{ id: 'c1', name: 'Site', budget: 0, leads: 10000, expectedRevenue: 0 }];
        planoFalso.planData.commercialPlanning.salesFunnel = { conversionRateLeadToMql: null, conversionRateMqlToSql: 40, activitiesPerRep: 20, workingDays: 252, rampUpTime: 0 };
        render(<CommercialPlanning abaInicial="funnel" />);
        expect(document.body.textContent).toContain('Falta informar a conversão do funil (leads → atendimentos)');
        expect(screen.queryByText(/A conta pede/)).toBeNull();
        expect(screen.queryByRole('button', { name: /Usar: contratar/ })).toBeNull();
    });

    it('taxas zeradas (o padrão do plano novo): também falta a conversão, e nada é gravado', () => {
        montarPlano({ ...contratacao, department: 'Comercial', currentHeadcount: 2, newHires: 1 });
        planoFalso.planData.commercialPlanning.demandPlanning.channels = [{ id: 'c1', name: 'Site', budget: 0, leads: 10000, expectedRevenue: 0 }];
        planoFalso.planData.commercialPlanning.salesFunnel = { conversionRateLeadToMql: 0, conversionRateMqlToSql: 0, activitiesPerRep: 20, workingDays: 252, rampUpTime: 0 };
        render(<CommercialPlanning abaInicial="hiring" />);
        expect(document.body.textContent).toContain('Falta informar a conversão do funil (leads → atendimentos)');
        expect(screen.queryByRole('button', { name: /Usar: contratar/ })).toBeNull();
        expect(planoFalso.updateHiringProjectionItem).not.toHaveBeenCalled();
    });

    it('"Vai contratar" vazio: diz que está sem número e oferece gravar o zero da conta', () => {
        // (1.000 leads + 50 SQL) ÷ (10,5 × 20) = 5 vendedores; 5 hoje → contratar 0.
        montarPlano({ ...contratacao, department: 'Comercial', currentHeadcount: 5, newHires: null });
        planoFalso.planData.commercialPlanning.demandPlanning.channels = [{ id: 'c1', name: 'Site', budget: 0, leads: 1000, expectedRevenue: 0 }];
        planoFalso.planData.commercialPlanning.salesFunnel = { conversionRateLeadToMql: 10, conversionRateMqlToSql: 50, activitiesPerRep: 10.5, workingDays: 20, rampUpTime: 0 };
        render(<CommercialPlanning abaInicial="hiring" />);
        expect(screen.getByText('A conta pede 5 vendedores. Você tem 5 e o "Vai contratar" do plano ainda está sem número.')).toBeTruthy();
        fireEvent.click(screen.getByRole('button', { name: 'Usar: contratar 0' }));
        expect(planoFalso.updateHiringProjectionItem).toHaveBeenCalledWith('h1', 'newHires', '0');
    });

    it('prospecções + atendimentos: 10.000 leads, 2.000 SQL, 20 por dia, 252 dias, 2 hoje → pede 3, contratar 1', () => {
        montarPlano({ ...contratacao, department: 'Comercial', currentHeadcount: 2, newHires: 0 });
        planoFalso.planData.commercialPlanning.demandPlanning.channels = [{ id: 'c1', name: 'Site', budget: 0, leads: 10000, expectedRevenue: 0 }];
        // 10.000 × 50% × 40% = 2.000 SQL.
        planoFalso.planData.commercialPlanning.salesFunnel = { conversionRateLeadToMql: 50, conversionRateMqlToSql: 40, activitiesPerRep: 20, workingDays: 252, rampUpTime: 0 };
        render(<CommercialPlanning abaInicial="funnel" />);
        expect(screen.getByText('A conta pede 3 vendedores. Você tem 2 e o plano está com 0 para contratar.')).toBeTruthy();
        expect(screen.getByRole('button', { name: 'Usar: contratar 1' })).toBeTruthy();
        expect(screen.getByText('Atividades por dia de um vendedor (prospecções + atendimentos)')).toBeTruthy();
    });
});

describe('CommercialPlanning — de onde vem e para onde vai', () => {
    beforeEach(() => { for (const k of Object.keys(planoFalso)) delete planoFalso[k]; });
    afterEach(cleanup);

    it('aba Demanda: a verba dos canais vira o marketing do orçamento, com atalho para os cenários', () => {
        montarPlano();
        const irPara = vi.fn();
        render(<CommercialPlanning onIrPara={irPara} />);
        expect(screen.getByText('Quanto cada canal traz de leads e de receita.')).toBeTruthy();
        expect(screen.getByText(/a verba dos canais vira o marketing do orçamento, no cenário em modo meta/)).toBeTruthy();
        fireEvent.click(screen.getByRole('button', { name: 'Ver Cenários' }));
        expect(irPara).toHaveBeenCalledWith('scenario-planning');
    });

    // Ano do plano de exemplo; plano sem calendário salvo usa o calendário padrão (5 dias, feriados nacionais).
    const ANO = 2027;
    const totalDoCalendario = (cal?: Record<string, any>) => Object.values(diasUteisPorMes(ANO, cal)).reduce((s, n) => s + n, 0);

    it('Plano de Execução: usa os dias úteis do Calendário, não os do funil; atalhos continuam', () => {
        montarPlano();
        planoFalso.anoPlano = ANO;
        planoFalso.planData.commercialPlanning.salesFunnel = { workingDays: 220 };
        const total = totalDoCalendario();
        expect(total).not.toBe(220);
        const irPara = vi.fn();
        render(<CommercialPlanning onIrPara={irPara} />);
        fireEvent.click(screen.getByRole('button', { name: '5. Rotina do time' }));
        expect(screen.getByText('O que os canais e o funil planejam, dividido por mês, semana e dia.')).toBeTruthy();
        expect(screen.getByText(new RegExp(`A conta usa ${total} dias úteis no ano, os do Calendário de ${ANO}\\.`))).toBeTruthy();
        expect(screen.getByText(/O Funil de Vendas usa 220 nas contas dele\./)).toBeTruthy();
        expect(screen.getByText(/não muda o orçamento/)).toBeTruthy();
        fireEvent.click(screen.getByRole('button', { name: 'Abrir Calendário e economia' }));
        expect(irPara).toHaveBeenCalledWith('calendario-economia');
        // O atalho para mudar os dias troca de aba aqui mesmo.
        fireEvent.click(screen.getByRole('button', { name: 'Ver os dias úteis do Funil de Vendas' }));
        expect(screen.getByText(/Dias úteis em/)).toBeTruthy();
    });

    it('Plano de Execução: a meta diária divide o mês pelos dias do calendário (12.000 leads, sem vendedores)', () => {
        montarPlano();
        planoFalso.anoPlano = ANO;
        // Calendário salvo de 7 dias: o total muda e a conta acompanha.
        planoFalso.planData.calendario = { diasPorSemana: 7, horasPorDia: 8, contarPontosFacultativos: false, datas: [] };
        planoFalso.planData.commercialPlanning.demandPlanning.channels = [{ id: 'c1', name: 'Site', budget: 0, leads: 12000, expectedRevenue: 0 }];
        planoFalso.planData.commercialPlanning.salesFunnel = { workingDays: 252 };
        const total = totalDoCalendario({ diasPorSemana: 7 });
        render(<CommercialPlanning />);
        fireEvent.click(screen.getByRole('button', { name: '5. Rotina do time' }));
        expect(screen.getByText(new RegExp(`A conta usa ${total} dias úteis no ano`))).toBeTruthy();
        // Contatos por dia = 1.000 por mês ÷ (total ÷ 12).
        const contatos = screen.getByText('contatos/dia').previousElementSibling as HTMLElement;
        expect(contatos.textContent).toBe(String(Math.ceil(1000 / (total / 12))));
    });

    it('Plano de Execução sem ano válido (calendário dá 0 dias): cai em 252, nunca divide por zero', () => {
        montarPlano();
        render(<CommercialPlanning />);
        fireEvent.click(screen.getByRole('button', { name: '5. Rotina do time' }));
        expect(screen.getByText(/usa 252 dias úteis no ano/)).toBeTruthy();
    });

    const mes12 = (v: number) => Object.fromEntries(['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'].map(m => [m, v]));

    it('canais x meta: mostra a diferença nas abas Demanda, Funil e Plano de Execução, com atalho para Metas; sem diferença ou sem meta, nada', () => {
        montarPlano();
        planoFalso.planData.commercialPlanning.demandPlanning.channels = [{ id: 'c1', name: 'Site', budget: 0, leads: 0, expectedRevenue: 500000 }];
        planoFalso.goals2026 = { financeiras: { metaReceita: mes12(100000) }, pessoas: {} };
        const irPara = vi.fn();
        const { container } = render(<CommercialPlanning onIrPara={irPara} />);
        for (const aba of [null, '2. Funil de vendas', '5. Rotina do time']) {
            if (aba) fireEvent.click(screen.getByRole('button', { name: aba }));
            expect(container.textContent).toMatch(/Os canais somam R\$\s?500\.000,00; a sua meta é R\$\s?1\.200\.000,00\./);
        }
        fireEvent.click(screen.getByRole('button', { name: 'Ver Metas' }));
        expect(irPara).toHaveBeenLastCalledWith('goal-setting');
        cleanup();
        planoFalso.goals2026 = { financeiras: { metaReceita: {} }, pessoas: {} };
        const sem = render(<CommercialPlanning />);
        expect(sem.container.textContent).not.toMatch(/Os canais somam/);
        cleanup();
        planoFalso.goals2026 = { financeiras: { metaReceita: mes12(500000 / 12) }, pessoas: {} };
        const igual = render(<CommercialPlanning />);
        expect(igual.container.textContent).not.toMatch(/Os canais somam/);
    });

    it('Demanda e Funil não dizem que leem a meta: os canais e as taxas é que mandam', () => {
        montarPlano();
        const { container } = render(<CommercialPlanning />);
        expect(container.textContent).toMatch(/o que você digita nos canais/);
        expect(container.textContent).not.toMatch(/De onde vêm os números:\s*a meta de faturamento/);
        fireEvent.click(screen.getByRole('button', { name: '2. Funil de vendas' }));
        expect(screen.getByText('Quantas vendas, leads e vendedores os canais pedem.')).toBeTruthy();
        expect(container.textContent).toMatch(/os canais da aba 1 e as taxas que você digita aqui/);
    });

    it('Contratações: no Comercial o Funil faz a conta e o digitado só muda no "Usar"; e a coluna da equipe inteira tem legenda', () => {
        montarPlano();
        render(<CommercialPlanning />);
        fireEvent.click(screen.getByRole('button', { name: '3. Vendedores e contratações' }));
        expect(document.body.textContent).toMatch(/No departamento Comercial, o Funil faz a conta dos vendedores: \(leads \+ SQLs do ano\)/);
        expect(document.body.textContent).toMatch(/só muda quando você clica em "Usar"\. Nos outros departamentos vale o que você digita/);
        expect(screen.getByText('Custo da equipe inteira, para referência. No orçamento entra só a parte das novas contratações.')).toBeTruthy();
        expect(screen.getByRole('columnheader', { name: 'Custo da equipe inteira em um ano cheio (referência)' })).toBeTruthy();
    });

    it('Contratações: entra na folha a partir do mês de entrada, e só as novas contratações', () => {
        montarPlano();
        render(<CommercialPlanning />);
        fireEvent.click(screen.getByRole('button', { name: '3. Vendedores e contratações' }));
        expect(screen.getByText('Cada contratação entra na folha a partir do mês de entrada.')).toBeTruthy();
        expect(screen.getByText(/só as novas contratações/)).toBeTruthy();
        // A frase antiga dizia que o custo multiplicava o headcount final: não era o que a conta faz.
        expect(screen.queryByText(/Headcount Final \(Atuais \+ Contratações\)/)).toBeNull();
    });
});

describe('CommercialPlanning — aba da equipe', () => {
    beforeEach(() => { for (const k of Object.keys(planoFalso)) delete planoFalso[k]; });
    afterEach(cleanup);

    const montarEquipe = (modo = 'percentage', bonus = 5) => {
        montarPlano();
        Object.assign(planoFalso, {
            baseScenario: 'Conservador',
            anoPlano: 2027, anoBase: 2026,
            goals2026: { financeiras: { metaReceita: {} }, pessoas: { metaTurnover: 15, metaRoiTreinamento: 2, metaHeadcount: 0 } },
        });
        const mes = { jan: 1200000 };
        Object.assign(planoFalso.planData, {
            financialSheet: { receitaBruta: { values2025: mes } },
            scenariosInputMode: { Otimista: modo, Conservador: modo, Disruptivo: modo },
            analysis: { strategicScore: { total: 0 }, peopleAnalytics: { productivityGainFactor: bonus, projectedRevenue: 0 } },
            people: {
                headcount: { totalColaboradores: { jan: 100 }, desligamentosVoluntarios: { jan: 14 }, desligamentosInvoluntarios: { jan: 10 } },
                custos: { folhaTotalAnual: { jan: 1000000 } },
                treinamento: { investimentoTD: { jan: 20000 }, ganhoTreinamento: { jan: 20000 } },
            },
        });
    };
    const abrir = (onIrPara?: any, abaInicial?: string) => {
        render(<CommercialPlanning onIrPara={onIrPara} abaInicial={abaInicial} />);
        if (!abaInicial) fireEvent.click(screen.getByRole('button', { name: '6. Equipe: o que muda no resultado' }));
    };

    it('ao lado do custo anual por colaborador, o faturamento por pessoa no ano e por mês; sem equipe, pede a equipe', () => {
        montarEquipe();
        planoFalso.summary2025 = { ...planoFalso.summary2025, faturamentoPorPessoa: 416666.67 };
        const { unmount } = render(<CommercialPlanning abaInicial="people-analytics" />);
        const cartao = () => screen.getByText('Faturamento por pessoa').parentElement!.textContent;
        expect(cartao()).toContain(formatCurrency(416666.67));
        expect(cartao()).toContain(`${formatCurrency(416666.67 / 12)} por mês`);
        unmount();
        planoFalso.summary2025 = { ...planoFalso.summary2025, faturamentoPorPessoa: null };
        render(<CommercialPlanning abaInicial="people-analytics" />);
        expect(cartao()).toContain('informe a equipe em Coleta › Pessoas');
        expect(cartao()).not.toMatch(/NaN|Infinity/);
    });

    it('faturamento por pessoa: um número só, pela receita BRUTA (120 mil, não os 100 mil da líquida), no ano base e no plano', () => {
        montarEquipe();
        planoFalso.summary2025 = { ...planoFalso.summary2025, receitaTotal: 1000000, headcountMedio: 10, faturamentoPorPessoa: 120000 };
        render(<CommercialPlanning abaInicial="people-analytics" />);
        const cartao = (rotulo: string) => screen.getAllByText(rotulo)[0].parentElement!.textContent;
        expect(cartao('Faturamento por pessoa 2026')).toContain('R$ 120k');
        // Bônus de 5%: 126 mil no plano, no cartão da produtividade e na projeção pela equipe.
        expect(screen.getAllByText('Faturamento por pessoa 2027')).toHaveLength(2);
        expect(cartao('Faturamento por pessoa 2027')).toContain('R$ 126k');
        expect(document.body.textContent).not.toMatch(/Receita\/Colab/);
    });

    it('faturamento por pessoa sem equipe: "não informado", sem R$ 0', () => {
        montarEquipe();
        planoFalso.summary2025 = { ...planoFalso.summary2025, receitaTotal: 1000000, headcountMedio: 0, faturamentoPorPessoa: null };
        render(<CommercialPlanning abaInicial="people-analytics" />);
        const cartao = screen.getByText('Faturamento por pessoa 2026').parentElement!.textContent!;
        expect(cartao).toMatch(/não informado/i);
        expect(cartao).not.toContain('R$ 0');
    });

    it('o rótulo da aba mudou e a conta do bônus vem com os números do plano e o efeito em reais', () => {
        montarEquipe();
        abrir();
        expect(screen.queryByRole('button', { name: /People Analytics/ })).toBeNull();
        expect(screen.getByText(/Turnover: de 24% para a meta de 15%: soma 3 pontos/)).toBeTruthy();
        expect(screen.getByText(/ROI de treinamento: de 1x para a meta de 2x: soma 1,5 pontos/)).toBeTruthy();
        expect(screen.getByText(/Investimento em treinamento: 2% da folha: soma 0,5 ponto/)).toBeTruthy();
        expect(screen.getByText(/Total: 5 pontos/)).toBeTruthy();
        // 5 pontos sobre a receita do ano base (1.200.000) = R$ 60.000.
        expect(document.body.textContent).toMatch(/\+R\$\s?60\.000,00/);
    });

    it('a explicação antiga citava absenteísmo, que não entra na conta: agora diz o que entra', () => {
        montarEquipe();
        abrir();
        expect(document.body.textContent).not.toMatch(/redução de absenteismo/i);
        expect(document.body.textContent).toMatch(/redução do turnover, melhora do ROI de treinamento e investimento em treinamento sobre a folha/);
        expect(document.body.textContent).toMatch(/Absenteísmo[\s\S]*só uma meta: não entra na conta do bônus/);
    });

    it('cenário base em modo manual: diz que o bônus não muda a receita, sem mostrar reais', () => {
        montarEquipe('manual');
        abrir();
        expect(document.body.textContent).toMatch(/Neste cenário o bônus não muda a receita: o cenário está em modo manual/);
    });

    it('meta de turnover e de ROI vazias: diz a verdade, com atalho para Metas; turnover sem meta não soma', () => {
        montarEquipe();
        planoFalso.goals2026 = { financeiras: { metaReceita: {} }, pessoas: { metaTurnover: 0, metaRoiTreinamento: 0, metaHeadcount: 0 } };
        const irPara = vi.fn();
        render(<CommercialPlanning onIrPara={irPara} />);
        fireEvent.click(screen.getByRole('button', { name: '6. Equipe: o que muda no resultado' }));
        expect(document.body.textContent).toMatch(/Você ainda não definiu a meta de turnover \(ou ela está em 0%\): não soma pontos\. Para somar, digite a meta de verdade, por exemplo 10%\./);
        expect(document.body.textContent).toMatch(/Você ainda não definiu a meta de ROI\. A conta trata como meta 0x: o ROI de hoje \(1x\) soma 0,5 ponto/);
        fireEvent.click(screen.getByRole('button', { name: 'Definir as metas de pessoas' }));
        expect(irPara).toHaveBeenLastCalledWith('goal-setting');
    });

    it('abaInicial abre a aba pedida pelo atalho de outra tela', () => {
        montarEquipe();
        abrir(undefined, 'people-analytics');
        expect(screen.getByText(/Turnover: de 24%/)).toBeTruthy();
    });
});

describe('CommercialPlanning — números sem vírgula perdida e sem número inventado', () => {
    beforeEach(() => { for (const k of Object.keys(planoFalso)) delete planoFalso[k]; });
    afterEach(cleanup);

    const abrirDrivers = () => {
        render(<CommercialPlanning abaInicial="driver-based" />);
    };

    it('Importar do Funil grava 0,75% e R$ 1.234,56 com ponto decimal (antes "0,75" virava 0 e "1234,56" virava 1234)', () => {
        montarPlano();
        // 1.200 leads × 50% × 30% × 5% = 9 vendas; 11.111,04 ÷ 9 = 1.234,56 por venda.
        planoFalso.planData.commercialPlanning.demandPlanning.channels = [{ id: 'c1', name: 'Site', budget: 0, leads: 1200, expectedRevenue: 11111.04 }];
        planoFalso.planData.commercialPlanning.salesFunnel = { conversionRateLeadToMql: 50, conversionRateMqlToSql: 30, conversionRateSqlToSale: 5 };
        abrirDrivers();
        fireEvent.click(screen.getByRole('button', { name: /Importar do Funil/ }));
        const chamadas = planoFalso.updateDriverBasedPlanning.mock.calls;
        expect(chamadas).toContainEqual(['taxaConversao', 'jan', '0.75']);
        expect(chamadas).toContainEqual(['ticketMedio', 'jan', '1234.56']);
        expect(chamadas).toContainEqual(['leadsQualificados', 'jan', '100']);
        expect(chamadas.every(([, , v]: string[]) => !v.includes(','))).toBe(true);
    });

    it('Importar do Funil sem taxas, sem ticket e sem ano base: não grava conversão nem clientes inventados e diz o que falta', () => {
        montarPlano();
        planoFalso.planData.commercialPlanning.demandPlanning.channels = [{ id: 'c1', name: 'Site', budget: 0, leads: 1200, expectedRevenue: 0 }];
        abrirDrivers();
        fireEvent.click(screen.getByRole('button', { name: /Importar do Funil/ }));
        const metricas = planoFalso.updateDriverBasedPlanning.mock.calls.map((c: string[]) => c[0]);
        expect(metricas).not.toContain('taxaConversao');
        expect(metricas).not.toContain('clientesRecorrentes');
        expect(metricas).not.toContain('ticketMedio');
        expect(document.body.textContent).toMatch(/Falta informar: .*taxas de conversão do funil/);
    });

    it('Carregar o ano base grava a conversão de 0,75% e o ticket de R$ 2,50 sem perder decimais', () => {
        montarPlano();
        planoFalso.summary2025 = { ...planoFalso.summary2025, temBaseConversao: true, taxaConversaoLeadCliente: 0.75, ticketMedio: 2.5, monthlySummary: [] };
        abrirDrivers();
        fireEvent.click(screen.getByRole('button', { name: /Carregar/ }));
        const chamadas = planoFalso.updateDriverBasedPlanning.mock.calls;
        expect(chamadas).toContainEqual(['taxaConversao', 'jan', '0.75']);
        expect(chamadas).toContainEqual(['ticketMedio', 'jan', '2.5']);
    });

    it('Plano de Execução: LTV é o do ano base (pela retenção); sem ele, "falta informar" e nada de ticket × 12', () => {
        montarPlano();
        planoFalso.planData.commercialPlanning.demandPlanning.channels = [{ id: 'c1', name: 'Site', budget: 1000, leads: 100, expectedRevenue: 10000 }];
        planoFalso.planData.commercialPlanning.salesFunnel = { conversionRateLeadToMql: 100, conversionRateMqlToSql: 100, conversionRateSqlToSale: 10 };
        planoFalso.summary2025 = { ...planoFalso.summary2025, ltv: null };
        const { unmount } = render(<CommercialPlanning abaInicial="execution" />);
        const cartaoLtv = () => screen.getAllByText(/^LTV/)[0].parentElement!.textContent!;
        // ticket 1.000 × 12 = 12.000 seria o número inventado.
        expect(cartaoLtv()).not.toMatch(/12\s?mil|12k|12\.000/);
        expect(cartaoLtv()).toMatch(/falta informar/i);
        unmount();
        planoFalso.summary2025 = { ...planoFalso.summary2025, ltv: 5000 };
        render(<CommercialPlanning abaInicial="execution" />);
        expect(cartaoLtv()).toMatch(/5\s?mil|5k|5\.000/);
    });

    it('Plano de Execução: sem a taxa Lead > MQL, reuniões por dia diz "falta informar" (antes usava 30%)', () => {
        montarPlano();
        planoFalso.planData.commercialPlanning.demandPlanning.channels = [{ id: 'c1', name: 'Site', budget: 0, leads: 12000, expectedRevenue: 0 }];
        render(<CommercialPlanning abaInicial="execution" />);
        const reunioes = screen.getByText(/reuniões\/dia|reunioes\/dia/).parentElement!.textContent!;
        expect(reunioes).toMatch(/falta informar/i);
    });

    it('Funil sem atividades por vendedor: vendedores necessários diz "falta informar" e não zera o "Vai contratar" do Comercial', () => {
        montarPlano({ ...contratacao, department: 'Comercial', currentHeadcount: 2, newHires: 4 });
        planoFalso.planData.commercialPlanning.demandPlanning.channels = [{ id: 'c1', name: 'Site', budget: 0, leads: 1000, expectedRevenue: 0 }];
        planoFalso.planData.commercialPlanning.salesFunnel = { workingDays: 252 };
        render(<CommercialPlanning abaInicial="funnel" />);
        expect(planoFalso.updateHiringProjectionItem).not.toHaveBeenCalled();
        expect(document.body.textContent).toMatch(/Vendedores necessários[\s\S]*falta informar/i);
    });

    it('canais sem leads: o "Vai contratar" digitado no Comercial não é zerado', () => {
        montarPlano({ ...contratacao, department: 'Comercial', currentHeadcount: 2, newHires: 4 });
        planoFalso.planData.commercialPlanning.salesFunnel = { activitiesPerRep: 10, workingDays: 20 };
        render(<CommercialPlanning />);
        expect(planoFalso.updateHiringProjectionItem).not.toHaveBeenCalled();
    });
});

describe('CommercialPlanning — um dado, um lugar', () => {
    beforeEach(() => { for (const k of Object.keys(planoFalso)) delete planoFalso[k]; });
    afterEach(cleanup);
    const ANO = 2027;
    const totalDoCalendario = () => Object.values(diasUteisPorMes(ANO, undefined)).reduce((s, n) => s + n, 0);

    it('Funil: os dias úteis não se digitam; mostra o do Calendário, com atalho, e copia só no clique', () => {
        montarPlano();
        planoFalso.anoPlano = ANO;
        planoFalso.planData.commercialPlanning.salesFunnel = { workingDays: 220 };
        const irPara = vi.fn();
        render(<CommercialPlanning abaInicial="funnel" onIrPara={irPara} />);
        const total = totalDoCalendario();
        const bloco = screen.getByText(/Dias úteis em 2027/).parentElement!;
        expect(bloco.querySelector('input')).toBeNull();
        expect(bloco.textContent).toMatch(new RegExp(`O funil usa 220`));
        expect(bloco.textContent).toMatch(new RegExp(`o Calendário tem ${total}`));
        expect(planoFalso.updateCommercialPlanning).not.toHaveBeenCalled();
        fireEvent.click(screen.getByRole('button', { name: `Usar os ${total} do Calendário` }));
        expect(planoFalso.updateCommercialPlanning).toHaveBeenCalledWith('salesFunnel', 'workingDays', String(total));
        fireEvent.click(screen.getByRole('button', { name: 'Mudar no Calendário' }));
        expect(irPara).toHaveBeenCalledWith('calendario-economia');
    });

    it('Funil com os mesmos dias do Calendário: sem botão de copiar', () => {
        montarPlano();
        planoFalso.anoPlano = ANO;
        planoFalso.planData.commercialPlanning.salesFunnel = { workingDays: totalDoCalendario() };
        render(<CommercialPlanning abaInicial="funnel" />);
        expect(screen.queryByRole('button', { name: /Usar os \d+ do Calendário/ })).toBeNull();
    });

    it('Funil sem dias gravados: "falta informar", com o botão do Calendário', () => {
        montarPlano();
        planoFalso.anoPlano = ANO;
        render(<CommercialPlanning abaInicial="funnel" />);
        const bloco = screen.getByText(/Dias úteis em 2027/).parentElement!;
        expect(bloco.textContent).toMatch(/falta informar/i);
        expect(screen.getByRole('button', { name: `Usar os ${totalDoCalendario()} do Calendário` })).toBeTruthy();
    });

    it('Funil mostra no topo a comparação das metas com o funil', () => {
        montarPlano();
        render(<CommercialPlanning abaInicial="funnel" />);
        expect(screen.getByRole('region', { name: /Suas metas comerciais × o funil que o plano usa/ })).toBeTruthy();
    });

    it('Drivers dizem de onde vêm a conversão e o ticket, e que o mês a mês é opcional', () => {
        montarPlano();
        planoFalso.planData.commercialPlanning.demandPlanning.channels = [{ id: 'c1', name: 'Site', budget: 0, leads: 1200, expectedRevenue: 11111.04 }];
        planoFalso.planData.commercialPlanning.salesFunnel = { conversionRateLeadToMql: 50, conversionRateMqlToSql: 30, conversionRateSqlToSale: 5 };
        render(<CommercialPlanning abaInicial="driver-based" />);
        expect(document.body.textContent).toMatch(/conversão de 0,75% vem do Funil/);
        expect(document.body.textContent).toMatch(/ticket de R\$\s?1\.234,56 vem da Demanda/);
        expect(document.body.textContent).toMatch(/ajustar mês a mês é opcional/);
    });

    it('Contratações: com equipe na Coleta, mostra "vem da Coleta" e avisa quando os setores somam outro número', () => {
        montarPlano({ ...contratacao, currentHeadcount: 8 });
        planoFalso.summary2025 = { ...planoFalso.summary2025, headcountFinal: 10 };
        const irPara = vi.fn();
        render(<CommercialPlanning abaInicial="hiring" onIrPara={irPara} />);
        expect(document.body.textContent).toMatch(/Na Coleta › Pessoas estão 10 pessoas \(vem da Coleta\)/);
        expect(document.body.textContent).toMatch(/Aqui os setores somam 8; na Coleta estão 10: qual vale\?/);
        fireEvent.click(screen.getByRole('button', { name: 'Abrir Coleta › Pessoas' }));
        expect(irPara).toHaveBeenCalledWith('data-collection', 'people');
    });

    it('Contratações: setores somando o mesmo da Coleta, sem aviso; sem Coleta, sem a linha', () => {
        montarPlano({ ...contratacao, currentHeadcount: 10 });
        planoFalso.summary2025 = { ...planoFalso.summary2025, headcountFinal: 10 };
        const { unmount } = render(<CommercialPlanning abaInicial="hiring" />);
        expect(document.body.textContent).toMatch(/vem da Coleta/);
        expect(document.body.textContent).not.toMatch(/qual vale\?/);
        unmount();
        planoFalso.summary2025 = { ...planoFalso.summary2025, headcountFinal: 0 };
        render(<CommercialPlanning abaInicial="hiring" />);
        expect(document.body.textContent).not.toMatch(/vem da Coleta/);
    });
});

describe('CommercialPlanning — abas em ordem, cada uma dizendo o que fazer', () => {
    beforeEach(() => { for (const k of Object.keys(planoFalso)) delete planoFalso[k]; });
    afterEach(cleanup);

    const ABAS = ['1. De onde vêm os clientes', '2. Funil de vendas', '3. Vendedores e contratações', '4. Mês a mês', '5. Rotina do time', '6. Equipe: o que muda no resultado'];

    it('seis abas nesta ordem, com os rótulos novos', () => {
        montarPlano();
        render(<CommercialPlanning />);
        const nav = screen.getByRole('navigation', { name: 'Abas do Comercial e RH' });
        expect(Array.from(nav.querySelectorAll('button')).map(b => b.textContent)).toEqual(ABAS);
    });

    it('os ids internos continuam: o atalho de outra tela abre a aba certa', () => {
        montarPlano();
        for (const [id, rotulo] of [['demand', ABAS[0]], ['funnel', ABAS[1]], ['hiring', ABAS[2]], ['driver-based', ABAS[3]], ['execution', ABAS[4]], ['people-analytics', ABAS[5]]]) {
            const { unmount } = render(<CommercialPlanning abaInicial={id} />);
            expect(screen.getByRole('button', { name: rotulo }).getAttribute('aria-current')).toBe('page');
            unmount();
        }
    });

    it('a faixa "Como preencher": três passos que se digitam, um opcional e dois só de leitura; clicar abre a aba', () => {
        montarPlano();
        render(<CommercialPlanning />);
        const faixa = screen.getByRole('region', { name: 'Como preencher' });
        expect(faixa.textContent).toMatch(/1\. De onde vêm os clientes[\s\S]*você digita/);
        expect(faixa.textContent).toMatch(/4\. Mês a mês[\s\S]*opcional/);
        expect(faixa.textContent).toMatch(/5\. Rotina do time[\s\S]*só mostra/);
        fireEvent.click(within(faixa).getByRole('button', { name: /3\. Vendedores e contratações/ }));
        expect(screen.getByRole('button', { name: ABAS[2] }).getAttribute('aria-current')).toBe('page');
    });

    it('cada aba diz "O que você faz aqui" e "Para onde vai"', () => {
        montarPlano();
        for (const id of ['demand', 'funnel', 'hiring', 'driver-based', 'execution', 'people-analytics']) {
            const { unmount, container } = render(<CommercialPlanning abaInicial={id} />);
            expect(container.textContent).toMatch(/O que você faz aqui:/);
            expect(container.textContent).toMatch(/Para onde vai:/);
            unmount();
        }
    });

    it('sem palavras sem acento nem em inglês nas abas 1 a 5', () => {
        montarPlano();
        const PROIBIDAS = /\b(Necessarias?|Necessarios?|Medio|Diarias?|Diario|Execucao|Gestao|Projecao|[Cc]onversao|Reunioes|Reuniao|Ligacoes|Otimizacao|Sugestoes|botao|Historica|correlacao|Opcao|Eficiencia|Implicito|Referencia|voce|estrategia|Empresario|interacoes|objecoes|tecnicas|necessario|proximo|mes|Direcionador|Media|Driver-Based|Bottom-Up|Top-Down|Scorecard|Granular|Performance|lead-to-sale|Mkt|Follow-up|Roleplay|pitch|Saudavel|Atencao|Critico|analisara|sugerira|otimizacoes)\b|análise seu/;
        for (const id of ['demand', 'funnel', 'hiring', 'driver-based', 'execution']) {
            const { unmount, container } = render(<CommercialPlanning abaInicial={id} />);
            expect(container.textContent).not.toMatch(PROIBIDAS);
            unmount();
        }
    });
});

describe('CommercialPlanning — resumo que conecta', () => {
    beforeEach(() => { for (const k of Object.keys(planoFalso)) delete planoFalso[k]; });
    afterEach(cleanup);
    const mes12 = (v: number) => Object.fromEntries(MESES.map(m => [m, v]));
    const cartao = (rotulo: string) => within(screen.getByRole('region', { name: 'Resumo do Comercial' })).getByText(rotulo).parentElement!.textContent!;

    it('sem dado nenhum: os quatro cartões dizem "falta informar", sem R$ 0 nem NaN', () => {
        montarPlano();
        render(<CommercialPlanning />);
        for (const r of ['Meta de receita', 'O funil entrega', 'Falta explicar', 'Vendedores: tem / precisa']) {
            expect(cartao(r)).toMatch(/falta informar/i);
            expect(cartao(r)).not.toMatch(/NaN|Infinity/);
        }
    });

    it('com meta, receita do ano base e canais: os números são os da ponte da meta, com atalho para ela', () => {
        montarPlano({ ...contratacao, department: 'Comercial', currentHeadcount: 2, newHires: 3 });
        // Meta 1.200.000; ano base 600.000 (sem mercado, preço, perdidos nem produtividade); canais 400.000 → falta 200.000.
        planoFalso.goals2026 = { financeiras: { metaReceita: mes12(100000) }, pessoas: {} };
        planoFalso.planData.financialSheet = { receitaBruta: { values2025: mes12(50000) } };
        planoFalso.planData.commercialPlanning.demandPlanning.channels = [{ id: 'c1', name: 'Site', budget: 0, leads: 1000, expectedRevenue: 400000 }];
        planoFalso.planData.commercialPlanning.salesFunnel = { conversionRateLeadToMql: 10, conversionRateMqlToSql: 50, activitiesPerRep: 10.5, workingDays: 20 };
        const irPara = vi.fn();
        render(<CommercialPlanning onIrPara={irPara} />);
        expect(cartao('Meta de receita')).toMatch(/R\$\s?1\.200\.000,00/);
        expect(cartao('O funil entrega')).toMatch(/R\$\s?400\.000,00/);
        expect(cartao('Falta explicar')).toMatch(/R\$\s?200\.000,00/);
        // (1.000 leads + 50 SQL) ÷ (10,5 × 20) = 5 vendedores; tem 2 hoje.
        expect(cartao('Vendedores: tem / precisa')).toMatch(/2\s*\/\s*5/);
        fireEvent.click(within(screen.getByRole('region', { name: 'Resumo do Comercial' })).getByRole('button', { name: 'Ver de onde vem a receita' }));
        expect(irPara).toHaveBeenCalledWith('fechar-a-meta');
    });
});

describe('CommercialPlanning — cartão da meta e quadro de onde vem a receita', () => {
    beforeEach(() => { for (const k of Object.keys(planoFalso)) delete planoFalso[k]; });
    afterEach(cleanup);
    const cartaoMeta = (rotulo: string) => within(screen.getByRole('region', { name: 'Resumo do Comercial' })).getByText(rotulo).parentElement!.textContent!.replace(/\u00a0/g, ' ');
    const plano = (canais: number) => {
        montarPlano({ ...contratacao, department: 'Comercial' });
        planoFalso.goals2026 = { financeiras: { metaReceita: { jan: 26_000_000 } }, pessoas: {} };
        planoFalso.planData.financialSheet = { receitaBruta: { values2025: { jan: 20_000_000 } } };
        planoFalso.planData.commercialPlanning.demandPlanning.channels = canais > 0 ? [{ id: 'c1', name: 'Site', budget: 0, leads: 10, expectedRevenue: canais }] : [];
        planoFalso.anoPlano = 2027; planoFalso.anoBase = 2026;
    };

    it('passa da meta: rótulo, valor que passa e frase; atalho "Ver de onde vem a receita"', () => {
        plano(15_000_000);
        const irPara = vi.fn();
        render(<CommercialPlanning onIrPara={irPara} />);
        expect(cartaoMeta('Passa da meta')).toMatch(/R\$\s?9\.000\.000,00/);
        expect(cartaoMeta('Passa da meta')).toMatch(/os canais trazem mais do que a meta precisa/);
        fireEvent.click(screen.getByRole('button', { name: 'Ver de onde vem a receita' }));
        expect(irPara).toHaveBeenCalledWith('fechar-a-meta');
        // O quadro mora em Fechar a meta: aqui fica só a linha com o resultado e o atalho.
        expect(screen.queryByRole('heading', { name: 'De onde vem a receita de 2027' })).toBeNull();
        const resultado = within(screen.getByRole('region', { name: 'Resultado da meta' }));
        expect(resultado.getByText(/A soma passa da meta em R\$\s?9\.000\.000,00\./)).toBeTruthy();
        fireEvent.click(resultado.getByRole('button', { name: 'Fechar a meta' }));
        expect(irPara).toHaveBeenCalledWith('fechar-a-meta');
    });

    it('falta: valor e "falta para a meta"', () => {
        plano(0);
        render(<CommercialPlanning />);
        expect(within(screen.getByRole('region', { name: 'Resultado da meta' })).getByText(/Faltam R\$\s?6\.000\.000,00 para a meta\./)).toBeTruthy();
        expect(cartaoMeta('Falta explicar')).toMatch(/R\$\s?6\.000\.000,00/);
        expect(cartaoMeta('Falta explicar')).toMatch(/falta para a meta/);
    });

    it('zero: "Meta explicada"', () => {
        plano(6_000_000);
        render(<CommercialPlanning />);
        expect(within(screen.getByRole('region', { name: 'Resumo do Comercial' })).getAllByText('Meta explicada').length).toBeGreaterThan(0);
    });

    it('diferença de 50 mil (menos de 0,5% da meta): cartão e quadro dizem explicada', () => {
        plano(6_050_000);
        render(<CommercialPlanning />);
        expect(within(screen.getByRole('region', { name: 'Resumo do Comercial' })).getAllByText('Meta explicada').length).toBeGreaterThan(0);
        expect(screen.getByText('A meta está explicada.')).toBeTruthy();
    });

    it('aba 1 tem o complemento e a nota para quem não prospecta', () => {
        plano(15_000_000);
        render(<CommercialPlanning />);
        expect(document.body.textContent).toContain('A diferença vem de quem já é cliente: veja o quadro em Fechar a meta.');
        expect(document.body.textContent).toContain('Sua empresa não prospecta? Deixe os canais vazios');
    });

    it('a "equipe sustenta" do quadro é a mesma "Receita pela equipe" da aba 6', () => {
        plano(15_000_000);
        planoFalso.goals2026.pessoas = { metaHeadcount: 66 };
        planoFalso.summary2025.faturamentoPorPessoa = 416_666.67;
        planoFalso.planData.analysis = { peopleAnalytics: { productivityGainFactor: 1.9 } };
        // O quadro está em Fechar a meta: lido do mesmo plano, antes de abrir a aba 6.
        render(<DeOndeVemAReceita />);
        const quadro = within(screen.getByRole('region', { name: 'De onde vem a receita de 2027' })).getByText(/A equipe sustenta/).textContent!.replace(/\u00a0/g, ' ');
        const valor = quadro.match(/sustenta (R\$ [\d.,]+):/)![1];
        cleanup();
        render(<CommercialPlanning abaInicial="people-analytics" />);
        const aba6 = within(screen.getByRole('region', { name: 'Receita pela equipe' })).getByText('= Receita pela equipe').nextElementSibling!.textContent!.replace(/\u00a0/g, ' ');
        expect(aba6).toContain(valor);
    });
});

describe('CommercialPlanning — Equipe: o que muda no resultado, certa e curta', () => {
    beforeEach(() => { for (const k of Object.keys(planoFalso)) delete planoFalso[k]; });
    afterEach(cleanup);

    // 50 pessoas, turnover de 8,33%, custo por pessoa de R$ 124.000 no ano (75% = R$ 93.000 por saída).
    // Desligamentos lançados: o turnover de hoje (8,33%) conta como medido.
    const COLETA = { headcount: { totalColaboradores: { jan: 50 }, desligamentosVoluntarios: { jan: 4 } } };
    const montar = (pessoas: Record<string, unknown>, contratacoes: Record<string, any>[] = [{ id: 'h1', department: 'TI', currentHeadcount: 50, newHires: 0 }], people: Record<string, any> = COLETA) => {
        montarPlano();
        planoFalso.planData.hiringProjection = contratacoes;
        Object.assign(planoFalso, {
            baseScenario: 'Conservador', anoPlano: 2027, anoBase: 2026,
            goals2026: { financeiras: { metaReceita: {} }, pessoas },
            summary2025: { ...planoFalso.summary2025, turnoverPercent: 8.33, custoColaboradorAno: 124000, headcountFinal: 50, headcountMedio: 50, faturamentoPorPessoa: 100000, roiTreinamento: 1 },
        });
        Object.assign(planoFalso.planData, {
            financialSheet: { receitaBruta: { values2025: { jan: 20000000 } } },
            scenariosInputMode: { Otimista: 'percentage', Conservador: 'percentage', Disruptivo: 'percentage' },
            analysis: { strategicScore: { total: 0 }, peopleAnalytics: { productivityGainFactor: 1.9, projectedRevenue: 20400000 } },
            people,
        });
        render(<CommercialPlanning abaInicial="people-analytics" />);
    };

    it('meta de turnover MAIOR que hoje: "a meta é pior que hoje", custo a mais; nunca "redução" nem "economia"', () => {
        montar({ metaTurnover: 12, metaHeadcount: 0 });
        const texto = document.body.textContent!;
        expect(texto).toMatch(/A meta é pior que hoje \(12% contra 8,3%\): custo a mais de R\$\s?186\.000,00/);
        expect(texto).toMatch(/6 saídas × R\$\s?93\.000,00 = R\$\s?558\.000,00/);
        expect(texto).not.toMatch(/Redução de -|Economia estimada|economia/i);
    });

    it('meta de turnover MENOR que hoje: economia', () => {
        montar({ metaTurnover: 6, metaHeadcount: 0 });
        expect(document.body.textContent).toMatch(/A meta é melhor que hoje \(6% contra 8,3%\): economia de R\$\s?93\.000,00/);
    });

    it('meta de turnover vazia ou 0: "falta definir a meta de turnover"', () => {
        montar({ metaTurnover: 0, metaHeadcount: 0 });
        expect(document.body.textContent).toMatch(/Falta definir a meta de turnover/);
        expect(document.body.textContent).not.toMatch(/Redução de/);
    });

    it('receita pela equipe: faturamento por pessoa × pessoas do plano (hoje + contratações quando a meta está vazia)', () => {
        montar({ metaTurnover: 12, metaHeadcount: 0 }, [{ id: 'h1', department: 'TI', currentHeadcount: 40, newHires: 10 }]);
        const bloco = screen.getByRole('region', { name: 'Receita pela equipe' }).textContent!;
        // Bônus 1,9%: R$ 101.900 por pessoa × 50 = R$ 5.095.000.
        expect(bloco).toMatch(/50 pessoas/);
        expect(bloco).toMatch(/R\$\s?5\.095\.000,00/);
        expect(bloco).not.toMatch(/20,4M/);
        expect(bloco).toMatch(/hoje \+ contratações/);
    });

    it('receita pela equipe sem pessoas: "falta informar quantas pessoas a empresa terá", sem × 0', () => {
        // Sem setores e sem pessoas na Coleta (com a Coleta preenchida, o plano usaria a Coleta).
        montar({ metaTurnover: 12, metaHeadcount: 0 }, [], {});
        const bloco = screen.getByRole('region', { name: 'Receita pela equipe' }).textContent!;
        expect(bloco).toMatch(/Falta informar quantas pessoas a empresa terá/);
        expect(bloco).not.toMatch(/R\$/);
        // E o turnover também não tem sobre quem calcular.
        expect(document.body.textContent).toMatch(/Falta informar quantas pessoas a empresa terá/);
    });

    it('ROI de treinamento com meta vazia: "meta não definida", sem "0x" nem "retorna R$0"', () => {
        montar({ metaTurnover: 12, metaRoiTreinamento: 0, metaHeadcount: 0 });
        const texto = document.body.textContent!;
        expect(texto).toMatch(/ROI de treinamento[\s\S]*meta não definida/);
        expect(texto).not.toMatch(/retorna R\$\s?0|Meta 2027\s*0x/);
    });

    it('abre com as três frases e o quadro do bônus com a conta e o aviso de regra de referência', () => {
        montar({ metaTurnover: 6, metaHeadcount: 0 });
        const texto = document.body.textContent!;
        expect(texto).toMatch(/Mostra quanto custa perder gente e quanto cada pessoa fatura/);
        expect(texto).toMatch(/O que você faz aqui: nada: é só leitura\. As metas de pessoas se definem em Metas › Pessoas/);
        expect(texto).toMatch(/Para onde vai: orçamento: o bônus/);
        const quadro = screen.getByRole('region', { name: 'Bônus de produtividade' }).textContent!;
        // 1,9 ponto sobre R$ 20.000.000 de receita do ano base = R$ 380.000.
        expect(quadro).toMatch(/Isto soma \+1,9 pontos de crescimento \(\+R\$\s?380\.000,00\) ao seu orçamento/);
        expect(quadro).toMatch(/regra de referência do sistema, não é medição da sua empresa/);
    });

    it('sem palavras sem acento nem em inglês na aba da equipe', () => {
        montar({ metaTurnover: 12, metaHeadcount: 0 });
        expect(document.body.textContent).not.toMatch(/\b(Salario|Medio|Absenteismo|Gestao|Projecao|Referencia|Bonus|substituicao|salario|voce|projecao|Bottom-Up|Top-Down|Headcount)\b/);
    });
});

describe('CommercialPlanning — achados da revisão', () => {
    beforeEach(() => { for (const k of Object.keys(planoFalso)) delete planoFalso[k]; });
    afterEach(cleanup);

    it('Mês a mês com Funil e Demanda vazios: diz que a conversão e o ticket vieram do ano base', () => {
        montarPlano();
        planoFalso.summary2025 = { ...planoFalso.summary2025, temBaseConversao: true, taxaConversaoLeadCliente: 2, ticketMedio: 900 };
        render(<CommercialPlanning abaInicial="driver-based" />);
        expect(document.body.textContent).toMatch(/conversão de 2,00% veio do ano base \(o Funil está sem as taxas\)/);
        expect(document.body.textContent).toMatch(/ticket de R\$\s?900,00 veio do ano base \(a Demanda está sem receita esperada\)/);
        expect(document.body.textContent).not.toMatch(/vem do Funil/);
    });

    const equipe = (pessoas: Record<string, unknown>, contratacoes: Record<string, any>[], people: Record<string, any>, turnoverPercent: number, headcountMedio: number) => {
        montarPlano();
        planoFalso.planData.hiringProjection = contratacoes;
        Object.assign(planoFalso, {
            baseScenario: 'Conservador', anoPlano: 2027, anoBase: 2026,
            goals2026: { financeiras: { metaReceita: {} }, pessoas },
            summary2025: { ...planoFalso.summary2025, turnoverPercent, custoColaboradorAno: 124000, headcountFinal: 50, headcountMedio, faturamentoPorPessoa: 100000 },
        });
        Object.assign(planoFalso.planData, {
            financialSheet: { receitaBruta: { values2025: { jan: 1000000 } } },
            scenariosInputMode: { Conservador: 'percentage' },
            analysis: { peopleAnalytics: { productivityGainFactor: 0 } },
            people,
        });
        render(<CommercialPlanning abaInicial="people-analytics" />);
    };

    it('Coleta com 50 pessoas, meta vazia, um setor contratando 2 sem "hoje": o plano usa 52', () => {
        equipe({ metaTurnover: 12 }, [{ id: 'h', department: 'TI', currentHeadcount: null, newHires: 2 }],
            { headcount: { totalColaboradores: { dez: 50 }, desligamentosVoluntarios: { jan: 4 } } }, 8, 50);
        expect(screen.getByRole('region', { name: 'Receita pela equipe' }).textContent).toMatch(/52 pessoas/);
        expect(screen.getByRole('region', { name: 'Custo do turnover' }).textContent).toMatch(/Com 52 pessoas/);
    });

    it('turnover de hoje 0% medido (desligamentos lançados como 0) e meta 12%: a meta é pior, R$ 558.000 a mais', () => {
        equipe({ metaTurnover: 12 }, [{ id: 'h', department: 'TI', currentHeadcount: 50, newHires: 0 }],
            { headcount: { totalColaboradores: { dez: 50 }, desligamentosVoluntarios: { jan: 0 }, desligamentosInvoluntarios: { jan: 0 } } }, 0, 50);
        expect(screen.getByRole('region', { name: 'Custo do turnover' }).textContent)
            .toMatch(/A meta é pior que hoje \(12% contra 0%\): custo a mais de R\$\s?558\.000,00/);
    });

    it('sem desligamentos lançados: continua "falta informar" para comparar', () => {
        equipe({ metaTurnover: 12 }, [{ id: 'h', department: 'TI', currentHeadcount: 50, newHires: 0 }],
            { headcount: { totalColaboradores: { dez: 50 } } }, 0, 50);
        expect(screen.getByRole('region', { name: 'Custo do turnover' }).textContent).toMatch(/Falta informar os desligamentos de hoje/);
    });
});

describe('CommercialPlanning — Mês a mês: receita dos clientes de hoje + clientes novos', () => {
    beforeEach(() => { for (const k of Object.keys(planoFalso)) delete planoFalso[k]; });
    afterEach(cleanup);

    // Ano base de 1.200.000 (100 mil por mês); mercado 10% → clientes de hoje 1.320.000 no ano (110 mil por mês).
    // Canais: 1.200 leads × 50% × 40% × 50% = 120 vendas; 240.000 ÷ 120 = R$ 2.000 por venda → 240.000 de clientes novos.
    const comAnoBase = () => {
        montarPlano();
        planoFalso.planData.financialSheet = { receitaBruta: { values2025: Object.fromEntries(MESES.map(m => [m, 100000])) } };
        planoFalso.planData.marketAnalysis = { marketCompetition: { taxaCrescimentoMercado: 10 } };
        planoFalso.planData.commercialPlanning.demandPlanning.channels = [{ id: 'c1', name: 'Site', budget: 0, leads: 1200, expectedRevenue: 240000 }];
        planoFalso.planData.commercialPlanning.salesFunnel = { conversionRateLeadToMql: 50, conversionRateMqlToSql: 40, conversionRateSqlToSale: 50 };
    };

    it('antes do clique, mostra o que vai gravar e a receita projetada; nada é gravado', () => {
        comAnoBase();
        render(<CommercialPlanning abaInicial="driver-based" />);
        const proposta = screen.getByTestId('proposta-do-mes-a-mes').textContent!;
        expect(proposta).toMatch(/Receita dos clientes de hoje: R\$\s1\.320\.000,00 no ano/);
        expect(proposta).toMatch(/100 leads por mês, conversão de 10,00%, ticket de R\$\s2\.000,00/);
        expect(proposta).toMatch(/Receita projetada depois de importar: R\$\s1\.560\.000,00/);
        expect(planoFalso.updateDriverBasedPlanning).not.toHaveBeenCalled();
    });

    it('o clique grava a receita dos clientes de hoje nos 12 meses e não grava clientes recorrentes', () => {
        comAnoBase();
        planoFalso.summary2025 = { custoColaboradorAno: 0, monthlySummary: [], ticketMedio: 500, receitaTotal: 1200000 };
        render(<CommercialPlanning abaInicial="driver-based" />);
        fireEvent.click(screen.getByRole('button', { name: /Importar do Funil/ }));
        const chamadas = planoFalso.updateDriverBasedPlanning.mock.calls;
        expect(chamadas.filter((c: string[]) => c[0] === 'receitaDaBase')).toHaveLength(12);
        expect(chamadas).toContainEqual(['receitaDaBase', 'jan', '110000']);
        expect(chamadas).toContainEqual(['ticketMedio', 'jan', '2000']);
        expect(chamadas.map((c: string[]) => c[0])).not.toContain('clientesRecorrentes');
    });

    it('depois de gravado, a tabela soma o que foi anunciado e a linha nova é editável', () => {
        comAnoBase();
        const todo = (v: number) => Object.fromEntries(MESES.map(m => [m, v]));
        planoFalso.planData.commercialPlanning.driverBasedPlanning = {
            leadsQualificados: todo(100), taxaConversao: todo(10), clientesRecorrentes: todo(999), ticketMedio: todo(2000), receitaDaBase: todo(110000),
        };
        render(<CommercialPlanning abaInicial="driver-based" />);
        const linha = screen.getByText('(=) Receita projetada (R$)').closest('tr')!;
        expect(linha.textContent).toMatch(/1\.560\.000,00/);
        expect(document.body.textContent).toMatch(/os clientes recorrentes não entram na conta/);
        const campo = screen.getByLabelText('Receita dos clientes de hoje (R$): Janeiro');
        fireEvent.focus(campo);
        fireEvent.change(campo, { target: { value: '120000' } });
        fireEvent.blur(campo);
        expect(planoFalso.updateDriverBasedPlanning).toHaveBeenCalledWith('receitaDaBase', 'jan', '120000');
    });

    it('"Carregar o que foi" limpa a receita dos clientes de hoje: a tabela volta à conta do ano base, sem misturar', () => {
        comAnoBase();
        const todo = (v: number) => Object.fromEntries(MESES.map(m => [m, v]));
        planoFalso.planData.commercialPlanning.driverBasedPlanning = {
            leadsQualificados: todo(100), taxaConversao: todo(10), clientesRecorrentes: todo(50), ticketMedio: todo(2000), receitaDaBase: todo(110000),
        };
        planoFalso.summary2025 = { custoColaboradorAno: 0, monthlySummary: [], ticketMedio: 500, receitaTotal: 1200000 };
        planoFalso.anoBase = 2026;
        render(<CommercialPlanning abaInicial="driver-based" />);
        fireEvent.click(screen.getByRole('button', { name: /Carregar o que foi/ }));
        const limpezas = planoFalso.updateDriverBasedPlanning.mock.calls.filter((c: string[]) => c[0] === 'receitaDaBase');
        expect(limpezas).toHaveLength(12);
        expect(limpezas.every((c: string[]) => c[2] === '')).toBe(true);
    });

    it('"Carregar o que foi" em plano sem a linha nova não grava nada nela', () => {
        montarPlano();
        planoFalso.summary2025 = { custoColaboradorAno: 0, monthlySummary: [], ticketMedio: 500, receitaTotal: 1200000 };
        render(<CommercialPlanning abaInicial="driver-based" />);
        fireEvent.click(screen.getByRole('button', { name: /Carregar o que foi/ }));
        expect(planoFalso.updateDriverBasedPlanning.mock.calls.map((c: string[]) => c[0])).not.toContain('receitaDaBase');
    });

    it('plano antigo (sem a linha nova): a receita projetada é a de sempre', () => {
        montarPlano();
        const todo = (v: number) => Object.fromEntries(MESES.map(m => [m, v]));
        planoFalso.planData.commercialPlanning.driverBasedPlanning = {
            leadsQualificados: todo(100), taxaConversao: todo(10), clientesRecorrentes: todo(50), ticketMedio: todo(1000),
        };
        render(<CommercialPlanning abaInicial="driver-based" />);
        expect(screen.getByText('(=) Receita projetada (R$)').closest('tr')!.textContent).toMatch(/720\.000,00/);
        expect(screen.getByTestId('proposta-do-mes-a-mes').textContent).toMatch(/Receita dos clientes de hoje: nada \(falta a receita do ano base\)/);
    });
});

describe('CommercialPlanning — guia de preenchimento', () => {
    beforeEach(() => { for (const k of Object.keys(planoFalso)) delete planoFalso[k]; });
    afterEach(cleanup);

    it('todo ponto do roteiro existe na tela', async () => {
        const { roteiroDoComercial } = await import('../guia/roteiros/commercial-planning');
        const { alvosQueFaltam, abrirOQueOPassoPede } = await import('../guia/alvos');
        montarPlano({ ...contratacao, department: 'Comercial' });
        Object.assign(planoFalso, {
            baseScenario: 'Conservador', anoPlano: 2027, anoBase: 2026,
            goals2026: { financeiras: { metaReceita: { jan: 1500000 } }, pessoas: { metaTurnover: 15, metaRoiTreinamento: 2, metaHeadcount: 0 } },
        });
        Object.assign(planoFalso.planData, {
            financialSheet: { receitaBruta: { values2025: { jan: 1200000 } } },
            scenariosInputMode: { Otimista: 'percentage', Conservador: 'percentage', Disruptivo: 'percentage' },
            analysis: { strategicScore: { total: 0 }, peopleAnalytics: { productivityGainFactor: 5, projectedRevenue: 0 } },
            people: {
                headcount: { totalColaboradores: { jan: 100 }, desligamentosVoluntarios: { jan: 14 }, desligamentosInvoluntarios: { jan: 10 } },
                custos: { folhaTotalAnual: { jan: 1000000 } },
                treinamento: { investimentoTD: { jan: 20000 }, ganhoTreinamento: { jan: 20000 } },
            },
        });
        planoFalso.planData.commercialPlanning.demandPlanning.channels = [{ id: 'c1', name: 'Site', budget: 1000, leads: 1000, expectedRevenue: 50000 }];
        planoFalso.planData.commercialPlanning.salesFunnel = { conversionRateLeadToMql: 10, conversionRateMqlToSql: 50, conversionRateSqlToSale: 20, activitiesPerRep: 10.5, workingDays: 20, rampUpTime: 0 };
        const { container } = render(<CommercialPlanning />);
        expect(roteiroDoComercial.passos.length).toBeGreaterThanOrEqual(15);
        // A troca de aba só aparece depois que o React redesenha: cada passo é conferido com a aba dele já aberta.
        const faltam = roteiroDoComercial.passos.flatMap(passo => {
            act(() => { abrirOQueOPassoPede(passo, container); });
            return alvosQueFaltam({ ...roteiroDoComercial, passos: [passo] }, container);
        });
        expect(faltam).toEqual([]);
        // O guia só abre abas: nenhum passo fez a tela gravar, apagar, importar ou chamar a IA.
        for (const [nome, fn] of Object.entries(planoFalso)) if (vi.isMockFunction(fn)) expect(fn, nome).not.toHaveBeenCalled();
    });
});
