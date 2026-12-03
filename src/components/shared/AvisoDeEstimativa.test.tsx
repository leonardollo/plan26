import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';

const { planoFalso } = vi.hoisted(() => ({ planoFalso: {} as any }));
vi.mock('../../hooks/usePlanData', () => ({ usePlan: () => planoFalso }));

import AvisoDeEstimativa from './AvisoDeEstimativa';

const comEstimativa = (estimativaInicial: unknown) =>
    Object.assign(planoFalso, { anoBase: 2026, planData: { estimativaInicial }, confirmarDadosReais: vi.fn() });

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
