import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import CurrencyInput from './CurrencyInput';

afterEach(cleanup);

const digitar = (texto: string, percentual: boolean) => {
    cleanup();
    const onChange = vi.fn();
    render(<CurrencyInput value={null} onChange={onChange} aria-label="campo" percentual={percentual} />);
    const campo = screen.getByLabelText('campo');
    fireEvent.focus(campo);
    fireEvent.change(campo, { target: { value: texto } });
    fireEvent.blur(campo);
    return onChange;
};

describe('CurrencyInput — ponto decimal só em campo de porcentagem', () => {
    it('porcentagem: "13.03" é 13,03 e "8.5" é 8,5', () => {
        expect(digitar('13.03', true)).toHaveBeenCalledWith('13.03');
        expect(digitar('8.5', true)).toHaveBeenCalledWith('8.5');
    });
    it('porcentagem: "1.303" continua milhar e "13,03" continua decimal', () => {
        expect(digitar('1.303', true)).toHaveBeenCalledWith('1303');
        expect(digitar('13,03', true)).toHaveBeenCalledWith('13.03');
    });
    it('dinheiro não muda: "13.03" continua 1303', () => {
        expect(digitar('13.03', false)).toHaveBeenCalledWith('1303');
    });
});
