import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';

vi.mock('../hooks/usePlanData', () => ({ usePlan: () => ({ anoPlano: 2027, anoBase: 2026 }) }));

import HelpGuide from './HelpGuide';

afterEach(cleanup);

describe('HelpGuide — ordem recomendada', () => {
    it('usa as etapas da trilha, na ordem, e diz o nome no menu quando é outro', () => {
        render(<HelpGuide />);
        expect(screen.getByText('Números de 2026')).toBeTruthy();
        expect(screen.getByText('Resumo e Relatório')).toBeTruthy();
        expect(screen.getByText('no menu: Coleta de Dados 2026')).toBeTruthy();
        expect(screen.getByText('no menu: Configurações')).toBeTruthy();
        expect(screen.queryByText('no menu: Impostos')).toBeNull();
    });
});
