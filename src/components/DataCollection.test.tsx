import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';

const { planoFalso } = vi.hoisted(() => ({ planoFalso: {} as any }));

vi.mock('../hooks/usePlanData', () => ({ usePlan: () => planoFalso }));

import DataCollection from './DataCollection';

const LINHAS = [
    'receitaBruta', 'impostosSobreFaturamento', 'folhaPagamento', 'aluguel', 'despesasOperacionais',
    'marketingFixo', 'administrativo', 'cmv', 'comissoes', 'fretes',
];

Object.assign(planoFalso, {
    anoPlano: 2027,
    anoBase: 2026,
    planData: {
        financialSheet: {
            ...Object.fromEntries(LINHAS.map(l => [l, { values2025: {} }])),
            customCustosFixos: [],
            customCustosVariaveis: [],
        },
        commercial: { clientes: { totalClientesAtivos: {} } },
    },
    summary2025: {
        monthlySummary: [], receitaTotal: 0, custosVariaveisTotal: 0, margemBruta: 0,
        despesasTotal: 0, ebitda: 0, margemEbitda: 0, ticketMedio: 0,
    },
    taxes: {},
});

// Sem globals no Vitest, o Testing Library não desmonta sozinho entre os testes.
afterEach(cleanup);

describe('DataCollection — anos do plano aberto', () => {
    it('no plano 2027, a coleta é de 2026 e não cita 2025', () => {
        const { container } = render(<DataCollection />);
        expect(container.textContent).toMatch(/2026/);
        expect(container.textContent).not.toMatch(/2025/);
    });
});

describe('DataCollection — enviar o levantamento', () => {
    it('ao lado de "Importar da planilha", o botão leva para a tela do levantamento', () => {
        const onIrPara = vi.fn();
        render(<DataCollection onIrPara={onIrPara} />);
        fireEvent.click(screen.getByRole('button', { name: 'Enviar o levantamento (.xlsx)' }));
        expect(onIrPara).toHaveBeenCalledWith('importar-levantamento');
    });
});

describe('DataCollection — explicação e dicas', () => {
    it('mostra a explicação em cima e as dicas novas, sem a coluna Instruções', () => {
        const { container } = render(<DataCollection />);
        expect(container.textContent).toMatch(/antes de tirar imposto ou custo/);
        expect(container.textContent).toMatch(/salários, pró-labore, encargos, benefícios, 13º e férias/i);
        expect(container.textContent).toMatch(/aluguel, condomínio e IPTU/i);
        expect(container.textContent).toMatch(/taxa de cartão e marketplace/i);
        expect(container.textContent).toMatch(/entrega paga pela empresa/i);
        expect(container.textContent).not.toMatch(/Instruções/);
        // Meses com 3 letras na tela; nome inteiro no title.
        expect(container.querySelector('th[title="Setembro"]')?.textContent).toBe('Set');
    });
});
