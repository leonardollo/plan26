import { afterEach, describe, expect, it, vi } from 'vitest';
import { buscarEconomia, economiaSegura, guardarEconomia, lerEconomiaGuardada, precisaBuscar, MENSAGEM_SEM_ECONOMIA } from './bancoCentral';

type Resposta = { status?: number; corpo: unknown } | 'nunca' | 'erro';

/** fetch falso: cada URL cai na primeira regra cujo trecho ela contém. Nenhum teste chama a rede. */
function fetchFalso(regras: [string, Resposta][]) {
    return vi.fn((url: string, _init?: RequestInit) => {
        const regra = regras.find(([trecho]) => url.includes(trecho))?.[1] ?? { status: 404, corpo: {} };
        if (regra === 'erro') return Promise.reject(new TypeError('Failed to fetch'));
        if (regra === 'nunca') return new Promise<Response>(() => {});
        const status = regra.status ?? 200;
        return Promise.resolve({ ok: status >= 200 && status < 300, status, json: async () => regra.corpo } as Response);
    });
}

const sgs = (data: string, valor: string) => ({ corpo: [{ data, valor }] });
const focus = (indicador: string, data: string, mediana: unknown, extra: Record<string, unknown> = {}) =>
    ({ corpo: { value: [{ Indicador: indicador, Data: data, DataReferencia: '2027', baseCalculo: 0, Mediana: mediana, ...extra }] } });

const TUDO_CERTO: [string, Resposta][] = [
    ['bcdata.sgs.432/', sgs('09/12/2026', '13.75')],
    ['bcdata.sgs.13522/', sgs('01/11/2026', '4.68')],
    ['bcdata.sgs.1/', sgs('02/12/2026', '5.4321')],
    ["'IPCA'", focus('IPCA', '2026-11-27', 5.1885)],
    ["'Selic'", focus('Selic', '2026-11-27', 12.5)],
    ["'PIB%20Total'", focus('PIB Total', '2026-11-27', 1.9)],
    ["'C%C3%A2mbio'", focus('Câmbio', '2026-11-27', 5.6)],
];

afterEach(() => { vi.useRealTimers(); });

describe('buscarEconomia', () => {
    it('tudo certo: os sete indicadores, com as datas em AAAA-MM-DD', async () => {
        const f = fetchFalso(TUDO_CERTO);
        const e = await buscarEconomia(2027, f as unknown as typeof fetch);
        expect(e.selic).toEqual({ valor: 13.75, data: '2026-12-09' });
        expect(e.ipca12m).toEqual({ valor: 4.68, data: '2026-11-01' });
        expect(e.dolar).toEqual({ valor: 5.4321, data: '2026-12-02' });
        expect(e.focus).toEqual({
            ano: 2027,
            ipca: { valor: 5.1885, data: '2026-11-27' },
            selic: { valor: 12.5, data: '2026-11-27' },
            pib: { valor: 1.9, data: '2026-11-27' },
            cambio: { valor: 5.6, data: '2026-11-27' },
        });
        expect(e.consultadoEm).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    });

    it('só GET, sem credenciais, só para os dois endereços do Banco Central', async () => {
        const f = fetchFalso(TUDO_CERTO);
        await buscarEconomia(2027, f as unknown as typeof fetch);
        expect(f).toHaveBeenCalledTimes(7);
        for (const [url, init] of f.mock.calls) {
            expect(url.startsWith('https://api.bcb.gov.br/dados/serie/') || url.startsWith('https://olinda.bcb.gov.br/olinda/servico/Expectativas/')).toBe(true);
            expect(init?.method).toBe('GET');
            expect(init?.credentials).toBe('omit');
            expect(init?.redirect).toBe('error');
            expect(init?.referrerPolicy).toBe('no-referrer');
        }
        const urlsDoFocus = f.mock.calls.map(c => c[0]).filter(u => u.includes('olinda'));
        expect(urlsDoFocus.every(u => u.includes("DataReferencia%20eq%20'2027'%20and%20baseCalculo%20eq%200"))).toBe(true);
        expect(urlsDoFocus.every(u => u.includes('baseCalculo%2CMediana'))).toBe(true);
    });

    it('Focus: linha de outra base, de outro indicador ou de outro ano é recusada', async () => {
        const f = fetchFalso([
            ["'IPCA'", focus('IPCA', '2026-11-27', 5.2, { baseCalculo: 1 })],
            ["'Selic'", focus('IPCA', '2026-11-27', 12.5)],
            ["'PIB%20Total'", focus('PIB Total', '2026-11-27', 1.9, { DataReferencia: 2028 })],
            ["'C%C3%A2mbio'", focus('Câmbio', '2026-11-27', 5.6, { DataReferencia: 2027 })],
        ]);
        const e = await buscarEconomia(2027, f as unknown as typeof fetch);
        expect(e.focus).toEqual({ ano: 2027, cambio: { valor: 5.6, data: '2026-11-27' } });
    });

    it('guarda quais indicadores faltaram; tudo certo, nenhum', async () => {
        const certo = await buscarEconomia(2027, fetchFalso(TUDO_CERTO) as unknown as typeof fetch);
        expect(certo.faltaram).toBeUndefined();
        const parcial = await buscarEconomia(2027, fetchFalso([TUDO_CERTO[0], TUDO_CERTO[3]]) as unknown as typeof fetch);
        expect(parcial.faltaram).toEqual(['ipca12m', 'dolar', 'focus.selic', 'focus.pib', 'focus.cambio']);
    });

    it('falha parcial: o que falhou fica de fora, o resto entra', async () => {
        const f = fetchFalso([
            ['bcdata.sgs.432/', { status: 500, corpo: {} }],
            ['bcdata.sgs.13522/', 'erro'],
            ['bcdata.sgs.1/', { corpo: { formato: 'novo' } }],
            ["'IPCA'", focus('IPCA', '2026-11-27', 5.1885)],
            ["'Selic'", { corpo: { value: [] } }],
        ]);
        const e = await buscarEconomia(2027, f as unknown as typeof fetch);
        expect(e.selic).toBeUndefined();
        expect(e.ipca12m).toBeUndefined();
        expect(e.dolar).toBeUndefined();
        expect(e.focus).toEqual({ ano: 2027, ipca: { valor: 5.1885, data: '2026-11-27' } });
    });

    it('valor fora da faixa, texto ou data quebrada não entra', async () => {
        const f = fetchFalso([
            ['bcdata.sgs.432/', sgs('09/12/2026', '500')],
            ['bcdata.sgs.13522/', sgs('01/11/2026', 'abc')],
            ['bcdata.sgs.1/', sgs('31/02/2026', '5.43')],
            ["'IPCA'", focus('IPCA', '2026-11-27', 'cinco')],
            ["'Selic'", focus('Selic', 'ontem', 12.5)],
            ["'C%C3%A2mbio'", focus('Câmbio', '2026-11-27', 0)],
            ["'PIB%20Total'", focus('PIB Total', '2026-11-27', 1.9)],
        ]);
        const e = await buscarEconomia(2027, f as unknown as typeof fetch);
        expect(e.selic).toBeUndefined();
        expect(e.ipca12m).toBeUndefined();
        expect(e.dolar).toBeUndefined();
        expect(e.focus).toEqual({ ano: 2027, pib: { valor: 1.9, data: '2026-11-27' } });
    });

    it('tudo falhou: erro em português', async () => {
        const f = fetchFalso([['bcb.gov.br', 'erro']]);
        await expect(buscarEconomia(2027, f as unknown as typeof fetch)).rejects.toThrow(MENSAGEM_SEM_ECONOMIA);
    });

    it('lento demais: desiste em 10 segundos', async () => {
        vi.useFakeTimers();
        const f = fetchFalso([['bcb.gov.br', 'nunca']]);
        const promessa = buscarEconomia(2027, f as unknown as typeof fetch);
        const verificacao = expect(promessa).rejects.toThrow(MENSAGEM_SEM_ECONOMIA);
        await vi.advanceTimersByTimeAsync(10_001);
        await verificacao;
    });

    it('ano do plano que não é um ano: erro, sem chamar a rede', async () => {
        const f = fetchFalso(TUDO_CERTO);
        await expect(buscarEconomia(Number.NaN, f as unknown as typeof fetch)).rejects.toThrow();
        await expect(buscarEconomia(2027.5, f as unknown as typeof fetch)).rejects.toThrow();
        expect(f).not.toHaveBeenCalled();
    });
});

describe('economiaSegura', () => {
    it('lixo: undefined', () => {
        expect(economiaSegura(undefined)).toBeUndefined();
        expect(economiaSegura('x')).toBeUndefined();
        expect(economiaSegura({ consultadoEm: 'ontem' })).toBeUndefined();
    });

    it('guarda só os indicadores que valem', () => {
        const e = economiaSegura({
            consultadoEm: '2026-12-03',
            selic: { valor: 13.75, data: '2026-12-02' },
            dolar: { valor: 'x', data: '2026-12-02' },
            ipca12m: { valor: 999, data: '2026-12-02' },
            focus: { ano: 2027, ipca: { valor: 5.1, data: '2026-11-27' }, cambio: { valor: 5.6, data: 'x' } },
        });
        expect(e).toEqual({
            consultadoEm: '2026-12-03',
            selic: { valor: 13.75, data: '2026-12-02' },
            focus: { ano: 2027, ipca: { valor: 5.1, data: '2026-11-27' } },
        });
    });
});

describe('precisaBuscar', () => {
    it('sem consulta ou consulta de outro dia: sim; de hoje: não', () => {
        const hoje = new Date(2026, 11, 3, 10);
        expect(precisaBuscar(undefined, hoje)).toBe(true);
        expect(precisaBuscar({ consultadoEm: '2026-12-02' }, hoje)).toBe(true);
        expect(precisaBuscar({ consultadoEm: '2026-12-03' }, hoje)).toBe(false);
    });

    it('consulta de hoje com indicador que faltou: busca de novo', () => {
        const hoje = new Date(2026, 11, 3, 10);
        expect(precisaBuscar({ consultadoEm: '2026-12-03', faltaram: ['dolar'] }, hoje)).toBe(true);
    });
});

describe('economia no navegador (localStorage), fora do plano', () => {
    afterEach(() => localStorage.clear());

    it('guarda por ano e lê validando', () => {
        guardarEconomia(2027, { consultadoEm: '2026-12-03', selic: { valor: 13.75, data: '2026-12-02' }, faltaram: ['dolar'] });
        expect(localStorage.getItem('plan:economia:2027')).not.toBeNull();
        expect(lerEconomiaGuardada(2027)).toEqual({ consultadoEm: '2026-12-03', selic: { valor: 13.75, data: '2026-12-02' }, faltaram: ['dolar'] });
        expect(lerEconomiaGuardada(2028)).toBeUndefined();
    });

    it('lixo guardado: undefined, sem erro', () => {
        localStorage.setItem('plan:economia:2027', '{quebrado');
        expect(lerEconomiaGuardada(2027)).toBeUndefined();
        localStorage.setItem('plan:economia:2027', JSON.stringify({ consultadoEm: '2026-12-03', selic: { valor: 999, data: '2026-12-02' }, faltaram: ['x', 'dolar', 3] }));
        expect(lerEconomiaGuardada(2027)).toEqual({ consultadoEm: '2026-12-03', faltaram: ['dolar'] });
    });
});
