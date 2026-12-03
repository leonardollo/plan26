import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';

const { planoFalso } = vi.hoisted(() => ({ planoFalso: {} as any }));
vi.mock('../../hooks/usePlanData', () => ({ usePlan: () => planoFalso }));

import AvisoDeEstimativa from './AvisoDeEstimativa';

const comEstimativa = (estimativaInicial: unknown) =>
    Object.assign(planoFalso, { anoBase: 2026, planData: { estimativaInicial }, confirmarDadosReais: vi.fn(), planoDeCliente: null });

afterEach(cleanup);

describe('AvisoDeEstimativa', () => {
    it('plano sem estimativa (ou plano antigo, sem o campo) não mostra nada', () => {
        for (const vazio of [undefined, null, { campos: [] }]) {
            comEstimativa(vazio);
            const { container } = render(<AvisoDeEstimativa onPreencher={() => {}} />);
            expect(container.textContent).toBe('');
            cleanup();
        }
    });

    it('diz quais linhas são estimativa e de que ano', () => {
        comEstimativa({ campos: ['receitaBruta', 'cmv'] });
        render(<AvisoDeEstimativa onPreencher={() => {}} />);
        expect(screen.getByRole('status').textContent).toMatch(/números de 2026 é estimativa/);
        expect(screen.getByText('Receita Bruta Total, CMV')).toBeTruthy();
    });

    it('a explicação só fala do que está marcado', () => {
        comEstimativa({ campos: ['receitaBruta'] });
        render(<AvisoDeEstimativa />);
        expect(screen.getByRole('status').textContent).toMatch(/total do ano dividido por 12/);
        expect(screen.getByRole('status').textContent).not.toMatch(/margem/);
        cleanup();
        comEstimativa({ campos: ['cmv'] });
        render(<AvisoDeEstimativa />);
        expect(screen.getByRole('status').textContent).toMatch(/CMV: calculado a partir de um total ou de uma margem/);
        expect(screen.getByRole('status').textContent).not.toMatch(/dividido por 12/);
    });

    it('o aviso sai na impressão e o relatório leva a nota sem botões', () => {
        comEstimativa({ campos: ['receitaBruta'] });
        render(<AvisoDeEstimativa />);
        expect(screen.getByRole('status').className).not.toMatch(/no-print/);
        cleanup();
        const { container } = render(<AvisoDeEstimativa soTexto />);
        expect(container.textContent).toMatch(/este relatório usa estimativas/);
        expect(container.querySelector('button')).toBeNull();
    });

    it('o admin, dentro do plano de um cliente, vê o aviso mas não confirma por ele', () => {
        comEstimativa({ campos: ['receitaBruta'] });
        planoFalso.planoDeCliente = { uid: 'c1' };
        render(<AvisoDeEstimativa onPreencher={() => {}} />);
        expect(screen.getByRole('status').textContent).toMatch(/empresa do cliente/);
        expect(screen.queryByRole('button', { name: 'Já conferi, esses são os meus números' })).toBeNull();
    });

    it('"Preencher os números reais" leva para a Coleta; na própria Coleta o botão não aparece', () => {
        comEstimativa({ campos: ['receitaBruta'] });
        const ir = vi.fn();
        render(<AvisoDeEstimativa onPreencher={ir} />);
        fireEvent.click(screen.getByRole('button', { name: 'Preencher os números reais' }));
        expect(ir).toHaveBeenCalledTimes(1);
        cleanup();
        render(<AvisoDeEstimativa />);
        expect(screen.queryByRole('button', { name: 'Preencher os números reais' })).toBeNull();
    });

    it('"Já conferi" encerra a estimativa', () => {
        comEstimativa({ campos: ['receitaBruta'] });
        render(<AvisoDeEstimativa />);
        fireEvent.click(screen.getByRole('button', { name: 'Já conferi, esses são os meus números' }));
        expect(planoFalso.confirmarDadosReais).toHaveBeenCalledTimes(1);
    });
});
