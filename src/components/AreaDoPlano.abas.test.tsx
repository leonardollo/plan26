import React, { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render } from '@testing-library/react';

vi.mock('../hooks/usePlanData', () => ({ usePlan: () => ({ planData: {}, anoPlano: 2027, anoBase: 2026 }) }));
vi.mock('./shared/AvisoDeEstimativa', () => ({ default: () => null }));
// O menu lateral troca de tela direto, sem aba: é o caminho que não pode herdar a aba do atalho.
vi.mock('./Sidebar', () => ({
    default: ({ setCurrentView }: { setCurrentView: (v: string) => void }) => (
        <>
            <button onClick={() => setCurrentView('data-collection')}>menu-coleta</button>
            <button onClick={() => setCurrentView('financial-planning')}>menu-financeiro</button>
        </>
    ),
}));
vi.mock('./DataCollection', () => ({
    default: ({ onIrPara }: { onIrPara?: (v: string, aba?: string) => void }) => (
        <button onClick={() => onIrPara?.('financial-planning', 'investimentos')}>coleta</button>
    ),
}));
vi.mock('./FinancialPlanning2026', () => ({
    default: ({ abaInicial }: { abaInicial?: string }) => <div>financeiro:{abaInicial ?? 'nenhuma'}</div>,
}));

import AreaDoPlano from './AreaDoPlano';
import type { View } from '../types';

const USUARIO = { uid: 'u1', email: 'c@x.com', name: 'C', emailVerified: true } as any;
const Casca: React.FC = () => {
    const [view, setView] = useState<View>('data-collection');
    return <AreaDoPlano user={USUARIO} onLogout={() => {}} currentView={view} setCurrentView={setView} />;
};

afterEach(cleanup);

describe('AreaDoPlano — atalho com aba', () => {
    it('o atalho abre o Planejamento Financeiro já na aba pedida', () => {
        const { getByText } = render(<Casca />);
        fireEvent.click(getByText('coleta'));
        expect(getByText('financeiro:investimentos')).toBeTruthy();
    });

    it('depois, pelo menu, a tela abre sem aba', () => {
        const { getByText } = render(<Casca />);
        fireEvent.click(getByText('coleta'));
        fireEvent.click(getByText('menu-coleta'));
        fireEvent.click(getByText('menu-financeiro'));
        expect(getByText('financeiro:nenhuma')).toBeTruthy();
    });
});
