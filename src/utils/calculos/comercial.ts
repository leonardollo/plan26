import { num } from './impostos';

/** Só número de verdade e maior que zero; vazio, texto, NaN, zero e negativo são "sem dado". */
const positivo = (v: unknown): number | null => {
    if (v === null || v === undefined || v === '') return null;
    const n = num(v);
    return n > 0 ? n : null;
};

/**
 * Número para gravar pelos campos dos Drivers: a gravação faz parseFloat, que para na vírgula
 * ("0,75" virava 0 e "1234,56" virava 1234). Com ponto decimal o número chega inteiro.
 */
export const paraGravar = (n: number, casas: number): string => String(Number(n.toFixed(casas)));

export interface DriversPropostos {
    leadsQualificados: number | null;
    taxaConversao: number | null;
    ticketMedio: number | null;
    clientesRecorrentes: number | null;
    /** De onde veio a conversão: as três taxas do Funil ou, sem elas, a medida no ano base. */
    origemConversao: 'funil' | 'anoBase' | null;
    /** De onde veio o ticket: a Demanda (receita ÷ vendas do funil) ou, sem ela, o ticket médio do ano base. */
    origemTicket: 'demanda' | 'anoBase' | null;
    /** O que falta informar para cada driver que ficou sem número. */
    faltas: string[];
}

export interface EntradaDosDrivers {
    leadsDoAno: unknown;
    /** As três taxas do funil, em %: Lead > MQL, MQL > SQL, SQL > Venda. */
    taxas: unknown[];
    /** Conversão de lead em cliente medida no ano base, em %; null quando não foi medida. */
    conversaoDoAnoBase: unknown;
    ticketDoFunil: unknown;
    ticketDoAnoBase: unknown;
    receitaDoAnoBase: unknown;
}

/**
 * O que o botão "Importar do Funil" propõe para os Drivers, mês a mês. Sem o dado, o driver fica sem número
 * e entra em `faltas`: antes a conversão virava 1% e os clientes dividiam a receita por um ticket de R$ 1.
 */
export function driversDoFunilEDemanda(e: EntradaDosDrivers): DriversPropostos {
    const faltas: string[] = [];
    const leads = positivo(e.leadsDoAno);
    if (leads === null) faltas.push('os leads dos canais');

    const taxas = e.taxas.map(positivo);
    const doFunil = taxas.length === 3 && taxas.every(t => t !== null)
        ? (taxas as number[]).reduce((acc, t) => acc * t / 100, 1) * 100
        : null;
    const conversao = doFunil ?? positivo(e.conversaoDoAnoBase);
    if (conversao === null) faltas.push('as três taxas de conversão do funil');

    const ticketDaDemanda = positivo(e.ticketDoFunil);
    const ticket = ticketDaDemanda ?? positivo(e.ticketDoAnoBase);
    if (ticket === null) faltas.push('a receita esperada dos canais (para o ticket)');

    const receitaBase = positivo(e.receitaDoAnoBase);
    const ticketBase = positivo(e.ticketDoAnoBase);
    const clientes = receitaBase !== null && ticketBase !== null ? receitaBase / 12 / ticketBase : null;
    if (clientes === null) faltas.push('a receita e o ticket médio do ano base (para os clientes recorrentes)');

    return {
        leadsQualificados: leads === null ? null : leads / 12,
        taxaConversao: conversao,
        ticketMedio: ticket,
        clientesRecorrentes: clientes,
        origemConversao: doFunil !== null ? 'funil' : conversao !== null ? 'anoBase' : null,
        origemTicket: ticketDaDemanda !== null ? 'demanda' : ticket !== null ? 'anoBase' : null,
        faltas,
    };
}

/**
 * O valor digitado em Metas diverge do que está no Planejamento Comercial em mais de 5% (do número do Comercial)?
 * Vazio ou 0 aqui não diverge: é falta, e a tela já oferece "Usar".
 */
export function divergeMaisDe5Pct(aqui: unknown, la: number): boolean {
    const a = positivo(aqui);
    if (a === null || !(la > 0)) return false;
    return Math.abs(a - la) / la > 0.05;
}
