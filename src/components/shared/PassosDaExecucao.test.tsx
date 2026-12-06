import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import PassosDaExecucao, { tituloDoPasso } from './PassosDaExecucao';

// Sem globals no Vitest, o Testing Library não desmonta sozinho entre os testes.
afterEach(cleanup);

describe('PassosDaExecucao', () => {
    it('mostra os quatro passos em ordem, com o atual destacado e os outros clicáveis', () => {
        const onIrPara = vi.fn();
        render(<PassosDaExecucao atual="monthly-tracking" onIrPara={onIrPara} />);
        const faixa = screen.getByRole('navigation', { name: 'Passos da execução' });
        const itens = within(faixa).getAllByRole('listitem').map(li => li.textContent);
        expect(itens).toEqual(['1Lançar o mês', '2Como está o ano', '3Previsão de fechamento', '4Ritmo por dia']);
        expect(faixa.querySelector('[aria-current="step"]')?.textContent).toBe('2Como está o ano');
        // O passo atual não é botão; os outros três levam às telas de sempre.
        expect(within(faixa).getAllByRole('button')).toHaveLength(3);
        fireEvent.click(within(faixa).getByRole('button', { name: /Lançar o mês/ }));
        expect(onIrPara).toHaveBeenLastCalledWith('dre-comparison');
        fireEvent.click(within(faixa).getByRole('button', { name: /Previsão de fechamento/ }));
        expect(onIrPara).toHaveBeenLastCalledWith('forecast');
        fireEvent.click(within(faixa).getByRole('button', { name: /Ritmo por dia/ }));
        expect(onIrPara).toHaveBeenLastCalledWith('ritmo-diario');
    });

    it('sem navegação, mostra os passos sem botão', () => {
        render(<PassosDaExecucao atual="forecast" />);
        expect(screen.queryAllByRole('button')).toHaveLength(0);
    });

    it('no celular a faixa quebra em duas colunas, sem rolagem de lado', () => {
        render(<PassosDaExecucao atual="forecast" />);
        const lista = screen.getByRole('list');
        expect(lista.className).toContain('grid-cols-2');
        expect(lista.className).not.toContain('overflow-x');
    });

    it('o título de cada tela é o rótulo do menu', () => {
        expect(tituloDoPasso('dre-comparison')).toBe('1. Lançar o mês');
        expect(tituloDoPasso('ritmo-diario')).toBe('4. Ritmo por dia');
    });
});
