import { MONTHS, Month, MonthlyData } from '../../types';
import { LIMITE_MENSAL } from './orcamentoPelaMeta';

export interface RitmoDoMes {
    mes: Month;
    alvo: number;
    /** De onde veio o alvo do mês: a meta; sem ela, o orçamento do cenário base; sem os dois, nada. */
    origem: 'meta' | 'orcamento' | 'nenhuma';
    diasUteis: number;
    porDia: number | null;
    porHora: number | null;
    vendasPorDia: number | null;
    leadsPorDia: number | null;
    porVendedorPorDia: number | null;
    /** Leads do dia ÷ vendedores: quantos atendimentos cada vendedor faz por dia. */
    atendimentosPorVendedorPorDia: number | null;
}

export interface EntradaDoRitmo {
    meta: MonthlyData | undefined;
    orcamento: MonthlyData | undefined;
    diasUteis: Record<Month, number>;
    horasPorDia: number;
    ticketMedio: number | null;
    /** Conversão de lead em venda, em %. */
    taxaConversaoPct: number | null;
    vendedores: number | null;
}

/** Valor em reais que vale como alvo: número finito e positivo, até o limite mensal. */
const positivo = (v: unknown): number | null =>
    typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.min(v, LIMITE_MENSAL) : null;
/** Divisão que nunca devolve Infinity nem NaN: divisor ausente, zero ou negativo, ou resultado não finito, dá null. */
export const dividir = (a: number | null, b: unknown): number | null => {
    const d = positivo(b);
    if (a === null || !Number.isFinite(a) || d === null) return null;
    const r = a / d;
    return Number.isFinite(r) ? r : null;
};

export function ritmoDoAno(e: EntradaDoRitmo): RitmoDoMes[] {
    return MONTHS.map(mes => {
        const daMeta = positivo(e.meta?.[mes]);
        const doOrcamento = positivo(e.orcamento?.[mes]);
        // O sistema não inventa alvo: sem meta usa o orçamento, e a tela diz de onde veio.
        const origem: RitmoDoMes['origem'] = daMeta !== null ? 'meta' : doOrcamento !== null ? 'orcamento' : 'nenhuma';
        const alvo = daMeta ?? doOrcamento ?? 0;
        const diasUteis = positivo(e.diasUteis?.[mes]) ?? 0;
        const porDia = origem === 'nenhuma' ? null : dividir(alvo, diasUteis);
        const vendasPorDia = dividir(porDia, e.ticketMedio);
        const conversao = positivo(e.taxaConversaoPct);
        const leadsPorDia = conversao === null ? null : dividir(vendasPorDia, conversao / 100);
        return {
            mes, alvo, origem, diasUteis, porDia,
            porHora: dividir(porDia, e.horasPorDia),
            vendasPorDia,
            leadsPorDia,
            porVendedorPorDia: dividir(porDia, e.vendedores),
            atendimentosPorVendedorPorDia: dividir(leadsPorDia, e.vendedores),
        };
    });
}

/** O que falta no mês e quanto por dia útil que sobra. Sem dia útil sobrando, não há "por dia": null. */
export function ritmoDoQueFalta(alvoDoMes: number, realizadoAteAgora: number, diasUteisRestantes: number): { falta: number; porDia: number | null } {
    const alvo = Number.isFinite(alvoDoMes) ? alvoDoMes : 0;
    const realizado = Number.isFinite(realizadoAteAgora) ? realizadoAteAgora : 0;
    const falta = Math.max(0, alvo - realizado);
    return { falta, porDia: dividir(falta, diasUteisRestantes) };
}
