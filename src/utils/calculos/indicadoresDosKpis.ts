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
