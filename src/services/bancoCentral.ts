/**
 * Indicadores públicos do Banco Central, buscados direto do navegador (CORS aberto, conferido em 2026-12-03).
 * Regras: só GET, sem credenciais, nenhum dado do aluno na URL, só api.bcb.gov.br e olinda.bcb.gov.br,
 * 10 s no máximo por pedido, e todo valor validado antes de entrar no plano.
 */
import type { CalendarioDoPlano, EconomiaGuardada, Indicador } from '../types';
import { calendarioSeguro, dataValida } from '../utils/calculos/calendario';

export type { EconomiaGuardada, Indicador };

export const MENSAGEM_SEM_ECONOMIA = 'Não foi possível buscar os números do Banco Central agora. Tente de novo mais tarde ou digite o valor.';
const TEMPO_MAXIMO_MS = 10_000;

const SGS = (codigo: number) => `https://api.bcb.gov.br/dados/serie/bcdata.sgs.${codigo}/dados/ultimos/1?formato=json`;
const FOCUS = (indicador: string, ano: number) => {
    const filtro = encodeURIComponent(`Indicador eq '${indicador}' and DataReferencia eq '${ano}'`);
    return 'https://olinda.bcb.gov.br/olinda/servico/Expectativas/versao/v1/odata/ExpectativasMercadoAnuais'
        + `?$top=1&$filter=${filtro}&$orderby=${encodeURIComponent('Data desc')}&$format=json`
        + `&$select=${encodeURIComponent('Indicador,Data,DataReferencia,Mediana')}`;
};

type Faixa = [number, number];
const PERCENTUAL: Faixa = [-50, 200];
const CAMBIO: Faixa = [0.1, 100];

const ehObjeto = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const dentro = (v: unknown, [min, max]: Faixa): v is number => typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max;

/** Indicador guardado que vale: valor na faixa e data que existe. */
function indicadorSeguro(v: unknown, faixa: Faixa): Indicador | undefined {
    if (!ehObjeto(v) || !dentro(v.valor, faixa) || !dataValida(v.data)) return undefined;
    return { valor: v.valor, data: v.data };
}

const dois = (n: number) => String(n).padStart(2, '0');
const hojeLocal = (d: Date) => `${d.getFullYear()}-${dois(d.getMonth() + 1)}-${dois(d.getDate())}`;

/** GET com tempo máximo. Corta pelo AbortController e também por fora, caso o fetch ignore o sinal. */
async function pedir(url: string, buscar: typeof fetch): Promise<unknown> {
    const controle = new AbortController();
    let relogio: ReturnType<typeof setTimeout> | undefined;
    const tempoEsgotado = new Promise<never>((_, rejeitar) => {
        relogio = setTimeout(() => { controle.abort(); rejeitar(new Error('tempo esgotado')); }, TEMPO_MAXIMO_MS);
    });
    try {
        const resposta = await Promise.race([
            buscar(url, { method: 'GET', credentials: 'omit', signal: controle.signal, headers: { Accept: 'application/json' } }),
            tempoEsgotado,
        ]);
        if (!resposta.ok) throw new Error(`HTTP ${resposta.status}`);
        return await Promise.race([resposta.json(), tempoEsgotado]);
    } finally {
        clearTimeout(relogio);
    }
}

/** Série do SGS: [{"data":"09/12/2026","valor":"13.75"}]. */
async function serie(codigo: number, faixa: Faixa, buscar: typeof fetch): Promise<Indicador> {
    const corpo = await pedir(SGS(codigo), buscar);
    const ultimo = Array.isArray(corpo) ? corpo[corpo.length - 1] : undefined;
    if (!ehObjeto(ultimo) || typeof ultimo.data !== 'string' || typeof ultimo.valor !== 'string') throw new Error('formato inesperado');
    const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(ultimo.data);
    // Number('') é 0: valor vazio não pode virar Selic zero.
    const valor = ultimo.valor.trim() === '' ? NaN : Number(ultimo.valor);
    const ok = m ? indicadorSeguro({ valor, data: `${m[3]}-${m[2]}-${m[1]}` }, faixa) : undefined;
    if (!ok) throw new Error('valor inválido');
    return ok;
}

/** Mediana do Focus para o ano: {"value":[{"Data":"2026-11-27","Mediana":5.1885}]}. */
async function expectativa(indicador: string, ano: number, faixa: Faixa, buscar: typeof fetch): Promise<Indicador> {
    const corpo = await pedir(FOCUS(indicador, ano), buscar);
    const linha = ehObjeto(corpo) && Array.isArray(corpo.value) ? corpo.value[0] : undefined;
    const ok = ehObjeto(linha) ? indicadorSeguro({ valor: linha.Mediana, data: linha.Data }, faixa) : undefined;
    if (!ok) throw new Error('valor inválido');
    return ok;
}

/**
 * Selic, IPCA de 12 meses, dólar e a previsão do mercado (Focus) para o ano do plano. Cada indicador é
 * independente: o que falha fica de fora. Tudo falhou: lança erro com mensagem para a tela.
 */
export async function buscarEconomia(anoPlano: number, buscar: typeof fetch = fetch): Promise<EconomiaGuardada> {
    // O ano vai na URL do Focus: só um ano inteiro plausível passa.
    if (!Number.isInteger(anoPlano) || anoPlano < 2000 || anoPlano > 2100) throw new Error('Ano do plano inválido.');
    const pedidos = [
        serie(432, PERCENTUAL, buscar),
        serie(13522, PERCENTUAL, buscar),
        serie(1, CAMBIO, buscar),
        expectativa('IPCA', anoPlano, PERCENTUAL, buscar),
        expectativa('Selic', anoPlano, PERCENTUAL, buscar),
        expectativa('PIB Total', anoPlano, PERCENTUAL, buscar),
        expectativa('Câmbio', anoPlano, CAMBIO, buscar),
    ];
    const r = await Promise.allSettled(pedidos);
    const valor = (i: number) => (r[i].status === 'fulfilled' ? (r[i] as PromiseFulfilledResult<Indicador>).value : undefined);
    if (r.every(x => x.status === 'rejected')) throw new Error(MENSAGEM_SEM_ECONOMIA);

    const economia: EconomiaGuardada = { consultadoEm: hojeLocal(new Date()) };
    if (valor(0)) economia.selic = valor(0);
    if (valor(1)) economia.ipca12m = valor(1);
    if (valor(2)) economia.dolar = valor(2);
    const focus: NonNullable<EconomiaGuardada['focus']> = { ano: anoPlano };
    if (valor(3)) focus.ipca = valor(3);
    if (valor(4)) focus.selic = valor(4);
    if (valor(5)) focus.pib = valor(5);
    if (valor(6)) focus.cambio = valor(6);
    if (Object.keys(focus).length > 1) economia.focus = focus;
    return economia;
}

/** A economia guardada no plano, só com o que vale. Sem data de consulta válida: undefined. */
export function economiaSegura(v: unknown): EconomiaGuardada | undefined {
    if (!ehObjeto(v) || !dataValida(v.consultadoEm)) return undefined;
    const e: EconomiaGuardada = { consultadoEm: v.consultadoEm };
    const selic = indicadorSeguro(v.selic, PERCENTUAL);
    const ipca12m = indicadorSeguro(v.ipca12m, PERCENTUAL);
    const dolar = indicadorSeguro(v.dolar, CAMBIO);
    if (selic) e.selic = selic;
    if (ipca12m) e.ipca12m = ipca12m;
    if (dolar) e.dolar = dolar;
    const f = v.focus;
    if (ehObjeto(f) && typeof f.ano === 'number' && Number.isInteger(f.ano)) {
        const focus: NonNullable<EconomiaGuardada['focus']> = { ano: f.ano };
        const ipca = indicadorSeguro(f.ipca, PERCENTUAL);
        const selicF = indicadorSeguro(f.selic, PERCENTUAL);
        const pib = indicadorSeguro(f.pib, PERCENTUAL);
        const cambio = indicadorSeguro(f.cambio, CAMBIO);
        if (ipca) focus.ipca = ipca;
        if (selicF) focus.selic = selicF;
        if (pib) focus.pib = pib;
        if (cambio) focus.cambio = cambio;
        if (Object.keys(focus).length > 1) e.focus = focus;
    }
    return e;
}

/** O calendário do plano só com o que vale, economia incluída. Nada que pareça um calendário: undefined. */
export function calendarioComEconomia(v: unknown): CalendarioDoPlano | undefined {
    const cal = calendarioSeguro(v);
    if (!cal) return undefined;
    const economia = economiaSegura((v as Record<string, unknown>).economia);
    return economia ? { ...cal, economia } : cal;
}

/** No máximo uma busca automática por dia: sem consulta guardada, ou guardada em outro dia. */
export const precisaBuscar = (economia: Pick<EconomiaGuardada, 'consultadoEm'> | undefined, hoje: Date): boolean =>
    economia?.consultadoEm !== hojeLocal(hoje);
