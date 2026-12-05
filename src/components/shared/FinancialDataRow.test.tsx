import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';

vi.mock('../../hooks/usePlanData', () => ({ usePlan: () => ({ anoBase: 2026 }) }));

import FinancialDataRow from './FinancialDataRow';
import { MONTHS } from '../../types';
import CurrencyInput from './CurrencyInput';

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

describe('FinancialDataRow — correções da revisão', () => {
    it('célula vazia mostra o placeholder cinza (não fica transparente)', () => {
        const { container } = tabela();
        const vazio = container.querySelectorAll<HTMLInputElement>('input[data-mes]')[20];
        expect(vazio.className).toContain('placeholder:text-gray-400');
        expect(vazio.placeholder).toBe('0');
    });

    it('Distribuir "Baseado em" sem dados de referência não apaga a linha e vem desabilitado', () => {
        const aoDistribuir = vi.fn();
        render(
            <table><tbody>
                <FinancialDataRow label="L" rowData={{ values: { jan: 100 } }} onUpdate={noop} onUpdateAll={aoDistribuir} />
            </tbody></table>,
        );
        fireEvent.click(screen.getByText('Distribuir'));
        const item = screen.getByText(/Baseado em 2026/);
        expect(item.getAttribute('aria-disabled')).toBe('true');
        fireEvent.click(item);
        expect(aoDistribuir).not.toHaveBeenCalled();
    });

    it('Distribuir "Baseado em" com referência continua funcionando', () => {
        const aoDistribuir = vi.fn();
        render(
            <table><tbody>
                <FinancialDataRow label="L" rowData={{ values: {} }} onUpdate={noop} onUpdateAll={aoDistribuir} seasonalReference={{ jan: 10, fev: 30 }} />
            </tbody></table>,
        );
        fireEvent.click(screen.getByText('Distribuir'));
        fireEvent.click(screen.getByText(/Baseado em 2026/));
        expect(aoDistribuir).toHaveBeenCalledTimes(1);
    });

    it('tem o campo de nome da linha personalizada identificado para receber foco', () => {
        const { container } = render(
            <table><tbody>
                <FinancialDataRow label="Nova" rowData={{ values: {} }} onUpdate={noop} isCustom onUpdateName={noop} onUpdateHint={noop} onRemove={noop} grupoDaLinha="fixos" />
            </tbody></table>,
        );
        expect(container.querySelector('input[data-nome-linha="fixos"]')).toBeTruthy();
    });
});

describe('CurrencyInput em planilha — só grava se foi editado', () => {
    const montar = (value: number | null, onChange: (v: string) => void, modoPlanilha = true) =>
        render(<table><tbody><tr><td><CurrencyInput value={value} onChange={onChange} modoPlanilha={modoPlanilha} /></td></tr></tbody></table>);

    it('atravessar célula vazia (focar e sair) não chama onChange', () => {
        const aoMudar = vi.fn();
        const { container } = montar(null, aoMudar);
        const campo = container.querySelector('input')!;
        fireEvent.focus(campo);
        fireEvent.blur(campo);
        expect(aoMudar).not.toHaveBeenCalled();
    });

    it('atravessar célula com valor não trunca nem regrava', () => {
        const aoMudar = vi.fn();
        const { container } = montar(1234567.89, aoMudar);
        const campo = container.querySelector('input')!;
        fireEvent.focus(campo);
        fireEvent.blur(campo);
        expect(aoMudar).not.toHaveBeenCalled();
    });

    it('editar e sair grava', () => {
        const aoMudar = vi.fn();
        const { container } = montar(null, aoMudar);
        const campo = container.querySelector('input')!;
        fireEvent.focus(campo);
        fireEvent.change(campo, { target: { value: '25,5' } });
        fireEvent.blur(campo);
        expect(aoMudar).toHaveBeenCalledWith('25.5');
    });

    it('sem modoPlanilha o comportamento antigo continua (blur sempre chama onChange)', () => {
        const aoMudar = vi.fn();
        const { container } = montar(null, aoMudar, false);
        const campo = container.querySelector('input')!;
        fireEvent.focus(campo);
        fireEvent.blur(campo);
        expect(aoMudar).toHaveBeenCalledWith('');
    });
});
