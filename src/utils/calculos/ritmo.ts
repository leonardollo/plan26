import { HiringProjectionItem, MONTHS, Month, MonthlyData } from '../../types';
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
    /** Alvo do mês ÷ equipe do mês (com as contratações a partir do mês de entrada). */
    porPessoaNoMes: number | null;
    porPessoaPorDia: number | null;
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
    /**
     * Parte do alvo que é venda nova (0 a 1), de `fracaoDeReceitaNova`. Sem ela (null/ausente), vendas e leads
     * contam toda a receita como venda nova e a tela avisa.
     */
    fracaoNova?: number | null;
    /** Equipe de cada mês, de `equipePorMes`. Sem ela, sem "por pessoa". */
    equipe?: Partial<Record<Month, number>> | null;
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

/** O alvo de um mês: a meta; sem ela, o orçamento; sem os dois, nenhum. O sistema não inventa alvo. */
function alvoDoMes(meta: MonthlyData | undefined, orcamento: MonthlyData | undefined, mes: Month): { alvo: number; origem: RitmoDoMes['origem'] } {
    const daMeta = positivo(meta?.[mes]);
    const doOrcamento = positivo(orcamento?.[mes]);
    return { alvo: daMeta ?? doOrcamento ?? 0, origem: daMeta !== null ? 'meta' : doOrcamento !== null ? 'orcamento' : 'nenhuma' };
}

/** O alvo do ano como a tabela do ritmo o vê: a soma dos alvos efetivos de cada mês (meta ou orçamento). */
export const alvoDoAnoEfetivo = (meta: MonthlyData | undefined, orcamento: MonthlyData | undefined): number =>
    MONTHS.reduce((s, m) => s + alvoDoMes(meta, orcamento, m).alvo, 0);

export function ritmoDoAno(e: EntradaDoRitmo): RitmoDoMes[] {
    return MONTHS.map(mes => {
        // Sem meta usa o orçamento, e a tela diz de onde veio.
        const { alvo, origem } = alvoDoMes(e.meta, e.orcamento, mes);
        const diasUteis = positivo(e.diasUteis?.[mes]) ?? 0;
        const porDia = origem === 'nenhuma' ? null : dividir(alvo, diasUteis);
        // Venda é só a receita nova: a de quem já é cliente não precisa de venda (ritmo.ts antes dividia tudo).
        const fracao = typeof e.fracaoNova === 'number' && Number.isFinite(e.fracaoNova) ? Math.min(1, Math.max(0, e.fracaoNova)) : 1;
        const vendasPorDia = dividir(porDia === null ? null : porDia * fracao, e.ticketMedio);
        const equipeDoMes = e.equipe?.[mes];
        const conversao = positivo(e.taxaConversaoPct);
        const leadsPorDia = conversao === null ? null : dividir(vendasPorDia, conversao / 100);
        return {
            mes, alvo, origem, diasUteis, porDia,
            porHora: dividir(porDia, e.horasPorDia),
            vendasPorDia,
            leadsPorDia,
            porVendedorPorDia: dividir(porDia, e.vendedores),
            atendimentosPorVendedorPorDia: dividir(leadsPorDia, e.vendedores),
            porPessoaNoMes: origem === 'nenhuma' ? null : dividir(alvo, equipeDoMes),
            porPessoaPorDia: dividir(porDia, equipeDoMes),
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

/**
 * Quanto do alvo do ano é venda nova: (alvo − o que a base atual já entrega) ÷ alvo, a conta da `receitaNova` da descida
 * da meta. O alvo deve ser `alvoDoAnoEfetivo` (os mesmos alvos da tabela), não só a soma das metas preenchidas.
 * Sem receita do ano base (não dá para saber quanto vem de clientes atuais) ou sem alvo: null.
 */
export function fracaoDeReceitaNova(e: { meta: number; receitaDaBaseAtual: number; temHistorico: boolean }): number | null {
    const meta = Number.isFinite(e.meta) ? e.meta : 0;
    if (!e.temHistorico || meta <= 0) return null;
    const base = Number.isFinite(e.receitaDaBaseAtual) ? Math.max(0, e.receitaDaBaseAtual) : 0;
    return Math.max(0, meta - base) / meta;
}

const contagemSegura = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : 0);

/** Equipe de cada mês: quem já está mais as contratações a partir do mês de entrada (vazio vale janeiro). Sem ninguém: null. */
export function equipePorMes(itens: HiringProjectionItem[] | null | undefined): Record<Month, number> | null {
    const lista = Array.isArray(itens) ? itens : [];
    const equipe = MONTHS.reduce((acc, m) => ({ ...acc, [m]: 0 }), {} as Record<Month, number>);
    lista.forEach(item => {
        const inicio = Math.max(0, MONTHS.indexOf(item?.mesEntrada ?? 'jan'));
        MONTHS.forEach((m, i) => {
            equipe[m] += contagemSegura(item?.currentHeadcount) + (i >= inicio ? contagemSegura(item?.newHires) : 0);
        });
    });
    return MONTHS.some(m => equipe[m] > 0) ? equipe : null;
}

/** No ritmo de hoje, o mês fecha em: realizado ÷ dias úteis passados × dias úteis do mês. Sem dia passado ou sem realizado: null. */
export function fechamentoNoRitmo(realizado: number, diasUteisPassados: number, diasUteisDoMes: number): number | null {
    if (!Number.isFinite(realizado) || realizado <= 0) return null;
    const porDia = dividir(realizado, diasUteisPassados);
    return porDia === null || !Number.isFinite(diasUteisDoMes) ? null : porDia * diasUteisDoMes;
}
