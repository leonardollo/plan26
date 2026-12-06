import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';

const { planoFalso } = vi.hoisted(() => ({ planoFalso: {} as any }));
vi.mock('../hooks/usePlanData', () => ({ usePlan: () => planoFalso }));

import RitmoDiario from './RitmoDiario';
import { formatCurrency as moeda } from '../utils/formatters';

// O Testing Library troca o espaço fixo do Intl por espaço comum no texto da tela.
const formatCurrency = (v: number) => moeda(v).replace(/ /g, ' ');

const projecao = (receita: Record<string, number>) => ({ receitaBruta: receita, customCustosFixos: [], customCustosVariaveis: [] });

function usar(o: { meta?: Record<string, number>; orcamento?: Record<string, number>; tracking?: any; ticket?: number | null; conversao?: number | null; vendedores?: number; calendario?: any } = {}) {
    Object.keys(planoFalso).forEach(k => delete planoFalso[k]);
    Object.assign(planoFalso, {
        anoPlano: 2027,
        planData: {
            calendario: o.calendario,
            // Ticket por venda e conversão lead→venda vêm do funil (100% × 100% × conversão).
            commercialPlanning: { salesFunnel: {
                workingDays: 252, conversionRateLeadToMql: 100, conversionRateMqlToSql: 100,
                conversionRateSqlToSale: o.conversao === undefined ? 20 : (o.conversao ?? 0),
                avgTicket: o.ticket === undefined ? 1000 : (o.ticket ?? 0),
            } },
            hiringProjection: o.vendedores ? [{ department: 'Comercial', currentHeadcount: o.vendedores, newHires: 0 }] : [],
        },
        goals2026: {
            financeiras: { metaReceita: o.meta ?? { jan: 132000, abr: 132000 } },
            // As metas comerciais (ticket por cliente ao mês) não entram no ritmo: valores diferentes de propósito.
            comerciais: { metaNumClientes: {}, metaTicketMedio: 9999, metaTaxaConversao: 50 },
        },
        scenarios2026: { Conservador: { growthPercentage: 0, projection: projecao(o.orcamento ?? { fev: 84000 }) } },
        baseScenario: 'Conservador',
        tracking2026: o.tracking ?? { jan: { receitaRealizada: 80000, custosRealizados: 0, despesasRealizadas: 0, analysisText: null } },
        updateCalendario: vi.fn(),
        updateCommercialPlanning: vi.fn(),
        updateInflation: vi.fn(),
    });
}

const linha = (mes: string) => {
    const tabela = screen.getByRole('table', { name: 'Ritmo de cada mês' });
    const tr = within(tabela).getAllByRole('row').find(r => r.querySelector('th')?.textContent === mes);
    if (!tr) throw new Error(`sem a linha ${mes}`);
    return within(tr);
};

afterEach(cleanup);

describe('RitmoDiario — tabela', () => {
    it('o título é o rótulo do menu, com a faixa dos passos no topo', () => {
        usar();
        render(<RitmoDiario hoje={new Date(2026, 11, 3)} />);
        expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('4. Ritmo por dia');
        expect(screen.getByRole('navigation', { name: 'Passos da execução' }).querySelector('[aria-current="step"]')?.textContent).toBe('4Ritmo por dia');
    });

    it('exemplo da spec: abril de 2027 (21 dias úteis), meta 132.000, 8 h', () => {
        usar({ vendedores: 3 });
        render(<RitmoDiario hoje={new Date(2026, 11, 3)} />);
        const abril = linha('Abril');
        expect(abril.getByText(formatCurrency(132000))).toBeTruthy();
        expect(abril.getByText('meta')).toBeTruthy();
        expect(abril.getByText('21')).toBeTruthy();
        expect(abril.getByText(formatCurrency(6285.714285))).toBeTruthy();
        expect(abril.getByText(formatCurrency(785.714285))).toBeTruthy();
        expect(abril.getByText('6,29')).toBeTruthy();
        expect(abril.getByText('31,43')).toBeTruthy();
        expect(abril.getByText(formatCurrency(2095.238))).toBeTruthy();
    });

    it('mês sem meta usa o orçamento e diz isso; sem os dois, pede a meta', () => {
        usar();
        const onIrPara = vi.fn();
        render(<RitmoDiario hoje={new Date(2026, 11, 3)} onIrPara={onIrPara} />);
        const fevereiro = linha('Fevereiro');
        expect(fevereiro.getByText('orçamento')).toBeTruthy();
        expect(fevereiro.getByText(formatCurrency(84000 / 20))).toBeTruthy();
        expect(linha('Março').getByText('sem meta')).toBeTruthy();
        fireEvent.click(screen.getAllByRole('button', { name: 'Definir a meta' })[0]);
        expect(onIrPara).toHaveBeenCalledWith('goal-setting');
    });

    it('total do ano: divide só pelos dias úteis dos meses com alvo (348.000 ÷ 61 = 5.704,92)', () => {
        usar();
        render(<RitmoDiario hoje={new Date(2026, 11, 3)} />);
        const total = linha('Ano');
        expect(total.getByText(formatCurrency(132000 + 84000 + 132000))).toBeTruthy();
        expect(total.getByText('61')).toBeTruthy();
        expect(total.getByText(formatCurrency(348000 / 61))).toBeTruthy();
        expect(total.getByText('3 de 12 meses com alvo')).toBeTruthy();
    });

    it('todos os meses com alvo: sem a frase de meses', () => {
        usar({ meta: Object.fromEntries(['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'].map(m => [m, 1000])) });
        render(<RitmoDiario hoje={new Date(2026, 11, 3)} />);
        expect(linha('Ano').getByText('254')).toBeTruthy();
        expect(screen.queryByText(/de 12 meses com alvo/)).toBeNull();
    });

    it('sem ticket por venda e conversão do funil, e sem time: "—" e atalhos para o planejamento comercial', () => {
        usar({ ticket: null, conversao: null });
        const onIrPara = vi.fn();
        render(<RitmoDiario hoje={new Date(2026, 11, 3)} onIrPara={onIrPara} />);
        expect(screen.getByText(/Para ver vendas e leads por dia, informe o ticket por venda e a conversão no planejamento comercial/)).toBeTruthy();
        fireEvent.click(screen.getByRole('button', { name: 'Informar ticket e conversão' }));
        expect(onIrPara).toHaveBeenCalledWith('commercial-planning');
        fireEvent.click(screen.getByRole('button', { name: 'Informar o time comercial' }));
        expect(onIrPara).toHaveBeenCalledTimes(2);
        // Vendas, leads, R$ por vendedor e atendimentos por vendedor.
        expect(linha('Abril').getAllByText('—').length).toBe(4);
    });

    it('atendimentos por vendedor por dia: leads do dia ÷ vendedores (31,43 ÷ 3 = 10,48)', () => {
        usar({ vendedores: 3 });
        render(<RitmoDiario hoje={new Date(2026, 11, 3)} />);
        expect(screen.getByRole('columnheader', { name: 'Atendimentos por vendedor por dia' })).toBeTruthy();
        expect(linha('Abril').getByText('10,48')).toBeTruthy();
    });

    it('linha "Ano": atendimentos por vendedor = leads do ano por dia ÷ vendedores (348.000 ÷ 61 ÷ 1.000 ÷ 20% ÷ 3 = 9,51)', () => {
        usar({ vendedores: 3 });
        render(<RitmoDiario hoje={new Date(2026, 11, 3)} />);
        const ano = linha('Ano');
        expect(ano.getByText('28,52')).toBeTruthy();
        expect(ano.getByText('9,51')).toBeTruthy();
    });

    it('sem vendedores: coluna vazia com o motivo e atalho para Comercial e RH', () => {
        usar();
        const onIrPara = vi.fn();
        render(<RitmoDiario hoje={new Date(2026, 11, 3)} onIrPara={onIrPara} />);
        expect(screen.getByText(/Para ver os atendimentos por vendedor por dia, informe os vendedores em Comercial e RH/)).toBeTruthy();
        // O atalho é o mesmo do aviso do time comercial: um botão só para o mesmo lugar.
        fireEvent.click(screen.getByRole('button', { name: 'Informar o time comercial' }));
        expect(onIrPara).toHaveBeenCalledWith('commercial-planning');
        expect(screen.queryByText(/NaN|Infinity/)).toBeNull();
    });

    it('com vendedores e sem leads: diz que a coluna depende dos leads', () => {
        usar({ vendedores: 3, conversao: null });
        render(<RitmoDiario hoje={new Date(2026, 11, 3)} />);
        expect(screen.getByText(/Sem leads por dia, não há atendimentos por vendedor/)).toBeTruthy();
        expect(screen.queryByText(/informe os vendedores em Comercial e RH/)).toBeNull();
    });

    it('segue as horas e os dias do calendário do plano', () => {
        usar({ calendario: { diasPorSemana: 5, horasPorDia: 10, contarPontosFacultativos: false, datas: [] } });
        render(<RitmoDiario hoje={new Date(2026, 11, 3)} />);
        expect(linha('Abril').getByText(formatCurrency(628.5714))).toBeTruthy();
    });

    it('nenhuma gravação ao montar', () => {
        usar();
        render(<RitmoDiario hoje={new Date(2027, 0, 22)} />);
        expect(planoFalso.updateCalendario).not.toHaveBeenCalled();
        expect(planoFalso.updateCommercialPlanning).not.toHaveBeenCalled();
        expect(planoFalso.updateInflation).not.toHaveBeenCalled();
    });
});

describe('RitmoDiario — cartão do mês', () => {
    it('no ano do plano: faltam R$ 52.000 em 6 dias úteis (sexta 22/1/2027)', () => {
        usar();
        render(<RitmoDiario hoje={new Date(2027, 0, 22, 9)} />);
        const cartao = within(screen.getByRole('region', { name: 'Este mês' }));
        expect(cartao.getByText(`Faltam ${formatCurrency(52000)} em 6 dias úteis: ${formatCurrency(52000 / 6)} por dia.`)).toBeTruthy();
    });

    it('depois do último dia útil: não divide por zero', () => {
        usar();
        render(<RitmoDiario hoje={new Date(2027, 0, 30)} />);
        const cartao = within(screen.getByRole('region', { name: 'Este mês' }));
        expect(cartao.getByText(`Faltam ${formatCurrency(52000)} e não há mais dias úteis em janeiro.`)).toBeTruthy();
    });

    it('meta do mês já batida', () => {
        usar({ tracking: { jan: { receitaRealizada: 150000, custosRealizados: 0, despesasRealizadas: 0, analysisText: null } } });
        render(<RitmoDiario hoje={new Date(2027, 0, 22)} />);
        expect(within(screen.getByRole('region', { name: 'Este mês' })).getByText('Meta de janeiro já batida.')).toBeTruthy();
    });

    it('fora do ano do plano: o primeiro mês', () => {
        usar();
        render(<RitmoDiario hoje={new Date(2026, 11, 3)} />);
        const cartao = within(screen.getByRole('region', { name: 'Primeiro mês do plano' }));
        expect(cartao.getByText(`Janeiro: ${formatCurrency(132000)} em 20 dias úteis: ${formatCurrency(6600)} por dia.`)).toBeTruthy();
    });
});
