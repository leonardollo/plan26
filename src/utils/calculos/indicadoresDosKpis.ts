import type { IndicadorDoKpi, KPI, Summary2025 } from '../../types';
import type { RealizadoDoAno } from './okrsDasMetas';

/** Os números do sistema a que um KPI pode ser ligado, com o nome da tela e a unidade. */
export const INDICADORES_DO_KPI: readonly { id: IndicadorDoKpi; nome: string; unidade: KPI['unit'] }[] = [
    { id: 'receita', nome: 'Faturamento do ano', unidade: 'currency' },
    // Sobre o faturamento bruto nos dois anos: o Lançar o mês não separa impostos dos custos, então a margem
    // do ano base também é sobre o bruto aqui (a do diagnóstico, sobre a receita líquida, daria outra base).
    { id: 'margemEbitda', nome: 'Margem EBITDA (sobre o faturamento)', unidade: 'percentage' },
    { id: 'ticketMedio', nome: 'Ticket médio por cliente ao mês', unidade: 'currency' },
    { id: 'taxaConversao', nome: 'Taxa de conversão (vendas ÷ leads)', unidade: 'percentage' },
    { id: 'turnover', nome: 'Rotatividade (turnover)', unidade: 'percentage' },
    { id: 'faturamentoPorPessoa', nome: 'Faturamento por pessoa', unidade: 'currency' },
    { id: 'cac', nome: 'Custo para conquistar um cliente (CAC)', unidade: 'currency' },
];

export const ehIndicadorDoKpi = (v: unknown): v is IndicadorDoKpi => INDICADORES_DO_KPI.some(i => i.id === v);

const finito = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const positivo = (v: unknown): number | null => { const n = finito(v); return n !== null && n > 0 ? n : null; };

/**
 * O "Real" do ano base de um indicador, lido do resumo da Coleta. Sem base para a conta (sem equipe, sem leads,
 * sem clientes): null, e a tela diz "não medido", nunca 0.
 */
export function realDoAnoBase(indicador: unknown, s: Partial<Summary2025> | null | undefined): number | null {
    if (!ehIndicadorDoKpi(indicador) || !s) return null;
    switch (indicador) {
        case 'receita': return positivo(s.receitaBrutaTotal);
        case 'margemEbitda': {
            const receita = positivo(s.receitaBrutaTotal);
            const ebitda = finito(s.ebitda);
            if (receita === null || ebitda === null) return null;
            const m = ebitda * 100 / receita;
            return Number.isFinite(m) ? m : null;
        }
        case 'ticketMedio': return positivo(s.ticketMedio);
        case 'taxaConversao': return s.temBaseConversao === true ? finito(s.taxaConversaoLeadCliente) : null;
        case 'turnover': return positivo(s.headcountMedio) !== null ? finito(s.turnoverPercent) : null;
        case 'faturamentoPorPessoa': return finito(s.faturamentoPorPessoa);
        case 'cac': return positivo(s.novosClientesTotal) !== null ? finito(s.cac) : null;
    }
}

/**
 * O realizado do ano do plano até o último mês lançado. Só faturamento e margem (resultado ÷ faturamento, ambos
 * do Lançar o mês) dão para medir; os outros indicadores não são lançados no ano do plano: null.
 */
export function realizadoDoIndicador(indicador: unknown, r: RealizadoDoAno | null | undefined): number | null {
    if (!r || r.ultimoMes === null || !ehIndicadorDoKpi(indicador)) return null;
    const receita = finito(r.receita);
    if (indicador === 'receita') return receita;
    if (indicador === 'margemEbitda') {
        const resultado = finito(r.resultado);
        if (receita === null || receita <= 0 || resultado === null) return null;
        const m = resultado * 100 / receita;
        return Number.isFinite(m) ? m : null;
    }
    return null;
}

/** O ano do plano mede este indicador pelo Lançar o mês? (Os outros dizem "ainda não medido".) */
export const indicadorMedidoNoAnoDoPlano = (indicador: unknown): boolean => indicador === 'receita' || indicador === 'margemEbitda';

export type CategoriaDoKpi = 'financeiro' | 'comercial' | 'pessoas' | 'operacoes';
type KpisDoPlano = Record<CategoriaDoKpi, KPI[]>;

// Nome curto do KPI criado pelo "Montar"; o nome longo do indicador também conta como "já existe".
const KPIS_DAS_METAS: readonly { indicador: IndicadorDoKpi; categoria: CategoriaDoKpi; nome: string }[] = [
    { indicador: 'receita', categoria: 'financeiro', nome: 'Faturamento' },
    { indicador: 'margemEbitda', categoria: 'financeiro', nome: 'Margem EBITDA' },
    { indicador: 'ticketMedio', categoria: 'comercial', nome: 'Ticket médio' },
    { indicador: 'taxaConversao', categoria: 'comercial', nome: 'Taxa de conversão' },
    { indicador: 'turnover', categoria: 'pessoas', nome: 'Turnover' },
    { indicador: 'faturamentoPorPessoa', categoria: 'pessoas', nome: 'Faturamento por pessoa' },
];

const nomeComparavel = (v: unknown) => typeof v === 'string'
    ? v.normalize('NFD').replace(/[̀-ͯ]/g, '').trim().toLowerCase() : '';

/**
 * Os KPIs que o "Montar a partir das metas" acrescenta, já ligados ao número do sistema, para cada meta que existe.
 * Só acrescenta: KPI que já existe (mesmo indicador, ou mesmo nome, em qualquer categoria) nunca é tocado nem
 * duplicado, então montar duas vezes não muda nada. Devolve null quando não há o que acrescentar.
 */
export function kpisDasMetas(
    metas: { receitaDoAno: number; margemEbitda: unknown; ticketMedio: unknown; taxaConversao: unknown; turnover: unknown; headcount: unknown },
    atuais: Partial<KpisDoPlano> | null | undefined,
    novoId: () => string,
): KpisDoPlano | null {
    const lista = (c: CategoriaDoKpi): KPI[] => (Array.isArray(atuais?.[c]) ? atuais![c]! : []);
    const todos = (['financeiro', 'comercial', 'pessoas', 'operacoes'] as const).flatMap(lista).filter(k => k && typeof k === 'object');
    const receita = positivo(metas.receitaDoAno);
    const headcount = positivo(metas.headcount);
    const porPessoa = receita !== null && headcount !== null ? finito(receita / headcount) : null;
    const alvo: Record<IndicadorDoKpi, number | null> = {
        receita, margemEbitda: positivo(metas.margemEbitda), ticketMedio: positivo(metas.ticketMedio),
        taxaConversao: positivo(metas.taxaConversao), turnover: positivo(metas.turnover), faturamentoPorPessoa: porPessoa, cac: null,
    };
    const saida: KpisDoPlano = { financeiro: [...lista('financeiro')], comercial: [...lista('comercial')], pessoas: [...lista('pessoas')], operacoes: [...lista('operacoes')] };
    let mudou = false;
    for (const { indicador, categoria, nome } of KPIS_DAS_METAS) {
        const meta = alvo[indicador];
        if (meta === null) continue;
        const nomes = [nomeComparavel(nome), nomeComparavel(INDICADORES_DO_KPI.find(i => i.id === indicador)?.nome)];
        if (todos.some(k => k.indicador === indicador || nomes.includes(nomeComparavel(k.name)))) continue;
        const unidade = INDICADORES_DO_KPI.find(i => i.id === indicador)!.unidade;
        saida[categoria].push({ id: novoId(), name: nome, value2025: null, target2026: meta, unit: unidade, indicador });
        mudou = true;
    }
    return mudou ? saida : null;
}
