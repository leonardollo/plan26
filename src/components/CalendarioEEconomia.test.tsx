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

/** `economia`: o que está guardado no navegador (padrão: a consulta de hoje, completa); null = nada guardado. */
function usar(o: { calendario?: any; levantamento?: any; workingDays?: number; receitaBase?: Record<string, number>; economia?: any; inflacao?: number | null; planoDeCliente?: any; foto?: any } = {}) {
    Object.keys(planoFalso).forEach(k => delete planoFalso[k]);
    localStorage.clear();
    if (o.economia !== null) localStorage.setItem('plan:economia:2027', JSON.stringify(o.economia ?? economiaDeHoje));
    Object.assign(planoFalso, {
        anoPlano: 2027,
        planoDeCliente: o.planoDeCliente ?? null,
        planData: {
            calendario: o.calendario,
            levantamento: o.levantamento,
            commercialPlanning: { salesFunnel: { workingDays: o.workingDays ?? 252 } },
            financialSheet: { receitaBruta: { values2025: o.receitaBase ?? {} } },
            economia: o.foto,
        },
        goals2026: { inflacaoPrevista: o.inflacao === undefined ? 4.5 : o.inflacao },
        updateCalendario: vi.fn(),
        updateCommercialPlanning: vi.fn(),
        updateInflation: vi.fn(),
        guardarFotoDaEconomia: vi.fn(),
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
const focus = (indicador: string, data: string, mediana: number) =>
    ({ corpo: { value: [{ Indicador: indicador, Data: data, DataReferencia: '2027', baseCalculo: 0, Mediana: mediana }] } });
const TUDO_CERTO: [string, Resposta][] = [
    ['bcdata.sgs.432/', sgs('02/12/2026', '13.75')],
    ['bcdata.sgs.13522/', sgs('01/11/2026', '4.68')],
    ['bcdata.sgs.1/', sgs('02/12/2026', '5.4321')],
    ["'IPCA'", focus('IPCA', '2026-11-27', 5.1885)],
    ["'Selic'", focus('Selic', '2026-11-27', 12.5)],
    ["'PIB%20Total'", focus('PIB Total', '2026-11-27', 1.9)],
    ["'C%C3%A2mbio'", focus('Câmbio', '2026-11-27', 5.6)],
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
        expect(screen.getByText('O Funil de Vendas usa 252 dias úteis nas contas dele. A Rotina do time (Comercial e RH) já usa os 254 do calendário.')).toBeTruthy();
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

describe('CalendarioEEconomia — economia (no navegador, nunca no plano)', () => {
    const guardada = () => JSON.parse(localStorage.getItem('plan:economia:2027') ?? 'null');

    it('sem consulta de hoje: busca ao abrir e guarda no navegador, sem gravar no plano', async () => {
        usar({ economia: null });
        const buscar = fetchFalso(TUDO_CERTO);
        await montar(buscar);
        expect(buscar).toHaveBeenCalledTimes(7);
        const economia = within(screen.getByRole('region', { name: 'Economia' }));
        expect(economia.getByText('13,75% ao ano')).toBeTruthy();
        expect(economia.getByText('R$ 5,43')).toBeTruthy();
        expect(economia.getByText('5,19%')).toBeTruthy();
        expect(gravacoes()).toBe(0);
        expect(planoFalso.guardarFotoDaEconomia).not.toHaveBeenCalled();
        expect(guardada().selic).toEqual({ valor: 13.75, data: '2026-12-02' });
        fireEvent.click(screen.getByRole('button', { name: 'Usar 5,19% como inflação prevista nas Metas' }));
        expect(planoFalso.updateInflation).toHaveBeenCalledTimes(1);
        expect(planoFalso.updateInflation).toHaveBeenCalledWith('5.19');
    });

    it('admin no plano do cliente: abrir e buscar não grava no plano', async () => {
        usar({ economia: null, planoDeCliente: { uid: 'c1', email: 'c@x.com' } });
        await montar(fetchFalso(TUDO_CERTO));
        expect(gravacoes()).toBe(0);
    });

    it('economia que está no plano é ignorada (vale a do navegador)', async () => {
        usar({ calendario: { economia: { ...economiaDeHoje, selic: { valor: 99, data: '2026-12-02' } } } });
        await montar();
        expect(screen.queryByText('99,00% ao ano')).toBeNull();
        expect(screen.getByText('15,00% ao ano')).toBeTruthy();
    });

    it('falha total sem nada guardado: avisa e a tela segue usável', async () => {
        usar({ economia: null });
        await montar(fetchFalso([]));
        expect(screen.getByText(/Não foi possível buscar os números do Banco Central agora/)).toBeTruthy();
        expect(gravacoes()).toBe(0);
        expect(screen.getByText('254 dias úteis no ano')).toBeTruthy();
    });

    it('falha total com consulta antiga: mostra o último valor e a data', async () => {
        usar({ economia: { ...economiaDeHoje, consultadoEm: '2026-11-20' } });
        await montar(fetchFalso([]));
        expect(screen.getByText('15,00% ao ano')).toBeTruthy();
        expect(screen.getByText(/Buscado em 20\/11\/2026/)).toBeTruthy();
    });

    it('falha parcial: o que veio aparece, avisa, e a próxima abertura tenta de novo', async () => {
        usar({ economia: null });
        await montar(fetchFalso([TUDO_CERTO[0]]));
        const economia = within(screen.getByRole('region', { name: 'Economia' }));
        expect(economia.getByText('13,75% ao ano')).toBeTruthy();
        expect(economia.getAllByText('sem dado').length).toBeGreaterThan(0);
        expect(economia.getByText('Parte dos números não veio. Clique em Atualizar.')).toBeTruthy();
        expect(screen.queryByRole('button', { name: /como inflação prevista/ })).toBeNull();
        cleanup();
        const buscar = fetchFalso(TUDO_CERTO);
        await montar(buscar);
        expect(buscar).toHaveBeenCalledTimes(7);
        expect(screen.queryByText('Parte dos números não veio. Clique em Atualizar.')).toBeNull();
    });

    it('"Atualizar" busca de novo mesmo com a consulta de hoje', async () => {
        usar();
        const buscar = fetchFalso(TUDO_CERTO);
        await montar(buscar);
        expect(buscar).not.toHaveBeenCalled();
        await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Atualizar' })); });
        expect(buscar).toHaveBeenCalledTimes(7);
        expect(gravacoes()).toBe(0);
        // O clique grava a foto no plano (é a que a IA lê), com os números desta busca.
        expect(planoFalso.guardarFotoDaEconomia).toHaveBeenCalledTimes(1);
        expect(planoFalso.guardarFotoDaEconomia.mock.calls[0][0]).toMatchObject({
            selicHoje: 13.75, ipca12m: 4.68, dolar: 5.4321,
            focus: { ano: 2027, ipca: 5.1885, selic: 12.5, pib: 1.9, cambio: 5.6 },
        });
    });

    it('"Atualizar" que falha não grava foto', async () => {
        usar();
        await montar(fetchFalso([]));
        await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Atualizar' })); });
        expect(planoFalso.guardarFotoDaEconomia).not.toHaveBeenCalled();
    });

    it('diz a fonte e a data, e para que serve cada número no plano', async () => {
        usar();
        await montar();
        const economia = within(screen.getByRole('region', { name: 'Economia' }));
        expect(economia.getByText('Fonte: Banco Central do Brasil (Selic, IPCA, dólar e a pesquisa Focus). Buscado em 03/12/2026. Não é a IA que gera estes números.')).toBeTruthy();
        expect(economia.getByText(/Para que serve no plano: inflação das despesas fixas/)).toBeTruthy();
        expect(economia.getByText(/Para que serve no plano: referência para o juro de empréstimo novo/)).toBeTruthy();
        expect(economia.getByText(/Para que serve no plano: comparar com o crescimento da sua meta/)).toBeTruthy();
        expect(economia.getAllByText(/Para que serve no plano: só para quem importa ou exporta/).length).toBe(2);
        expect(economia.getByText('A IA ainda não usa estes números: clique em Atualizar.')).toBeTruthy();
    });

    it('foto do plano com mais de 30 dias: avisa para atualizar; recente: diz que é a que a IA usa', async () => {
        usar({ foto: { buscadoEm: '2026-10-20T12:00:00.000Z', selicHoje: 15, ipca12m: null, dolar: null, focus: { ano: 2027, ipca: 4, selic: null, pib: null, cambio: null } } });
        await montar();
        expect(screen.getByText('Dados de 20/10; atualize.')).toBeTruthy();
        cleanup();
        usar({ foto: { buscadoEm: '2026-12-01T12:00:00.000Z', selicHoje: 15, ipca12m: null, dolar: null, focus: { ano: 2027, ipca: 4, selic: null, pib: null, cambio: null } } });
        await montar();
        expect(screen.queryByText(/atualize\./)).toBeNull();
        expect(screen.getByText('A IA do plano usa os números guardados em 01/12: Selic 15% ao ano; IPCA previsto para 2027 4%.')).toBeTruthy();
    });

    // A foto igual à consulta de hoje (economiaDeHoje).
    const fotoDeHoje = {
        buscadoEm: '2026-12-03T12:00:00.000Z', selicHoje: 15, ipca12m: 4.68, dolar: 5.43,
        focus: { ano: 2027, ipca: 4.2, selic: null, pib: null, cambio: null },
    };
    const AVISO_DE_DIVERGENCIA = 'Os números acima são mais novos; clique em Atualizar para a IA passar a usá-los.';

    it('foto igual aos números da tela: diz o que a IA usa, sem aviso', async () => {
        usar({ foto: fotoDeHoje });
        await montar();
        expect(screen.getByText(/^A IA do plano usa os números guardados em 03\/12: Selic 15% ao ano; IPCA dos últimos 12 meses 4,68%; dólar R\$\s5,43; IPCA previsto para 2027 4,2%\.$/)).toBeTruthy();
        expect(screen.queryByText(AVISO_DE_DIVERGENCIA)).toBeNull();
    });

    it('reabrir outro dia: a busca automática traz números novos e a foto fica a antiga; avisa a diferença', async () => {
        usar({ economia: null, foto: fotoDeHoje });
        await montar(fetchFalso(TUDO_CERTO));
        expect(planoFalso.guardarFotoDaEconomia).not.toHaveBeenCalled();
        expect(screen.getByText(/A IA do plano usa os números guardados em 03\/12: Selic 15% ao ano/)).toBeTruthy();
        expect(screen.getByText(AVISO_DE_DIVERGENCIA)).toBeTruthy();
    });

    it('atualização parcial: indicador antigo na tela fica fora da foto nova, e o aviso aparece', async () => {
        usar({ foto: fotoDeHoje });
        const { rerender } = await montar(fetchFalso([TUDO_CERTO[0]]));
        await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Atualizar' })); });
        const fotoNova = planoFalso.guardarFotoDaEconomia.mock.calls[0][0];
        expect(fotoNova).toMatchObject({ selicHoje: 13.75, ipca12m: null, dolar: null });
        planoFalso.planData = { ...planoFalso.planData, economia: fotoNova };
        rerender(<CalendarioEEconomia hoje={HOJE} buscar={fetchFalso([])} />);
        // A tela ainda mostra o IPCA e o dólar antigos; a IA não os usa.
        expect(screen.getByText('4,68%')).toBeTruthy();
        expect(screen.getByText(AVISO_DE_DIVERGENCIA)).toBeTruthy();
    });

    it('IPCA esperado fora de 0 a 30: sem botão de inflação', async () => {
        usar({ economia: { ...economiaDeHoje, focus: { ano: 2027, ipca: { valor: 45, data: '2026-11-27' } } } });
        await montar();
        expect(screen.queryByRole('button', { name: /como inflação prevista/ })).toBeNull();
    });

    it('Metas já com a inflação sugerida: sem botão; Metas sem inflação: diz isso', async () => {
        usar({ inflacao: 4.2 });
        await montar();
        expect(screen.queryByRole('button', { name: /como inflação prevista/ })).toBeNull();
        cleanup();
        usar({ inflacao: null });
        await montar();
        expect(screen.getByText('As Metas ainda não têm inflação prevista.')).toBeTruthy();
        expect(screen.getByRole('button', { name: 'Usar 4,20% como inflação prevista nas Metas' })).toBeTruthy();
    });
});

describe('CalendarioEEconomia — correções', () => {
    it('horas: digitar não grava; grava no Enter ou ao sair do campo; inválido volta com aviso', async () => {
        usar();
        await montar();
        const horas = screen.getByLabelText('Horas de funcionamento por dia') as HTMLInputElement;
        fireEvent.change(horas, { target: { value: '30' } });
        expect(planoFalso.updateCalendario).not.toHaveBeenCalled();
        fireEvent.blur(horas);
        expect(planoFalso.updateCalendario).not.toHaveBeenCalled();
        expect(horas.value).toBe('8');
        expect(screen.getByText('Use um número de 1 a 24.')).toBeTruthy();
        fireEvent.change(horas, { target: { value: '10' } });
        fireEvent.keyDown(horas, { key: 'Enter' });
        expect(planoFalso.updateCalendario).toHaveBeenCalledTimes(1);
        expect(planoFalso.updateCalendario).toHaveBeenCalledWith({ horasPorDia: 10 });
    });

    it('data: campo limitado ao ano do plano, começa em janeiro e recusa outro ano', async () => {
        usar();
        await montar();
        const data = screen.getByLabelText('Data') as HTMLInputElement;
        expect(data.min).toBe('2027-01-01');
        expect(data.max).toBe('2027-12-31');
        expect(data.value).toBe('2027-01-01');
        fireEvent.change(data, { target: { value: '2028-06-24' } });
        fireEvent.change(screen.getByLabelText('Nome'), { target: { value: 'São João' } });
        fireEvent.click(screen.getByRole('button', { name: 'Acrescentar' }));
        expect(planoFalso.updateCalendario).not.toHaveBeenCalled();
        expect(screen.getByText('A data precisa ser de 2027.')).toBeTruthy();
    });

    it('"Tirar" remove só o item clicado, mesmo com id repetido', async () => {
        usar({ calendario: { datas: [
            { id: 'x', data: '2027-01-20', nome: 'São Sebastião', tipo: 'feriado' },
            { id: 'x', data: '2027-06-24', nome: 'São João', tipo: 'feriado' },
        ] } });
        await montar();
        fireEvent.click(screen.getByRole('button', { name: 'Tirar São João' }));
        expect(planoFalso.updateCalendario).toHaveBeenCalledWith({ datas: [{ id: 'x', data: '2027-01-20', nome: 'São Sebastião', tipo: 'feriado' }] });
    });

    it('Natal aparece uma vez em dezembro; 12/10 mantém os dois nomes', async () => {
        usar();
        await montar();
        expect(within(screen.getByRole('region', { name: 'Dezembro' })).getAllByText(/Natal/)).toHaveLength(1);
        const outubro = within(screen.getByRole('region', { name: 'Outubro' }));
        expect(outubro.getByText(/Nossa Senhora Aparecida/)).toBeTruthy();
        expect(outubro.getByText(/Dia das Crianças/)).toBeTruthy();
    });

    it('cartão do mês: espaço entre o nome e os dias úteis', async () => {
        usar();
        await montar();
        const titulo = within(screen.getByRole('region', { name: 'Novembro' })).getByRole('heading', { name: 'Novembro' });
        expect(titulo.parentElement?.className).toMatch(/\bgap-/);
    });

    it('texto do levantamento cortado em 200 caracteres', async () => {
        usar({ levantamento: { abas: { '1-empresa': { campos: {
            'campo/meses-mais-fortes-do-ano': { colunas: { B: 'a'.repeat(300) } },
        }, listas: {} } } } });
        await montar();
        expect(screen.getByText('a'.repeat(200))).toBeTruthy();
    });
});

describe('CalendarioEEconomia — clima e sazonalidade', () => {
    const comReceita = (valores: Record<string, number>) => usar({ receitaBase: valores });

    it('diz que não há previsão do tempo confiável e mostra meses fortes e fracos', async () => {
        usar({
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

    it('poucos meses com receita: listas sem sobreposição; menos de 2, sem as frases', async () => {
        comReceita({ jan: 100, fev: 200, mar: 300 });
        await montar();
        expect(screen.getByText('Meses mais fortes no ano base: março.')).toBeTruthy();
        expect(screen.getByText('Meses mais fracos no ano base: janeiro.')).toBeTruthy();
        cleanup();
        comReceita({ jan: 100 });
        await montar();
        expect(screen.queryByText(/Meses mais fortes no ano base/)).toBeNull();
        expect(screen.queryByText(/Meses mais fracos no ano base/)).toBeNull();
    });
});

describe('CalendarioEEconomia — guia de preenchimento', () => {
    it('todo ponto do roteiro existe na tela', async () => {
        const { roteiroDoCalendario } = await import('../guia/roteiros/calendario-economia');
        const { alvosQueFaltam } = await import('../guia/alvos');
        // O levantamento traz 6 dias (a tela está em 5): a faixa "Usar o que veio do levantamento" aparece.
        usar({ levantamento: { abas: { '1-empresa': { campos: { 'campo/dias-de-funcionamento-por-semana': { colunas: { B: 6 } } } } } } });
        const { container } = await montar();
        expect(alvosQueFaltam(roteiroDoCalendario, container)).toEqual([]);
    });
});
