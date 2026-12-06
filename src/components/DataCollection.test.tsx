import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';

const { planoFalso } = vi.hoisted(() => ({ planoFalso: {} as any }));

vi.mock('../hooks/usePlanData', () => ({ usePlan: () => planoFalso }));

// A ficha de pessoas tem teste próprio; aqui só importa saber qual aba abriu.
vi.mock('./shared/PeopleDataSheet', () => ({ default: () => <div>ficha-de-pessoas</div> }));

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

describe('DataCollection — trazer meus dados', () => {
    it('um botão só no topo, "Trazer meus dados", leva à tela que junta as três importações', () => {
        const onIrPara = vi.fn();
        render(<DataCollection onIrPara={onIrPara} />);
        expect(screen.queryByRole('button', { name: 'Importar da planilha' })).toBeNull();
        expect(screen.queryByRole('button', { name: 'Enviar o levantamento (.xlsx)' })).toBeNull();
        const botoes = screen.getAllByRole('button', { name: 'Trazer meus dados' });
        // um no topo e um no "Como se conecta"
        expect(botoes).toHaveLength(2);
        for (const b of botoes) fireEvent.click(b);
        expect(onIrPara.mock.calls).toEqual([['importar-levantamento'], ['importar-levantamento']]);
    });

    it('o botão Calcular dos impostos fala da tela de Impostos, não de "Aba 2"', () => {
        const { container } = render(<DataCollection />);
        expect(container.innerHTML).not.toMatch(/Aba 2/);
        expect(screen.getByTitle('Recalcular com base na tela de Impostos')).toBeTruthy();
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

describe('DataCollection — de onde vem e para onde vai', () => {
    it('diz que é o retrato do ano que passou e de onde vem e para onde vai, com atalhos', () => {
        const onIrPara = vi.fn();
        const { container } = render(<DataCollection onIrPara={onIrPara} />);
        expect(container.textContent).toMatch(/É o retrato de 2026\. Tudo o que o plano projeta parte daqui\./);
        expect(container.textContent).toMatch(/cenários/i);
        fireEvent.click(screen.getByRole('button', { name: 'Ver Cenários' }));
        expect(onIrPara).toHaveBeenCalledWith('scenario-planning');
        expect(screen.queryByRole('button', { name: 'Importar do Diagnóstico' })).toBeNull();
    });
});

describe('DataCollection — aba pedida por atalho', () => {
    it('abre na aba pedida; nome desconhecido abre nos dados financeiros', () => {
        const { unmount } = render(<DataCollection abaInicial="people" />);
        expect(screen.getByText('ficha-de-pessoas')).toBeTruthy();
        unmount();
        render(<DataCollection abaInicial="qualquer-coisa" />);
        expect(screen.queryByText('ficha-de-pessoas')).toBeNull();
        expect(screen.getByText('RECEITA')).toBeTruthy();
    });
});

describe('DataCollection — aba de caixa e dívidas', () => {
    it('a aba se chama "Caixa e dívidas em 31/12" do ano base, e não "Investimentos"', () => {
        render(<DataCollection />);
        expect(screen.getByRole('button', { name: 'Caixa e dívidas em 31/12/2026' })).toBeTruthy();
        expect(screen.queryByRole('button', { name: 'Investimentos' })).toBeNull();
    });
});
