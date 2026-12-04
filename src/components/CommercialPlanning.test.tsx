import React from 'react';
import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';

const { planoFalso } = vi.hoisted(() => ({ planoFalso: {} as any }));

vi.mock('../hooks/usePlanData', () => ({ usePlan: () => planoFalso }));

import CommercialPlanning from './CommercialPlanning';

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
        expect(screen.getByText('Como a meta vira leads, vendas e verba.')).toBeTruthy();
        expect(screen.getByText(/a verba dos canais vira o marketing do orçamento, no cenário em modo meta/)).toBeTruthy();
        fireEvent.click(screen.getByRole('button', { name: 'Ver Cenários' }));
        expect(irPara).toHaveBeenCalledWith('scenario-planning');
    });

    it('Plano de Execução: diz quantos dias úteis usa e de onde vêm; o Calendário não alimenta esta aba', () => {
        montarPlano();
        planoFalso.planData.commercialPlanning.salesFunnel = { workingDays: 220 };
        const irPara = vi.fn();
        render(<CommercialPlanning onIrPara={irPara} />);
        fireEvent.click(screen.getByRole('button', { name: '3. Plano de Execução' }));
        expect(screen.getByText('A meta dividida por semana e por dia.')).toBeTruthy();
        expect(screen.getByText(/usa 220 dias úteis no ano/)).toBeTruthy();
        expect(screen.getByText(/não muda o orçamento/)).toBeTruthy();
        fireEvent.click(screen.getByRole('button', { name: 'Abrir Calendário e economia' }));
        expect(irPara).toHaveBeenCalledWith('calendario-economia');
        // O atalho para mudar os dias troca de aba aqui mesmo.
        fireEvent.click(screen.getByRole('button', { name: 'Mudar os dias úteis no Funil de Vendas' }));
        expect(screen.getByText(/Dias Uteis em/)).toBeTruthy();
    });

    it('Plano de Execução sem dias úteis digitados: usa 252, o mesmo número da conta', () => {
        montarPlano();
        render(<CommercialPlanning />);
        fireEvent.click(screen.getByRole('button', { name: '3. Plano de Execução' }));
        expect(screen.getByText(/usa 252 dias úteis no ano/)).toBeTruthy();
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

    it('abaInicial abre a aba pedida pelo atalho de outra tela', () => {
        montarEquipe();
        abrir(undefined, 'people-analytics');
        expect(screen.getByText(/Turnover: de 24%/)).toBeTruthy();
    });
});
