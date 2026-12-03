import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';

const { planoFalso } = vi.hoisted(() => ({ planoFalso: {} as any }));
vi.mock('../../hooks/usePlanData', () => ({ usePlan: () => planoFalso }));

import DescidaDaMeta from './DescidaDaMeta';
import { formatCurrency as moeda } from '../../utils/formatters';
import { planoDeTeste } from './planoDeTeste.test.apoio';

// O Testing Library troca o espaço fixo do Intl por espaço comum no texto da tela.
const formatCurrency = (v: number) => moeda(v).replace(/ /g, ' ');

// Ponte do plano de teste sem clientes novos: 1,284 mi; meta 1,5 mi → 216 mil de receita nova.
const comercialCompleto = (o: Record<string, any> = {}) => ({
    // Ticket por venda do funil: 144.000 ÷ (8.000 leads × 2%) = 900. O ticket dos Drivers não entra.
    driverBasedPlanning: { leadsQualificados: { jan: 90 }, taxaConversao: { jan: 20 }, clientesRecorrentes: {}, ticketMedio: { jan: 5 } },
    demandPlanning: { analysis: '', channels: [{ id: 'a', name: 'Google', budget: 120000, leads: 8000, expectedRevenue: 144000 }] },
    salesFunnel: { conversionRateLeadToMql: 10, conversionRateMqlToSql: 50, conversionRateSqlToSale: 40, activitiesPerRep: 20, workingDays: 252 },
    ...o,
});
function usar(planData: Record<string, any> = {}, extra: Record<string, any> = {}) {
    Object.keys(planoFalso).forEach(k => delete planoFalso[k]);
    Object.assign(planoFalso, planoDeTeste({
        planData: {
            commercialPlanning: comercialCompleto(),
            hiringProjection: [{ id: 'h', department: 'Comercial', currentHeadcount: 2, newHires: 0, avgAnnualCost: 0 }],
            ...planData,
        },
        ...extra,
    }));
}
const linhaDe = (rotulo: string) => screen.getByText(rotulo).closest('tr') as HTMLElement;

afterEach(cleanup);

describe('DescidaDaMeta', () => {
    it('uma linha por área com necessário, planejado e falta', () => {
        usar();
        render(<DescidaDaMeta cenario="Conservador" />);
        const receita = within(linhaDe('Receita de clientes novos'));
        expect(receita.getByText(formatCurrency(216000))).toBeTruthy();
        expect(receita.getByText(formatCurrency(144000))).toBeTruthy();
        expect(receita.getByText(formatCurrency(72000))).toBeTruthy();
        const vendas = within(linhaDe('Vendas no ano'));
        expect(vendas.getByText('240')).toBeTruthy();
        expect(vendas.getByText('160')).toBeTruthy();
        expect(vendas.getByText('80')).toBeTruthy();
        expect(within(linhaDe('Leads no ano')).getByText('12.000')).toBeTruthy();
        expect(within(linhaDe('Verba de marketing')).getByText(formatCurrency(60000))).toBeTruthy();
        const vendedores = within(linhaDe('Vendedores'));
        expect(vendedores.getByText('3')).toBeTruthy();
        expect(vendedores.getByText('1')).toBeTruthy();
        expect(screen.getByText('Os números planejados vêm de Comercial e RH. Ajuste lá, ou reveja a meta.')).toBeTruthy();
    });

    it('falta em vermelho; sem falta, "ok" em verde', () => {
        usar({ hiringProjection: [{ id: 'h', department: 'comercial', currentHeadcount: 5, newHires: 0, avgAnnualCost: 0 }] });
        render(<DescidaDaMeta cenario="Conservador" />);
        expect(within(linhaDe('Leads no ano')).getByText('4.000').className).toMatch(/red/);
        const ok = within(linhaDe('Vendedores')).getByText('ok');
        expect(ok.className).toMatch(/emerald/);
    });

    it('sem ticket: "preencher" com o que falta, e o link leva a Comercial e RH', () => {
        usar({ commercialPlanning: comercialCompleto({ demandPlanning: { analysis: '', channels: [] } }) });
        const onIrPara = vi.fn();
        render(<DescidaDaMeta cenario="Conservador" onIrPara={onIrPara} />);
        const vendas = within(linhaDe('Vendas no ano'));
        expect(vendas.getByText(/receita esperada e os leads dos canais, e as taxas do funil/)).toBeTruthy();
        fireEvent.click(vendas.getByRole('button', { name: /preencher/ }));
        expect(onIrPara).toHaveBeenCalledWith('commercial-planning');
        expect(screen.getAllByRole('button', { name: /preencher/ })).toHaveLength(4);
    });

    it('sem meta ativa: o cartão não aparece', () => {
        usar({}, { goals2026: { inflacaoPrevista: 0, financeiras: { metaReceita: {}, metaMargemEbitda: 0, metaLucroLiquido: 0 } } });
        const { container } = render(<DescidaDaMeta cenario="Conservador" />);
        expect(container.innerHTML).toBe('');
    });

    it('cenário em %: o cartão não aparece', () => {
        usar();
        const { container } = render(<DescidaDaMeta cenario="Otimista" />);
        expect(container.innerHTML).toBe('');
    });

    it('plano de cliente aberto pelo admin: fala "a meta do plano"', () => {
        usar({}, { planoDeCliente: { id: 'x', nome: 'Cliente' } });
        render(<DescidaDaMeta cenario="Conservador" />);
        expect(screen.getByText('O que cada área precisa entregar para a meta do plano')).toBeTruthy();
    });

    it('plano próprio: fala "a sua meta"', () => {
        usar();
        render(<DescidaDaMeta cenario="Conservador" />);
        expect(screen.getByText('O que cada área precisa entregar para a sua meta')).toBeTruthy();
    });

    it('a base já entrega a meta: todas as linhas "ok", sem "preencher"', () => {
        usar({ commercialPlanning: { demandPlanning: { analysis: '', channels: [] } } },
            { goals2026: { inflacaoPrevista: 0, financeiras: { metaReceita: Object.fromEntries(['jan','fev','mar','abr','mai','jun','jul','ago','set','out','nov','dez'].map(m => [m, 100000])), metaMargemEbitda: 0, metaLucroLiquido: 0 } } });
        render(<DescidaDaMeta cenario="Conservador" />);
        expect(screen.getAllByText('ok')).toHaveLength(5);
        expect(screen.queryByText('preencher')).toBeNull();
    });
});
