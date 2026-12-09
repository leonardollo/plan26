import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render } from '@testing-library/react';

vi.mock('../hooks/usePlanData', () => ({ usePlan: () => ({ planData: {}, anoPlano: 2027, anoBase: 2026 }) }));
vi.mock('./Sidebar', () => ({ default: () => null }));
vi.mock('./Dashboard', () => ({ default: () => <div>dashboard</div> }));
vi.mock('./Settings', () => ({ default: () => <div>settings</div> }));
vi.mock('./shared/AvisoDeEstimativa', () => ({ default: () => null }));
vi.mock('./Forecast', () => ({
    default: ({ onIrPara }: { onIrPara?: (v: string) => void }) => <button onClick={() => onIrPara?.('monthly-tracking')}>forecast</button>,
}));

vi.mock('./CalendarioEEconomia', () => ({
    default: ({ onIrPara }: { onIrPara?: (v: string) => void }) => <button onClick={() => onIrPara?.('goal-setting')}>calendario</button>,
}));
vi.mock('./RitmoDiario', () => ({
    default: ({ onIrPara }: { onIrPara?: (v: string) => void }) => <button onClick={() => onIrPara?.('goal-setting')}>ritmo</button>,
}));

import AreaDoPlano from './AreaDoPlano';

const USUARIO = { uid: 'u1', email: 'c@x.com', name: 'C', emailVerified: true } as any;
const montar = (view: any) => <AreaDoPlano user={USUARIO} onLogout={() => {}} currentView={view} setCurrentView={() => {}} />;

afterEach(cleanup);

describe('AreaDoPlano — Forecast', () => {
    it('a tela abre e o link de lançar troca a tela', () => {
        const setCurrentView = vi.fn();
        const { getByText } = render(<AreaDoPlano user={USUARIO} onLogout={() => {}} currentView="forecast" setCurrentView={setCurrentView} />);
        fireEvent.click(getByText('forecast'));
        expect(setCurrentView).toHaveBeenCalledWith('monthly-tracking');
    });
});

describe('AreaDoPlano — calendário e ritmo', () => {
    it('as duas telas abrem e os atalhos trocam a tela', () => {
        for (const [view, texto] of [['calendario-economia', 'calendario'], ['ritmo-diario', 'ritmo']]) {
            const setCurrentView = vi.fn();
            const { getByText, unmount } = render(<AreaDoPlano user={USUARIO} onLogout={() => {}} currentView={view as any} setCurrentView={setCurrentView} />);
            fireEvent.click(getByText(texto));
            expect(setCurrentView).toHaveBeenCalledWith('goal-setting');
            unmount();
        }
    });
});

describe('AreaDoPlano — rolagem', () => {
    it('ao trocar de tela, o conteúdo volta ao topo (o clique na trilha não deixa a tela nova no meio)', () => {
        const { container, rerender } = render(montar('dashboard'));
        const main = container.querySelector('main')!;
        main.scrollTop = 600;
        expect(main.scrollTop).toBe(600);
        rerender(montar('settings'));
        expect(main.scrollTop).toBe(0);
    });
});

describe('AreaDoPlano — guia de preenchimento', () => {
    it('tela sem roteiro não mostra o botão do guia', () => {
        const { queryByRole } = render(montar('dashboard'));
        expect(queryByRole('button', { name: 'Me mostre como preencher esta tela' })).toBeNull();
    });
});
