import React from 'react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import ExplicacaoDosDados from './ExplicacaoDosDados';

beforeEach(() => localStorage.clear());
afterEach(cleanup);

describe('ExplicacaoDosDados', () => {
    it('vem aberta na primeira visita e explica cada grupo', () => {
        render(<ExplicacaoDosDados />);
        expect(screen.getByText(/antes de tirar imposto ou custo/)).toBeTruthy();
        expect(screen.getByText(/Simples\/DAS, ISS, ICMS, PIS, COFINS/)).toBeTruthy();
        expect(screen.getByText(/mesmo sem vender nada/)).toBeTruthy();
        expect(screen.getByText(/sobe e desce com a venda/)).toBeTruthy();
        expect(screen.getByText(/o sistema calcula sozinho/i)).toBeTruthy();
    });

    it('recolhe e abre de novo, e lembra que foi recolhida', () => {
        const { unmount } = render(<ExplicacaoDosDados />);
        const botao = screen.getByRole('button', { name: /O que é cada coisa/ });
        expect(botao.getAttribute('aria-expanded')).toBe('true');
        fireEvent.click(botao);
        expect(botao.getAttribute('aria-expanded')).toBe('false');
        expect(screen.queryByText(/antes de tirar imposto ou custo/)).toBeNull();
        unmount();
        render(<ExplicacaoDosDados />);
        expect(screen.getByRole('button', { name: /O que é cada coisa/ }).getAttribute('aria-expanded')).toBe('false');
        fireEvent.click(screen.getByRole('button', { name: /O que é cada coisa/ }));
        expect(screen.getByText(/antes de tirar imposto ou custo/)).toBeTruthy();
    });
});
