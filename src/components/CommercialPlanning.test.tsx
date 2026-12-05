import React from 'react';
import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';

const { planoFalso } = vi.hoisted(() => ({ planoFalso: {} as any }));

vi.mock('../hooks/usePlanData', () => ({ usePlan: () => planoFalso }));

import CommercialPlanning from './CommercialPlanning';
import { diasUteisPorMes } from '../utils/calculos/calendario';

// "TI" e não "Comercial": o ajuste automático do newHires só mexe no departamento Comercial.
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
    fireEvent.click(screen.getByRole('button', { name: '4. Contratacoes' }));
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

// 1.000 leads; 10 atividades × 20 dias = 200 por vendedor; 2 atuais cobrem 400 → faltam 3 (repsNeeded 5).
const comFunil = (newHires: number) => {
    montarPlano({ ...contratacao, department: 'Comercial', currentHeadcount: 2, newHires });
    planoFalso.planData.commercialPlanning.demandPlanning.channels = [{ id: 'c1', name: 'Site', budget: 0, leads: 1000, expectedRevenue: 0 }];
    planoFalso.planData.commercialPlanning.salesFunnel = { activitiesPerRep: 10, workingDays: 20, rampUpTime: 0 };
    render(<CommercialPlanning />);
};

describe('CommercialPlanning — ajuste automático das contratações do Comercial', () => {
    beforeEach(() => { for (const k of Object.keys(planoFalso)) delete planoFalso[k]; });
    afterEach(cleanup);

    it('newHires diferente do necessário: ajusta uma vez para 3', () => {
        comFunil(1);
        expect(planoFalso.updateHiringProjectionItem).toHaveBeenCalledTimes(1);
        expect(planoFalso.updateHiringProjectionItem).toHaveBeenCalledWith('h1', 'newHires', '3');
    });

    it('newHires já igual ao necessário: não chama', () => {
        comFunil(3);
        expect(planoFalso.updateHiringProjectionItem).not.toHaveBeenCalled();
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
        fireEvent.click(screen.getByRole('button', { name: '3. Plano de Execução' }));
        expect(screen.getByText('O que os canais e o funil planejam, dividido por mês, semana e dia.')).toBeTruthy();
        expect(screen.getByText(new RegExp(`A conta usa ${total} dias úteis no ano, os do Calendário de ${ANO}\\.`))).toBeTruthy();
        expect(screen.getByText(/O campo do Funil de Vendas \(220\) continua valendo para as contas do funil\./)).toBeTruthy();
        expect(screen.getByText(/não muda o orçamento/)).toBeTruthy();
        fireEvent.click(screen.getByRole('button', { name: 'Abrir Calendário e economia' }));
        expect(irPara).toHaveBeenCalledWith('calendario-economia');
        // O atalho para mudar os dias troca de aba aqui mesmo.
        fireEvent.click(screen.getByRole('button', { name: 'Mudar os dias úteis no Funil de Vendas' }));
        expect(screen.getByText(/Dias Uteis em/)).toBeTruthy();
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
        fireEvent.click(screen.getByRole('button', { name: '3. Plano de Execução' }));
        expect(screen.getByText(new RegExp(`A conta usa ${total} dias úteis no ano`))).toBeTruthy();
        // Contatos por dia = 1.000 por mês ÷ (total ÷ 12).
        const contatos = screen.getByText('contatos/dia').previousElementSibling as HTMLElement;
        expect(contatos.textContent).toBe(String(Math.ceil(1000 / (total / 12))));
    });

    it('Plano de Execução sem ano válido (calendário dá 0 dias): cai em 252, nunca divide por zero', () => {
        montarPlano();
        render(<CommercialPlanning />);
        fireEvent.click(screen.getByRole('button', { name: '3. Plano de Execução' }));
        expect(screen.getByText(/usa 252 dias úteis no ano/)).toBeTruthy();
    });

    const mes12 = (v: number) => Object.fromEntries(['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'].map(m => [m, v]));

    it('canais x meta: mostra a diferença nas abas Demanda, Funil e Plano de Execução, com atalho para Metas; sem diferença ou sem meta, nada', () => {
        montarPlano();
        planoFalso.planData.commercialPlanning.demandPlanning.channels = [{ id: 'c1', name: 'Site', budget: 0, leads: 0, expectedRevenue: 500000 }];
        planoFalso.goals2026 = { financeiras: { metaReceita: mes12(100000) }, pessoas: {} };
        const irPara = vi.fn();
        const { container } = render(<CommercialPlanning onIrPara={irPara} />);
        for (const aba of [null, '2. Funil de Vendas', '3. Plano de Execução']) {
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
        fireEvent.click(screen.getByRole('button', { name: '2. Funil de Vendas' }));
        expect(screen.getByText('Quantas vendas, leads e vendedores os canais pedem.')).toBeTruthy();
        expect(container.textContent).toMatch(/os canais da aba Demanda e as taxas que você digita aqui/);
    });

    it('Contratações: no Comercial vale o cálculo do Funil; nos outros, o digitado; e a coluna Budget Total tem legenda', () => {
        montarPlano();
        render(<CommercialPlanning />);
        fireEvent.click(screen.getByRole('button', { name: '4. Contratacoes' }));
        expect(document.body.textContent).toMatch(/No departamento Comercial, as novas contratações vêm do Funil/);
        expect(document.body.textContent).toMatch(/substitui o que você digitar\. Nos outros departamentos vale o que você digita/);
        expect(screen.getByText('Custo da equipe inteira, para referência. No orçamento entra só a parte das novas contratações.')).toBeTruthy();
        expect(screen.getByRole('columnheader', { name: 'Budget Total R$' })).toBeTruthy();
    });

    it('Contratações: entra na folha a partir do mês de entrada, e só as novas contratações', () => {
        montarPlano();
        render(<CommercialPlanning />);
        fireEvent.click(screen.getByRole('button', { name: '4. Contratacoes' }));
        expect(screen.getByText('Cada contratação entra na folha a partir do mês de entrada.')).toBeTruthy();
        expect(screen.getByText(/só pelas novas contratações/)).toBeTruthy();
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
        if (!abaInicial) fireEvent.click(screen.getByRole('button', { name: '5. Equipe: o que muda no resultado' }));
    };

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
        expect(document.body.textContent).toMatch(/Absenteismo[\s\S]*só uma meta: não entra na conta do bônus/);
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
        fireEvent.click(screen.getByRole('button', { name: '5. Equipe: o que muda no resultado' }));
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
