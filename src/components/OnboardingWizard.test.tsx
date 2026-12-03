import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';

const { planoFalso } = vi.hoisted(() => ({ planoFalso: {} as any }));
vi.mock('../hooks/usePlanData', () => ({ usePlan: () => planoFalso }));

import OnboardingWizard from './OnboardingWizard';

const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];

function preparar() {
    Object.keys(planoFalso).forEach(k => delete planoFalso[k]);
    Object.assign(planoFalso, {
        anoPlano: 2027, anoBase: 2026, goals2026: {},
        planData: { companyProfile: { name: '' } },
        updateCompanyProfile: vi.fn(), updateSheetValue: vi.fn(), updateInflation: vi.fn(),
        updateScenarioGrowthPercentage: vi.fn(), updateGoal: vi.fn(), marcarEstimativaInicial: vi.fn(),
        updateScenarioInputMode: vi.fn(),
    });
}

function empresa() {
    fireEvent.change(screen.getByPlaceholderText('Ex: Tech Solutions Ltda'), { target: { value: 'Padaria' } });
    fireEvent.change(screen.getByPlaceholderText(/Varejo de Moda/), { target: { value: 'Alimentação' } });
    fireEvent.click(screen.getByRole('button', { name: 'Continuar' }));
}

function meta(faturar: string, lucro?: string) {
    fireEvent.change(screen.getByLabelText('Quanto você quer faturar em 2027?'), { target: { value: faturar } });
    if (lucro !== undefined) fireEvent.change(screen.getByLabelText('Quanto você quer que sobre no ano? (lucro)'), { target: { value: lucro } });
}

function percorrer(faturar: string, lucro?: string) {
    render(<OnboardingWizard />);
    empresa();
    meta(faturar, lucro);
    fireEvent.click(screen.getByRole('button', { name: 'Próximo' }));
    fireEvent.click(screen.getByRole('button', { name: 'Começar pelo primeiro passo' }));
}

afterEach(cleanup);

describe('OnboardingWizard — as boas-vindas pedem a meta do ano', () => {
    it('meta de 1.200.000: grava nome, ramo, 12 × 100.000 de meta e o modo meta no Conservador', () => {
        preparar();
        percorrer('1.200.000');
        expect(planoFalso.updateCompanyProfile).toHaveBeenCalledWith('name', 'Padaria');
        expect(planoFalso.updateCompanyProfile).toHaveBeenCalledWith('industry', 'Alimentação');
        const metas = planoFalso.updateGoal.mock.calls.filter((c: any[]) => c[1] === 'metaReceita');
        expect(metas).toHaveLength(12);
        MESES.forEach(m => expect(planoFalso.updateGoal).toHaveBeenCalledWith('financeiras', 'metaReceita', '100000', m));
        expect(planoFalso.updateScenarioInputMode).toHaveBeenCalledWith('Conservador', 'meta');
        expect(planoFalso.updateScenarioInputMode).toHaveBeenCalledTimes(1);
        expect(screen.queryByText('Começar pelo primeiro passo')).toBeNull();
    });

    it('com lucro: grava a meta de lucro', () => {
        preparar();
        percorrer('1200000', '150.000');
        expect(planoFalso.updateGoal).toHaveBeenCalledWith('financeiras', 'metaLucroLiquido', '150000');
    });

    it('sem lucro: não grava meta de lucro', () => {
        preparar();
        percorrer('1200000');
        expect(planoFalso.updateGoal).not.toHaveBeenCalledWith('financeiras', 'metaLucroLiquido', expect.anything());
    });

    it('meta vazia, 0 ou texto não deixa avançar', () => {
        preparar();
        render(<OnboardingWizard />);
        empresa();
        const proximo = () => screen.getByRole('button', { name: 'Próximo' }) as HTMLButtonElement;
        expect(proximo().disabled).toBe(true);
        meta('0');
        expect(proximo().disabled).toBe(true);
        meta(',');
        expect(proximo().disabled).toBe(true);
        meta('500000');
        expect(proximo().disabled).toBe(false);
    });

    it('não grava nada na Coleta, não marca estimativa e não mexe no crescimento', () => {
        preparar();
        percorrer('1.200.000', '100000');
        expect(planoFalso.updateSheetValue).not.toHaveBeenCalled();
        expect(planoFalso.marcarEstimativaInicial).not.toHaveBeenCalled();
        expect(planoFalso.updateScenarioGrowthPercentage).not.toHaveBeenCalled();
        expect(planoFalso.updateInflation).not.toHaveBeenCalled();
    });

    it('o terceiro passo mostra o caminho', () => {
        preparar();
        render(<OnboardingWizard />);
        empresa();
        meta('1200000');
        fireEvent.click(screen.getByRole('button', { name: 'Próximo' }));
        expect(screen.getByText(/Lançar os números de 2026/)).toBeTruthy();
        expect(screen.getByText(/Orçamento pela meta/)).toBeTruthy();
        expect(planoFalso.updateGoal).not.toHaveBeenCalled();
    });

    it('plano que já tem nome: o assistente não aparece', () => {
        preparar();
        planoFalso.planData = { companyProfile: { name: 'Já tem' } };
        const { container } = render(<OnboardingWizard />);
        expect(container.innerHTML).toBe('');
    });
});
