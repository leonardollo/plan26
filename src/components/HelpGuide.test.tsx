import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';

vi.mock('../hooks/usePlanData', () => ({ usePlan: () => ({ anoPlano: 2027, anoBase: 2026 }) }));

import HelpGuide from './HelpGuide';

afterEach(cleanup);

describe('HelpGuide — ordem recomendada', () => {
    it('usa as etapas da trilha, na ordem, e diz o nome no menu quando é outro', () => {
        render(<HelpGuide />);
        expect(screen.getByText('Números de 2026')).toBeTruthy();
        expect(screen.getByText('Resumo e Relatório')).toBeTruthy();
        expect(screen.getByText('no menu: Coleta de Dados 2026')).toBeTruthy();
        expect(screen.getByText('no menu: Configurações')).toBeTruthy();
        expect(screen.queryByText('no menu: Impostos')).toBeNull();
    });
});

describe('HelpGuide — Claude', () => {
    it('tem a entrada "Como usar o Claude no PLAN" com o passo a passo e o aviso da assinatura', () => {
        const { container } = render(<HelpGuide />);
        fireEvent.click(screen.getByRole('button', { name: 'Passo a Passo Detalhado' }));
        fireEvent.click(screen.getByRole('button', { name: /Como usar o Claude no PLAN/ }));
        expect(container.textContent).toMatch(/escolha Claude/);
        expect(container.textContent).toMatch(/Entre em platform\.claude\.com e crie sua conta/);
        expect(container.textContent).toMatch(/O mínimo é US\$ 5/);
        expect(container.textContent).toMatch(/Abra API Keys e clique em Create Key/);
        expect(container.textContent).toMatch(/Ela aparece uma vez só/);
        expect(container.textContent).toMatch(/A assinatura do Claude \(Pro ou Max\) não vale aqui/);
    });
});

describe('HelpGuide — o que a Coleta e a Equipe alimentam', () => {
    it('não manda mais preencher o CAPEX do ano base: explica que é referência e onde investir no ano do plano', () => {
        const { container } = render(<HelpGuide />);
        fireEvent.click(screen.getByRole('button', { name: /1\. Coleta de Dados 2026/ }));
        expect(container.textContent).not.toMatch(/insira Capex/);
        expect(container.textContent).toMatch(/o que foi investido em 2026 \(CAPEX\) fica em "Detalhes", só como referência/i);
        expect(container.textContent).toMatch(/o que você vai investir em 2027 fica em Planejamento Financeiro › Investimentos/i);
    });

    it('a nota estratégica não é de 0 a 100: são pontos que somam ou tiram do crescimento', () => {
        const { container } = render(<HelpGuide />);
        fireEvent.click(screen.getByRole('button', { name: /3\. Análise Estratégica/ }));
        expect(container.textContent).not.toMatch(/de 0 a 100/);
        expect(container.textContent).toMatch(/pontos que somam ou tiram do crescimento dos cenários em modo % de crescimento/);
    });

    it('a aba de pessoas aparece com o nome novo, sem o termo em inglês', () => {
        const { container } = render(<HelpGuide />);
        fireEvent.click(screen.getByRole('button', { name: /6\. Comercial e RH/ }));
        expect(container.textContent).not.toMatch(/People Analytics/);
        expect(container.textContent).toMatch(/Equipe: o que muda no resultado/i);
    });
});
