import React from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render } from '@testing-library/react';
import { ValorDaPlanilha, TotalDaPlanilha, textosDoValor, semRS } from './ValorDaPlanilha';

afterEach(cleanup);

describe('regra de exibição dos valores da planilha', () => {
    it('999.999 aparece inteiro, sem versão compacta', () => {
        const { container } = render(<ValorDaPlanilha valor={999999} />);
        expect(container.textContent).toBe('999.999');
        expect(textosDoValor(999999)).toEqual({ cheio: '999.999', curto: '999.999' });
    });

    it('1.234.567,89 tem os dois textos (inteiro e "1,23 mi"), escolhidos pela largura via CSS', () => {
        const { container } = render(<ValorDaPlanilha valor={1234567.89} />);
        expect(container.textContent).toContain('1.234.568');
        expect(container.textContent).toContain('1,23 mi');
        expect(container.querySelector('span[title]')?.getAttribute('title')).toBe('1.234.567,89');
        expect(container.innerHTML).toContain('xl:@max-[1150px]:inline');
    });

    it('abaixo de mil mantém os centavos; total sem R$ e sem centavos', () => {
        expect(textosDoValor(123.45).cheio).toBe('123,45');
        const { container } = render(<TotalDaPlanilha valor={14896295.64} />);
        expect(container.textContent).toBe('14.896.296');
    });

    it('total: centavos só abaixo de mil (49,9 / 12,5 / 0,4), sem centavos de mil em diante', () => {
        const txt = (v: number) => { const r = render(<TotalDaPlanilha valor={v} />); const t = r.container.textContent; r.unmount(); return t; };
        expect(txt(49.9)).toBe('49,9');
        expect(txt(12.5)).toBe('12,5');
        expect(txt(0.4)).toBe('0,4');
        expect(txt(1234.56)).toBe('1.235');
    });

    it('o compacto só vale em tela larga (xl) com caixa estreita; em tela estreita mostra o inteiro', () => {
        const { container } = render(<ValorDaPlanilha valor={1234567} />);
        const [cheio, curto] = Array.from(container.querySelectorAll('span > span'));
        expect(cheio.className).toContain('xl:@max-[1150px]:hidden');
        expect(curto.className).toContain('hidden');
        expect(curto.className).toContain('xl:@max-[1150px]:inline');
    });

    it('semRS tira o R$ também de negativos', () => {
        expect(semRS('R$\u00a012,50')).toBe('12,50');
        expect(semRS('-R$\u00a012,50')).toBe('-12,50');
        expect(semRS('R$\u00a0-12,50')).toBe('-12,50');
    });
});
