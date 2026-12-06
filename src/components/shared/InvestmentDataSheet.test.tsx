import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';

vi.mock('../../hooks/usePlanData', () => ({ usePlan: () => ({ anoPlano: 2027, anoBase: 2026 }) }));

import InvestmentDataSheet from './InvestmentDataSheet';

type Prazos = { prazoMedioRecebimento?: unknown; prazoMedioEstocagem?: unknown; prazoMedioPagamento?: unknown; cicloFinanceiro?: unknown };
const dados = (
    financing: Record<string, unknown> = {},
    capex: Record<string, unknown> = {},
    workingCapital: Prazos = { prazoMedioRecebimento: 30, prazoMedioEstocagem: 10, prazoMedioPagamento: 20 },
) => ({
    capex: { maquinasEquipamentos: 0, software: 0, pesquisaDesenvolvimento: 0, totalCapex: 0, ...capex },
    workingCapital,
    financing: { financiamentoCurtoPrazo: 0, financiamentoLongoPrazo: 0, aporteCapital: 0, saldoCaixaFinal2025: 0, ...financing },
}) as never;

afterEach(cleanup);

describe('InvestmentDataSheet — a foto de 31/12 do ano base', () => {
    it('título e frase dizem que é o fim do ano base e o que vai acontecer no ano do plano fica em outro lugar, com atalho', () => {
        const onIrPara = vi.fn();
        const { container } = render(<InvestmentDataSheet data={dados()} onUpdate={vi.fn()} onIrPara={onIrPara} />);
        expect(screen.getByRole('heading', { name: 'Caixa e dívidas em 31/12/2026' })).toBeTruthy();
        expect(container.textContent).toMatch(
            /A foto do fim do ano: quanto tinha em caixa, quanto devia e em quantos dias recebe e paga\. O que vai acontecer em 2027 \(compras, empréstimos novos, retiradas\) fica em Planejamento Financeiro › Investimentos e financiamentos\./,
        );
        fireEvent.click(screen.getAllByRole('button', { name: 'Ir para Investimentos e financiamentos de 2027' })[0]);
        expect(onIrPara).toHaveBeenCalledWith('financial-planning', 'investimentos');
    });

    it('"Dívidas" e "Caixa" separados; o total das dívidas não soma aporte de sócio', () => {
        render(<InvestmentDataSheet data={dados({ financiamentoCurtoPrazo: 10000, financiamentoLongoPrazo: 5000, aporteCapital: 50000, saldoCaixaFinal2025: 7000 })} onUpdate={vi.fn()} />);
        const dividas = screen.getByRole('region', { name: 'Dívidas' });
        expect(within(dividas).getByText('Total das dívidas').nextElementSibling?.textContent).toMatch(/15\.000/);
        expect(dividas.textContent).not.toMatch(/65\.000/);
        const caixa = screen.getByRole('region', { name: 'Caixa' });
        expect(within(caixa).getByLabelText('Saldo final de caixa em 31/12/2026')).toBeTruthy();
        expect(screen.queryByText(/Total Financiamento/)).toBeNull();
    });

    it('aporte de capital e CAPEX saem da tela, e no lugar uma linha diz onde ficam as compras e aportes do ano do plano', () => {
        const onIrPara = vi.fn();
        const { container } = render(<InvestmentDataSheet data={dados({ aporteCapital: 50000 }, { maquinasEquipamentos: 120000 })} onUpdate={vi.fn()} onIrPara={onIrPara} />);
        expect(container.textContent).not.toMatch(/Aporte de Capital/i);
        expect(container.textContent).not.toMatch(/CAPEX/);
        expect(container.textContent).not.toMatch(/120\.000|50\.000/);
        expect(container.querySelector('details')).toBeNull();
        expect(container.textContent).toMatch(/Compras e aportes de 2027 entram em Planejamento Financeiro\./);
        const botoes = screen.getAllByRole('button', { name: 'Ir para Investimentos e financiamentos de 2027' });
        fireEvent.click(botoes[botoes.length - 1]);
        expect(onIrPara).toHaveBeenLastCalledWith('financial-planning', 'investimentos');
    });

    it('cada campo diz para que serve', () => {
        const { container } = render(<InvestmentDataSheet data={dados()} onUpdate={vi.fn()} />);
        expect(container.textContent).toMatch(/Vira Contas a receber no balanço/);
        expect(container.textContent).toMatch(/Vira Estoques no balanço/);
        expect(container.textContent).toMatch(/Vira Fornecedores no balanço/);
        expect(container.textContent).toMatch(/vencem em até 12 meses/);
        expect(container.textContent).toMatch(/vence depois de 12 meses/);
        expect(container.textContent).toMatch(/É o caixa com que 2027 começa/);
    });

    it('rótulos com acento', () => {
        const { container } = render(<InvestmentDataSheet data={dados()} onUpdate={vi.fn()} />);
        expect(container.textContent).toMatch(/Prazo médio de recebimento/);
        expect(container.textContent).toMatch(/Prazo médio de estocagem/);
        expect(container.textContent).toMatch(/Prazo médio de pagamento/);
        expect(container.textContent).toMatch(/Cálculo: recebimento \+ estoque − pagamento/);
        expect(container.textContent).not.toMatch(/Medio|Emprestimos|Calculo/);
    });
});

describe('InvestmentDataSheet — prazos são os mesmos do ano do plano', () => {
    it('a frase diz que mudar aqui muda em Investimentos e financiamentos', () => {
        const { container } = render(<InvestmentDataSheet data={dados()} onUpdate={vi.fn()} />);
        expect(container.textContent).toMatch(/É o mesmo número de Planejamento Financeiro › Investimentos e financiamentos: mudar aqui muda lá\./);
    });
});

describe('InvestmentDataSheet — ciclo financeiro', () => {
    const ciclo = (container: HTMLElement) => container.querySelector('[data-ciclo]')?.textContent;

    it('30, 10 e 28: 12 dias, mesmo com o valor gravado velho', () => {
        const { container } = render(<InvestmentDataSheet data={dados({}, {}, { prazoMedioRecebimento: 30, prazoMedioEstocagem: 10, prazoMedioPagamento: 28, cicloFinanceiro: 0 })} onUpdate={vi.fn()} />);
        expect(ciclo(container)).toBe('12 dias');
    });

    it('prazos vazios ou texto: "Não informado", nunca NaN nem 0', () => {
        for (const wc of [{}, { prazoMedioRecebimento: 'abc', prazoMedioEstocagem: null, prazoMedioPagamento: '' }]) {
            const { container, unmount } = render(<InvestmentDataSheet data={dados({}, {}, wc)} onUpdate={vi.fn()} />);
            expect(ciclo(container)).toBe('Não informado');
            unmount();
        }
    });

    const nota = (container: HTMLElement) => container.querySelector('[data-nota-ciclo]')?.textContent;

    it('os três em 0 (o plano nasce assim): "0 dias" e a nota de à vista que pede para informar se ainda não informou', () => {
        const { container } = render(<InvestmentDataSheet data={dados({}, {}, { prazoMedioRecebimento: 0, prazoMedioEstocagem: 0, prazoMedioPagamento: 0 })} onUpdate={vi.fn()} />);
        expect(ciclo(container)).toBe('0 dias');
        expect(nota(container)).toBe('Recebe e paga à vista, sem estoque. Se você ainda não informou os prazos, informe aqui.');
    });

    it('um prazo ausente: conta com 0 e diz qual falta; o campo mostra vazio, não 0', () => {
        const { container } = render(<InvestmentDataSheet data={dados({}, {}, { prazoMedioRecebimento: 30, prazoMedioEstocagem: 'abc', prazoMedioPagamento: 28 })} onUpdate={vi.fn()} />);
        expect(ciclo(container)).toBe('2 dias');
        expect(nota(container)).toBe('Falta informar o prazo de estocagem.');
        expect((screen.getByLabelText('Prazo médio de estocagem') as HTMLInputElement).value).toBe('');
    });

    it('os três informados: sem nota', () => {
        const { container } = render(<InvestmentDataSheet data={dados()} onUpdate={vi.fn()} />);
        expect(nota(container)).toBeUndefined();
    });
});

describe('InvestmentDataSheet — passar pelo campo sem digitar não grava', () => {
    const rotulos = [
        'Prazo médio de recebimento', 'Prazo médio de estocagem', 'Prazo médio de pagamento',
        'Dívidas de curto prazo', 'Dívidas de longo prazo', 'Saldo final de caixa em 31/12/2026',
    ];

    for (const valor of [0, 30]) {
        it(`com ${valor} em todos os campos: foco e saída sem digitar não chamam a gravação`, () => {
            const onUpdate = vi.fn();
            const wc = { prazoMedioRecebimento: valor, prazoMedioEstocagem: valor, prazoMedioPagamento: valor };
            const fin = { financiamentoCurtoPrazo: valor, financiamentoLongoPrazo: valor, saldoCaixaFinal2025: valor };
            render(<InvestmentDataSheet data={dados(fin, {}, wc)} onUpdate={onUpdate} />);
            for (const r of rotulos) {
                const campo = screen.getByLabelText(r);
                fireEvent.focus(campo);
                fireEvent.blur(campo);
            }
            expect(onUpdate).not.toHaveBeenCalled();
        });
    }

    it('digitar continua gravando, e apagar de propósito grava vazio', () => {
        const onUpdate = vi.fn();
        render(<InvestmentDataSheet data={dados()} onUpdate={onUpdate} />);
        const campo = screen.getByLabelText('Prazo médio de recebimento');
        fireEvent.focus(campo);
        fireEvent.change(campo, { target: { value: '45' } });
        fireEvent.blur(campo);
        fireEvent.focus(campo);
        fireEvent.change(campo, { target: { value: '' } });
        fireEvent.blur(campo);
        expect(onUpdate.mock.calls).toEqual([
            ['workingCapital', 'prazoMedioRecebimento', '45'],
            ['workingCapital', 'prazoMedioRecebimento', ''],
        ]);
    });
});
