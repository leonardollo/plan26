import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';

const { planoFalso } = vi.hoisted(() => ({ planoFalso: {} as any }));
vi.mock('../hooks/usePlanData', () => ({ usePlan: () => planoFalso }));

import ScenarioPlanning from './ScenarioPlanning';
import { planoDeTeste } from './orcamento/planoDeTeste.test.apoio';

function usar(modos: Record<string, string>, extra: Record<string, any> = {}) {
    Object.keys(planoFalso).forEach(k => delete planoFalso[k]);
    const base = planoDeTeste(extra);
    Object.assign(planoFalso, base, { planData: { ...base.planData, scenariosInputMode: modos } });
}
const todosEmPercentual = { Otimista: 'percentage', Conservador: 'percentage', Disruptivo: 'percentage' };

afterEach(cleanup);

describe('ScenarioPlanning — modo de projeção', () => {
    it('cada cenário tem os três modos, e "Partir da meta" troca o modo', () => {
        const updateScenarioInputMode = vi.fn();
        usar(todosEmPercentual, { updateScenarioInputMode });
        render(<ScenarioPlanning />);
        expect(screen.getAllByRole('button', { name: '% Crescimento' })).toHaveLength(3);
        expect(screen.getAllByRole('button', { name: 'Manual' })).toHaveLength(3);
        const meta = screen.getAllByRole('button', { name: 'Partir da meta' });
        expect(meta).toHaveLength(3);
        fireEvent.click(meta[1]);
        expect(updateScenarioInputMode).toHaveBeenCalledWith('Conservador', 'meta');
    });

    it('fora do modo meta, a ponte e o "fecha?" não aparecem', () => {
        usar(todosEmPercentual);
        render(<ScenarioPlanning />);
        expect(screen.queryByText('Falta explicar')).toBeNull();
        expect(screen.queryByText(/o lucro de 2027 é/)).toBeNull();
    });

    it('cenário em modo meta mostra a ajuda, a ponte e o "fecha?"', () => {
        usar({ Otimista: 'percentage', Conservador: 'meta', Disruptivo: 'percentage' });
        render(<ScenarioPlanning />);
        expect(screen.getByText('A receita deste cenário passa a ser a sua meta de receita.')).toBeTruthy();
        expect(screen.getByText('Falta explicar')).toBeTruthy();
        expect(screen.getByText(/o lucro de 2027 é/)).toBeTruthy();
    });

    it('no plano de um cliente, fala da meta do plano', () => {
        usar({ Otimista: 'percentage', Conservador: 'meta', Disruptivo: 'percentage' }, { planoDeCliente: { uid: 'c1' } });
        render(<ScenarioPlanning />);
        expect(screen.getByText('A receita deste cenário passa a ser a meta de receita do plano.')).toBeTruthy();
    });
});
