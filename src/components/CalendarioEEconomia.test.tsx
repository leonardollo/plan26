import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';

const { planoFalso } = vi.hoisted(() => ({ planoFalso: {} as any }));
vi.mock('../hooks/usePlanData', () => ({ usePlan: () => planoFalso }));

import CalendarioEEconomia from './CalendarioEEconomia';

const HOJE = new Date(2026, 11, 3, 10);
const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];

const economiaDeHoje = {
    consultadoEm: '2026-12-03',
    selic: { valor: 15, data: '2026-12-02' },
    ipca12m: { valor: 4.68, data: '2026-11-01' },
    dolar: { valor: 5.43, data: '2026-12-02' },
    focus: { ano: 2027, ipca: { valor: 4.2, data: '2026-11-27' } },
};

function usar(o: { calendario?: any; levantamento?: any; workingDays?: number; receitaBase?: Record<string, number> } = {}) {
    Object.keys(planoFalso).forEach(k => delete planoFalso[k]);
    Object.assign(planoFalso, {
        anoPlano: 2027,
        planData: {
            calendario: o.calendario,
            levantamento: o.levantamento,
            commercialPlanning: { salesFunnel: { workingDays: o.workingDays ?? 252 } },
            financialSheet: { receitaBruta: { values2025: o.receitaBase ?? {} } },
        },
        goals2026: { inflacaoPrevista: 4.5 },
        updateCalendario: vi.fn(),
        updateCommercialPlanning: vi.fn(),
        updateInflation: vi.fn(),
    });
}

type Resposta = { corpo: unknown } | 'erro';
function fetchFalso(regras: [string, Resposta][]) {
    return vi.fn((url: string) => {
        const r = regras.find(([t]) => url.includes(t))?.[1] ?? 'erro';
        if (r === 'erro') return Promise.reject(new TypeError('Failed to fetch'));
        return Promise.resolve({ ok: true, status: 200, json: async () => r.corpo } as Response);
    }) as unknown as typeof fetch & ReturnType<typeof vi.fn>;
}
const sgs = (data: string, valor: string) => ({ corpo: [{ data, valor }] });
const focus = (data: string, mediana: number) => ({ corpo: { value: [{ Data: data, Mediana: mediana }] } });
const TUDO_CERTO: [string, Resposta][] = [
    ['bcdata.sgs.432/', sgs('02/12/2026', '13.75')],
    ['bcdata.sgs.13522/', sgs('01/11/2026', '4.68')],
    ['bcdata.sgs.1/', sgs('02/12/2026', '5.4321')],
    ["'IPCA'", focus('2026-11-27', 5.1885)],
    ["'Selic'", focus('2026-11-27', 12.5)],
    ["'PIB%20Total'", focus('2026-11-27', 1.9)],
    ["'C%C3%A2mbio'", focus('2026-11-27', 5.6)],
];

const montar = async (buscar: typeof fetch = fetchFalso([])) => {
    const r = render(<CalendarioEEconomia hoje={HOJE} buscar={buscar} />);
    await act(async () => {});
    return r;
};
const gravacoes = () => [planoFalso.updateCalendario, planoFalso.updateCommercialPlanning, planoFalso.updateInflation]
    .reduce((s: number, f: any) => s + f.mock.calls.length, 0);

afterEach(cleanup);

describe('CalendarioEEconomia — o ano', () => {
    it('2027 sem calendário: janeiro com 20 dias úteis, 254 no ano, e o funil oferece trocar os 252', async () => {
        usar({ calendario: { diasPorSemana: 5, horasPorDia: 8, contarPontosFacultativos: false, datas: [], economia: economiaDeHoje } });
        await montar();
        const janeiro = within(screen.getByRole('region', { name: 'Janeiro' }));
        expect(janeiro.getByText('20 dias úteis')).toBeTruthy();
        expect(janeiro.getByText(/Confraternização Universal/)).toBeTruthy();
        const maio = within(screen.getByRole('region', { name: 'Maio' }));
        expect(maio.getByText(/Dia das Mães/)).toBeTruthy();
        expect(maio.getByText(/Corpus Christi \(ponto facultativo\)/)).toBeTruthy();
        expect(screen.getByText('254 dias úteis no ano')).toBeTruthy();
        expect(screen.getByText('O plano comercial usa 252 dias úteis.')).toBeTruthy();
        fireEvent.click(screen.getByRole('button', { name: 'Usar os 254 do calendário' }));
        expect(planoFalso.updateCommercialPlanning).toHaveBeenCalledTimes(1);
        expect(planoFalso.updateCommercialPlanning).toHaveBeenCalledWith('salesFunnel', 'workingDays', '254');
    });

    it('funil já com o número do calendário: sem botão', async () => {
        usar({ workingDays: 254, calendario: { economia: economiaDeHoje } });
        await montar();
        expect(screen.queryByRole('button', { name: /Usar os .* do calendário/ })).toBeNull();
    });

    it('nenhuma gravação ao montar, nem com sugestão do levantamento', async () => {
        const buscar = fetchFalso(TUDO_CERTO);
        usar({
            calendario: { economia: economiaDeHoje },
            levantamento: { abas: { '1-empresa': { campos: {
                'campo/dias-de-funcionamento-por-semana': { colunas: { B: 6 } },
                'campo/horas-de-funcionamento-por-dia': { colunas: { B: 9 } },
            }, listas: {} } } },
        });
        await montar(buscar);
        expect(gravacoes()).toBe(0);
        expect(buscar).not.toHaveBeenCalled();
    });

    it('sugestão do levantamento: "Usar" grava dias e horas uma vez', async () => {
        usar({
            calendario: { economia: economiaDeHoje },
            levantamento: { abas: { '1-empresa': { campos: {
                'campo/dias-de-funcionamento-por-semana': { colunas: { B: 6 } },
                'campo/horas-de-funcionamento-por-dia': { colunas: { B: 9 } },
            }, listas: {} } } },
        });
        await montar();
        expect(screen.getByText('No levantamento: 6 dias por semana, 9 horas por dia.')).toBeTruthy();
        fireEvent.click(screen.getByRole('button', { name: 'Usar o que veio do levantamento' }));
        expect(planoFalso.updateCalendario).toHaveBeenCalledTimes(1);
        expect(planoFalso.updateCalendario).toHaveBeenCalledWith({ diasPorSemana: 6, horasPorDia: 9 });
    });

    it('levantamento com valor impossível (128 dias, 27,2 h): sem sugestão', async () => {
        usar({
            calendario: { economia: economiaDeHoje },
            levantamento: { abas: { '1-empresa': { campos: {
                'campo/dias-de-funcionamento-por-semana': { colunas: { B: 128 } },
                'campo/horas-de-funcionamento-por-dia': { colunas: { B: 27.2 } },
            }, listas: {} } } },
        });
        await montar();
        expect(screen.queryByText(/No levantamento:/)).toBeNull();
    });

    it('acrescentar um feriado da cidade grava a lista com ele', async () => {
        usar({ calendario: { datas: [{ id: 'x', data: '2027-01-20', nome: 'São Sebastião', tipo: 'feriado' }], economia: economiaDeHoje } });
        await montar();
        fireEvent.change(screen.getByLabelText('Data'), { target: { value: '2027-06-24' } });
        fireEvent.change(screen.getByLabelText('Nome'), { target: { value: '  São João  ' } });
        fireEvent.click(screen.getByRole('button', { name: 'Acrescentar' }));
        expect(planoFalso.updateCalendario).toHaveBeenCalledTimes(1);
        const { datas } = planoFalso.updateCalendario.mock.calls[0][0];
        expect(datas).toHaveLength(2);
        expect(datas[1]).toMatchObject({ data: '2027-06-24', nome: 'São João', tipo: 'feriado' });
    });

    it('dias de funcionamento: trocar grava; a caixa de Carnaval grava', async () => {
        usar({ calendario: { economia: economiaDeHoje } });
        await montar();
        fireEvent.change(screen.getByLabelText('Dias de funcionamento por semana'), { target: { value: '6' } });
        expect(planoFalso.updateCalendario).toHaveBeenLastCalledWith({ diasPorSemana: 6 });
        fireEvent.click(screen.getByLabelText('Contar Carnaval e Corpus Christi como folga'));
        expect(planoFalso.updateCalendario).toHaveBeenLastCalledWith({ contarPontosFacultativos: true });
    });
});

describe('CalendarioEEconomia — economia', () => {
    it('sem consulta de hoje: busca ao abrir, mostra e guarda; "Usar" leva a inflação para as Metas', async () => {
        usar();
        const buscar = fetchFalso(TUDO_CERTO);
        await montar(buscar);
        expect(buscar).toHaveBeenCalledTimes(7);
        const economia = within(screen.getByRole('region', { name: 'Economia' }));
        expect(economia.getByText('13,75% ao ano')).toBeTruthy();
        expect(economia.getByText('R$ 5,43')).toBeTruthy();
        expect(economia.getByText('5,19%')).toBeTruthy();
        expect(planoFalso.updateCalendario).toHaveBeenCalledTimes(1);
        expect(planoFalso.updateCalendario.mock.calls[0][0].economia.selic).toEqual({ valor: 13.75, data: '2026-12-02' });
        fireEvent.click(screen.getByRole('button', { name: 'Usar 5,19% como inflação prevista nas Metas' }));
        expect(planoFalso.updateInflation).toHaveBeenCalledTimes(1);
        expect(planoFalso.updateInflation).toHaveBeenCalledWith('5.19');
    });

    it('falha total sem nada guardado: avisa e a tela segue usável', async () => {
        usar();
        await montar(fetchFalso([]));
        expect(screen.getByText(/Não foi possível buscar os números do Banco Central agora/)).toBeTruthy();
        expect(planoFalso.updateCalendario).not.toHaveBeenCalled();
        expect(screen.getByText('254 dias úteis no ano')).toBeTruthy();
    });

    it('falha total com consulta antiga: mostra o último valor e a data', async () => {
        usar({ calendario: { economia: { ...economiaDeHoje, consultadoEm: '2026-11-20' } } });
        await montar(fetchFalso([]));
        expect(screen.getByText('15,00% ao ano')).toBeTruthy();
        expect(screen.getByText(/Números de 20\/11\/2026/)).toBeTruthy();
        expect(planoFalso.updateCalendario).not.toHaveBeenCalled();
    });

    it('falha parcial: o que veio aparece, o que falhou fica sem número', async () => {
        usar();
        await montar(fetchFalso([TUDO_CERTO[0]]));
        const economia = within(screen.getByRole('region', { name: 'Economia' }));
        expect(economia.getByText('13,75% ao ano')).toBeTruthy();
        expect(economia.getAllByText('sem dado').length).toBeGreaterThan(0);
        expect(screen.queryByRole('button', { name: /como inflação prevista/ })).toBeNull();
    });

    it('"Atualizar" busca de novo mesmo com a consulta de hoje', async () => {
        usar({ calendario: { economia: economiaDeHoje } });
        const buscar = fetchFalso(TUDO_CERTO);
        await montar(buscar);
        expect(buscar).not.toHaveBeenCalled();
        await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Atualizar' })); });
        expect(buscar).toHaveBeenCalledTimes(7);
    });
});

describe('CalendarioEEconomia — clima e sazonalidade', () => {
    it('diz que não há previsão do tempo confiável e mostra meses fortes e fracos', async () => {
        usar({
            calendario: { economia: economiaDeHoje },
            receitaBase: Object.fromEntries(MESES.map((m, i) => [m, (i + 1) * 1000])),
            levantamento: { abas: { '1-empresa': { campos: {
                'campo/meses-mais-fortes-do-ano': { colunas: { B: 'Dezembro e janeiro' } },
                'campo/meses-mais-fracos-do-ano': { colunas: { B: 'Junho e julho' } },
            }, listas: {} } } },
        });
        await montar();
        const clima = within(screen.getByRole('region', { name: 'Clima e sazonalidade' }));
        expect(clima.getByText(/Não existe previsão do tempo confiável para o ano inteiro/)).toBeTruthy();
        expect(clima.getByText('Dezembro e janeiro')).toBeTruthy();
        expect(clima.getByText('Junho e julho')).toBeTruthy();
        expect(clima.getByText('Meses mais fracos no ano base: janeiro, fevereiro e março.')).toBeTruthy();
        expect(clima.getByText('Meses mais fortes no ano base: dezembro, novembro e outubro.')).toBeTruthy();
    });
});
