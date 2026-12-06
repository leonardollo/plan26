import { Goals2026, MONTHS, PlanData } from '../../types';
import { num } from './impostos';
import { descidaDaMeta, entradaDaDescida, metaSegura, PlanoParaPonte, totalDoAno } from './orcamentoPelaMeta';

export interface ConferenciaDasMetas {
    receitaMeta: number;
    /** Receita que clientes de hoje + novos × ticket dão no ano; null sem ticket ou sem clientes ativos do ano base. */
    receitaPelasMetasComerciais: number | null;
    /** Meta de receita − metas comerciais: positivo = faltam, negativo = sobram. */
    diferenca: number | null;
    margemPct: number | null;
    margemBasePct: number | null;
    clientesAtivosBase: number | null;
    ticket: number | null;
}

const finitoPositivo = (v: unknown): number | null => {
    const n = num(v);
    return Number.isFinite(n) && n > 0 ? n : null;
};

// Margem absurda (lucro enorme sobre receita mínima) não pode virar Infinity na tela.
const margemSegura = (lucro: number, receita: number): number | null => {
    const m = lucro * 100 / receita;
    return Number.isFinite(m) ? Math.min(1000, Math.max(-1000, m)) : null;
};

export interface MargemDasMetas {
    pct: number | null;
    /** calculada = lucro ÷ receita das metas (a da tela de Metas); informada = o campo antigo digitado; nenhuma = nem uma nem outra. */
    origem: 'calculada' | 'informada' | 'nenhuma';
}

/**
 * A margem que relatório e IA usam: a mesma da tela de Metas (lucro ÷ receita das metas). Plano antigo, sem meta
 * de receita ou de lucro, cai na margem digitada, e quem mostra diz que ela foi informada.
 */
export function margemDasMetas(goals: Partial<Goals2026> | null | undefined): MargemDasMetas {
    const receitaMeta = totalDoAno(metaSegura(goals?.financeiras?.metaReceita));
    const lucroMeta = finitoPositivo(goals?.financeiras?.metaLucroLiquido);
    const calculada = lucroMeta !== null && receitaMeta > 0 ? margemSegura(lucroMeta, receitaMeta) : null;
    if (calculada !== null) return { pct: calculada, origem: 'calculada' };
    const digitada = margemDigitada(goals);
    return digitada !== null ? { pct: digitada, origem: 'informada' } : { pct: null, origem: 'nenhuma' };
}

/**
 * A margem EBITDA digitada no campo antigo, ou null. Só número ou texto numérico acima de 0 vale (0 é o padrão do
 * plano novo, não uma margem; vazio, objeto ou "abc" também não), limitada a 1000 como a calculada.
 */
export function margemDigitada(goals: Partial<Goals2026> | null | undefined): number | null {
    const digitada: unknown = goals?.financeiras?.metaMargemEbitda;
    const valida = (typeof digitada === 'number' && Number.isFinite(digitada))
        || (typeof digitada === 'string' && Number.isFinite(parseFloat(digitada)));
    if (!valida) return null;
    const n = num(digitada);
    return n > 0 ? Math.min(1000, n) : null;
}

/** Clientes ativos no fim do ano base: o último mês preenchido (> 0) da Coleta. */
export function clientesAtivosNoFimDoAnoBase(planData: Partial<PlanData> | null | undefined): number | null {
    const ativos = planData?.commercial?.clientes?.totalClientesAtivos;
    for (let i = MONTHS.length - 1; i >= 0; i--) {
        const v = ativos?.[MONTHS[i]];
        if (v === null || v === undefined) continue;
        return finitoPositivo(v);
    }
    return null;
}

export function conferirMetas(
    goals: Partial<Goals2026> | null | undefined,
    summaryBase: { receitaBrutaTotal: number; lucroLiquido?: number } | null | undefined,
    clientesAtivosBase: number | null | undefined,
): ConferenciaDasMetas {
    const receitaMeta = totalDoAno(metaSegura(goals?.financeiras?.metaReceita));
    // A meta de clientes é de clientes NOVOS por mês (como no resumo e nos prompts); o ticket é mensal por
    // cliente, como o "Ticket Médio" do diagnóstico (receita ÷ 12 ÷ clientes ativos). Cada mês fatura
    // (ativos de hoje + novos acumulados até ele) × ticket; clientes perdidos não entram nesta conta.
    const ticket = finitoPositivo(goals?.comerciais?.metaTicketMedio);
    const ativos = finitoPositivo(clientesAtivosBase);
    const novos = goals?.comerciais?.metaNumClientes;
    let receitaPelasMetasComerciais: number | null = null;
    if (ticket !== null && ativos !== null) {
        let acumulado = 0;
        const soma = MONTHS.reduce((s, m) => {
            acumulado += Math.max(0, num(novos?.[m]));
            return s + (ativos + acumulado) * ticket;
        }, 0);
        receitaPelasMetasComerciais = Number.isFinite(soma) ? soma : null;
    }
    const diferenca = receitaPelasMetasComerciais === null ? null : receitaMeta - receitaPelasMetasComerciais;

    const lucroMeta = finitoPositivo(goals?.financeiras?.metaLucroLiquido);
    const margemPct = lucroMeta !== null && receitaMeta > 0 ? margemSegura(lucroMeta, receitaMeta) : null;

    const receitaBase = num(summaryBase?.receitaBrutaTotal);
    const lucroBase = summaryBase?.lucroLiquido;
    const margemBasePct = receitaBase > 0 && typeof lucroBase === 'number' && Number.isFinite(lucroBase)
        ? margemSegura(lucroBase, receitaBase)
        : null;

    return { receitaMeta, receitaPelasMetasComerciais, diferenca, margemPct, margemBasePct, clientesAtivosBase: ativos, ticket };
}

export interface ContaDasMetasComerciais { ativos: number; novosPorMes: number; emMedia: boolean; ticket: number; receitaNoAno: number }

/**
 * A conferência das metas comerciais por extenso: ativos de hoje + novos por mês × ticket = receita no ano.
 * Novos diferentes a cada mês viram a média (emMedia), só para o texto; o total é o mesmo da conferência.
 */
export function contaDasMetasComerciais(c: ConferenciaDasMetas, goals: Partial<Goals2026> | null | undefined): ContaDasMetasComerciais | null {
    if (c.clientesAtivosBase === null || c.ticket === null || c.receitaPelasMetasComerciais === null) return null;
    const gravados: unknown = goals?.comerciais?.metaNumClientes;
    const porMes = MONTHS.map(m => {
        const v: unknown = gravados && typeof gravados === 'object' ? (gravados as Record<string, unknown>)[m] : undefined;
        const n = typeof v === 'number' ? v : typeof v === 'string' ? parseFloat(v) : 0;
        return Number.isFinite(n) ? Math.max(0, n) : 0;
    });
    const novosPorMes = porMes.reduce((s, n) => s + n, 0) / MONTHS.length;
    return {
        ativos: c.clientesAtivosBase, novosPorMes, emMedia: porMes.some(n => n !== porMes[0]),
        ticket: c.ticket, receitaNoAno: c.receitaPelasMetasComerciais,
    };
}

export type CampoDaComparacao = 'conversao' | 'ticket' | 'clientesNovos';
export type SituacaoDaComparacao = 'igual' | 'diferente' | 'faltaNasMetas' | 'faltaNoFunil' | 'faltaNosDois' | 'medidasDiferentes';
export interface LinhaMetasXFunil {
    campo: CampoDaComparacao;
    /** Conversão em %; ticket por cliente ao mês; clientes novos somados no ano. */
    nasMetas: number | null;
    /** Conversão total do funil em %; ticket por venda que a descida usa; vendas no ano que a descida pede. */
    noFunil: number | null;
    situacao: SituacaoDaComparacao;
}

// Roda sobre dado gravado: só número ou texto numérico vira número; objeto estranho não chega a String().
const positivoSeguro = (v: unknown): number | null => {
    if (typeof v !== 'number' && typeof v !== 'string') return null;
    const n = typeof v === 'number' ? v : parseFloat(v);
    return Number.isFinite(n) && n > 0 ? n : null;
};

// Abaixo de 0,5% de diferença é arredondamento de quem planeja, como em metaEstaExplicada.
const situacaoDe = (nasMetas: number | null, noFunil: number | null): SituacaoDaComparacao => {
    if (nasMetas === null && noFunil === null) return 'faltaNosDois';
    if (nasMetas === null) return 'faltaNasMetas';
    if (noFunil === null) return 'faltaNoFunil';
    const maior = Math.max(Math.abs(nasMetas), Math.abs(noFunil));
    return Math.abs(nasMetas - noFunil) <= maior * 0.005 ? 'igual' : 'diferente';
};

/**
 * As metas comerciais contra os números do funil que o orçamento, a descida e o ritmo usam. Só compara:
 * nada aqui grava no plano. O lado do funil sai de entradaDaDescida/descidaDaMeta, as mesmas contas da descida.
 */
export function compararMetasComFunil(plano: PlanoParaPonte): LinhaMetasXFunil[] {
    const comerciais = plano.goals2026?.comerciais;
    const entrada = entradaDaDescida(plano);
    const temMeta = num(entrada.meta) > 0;

    const conversaoMetas = positivoSeguro(comerciais?.metaTaxaConversao);
    const conversaoFunil = positivoSeguro(entrada.conversaoLeadEmVendaPct);

    const ticketMetas = positivoSeguro(comerciais?.metaTicketMedio);
    const ticketFunil = positivoSeguro(entrada.ticketMedio);
    // Ticket por cliente ao mês × ticket por venda: contas diferentes, não se classifica como igual ou diferente.
    const situacaoTicket = ticketMetas !== null && ticketFunil !== null ? 'medidasDiferentes' : situacaoDe(ticketMetas, ticketFunil);

    const novos = comerciais?.metaNumClientes;
    const somaNovos = MONTHS.reduce((s, m) => s + (positivoSeguro(novos?.[m]) ?? 0), 0);
    const novosMetas = somaNovos > 0 && Number.isFinite(somaNovos) ? somaNovos : null;
    // Sem meta de faturamento a descida dá 0 vendas por não ter o que descer: isso é falta, não um zero planejado.
    const vendas = temMeta ? descidaDaMeta(entrada).find(l => l.id === 'vendas')?.necessario ?? null : null;
    const vendasFunil = typeof vendas === 'number' && Number.isFinite(vendas) ? vendas : null;

    return [
        { campo: 'conversao', nasMetas: conversaoMetas, noFunil: conversaoFunil, situacao: situacaoDe(conversaoMetas, conversaoFunil) },
        { campo: 'ticket', nasMetas: ticketMetas, noFunil: ticketFunil, situacao: situacaoTicket },
        { campo: 'clientesNovos', nasMetas: novosMetas, noFunil: vendasFunil, situacao: situacaoDe(novosMetas, vendasFunil) },
    ];
}
