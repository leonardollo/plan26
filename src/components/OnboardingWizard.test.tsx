import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';

const { planoFalso } = vi.hoisted(() => ({ planoFalso: {} as any }));
vi.mock('../hooks/usePlanData', () => ({ usePlan: () => planoFalso }));

import OnboardingWizard from './OnboardingWizard';

function preparar() {
    Object.assign(planoFalso, {
        anoPlano: 2027, anoBase: 2026, goals2026: {},
        planData: { companyProfile: { name: '' } },
        updateCompanyProfile: vi.fn(), updateSheetValue: vi.fn(), updateInflation: vi.fn(),
        updateScenarioGrowthPercentage: vi.fn(), updateGoal: vi.fn(), marcarEstimativaInicial: vi.fn(),
    });
}

function percorrer(margem?: string, faturamento = '120000') {
    render(<OnboardingWizard />);
    fireEvent.change(screen.getByPlaceholderText('Ex: Tech Solutions Ltda'), { target: { value: 'Padaria' } });
    fireEvent.change(screen.getByPlaceholderText(/Varejo de Moda/), { target: { value: 'Alimentação' } });
    fireEvent.click(screen.getByRole('button', { name: 'Continuar' }));
    // O campo de valor só entrega o número ao sair dele.
    const digitar = (campo: HTMLElement, valor: string) => {
        fireEvent.focus(campo);
        fireEvent.change(campo, { target: { value: valor } });
        fireEvent.blur(campo);
    };
    digitar(screen.getByPlaceholderText('0,00'), faturamento);
    if (margem) digitar(screen.getByPlaceholderText('Ex: 20'), margem);
    fireEvent.click(screen.getByRole('button', { name: 'Próximo' }));
    fireEvent.click(screen.getByText('25%'));
    fireEvent.click(screen.getByRole('button', { name: 'Concluir Configuração e Acessar' }));
}

afterEach(cleanup);

describe('OnboardingWizard — o que as boas-vindas preenchem é marcado como estimativa', () => {
    it('com margem: receita, CMV e despesas operacionais ficam marcados, depois de gravados', () => {
        preparar();
        percorrer('20');
        expect(planoFalso.updateSheetValue).toHaveBeenCalledWith('cmv', 'jan', expect.any(String));
        expect(planoFalso.marcarEstimativaInicial).toHaveBeenCalledWith(['receitaBruta', 'cmv', 'despesasOperacionais']);
        expect(planoFalso.marcarEstimativaInicial).toHaveBeenCalledTimes(1);
        const ultimaGravacao = Math.max(...planoFalso.updateSheetValue.mock.invocationCallOrder);
        expect(planoFalso.marcarEstimativaInicial.mock.invocationCallOrder[0]).toBeGreaterThan(ultimaGravacao);
    });

    it('sem margem: só a receita é estimada, e nenhum custo é gravado', () => {
        preparar();
        percorrer();
        expect(planoFalso.marcarEstimativaInicial).toHaveBeenCalledWith(['receitaBruta']);
        expect(planoFalso.updateSheetValue).not.toHaveBeenCalledWith('cmv', expect.anything(), expect.anything());
    });

    it('margem acima de 100% grava custo negativo, que também é conta nossa e fica marcado', () => {
        preparar();
        percorrer('150');
        expect(planoFalso.marcarEstimativaInicial).toHaveBeenCalledWith(['receitaBruta', 'cmv', 'despesasOperacionais']);
    });

    it('margem de 100% deixa os custos zerados: só a receita é estimativa', () => {
        preparar();
        percorrer('100');
        expect(planoFalso.marcarEstimativaInicial).toHaveBeenCalledWith(['receitaBruta']);
    });
});
