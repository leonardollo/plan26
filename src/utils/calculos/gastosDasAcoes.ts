import { MONTHS, ActionPlanItem, CustomProjectionLineItem, Month, MonthlyData } from '../../types';
import { LIMITE_MENSAL } from './orcamentoPelaMeta';

/** Nome da ação no orçamento: o mesmo que vai para Investimentos. */
export const descricaoDaAcao = (acao: Partial<ActionPlanItem>): string =>
    String(acao.what || acao.why || 'Ação do plano').trim().slice(0, 200);

/** Custo válido da ação (positivo, no teto das contas do orçamento) ou null. */
export const custoDaAcao = (acao: Partial<ActionPlanItem> | null | undefined): number | null => {
    const custo = Number(acao?.howMuch);
    return Number.isFinite(custo) && custo > 0 ? Math.min(custo, LIMITE_MENSAL) : null;
};

/**
 * Linhas de custo fixo da projeção com as ações levadas como gasto do ano: uma por ação, id estável
 * `acao-<id>` (o realizado lançado como `custom_<id>` continua ligado), valor inteiro no mês do gasto.
 * Ação de bem, não levada, sem valor válido ou apagada não gera linha.
 */
export function gastosDasAcoes(acoes: ActionPlanItem[] | null | undefined): CustomProjectionLineItem[] {
    if (!Array.isArray(acoes)) return [];
    return acoes.flatMap(acao => {
        if (!acao || typeof acao !== 'object' || typeof acao.id !== 'string' || !acao.id) return [];
        if (acao.tipoDoCusto !== 'gasto' || acao.levadaComoGasto !== true) return [];
        const valor = custoDaAcao(acao);
        if (valor === null) return [];
        const mes: Month = MONTHS.includes(acao.mesDoGasto as Month) ? acao.mesDoGasto as Month : 'jan';
        const values = MONTHS.reduce((acc, m) => ({ ...acc, [m]: m === mes ? valor : 0 }), {} as MonthlyData);
        return [{ id: `acao-${acao.id}`, name: descricaoDaAcao(acao), values }];
    });
}
