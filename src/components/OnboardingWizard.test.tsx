import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';

const { planoFalso } = vi.hoisted(() => ({ planoFalso: {} as any }));
vi.mock('../hooks/usePlanData', () => ({ usePlan: () => planoFalso }));

import OnboardingWizard from './OnboardingWizard';
import { formatCurrency as moeda } from '../utils/formatters';

// O Testing Library troca o espaço fixo do Intl por espaço comum no texto da tela.
const formatCurrency = (v: number) => moeda(v).replace(/\u00a0/g, ' ');

const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];

function preparar() {
    Object.keys(planoFalso).forEach(k => delete planoFalso[k]);
    Object.assign(planoFalso, {
        anoPlano: 2027, anoBase: 2026, goals2026: {},
        planData: { companyProfile: { name: '' } },
        updateCompanyProfile: vi.fn(), updateSheetValue: vi.fn(), updateInflation: vi.fn(),
        updateScenarioGrowthPercentage: vi.fn(), updateGoal: vi.fn(), updateScenarioInputMode: vi.fn(),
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

    it('não grava nada na Coleta e não mexe no crescimento', () => {
        preparar();
        percorrer('1.200.000', '100000');
        expect(planoFalso.updateSheetValue).not.toHaveBeenCalled();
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

describe('OnboardingWizard — revisão da entrega 2', () => {
    it.each([
        ['1500000.50', 1_500_000.5],
        ['1,200,000', 1_200_000],
        ['1.200.000,50', 1_200_000.5],
    ])('"%s" grava a meta de %s e mostra o valor entendido', (texto, valor) => {
        preparar();
        render(<OnboardingWizard />);
        empresa();
        meta(texto);
        expect(screen.getByText(`Entendemos: ${formatCurrency(valor)}`)).toBeTruthy();
        fireEvent.click(screen.getByRole('button', { name: 'Próximo' }));
        expect(screen.getByText(`Meta de 2027: ${formatCurrency(valor)}`)).toBeTruthy();
        fireEvent.click(screen.getByRole('button', { name: 'Começar pelo primeiro passo' }));
        const total = planoFalso.updateGoal.mock.calls.filter((c: any[]) => c[1] === 'metaReceita').reduce((s: number, c: any[]) => s + parseFloat(c[2]), 0);
        expect(total).toBeCloseTo(valor, 2);
    });

    it('lucro mostra o valor entendido', () => {
        preparar();
        render(<OnboardingWizard />);
        empresa();
        meta('1200000', '150.000');
        expect(screen.getByText(`Entendemos: ${formatCurrency(150000)}`)).toBeTruthy();
    });

    it('meta ou lucro acima de 10 trilhões não avança', () => {
        preparar();
        render(<OnboardingWizard />);
        empresa();
        const proximo = () => screen.getByRole('button', { name: 'Próximo' }) as HTMLButtonElement;
        meta('20000000000000');
        expect(proximo().disabled).toBe(true);
        expect(screen.getByText('Valor alto demais. Confira o número.')).toBeTruthy();
        meta('1200000', '20000000000000');
        expect(proximo().disabled).toBe(true);
        meta('1200000', '100');
        expect(proximo().disabled).toBe(false);
    });

    describe('plano que já existe, com o nome da empresa vazio', () => {
        const desigual = Object.fromEntries(MESES.map((m, i) => [m, i === 11 ? 300000 : 100000]));
        function existente(modoConservador = 'manual') {
            preparar();
            planoFalso.goals2026 = { financeiras: { metaReceita: desigual, metaLucroLiquido: 90000 } };
            planoFalso.planData = { companyProfile: { name: '' }, scenariosInputMode: { Otimista: 'percentage', Conservador: modoConservador, Disruptivo: 'percentage' } };
        }

        it('o passo 2 mostra a meta e o lucro que já existem', () => {
            existente();
            render(<OnboardingWizard />);
            empresa();
            expect((screen.getByLabelText('Quanto você quer faturar em 2027?') as HTMLInputElement).value).toBe('1.400.000');
            expect((screen.getByLabelText('Quanto você quer que sobre no ano? (lucro)') as HTMLInputElement).value).toBe('90.000');
        });

        it('concluir sem mexer: não regrava a meta nem o lucro, e o Conservador manual continua manual', () => {
            existente();
            render(<OnboardingWizard />);
            empresa();
            fireEvent.click(screen.getByRole('button', { name: 'Próximo' }));
            fireEvent.click(screen.getByRole('button', { name: 'Começar pelo primeiro passo' }));
            expect(planoFalso.updateGoal).not.toHaveBeenCalled();
            expect(planoFalso.updateScenarioInputMode).not.toHaveBeenCalled();
            expect(planoFalso.updateCompanyProfile).toHaveBeenCalledWith('name', 'Padaria');
        });

        it('mudar o número regrava a meta; o modo manual continua', () => {
            existente();
            percorrer('1.800.000');
            const total = planoFalso.updateGoal.mock.calls.filter((c: any[]) => c[1] === 'metaReceita').reduce((s: number, c: any[]) => s + parseFloat(c[2]), 0);
            expect(total).toBeCloseTo(1_800_000);
            expect(planoFalso.updateScenarioInputMode).not.toHaveBeenCalled();
        });

        it('Conservador em %: passa para o modo meta, sem regravar a meta que já existe', () => {
            existente('percentage');
            render(<OnboardingWizard />);
            empresa();
            fireEvent.click(screen.getByRole('button', { name: 'Próximo' }));
            fireEvent.click(screen.getByRole('button', { name: 'Começar pelo primeiro passo' }));
            expect(planoFalso.updateGoal).not.toHaveBeenCalled();
            expect(planoFalso.updateScenarioInputMode).toHaveBeenCalledWith('Conservador', 'meta');
        });
    });
});

describe('OnboardingWizard — quem já tem a planilha', () => {
    afterEach(cleanup);

    it('com caminho para a importação, a primeira pergunta é sobre a planilha, e nenhum campo aparece ainda', () => {
        preparar();
        render(<OnboardingWizard onIrPara={vi.fn()} />);
        expect(screen.getByText('Você já tem a planilha de levantamento preenchida?')).toBeTruthy();
        expect(screen.queryByPlaceholderText('Ex: Tech Solutions Ltda')).toBeNull();
    });

    it('"Sim, vou trazer a planilha" abre Trazer meus dados, fecha as boas-vindas e não grava nada', () => {
        preparar();
        const irPara = vi.fn();
        const { container } = render(<OnboardingWizard onIrPara={irPara} />);
        fireEvent.click(screen.getByRole('button', { name: 'Sim, vou trazer a planilha' }));
        expect(irPara).toHaveBeenCalledTimes(1);
        expect(irPara).toHaveBeenCalledWith('importar-levantamento');
        expect(container.innerHTML).toBe('');
        expect(planoFalso.updateCompanyProfile).not.toHaveBeenCalled();
        expect(planoFalso.updateGoal).not.toHaveBeenCalled();
        expect(planoFalso.updateScenarioInputMode).not.toHaveBeenCalled();
    });

    it('"Não, vou preencher aqui" segue para o nome da empresa, como sempre', () => {
        preparar();
        const irPara = vi.fn();
        render(<OnboardingWizard onIrPara={irPara} />);
        fireEvent.click(screen.getByRole('button', { name: 'Não, vou preencher aqui' }));
        expect(screen.getByPlaceholderText('Ex: Tech Solutions Ltda')).toBeTruthy();
        expect(irPara).not.toHaveBeenCalled();
    });

    it('sem caminho para a importação, começa direto no nome da empresa', () => {
        preparar();
        render(<OnboardingWizard />);
        expect(screen.getByPlaceholderText('Ex: Tech Solutions Ltda')).toBeTruthy();
        expect(screen.queryByText('Você já tem a planilha de levantamento preenchida?')).toBeNull();
    });

    it('empresa que já tem nome não vê as boas-vindas', () => {
        preparar();
        planoFalso.planData = { companyProfile: { name: 'Padaria' } };
        const { container } = render(<OnboardingWizard onIrPara={vi.fn()} />);
        expect(container.innerHTML).toBe('');
    });
});
