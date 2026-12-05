import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render } from '@testing-library/react';

vi.mock('../hooks/usePlanData', () => ({ usePlan: () => ({ planData: {}, anoPlano: 2027, anoBase: 2026 }) }));
vi.mock('./Sidebar', () => ({ default: () => null }));
vi.mock('./Dashboard', () => ({ default: () => <div>dashboard</div> }));
vi.mock('./Settings', () => ({ default: () => <div>settings</div> }));
vi.mock('./shared/AvisoDeEstimativa', () => ({ default: () => null }));

import AreaDoPlano from './AreaDoPlano';

const USUARIO = { uid: 'u1', email: 'c@x.com', name: 'C', emailVerified: true } as any;
const montar = (view: any) => <AreaDoPlano user={USUARIO} onLogout={() => {}} currentView={view} setCurrentView={() => {}} />;

afterEach(cleanup);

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
