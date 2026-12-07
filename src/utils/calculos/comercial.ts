import { MONTHS, DriverBasedPlanningData, MonthlyData } from '../../types';
import { num } from './impostos';
import { Ponte, distribuirMeta } from './orcamentoPelaMeta';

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

export interface EntradaDosVendedores {
    /** Leads do ano (cada um é uma prospecção). */
    leadsDoAno: unknown;
    /** Leads qualificados para venda (SQL) do ano (cada um é um atendimento). Vazio ou 0: falta a conversão. */
    sqlsDoAno: unknown;
    /** Atividades por dia de um vendedor: prospecções + atendimentos. */
    atividadesPorDia: unknown;
    diasUteis: unknown;
    vendedoresHoje: unknown;
    /** Meses até um vendedor novo render 100%. */
    rampaMeses: unknown;
}

export interface ContaDosVendedores {
    /** Prospecções + atendimentos do ano. */
    atividadesNoAno: number;
    /** Vendedores que a conta pede, contando os de hoje (inteiro, arredondado para cima). */
    vendedores: number;
    /** Quantos contratar além dos de hoje; nunca negativo. */
    contratar: number;
}

/** Número informado, zero incluído; vazio, nulo, texto e NaN são "sem número". */
export const informado = (v: unknown): number | null => {
    if (v === null || v === undefined || v === '') return null;
    const n = typeof v === 'number' ? v : Number(v);
    return Number.isFinite(n) ? n : null;
};

/** O que falta para a conta dos vendedores; null quando dá para fazer a conta. */
export function faltaDosVendedores(e: EntradaDosVendedores): string | null {
    if (positivo(e.leadsDoAno) === null || positivo(e.atividadesPorDia) === null || positivo(e.diasUteis) === null) {
        return 'os leads dos canais, as atividades por dia de um vendedor e os dias úteis';
    }
    // Taxa em branco ou 0 (o padrão do plano novo, igual ao "nunca preenchido"): a conta só com os leads anunciaria
    // vendedores de menos, e funil com conversão 0 não vende nada.
    if (positivo(e.sqlsDoAno) === null) return 'a conversão do funil (leads → atendimentos)';
    return null;
}

/**
 * Vendedores pela conta do funil: (leads + SQL do ano) ÷ (atividades por dia × dias úteis), para cima.
 * O vendedor novo rende menos no primeiro ano (metade da rampa perdida). Faltando dado (faltaDosVendedores): null.
 */
export function vendedoresPelaConta(e: EntradaDosVendedores): ContaDosVendedores | null {
    if (faltaDosVendedores(e) !== null) return null;
    const leads = positivo(e.leadsDoAno) as number;
    const porDia = positivo(e.atividadesPorDia) as number;
    const dias = positivo(e.diasUteis) as number;
    const atividadesNoAno = leads + (positivo(e.sqlsDoAno) as number);
    const hoje = Math.max(0, Math.floor(num(e.vendedoresHoje)));
    const rampa = Math.max(0, num(e.rampaMeses));

    const porVeterano = porDia * dias;
    const porNovo = porVeterano * (1 - (rampa / 12) / 2);
    // Folga para o erro de ponto flutuante: 10.080 ÷ 5.040 não pode virar 3.
    const paraCima = (v: number) => Math.ceil(v - 1e-9) + 0;
    const falta = atividadesNoAno - hoje * porVeterano;
    let vendedores: number;
    if (falta <= 0) vendedores = paraCima(atividadesNoAno / porVeterano);
    else if (porNovo > 0) vendedores = hoje + paraCima(falta / porNovo);
    else return null; // rampa de 24 meses ou mais: o novo não rende no ano, não há conta
    return { atividadesNoAno, vendedores, contratar: Math.max(0, vendedores - hoje) };
}

export interface MesDoMesAMes {
    novosClientes: number;
    /** Clientes recorrentes + novos. No mês com a receita dos clientes de hoje informada, os recorrentes não entram na conta. */
    totalClientes: number;
    /** Parte da receita que vem de quem já é cliente. */
    receitaDosClientesDeHoje: number;
    receitaDeNovos: number;
    receitaTotal: number;
    /** O mês usa a receita dos clientes de hoje (conta nova) ou clientes recorrentes × ticket (conta antiga)? */
    pelaReceita: boolean;
}

export interface TotaisDoMesAMes {
    leadsQualificados: number; clientesRecorrentes: number; receitaDaBase: number; novosClientes: number; totalClientes: number;
    receitaDosClientesDeHoje: number; receitaDeNovos: number; receitaTotal: number; taxaConversao: number; ticketMedio: number;
    /** Algum mês usa a conta nova. */
    pelaReceita: boolean;
}

/** Receita dos clientes de hoje digitada no mês: número finito e não negativo. Vazio, texto ou negativo = não informada. */
const receitaInformada = (v: unknown): number | null => {
    const n = informado(v);
    return n !== null && n >= 0 ? n : null;
};

/**
 * A receita da aba "Mês a mês". Em cada mês:
 * - com "Receita dos clientes de hoje" informada: essa receita + clientes novos (leads × conversão) × ticket;
 * - sem ela (planos antigos): (clientes recorrentes + clientes novos) × ticket, a conta de sempre.
 * A conta antiga multiplicava quem já é cliente pelo ticket do cliente novo; a nova separa as duas receitas.
 */
export function receitaDoMesAMes(drivers: Partial<DriverBasedPlanningData> | null | undefined): { meses: MesDoMesAMes[]; totais: TotaisDoMesAMes } {
    const meses = MONTHS.map((m): MesDoMesAMes => {
        const leads = num(drivers?.leadsQualificados?.[m]);
        const conversao = num(drivers?.taxaConversao?.[m]) / 100;
        const recorrentes = num(drivers?.clientesRecorrentes?.[m]);
        const ticket = num(drivers?.ticketMedio?.[m]);
        const daBase = receitaInformada(drivers?.receitaDaBase?.[m]);
        const novosClientes = leads * conversao;
        const receitaDeNovos = novosClientes * ticket;
        if (daBase !== null) {
            return { novosClientes, totalClientes: recorrentes + novosClientes, receitaDosClientesDeHoje: daBase, receitaDeNovos, receitaTotal: daBase + receitaDeNovos, pelaReceita: true };
        }
        // Mesma ordem de conta de antes, para o plano antigo mostrar exatamente o mesmo número.
        const totalClientes = recorrentes + novosClientes;
        const receitaTotal = totalClientes * ticket;
        return { novosClientes, totalClientes, receitaDosClientesDeHoje: recorrentes * ticket, receitaDeNovos, receitaTotal, pelaReceita: false };
    });
    const soma = (f: (r: MesDoMesAMes) => number) => meses.reduce((s, r) => s + f(r), 0);
    const somaDaLinha = (linha: MonthlyData | undefined) => MONTHS.reduce((s, m) => s + num(linha?.[m]), 0);
    const pelaReceita = meses.some(r => r.pelaReceita);
    const totais: TotaisDoMesAMes = {
        leadsQualificados: somaDaLinha(drivers?.leadsQualificados),
        clientesRecorrentes: somaDaLinha(drivers?.clientesRecorrentes),
        receitaDaBase: MONTHS.reduce((s, m) => s + (receitaInformada(drivers?.receitaDaBase?.[m]) ?? 0), 0),
        novosClientes: soma(r => r.novosClientes),
        totalClientes: soma(r => r.totalClientes),
        receitaDosClientesDeHoje: soma(r => r.receitaDosClientesDeHoje),
        receitaDeNovos: soma(r => r.receitaDeNovos),
        receitaTotal: soma(r => r.receitaTotal),
        taxaConversao: 0,
        ticketMedio: 0,
        pelaReceita,
    };
    totais.taxaConversao = totais.leadsQualificados > 0 ? (totais.novosClientes / totais.leadsQualificados) * 100 : 0;
    // Na conta nova o ticket é o do cliente novo; na antiga, receita ÷ clientes, como sempre.
    totais.ticketMedio = pelaReceita
        ? (totais.novosClientes > 0 ? totais.receitaDeNovos / totais.novosClientes : 0)
        : (totais.totalClientes > 0 ? totais.receitaTotal / totais.totalClientes : 0);
    return { meses, totais };
}

/**
 * Receita dos clientes de hoje no ano do plano, mês a mês: o que a ponte da meta entrega sem os clientes novos
 * (ano base + mercado + preço − clientes perdidos + produtividade), repartido no desenho do ano base e em centavos.
 * Sem ano base não há o que propor: null. Com ano base e conta zerada: R$ 0 em todos os meses.
 */
export function receitaDosClientesDeHojeProposta(ponte: Ponte, receitaDoAnoBase: MonthlyData | undefined): MonthlyData | null {
    if (ponte.semHistorico) return null;
    const novos = ponte.linhas.find(l => l.id === 'clientesNovos')?.valor ?? 0;
    const anual = ponte.entregue - novos;
    if (!Number.isFinite(anual)) return null;
    // Conta que dá zero ou menos (perdeu todos os clientes) é proposta de R$ 0, não "sem proposta":
    // senão a reimportação deixaria a receita antiga gravada.
    if (!(anual > 0)) return MONTHS.reduce((acc, m) => ({ ...acc, [m]: 0 }), {} as MonthlyData);
    const porMes = distribuirMeta(anual, receitaDoAnoBase);
    return MONTHS.reduce((acc, m) => ({ ...acc, [m]: Number(num(porMes[m]).toFixed(2)) }), {} as MonthlyData);
}
