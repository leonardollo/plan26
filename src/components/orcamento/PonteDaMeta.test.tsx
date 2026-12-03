import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';

const { planoFalso } = vi.hoisted(() => ({ planoFalso: {} as any }));
vi.mock('../../hooks/usePlanData', () => ({ usePlan: () => planoFalso }));

import PonteDaMeta from './PonteDaMeta';
import { formatCurrency as moeda } from '../../utils/formatters';
import { doze, folhaDeTeste, planoDeTeste } from './planoDeTeste.test.apoio';

// O Testing Library troca o espaço fixo do Intl por espaço comum no texto da tela.
const formatCurrency = (v: number) => moeda(v).replace(/\u00a0/g, ' ');

function usar(extra: Record<string, any> = {}) {
    Object.keys(planoFalso).forEach(k => delete planoFalso[k]);
    Object.assign(planoFalso, planoDeTeste(extra));
}
const linhaDe = (rotulo: string) => screen.getByText(rotulo).closest('tr') as HTMLElement;

afterEach(cleanup);

describe('PonteDaMeta', () => {
    it('mostra a receita do ano base, as cinco alavancas, o que as áreas entregam, a meta e o que falta', () => {
        usar();
        render(<PonteDaMeta cenario="Conservador" />);
        expect(within(linhaDe('Receita de 2026 (o que aconteceu)')).getByText(formatCurrency(1_200_000))).toBeTruthy();
        expect(within(linhaDe('Mercado')).getByText(formatCurrency(48000))).toBeTruthy();
        expect(within(linhaDe('Preço')).getByText(formatCurrency(72000))).toBeTruthy();
        expect(within(linhaDe('Clientes novos')).getByText(formatCurrency(162000))).toBeTruthy();
        expect(within(linhaDe('Clientes perdidos')).getByText(formatCurrency(-60000))).toBeTruthy();
        expect(within(linhaDe('Produtividade')).getByText(formatCurrency(24000))).toBeTruthy();
        expect(within(linhaDe('O que as áreas entregam')).getByText(formatCurrency(1_446_000))).toBeTruthy();
        expect(within(linhaDe('Meta')).getByText(formatCurrency(1_500_000))).toBeTruthy();
        expect(within(linhaDe('Falta explicar')).getByText(formatCurrency(54000))).toBeTruthy();
        expect(screen.queryByText('preencher')).toBeNull();
    });

    it('linha sem dado mostra "preencher" e leva à tela dela', () => {
        usar({ planData: { marketAnalysis: { marketCompetition: { taxaCrescimentoMercado: 0 } }, analysis: { peopleAnalytics: { productivityGainFactor: 0 } } } });
        const onIrPara = vi.fn();
        render(<PonteDaMeta cenario="Conservador" onIrPara={onIrPara} />);
        fireEvent.click(within(linhaDe('Mercado')).getByRole('button', { name: /preencher/ }));
        fireEvent.click(within(linhaDe('Produtividade')).getByRole('button', { name: /preencher/ }));
        expect(onIrPara.mock.calls.map(c => c[0])).toEqual(['strategic-analysis', 'commercial-planning']);
        // 1,2 mi + 72 mil + 162 mil − 60 mil = 1.374.000: faltam 126 mil.
        expect(within(linhaDe('Falta explicar')).getByText(formatCurrency(126000))).toBeTruthy();
    });

    it('o reajuste médio é digitado na própria linha do preço', () => {
        const updateReajusteMedio = vi.fn();
        usar({ updateReajusteMedio });
        render(<PonteDaMeta cenario="Conservador" />);
        const campo = screen.getByLabelText('Reajuste médio (%)');
        fireEvent.focus(campo);
        fireEvent.change(campo, { target: { value: '8' } });
        fireEvent.blur(campo);
        expect(updateReajusteMedio).toHaveBeenCalledWith('8');
    });

    it('distribuir a meta grava os 12 meses no desenho do ano base, somando a meta', () => {
        const updateGoal = vi.fn();
        // Ano base: dezembro vale o dobro dos outros meses (11 × 100 mil + 200 mil = 1,3 mi).
        usar({ updateGoal, planData: { financialSheet: folhaDeTeste({ receitaBruta: { values2025: { ...doze(100000), dez: 200000 } } }) } });
        render(<PonteDaMeta cenario="Conservador" />);
        const campo = screen.getByLabelText('Meta de receita de 2027');
        fireEvent.focus(campo);
        fireEvent.change(campo, { target: { value: '2.600.000' } });
        fireEvent.blur(campo);
        fireEvent.click(screen.getByRole('button', { name: 'Distribuir pelos meses como em 2026' }));
        expect(updateGoal).toHaveBeenCalledTimes(12);
        const gravado: Record<string, number> = Object.fromEntries(updateGoal.mock.calls.map(c => [c[3], parseFloat(c[2])]));
        expect(updateGoal.mock.calls.every(c => c[0] === 'financeiras' && c[1] === 'metaReceita')).toBe(true);
        expect(gravado.jan).toBeCloseTo(200000);
        expect(gravado.dez).toBeCloseTo(400000);
        expect(Object.values(gravado).reduce((s, v) => s + v, 0)).toBeCloseTo(2_600_000, 2);
    });

    it('sobra: a meta é menor que o que as áreas entregam', () => {
        usar({ goals2026: { financeiras: { metaReceita: doze(100000), metaLucroLiquido: 0 } } });
        render(<PonteDaMeta cenario="Conservador" />);
        // Entregam 1.446.000, meta 1.200.000: sobram 246 mil.
        expect(within(linhaDe('Sobra')).getByText(formatCurrency(246000))).toBeTruthy();
        expect(screen.queryByText('Falta explicar')).toBeNull();
    });

    it('falta menor que 0,5% da meta: a meta está explicada', () => {
        usar({ goals2026: { financeiras: { metaReceita: doze(120500), metaLucroLiquido: 0 } } });
        render(<PonteDaMeta cenario="Conservador" />);
        expect(screen.getByText('A meta está explicada')).toBeTruthy();
    });

    it('sem receita no ano base: avisa que a meta foi repartida igualmente', () => {
        usar({ planData: { financialSheet: folhaDeTeste({ receitaBruta: { values2025: {} } }) } });
        render(<PonteDaMeta cenario="Conservador" />);
        expect(screen.getByText('Não há receita de 2026 para comparar; a meta foi repartida igualmente.')).toBeTruthy();
    });

    it('sem meta: só o campo e o aviso de que o cenário usa o crescimento em %', () => {
        usar({ goals2026: { financeiras: { metaReceita: {}, metaLucroLiquido: 0 } } });
        render(<PonteDaMeta cenario="Conservador" />);
        expect(screen.getByLabelText('Meta de receita de 2027')).toBeTruthy();
        expect(screen.getByText('Defina a meta para o orçamento partir dela. Enquanto isso, este cenário usa o crescimento em %.')).toBeTruthy();
        expect(screen.queryByText('Falta explicar')).toBeNull();
    });
});
