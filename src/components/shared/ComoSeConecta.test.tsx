import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import ComoSeConecta from './ComoSeConecta';

afterEach(cleanup);

describe('ComoSeConecta', () => {
    it('mostra para que serve a tela, de onde vem e para onde vai', () => {
        render(<ComoSeConecta paraQueServe="Dá uma nota ao mercado." vemDe={[{ texto: 'portfólio' }]} vaiPara={[{ texto: 'crescimento dos cenários' }]} />);
        expect(screen.getByText('Dá uma nota ao mercado.')).toBeTruthy();
        expect(screen.getByText(/De onde vêm os números/)).toBeTruthy();
        expect(screen.getByText('portfólio')).toBeTruthy();
        expect(screen.getByText(/O que eles mudam/)).toBeTruthy();
        expect(screen.getByText('crescimento dos cenários')).toBeTruthy();
    });

    it('item com tela vira atalho que leva à tela certa', () => {
        const ir = vi.fn();
        render(<ComoSeConecta paraQueServe="x" vaiPara={[{ texto: 'cenários', view: 'scenario-planning', rotuloDoAtalho: 'Ir para Cenários' }]} onIrPara={ir} />);
        fireEvent.click(screen.getByRole('button', { name: 'Ir para Cenários' }));
        expect(ir).toHaveBeenCalledWith('scenario-planning');
    });

    it('sem onIrPara não há botão, só o texto', () => {
        render(<ComoSeConecta paraQueServe="x" vaiPara={[{ texto: 'cenários', view: 'scenario-planning', rotuloDoAtalho: 'Ir para Cenários' }]} />);
        expect(screen.queryByRole('button')).toBeNull();
        expect(screen.getByText('cenários')).toBeTruthy();
    });

    it('sem vemDe nem vaiPara mostra só a frase; filhos entram no fim', () => {
        render(<ComoSeConecta paraQueServe="Só isto."><span>+R$ 60.000</span></ComoSeConecta>);
        expect(screen.getByText('Só isto.')).toBeTruthy();
        expect(screen.queryByText(/De onde vêm/)).toBeNull();
        expect(screen.getByText('+R$ 60.000')).toBeTruthy();
    });
});
