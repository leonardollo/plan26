import React from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render } from '@testing-library/react';
import { ValorDaPlanilha, TotalDaPlanilha, textosDoValor } from './ValorDaPlanilha';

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
        expect(container.innerHTML).toContain('@[1150px]:inline');
    });

    it('abaixo de mil mantém os centavos; total sem R$ e sem centavos', () => {
        expect(textosDoValor(123.45).cheio).toBe('123,45');
        const { container } = render(<TotalDaPlanilha valor={14896295.64} />);
        expect(container.textContent).toBe('14.896.296');
    });
});
