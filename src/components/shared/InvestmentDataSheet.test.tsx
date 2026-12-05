import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';

vi.mock('../../hooks/usePlanData', () => ({ usePlan: () => ({ anoPlano: 2027, anoBase: 2026 }) }));

import InvestmentDataSheet from './InvestmentDataSheet';

const dados = (capex: { maquinasEquipamentos?: number; software?: number; pesquisaDesenvolvimento?: number } = {}) => ({
    capex: { maquinasEquipamentos: 0, software: 0, pesquisaDesenvolvimento: 0, totalCapex: 0, ...capex },
    workingCapital: { prazoMedioRecebimento: 30, prazoMedioEstocagem: 10, prazoMedioPagamento: 20 },
    financing: { financiamentoCurtoPrazo: 0, financiamentoLongoPrazo: 0, aporteCapital: 0, saldoCaixaFinal2025: 0 },
}) as never;

afterEach(cleanup);

const detalhes = (container: HTMLElement) => container.querySelector('details') as HTMLDetailsElement;

describe('InvestmentDataSheet — CAPEX do ano base vai para "Detalhes"', () => {
    it('com valor preenchido, o bloco abre sozinho e o valor continua visível', () => {
        const { container } = render(<InvestmentDataSheet data={dados({ maquinasEquipamentos: 120000 })} onUpdate={vi.fn()} />);
        expect(detalhes(container).open).toBe(true);
        expect(detalhes(container).textContent).toMatch(/Detalhes: o que foi investido em 2026 \(para sua referência; não entra em conta\)/);
        expect((detalhes(container).querySelector('input') as HTMLInputElement).value).toMatch(/120\.000/);
        expect(detalhes(container).textContent).toMatch(/120\.000/);
    });

    it('sem valor, o bloco fica recolhido, mas os campos continuam lá', () => {
        const { container } = render(<InvestmentDataSheet data={dados()} onUpdate={vi.fn()} />);
        expect(detalhes(container).open).toBe(false);
        expect(container.querySelectorAll('details input').length).toBe(3);
    });

    it('qualquer um dos três valores basta para abrir', () => {
        for (const capex of [{ software: 1 }, { pesquisaDesenvolvimento: 1 }]) {
            const { container, unmount } = render(<InvestmentDataSheet data={dados(capex)} onUpdate={vi.fn()} />);
            expect(detalhes(container).open).toBe(true);
            unmount();
        }
    });

    it('diz onde investir no ano do plano e o atalho leva à aba certa', () => {
        const onIrPara = vi.fn();
        const { container } = render(<InvestmentDataSheet data={dados()} onUpdate={vi.fn()} onIrPara={onIrPara} />);
        expect(container.textContent).toMatch(/O que você vai investir em 2027 fica em Planejamento Financeiro › Investimentos/);
        fireEvent.click(screen.getByRole('button', { name: 'Ir para Investimentos de 2027' }));
        expect(onIrPara).toHaveBeenCalledWith('financial-planning', 'investimentos');
    });

    it('limpar os valores com o bloco aberto não o fecha na cara de quem digita', () => {
        const { container, rerender } = render(<InvestmentDataSheet data={dados({ maquinasEquipamentos: 5 })} onUpdate={vi.fn()} />);
        rerender(<InvestmentDataSheet data={dados()} onUpdate={vi.fn()} />);
        expect(detalhes(container).open).toBe(true);
    });
});

describe('InvestmentDataSheet — o que cada bloco alimenta', () => {
    it('capital de giro e financiamento dizem para onde vão; aporte de capital diz que é só referência', () => {
        const { container } = render(<InvestmentDataSheet data={dados()} onUpdate={vi.fn()} />);
        expect(container.textContent).toMatch(/Alimenta o balanço do Planejamento Financeiro/);
        expect(container.textContent).toMatch(/Alimenta a dívida atual e o saldo inicial do caixa/);
        expect(container.textContent).toMatch(/só para sua referência/i);
    });
});
