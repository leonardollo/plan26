import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';

vi.mock('../../hooks/usePlanData', () => ({ usePlan: () => ({ anoBase: 2026 }) }));

import FinancialDataRow from './FinancialDataRow';
import { MONTHS } from '../../types';

afterEach(cleanup);

const noop = () => {};

const tabela = () =>
    render(
        <table>
            <tbody>
                <FinancialDataRow label="Linha A" hint="dica A" rowData={{ values: { jan: 1500 } }} onUpdate={noop} onUpdateAll={noop} />
                <FinancialDataRow label="Linha B" hint="dica B" rowData={{ values: {} }} onUpdate={noop} onUpdateAll={noop}
                    actionButton={<button type="button" tabIndex={-1}>Calcular</button>} />
                <FinancialDataRow label="Linha C" rowData={{ values: {} }} onUpdate={noop} onUpdateAll={noop}
                    isCustom onUpdateName={noop} onUpdateHint={noop} onRemove={noop} />
            </tbody>
        </table>,
    );

// jsdom não faz o Tab sozinho: calculamos a ordem que o navegador seguiria (ordem do documento, sem tabindex negativo).
const ordemDoTab = (c: HTMLElement) =>
    Array.from(c.querySelectorAll<HTMLElement>('input, button, a[href], select, textarea')).filter(
        e => e.tabIndex >= 0 && !(e as HTMLInputElement).disabled,
    );

describe('FinancialDataRow — teclado', () => {
    it('Tab em dezembro leva a janeiro da linha seguinte', () => {
        const { container } = tabela();
        const ordem = ordemDoTab(container);
        const meses = Array.from(container.querySelectorAll('tr')).map(tr => tr.querySelectorAll('input[data-mes]'));
        const dezA = meses[0][11];
        const janB = meses[1][0];
        expect(dezA.getAttribute('data-mes')).toBe(MONTHS[11]);
        expect(ordem[ordem.indexOf(dezA as HTMLElement) + 1]).toBe(janB);
        // e de dezembro da B direto para janeiro da C (pulando nome, dica e remover)
        expect(ordem[ordem.indexOf(meses[1][11] as HTMLElement) + 1]).toBe(meses[2][0]);
    });

    it('os botões dentro da linha saem da ordem do Tab, mas seguem clicáveis', () => {
        const { container } = tabela();
        const botoes = screen.getAllByRole('button').filter(b => /Distribuir|Calcular|×/.test(b.textContent || ''));
        expect(botoes.length).toBe(5);
        botoes.forEach(b => expect(b.tabIndex).toBe(-1));
        expect(ordemDoTab(container).some(e => e.tagName === 'BUTTON')).toBe(false);
        fireEvent.click(screen.getAllByText('Distribuir')[0]);
        expect(screen.getByText(/Linear/)).toBeTruthy();
    });

    it('Enter desce para o mesmo mês da linha de baixo', () => {
        const { container } = tabela();
        const linhas = Array.from(container.querySelectorAll('tr'));
        const marA = linhas[0].querySelectorAll<HTMLInputElement>('input[data-mes]')[2];
        const marB = linhas[1].querySelectorAll<HTMLInputElement>('input[data-mes]')[2];
        marA.focus();
        fireEvent.keyDown(marA, { key: 'Enter' });
        expect(document.activeElement).toBe(marB);
    });

    it('Enter na última linha só tira o foco', () => {
        const { container } = tabela();
        const linhas = Array.from(container.querySelectorAll('tr'));
        const ultimo = linhas[2].querySelectorAll<HTMLInputElement>('input[data-mes]')[0];
        ultimo.focus();
        fireEvent.keyDown(ultimo, { key: 'Enter' });
        expect(document.activeElement).not.toBe(ultimo);
    });

    it('ao focar, o conteúdo fica selecionado', () => {
        const { container } = tabela();
        const jan = container.querySelector<HTMLInputElement>('input[data-mes="jan"]')!;
        jan.focus();
        fireEvent.focus(jan);
        expect(jan.selectionStart).toBe(0);
        expect(jan.selectionEnd).toBe(jan.value.length);
        expect(jan.value).toBe('1.500');
    });
});

describe('FinancialDataRow — dica e valores grandes', () => {
    it('a dica aparece embaixo do rótulo, na mesma célula', () => {
        render(
            <table><tbody>
                <FinancialDataRow label="Linha A" hint="dica A" rowData={{ values: {} }} onUpdate={noop} />
            </tbody></table>,
        );
        const celula = screen.getByText('Linha A').closest('td')!;
        expect(celula.textContent).toContain('dica A');
        expect(document.querySelectorAll('td').length).toBe(14); // rótulo + total + 12 meses
    });

    it('fora do foco mostra sem centavos; em foco mostra completo', () => {
        const { container } = render(
            <table><tbody>
                <FinancialDataRow label="L" rowData={{ values: { jan: 1234567.89 } }} onUpdate={noop} />
            </tbody></table>,
        );
        const jan = container.querySelector<HTMLInputElement>('input[data-mes="jan"]')!;
        expect(jan.value).toBe('1.234.568');
        expect(jan.parentElement!.textContent).toContain('1,23 mi');
        fireEvent.focus(jan);
        expect(jan.value).toBe('1.234.567,89');
    });
});
