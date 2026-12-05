import { MONTHS, ActionPlanItem, CustomProjectionLineItem, Month, MonthlyData, ScenarioProjectionData } from '../../types';
import { LIMITE_MENSAL } from './orcamentoPelaMeta';

// Roda na carga do plano sobre dado gravado: só converte primitivos. Um objeto com toString/valueOf nulo
// faria String()/Number() lançar e ninguém abriria o plano (docs/SECURITY.md, entrada e saída).
const textoOuNumero = (v: unknown): string | null =>
    typeof v === 'string' ? v : typeof v === 'number' && Number.isFinite(v) ? String(v) : null;

/** Nome da ação no orçamento: o mesmo que vai para Investimentos. */
export const descricaoDaAcao = (acao: Partial<ActionPlanItem>): string => {
    const nome = textoOuNumero(acao?.what) || textoOuNumero(acao?.why) || 'Ação do plano';
    return nome.trim().slice(0, 200) || 'Ação do plano';
};

/** Custo válido da ação (positivo, no teto das contas do orçamento) ou null. Só número ou texto numérico. */
export const custoDaAcao = (acao: Partial<ActionPlanItem> | null | undefined): number | null => {
    const bruto: unknown = acao?.howMuch;
    if (typeof bruto !== 'number' && typeof bruto !== 'string') return null;
    const custo = Number(bruto);
    return Number.isFinite(custo) && custo > 0 ? Math.min(custo, LIMITE_MENSAL) : null;
};

const ehObjeto = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/**
 * Linhas de custo fixo da projeção com as ações levadas como gasto do ano: uma por ação, id estável
 * `acao-<id>` (o realizado lançado como `custom_<id>` continua ligado), valor inteiro no mês do gasto.
 * Ação de bem, não levada, sem valor válido, apagada ou malformada não gera linha.
 */
export function gastosDasAcoes(acoes: ActionPlanItem[] | null | undefined): CustomProjectionLineItem[] {
    if (!Array.isArray(acoes)) return [];
    return acoes.flatMap((acao: unknown) => {
        if (!ehObjeto(acao)) return [];
        const id = textoOuNumero(acao.id);
        if (!id) return [];
        if (acao.tipoDoCusto !== 'gasto' || acao.levadaComoGasto !== true) return [];
        const valor = custoDaAcao(acao as Partial<ActionPlanItem>);
        if (valor === null) return [];
        const mes: Month = MONTHS.includes(acao.mesDoGasto as Month) ? acao.mesDoGasto as Month : 'jan';
        const values = MONTHS.reduce((acc, m) => ({ ...acc, [m]: m === mes ? valor : 0 }), {} as MonthlyData);
        return [{ id: `acao-${id}`, name: descricaoDaAcao(acao as Partial<ActionPlanItem>), values }];
    });
}

const ehLinhaDeAcao = (i: unknown): boolean => ehObjeto(i) && typeof i.id === 'string' && i.id.startsWith('acao-');

/**
 * Acerta só as linhas `acao-*` dos custos fixos de uma projeção que não é recalculada (cenário manual, plano
 * sem receita): cria, atualiza e remove, na posição em que estão; nenhuma outra linha ou valor é tocado.
 * Sem gasto e sem linha de ação, devolve a mesma projeção (plano sem gasto não muda nada).
 */
export function sincronizarGastosNaProjecao(
    projecao: ScenarioProjectionData | undefined,
    gastos: CustomProjectionLineItem[],
): ScenarioProjectionData {
    const atuais: unknown = projecao?.customCustosFixos;
    const lista = Array.isArray(atuais) ? atuais : [];
    if (gastos.length === 0 && !lista.some(ehLinhaDeAcao)) return projecao as ScenarioProjectionData;
    const porId = new Map(gastos.map(g => [g.id, g]));
    const mantidas = lista.flatMap(i => {
        if (!ehLinhaDeAcao(i)) return [i];
        const novo = porId.get(i.id);
        porId.delete(i.id);
        return novo ? [novo] : [];
    });
    return { ...(projecao as ScenarioProjectionData), customCustosFixos: [...mantidas, ...porId.values()] };
}
