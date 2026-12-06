import { num } from './impostos';

/** Só número de verdade e maior que zero; vazio, texto, NaN, zero e negativo são "sem dado". */
const positivo = (v: unknown): number | null => {
    if (v === null || v === undefined || v === '') return null;
    const n = num(v);
    return n > 0 ? n : null;
};

export interface PessoasDoPlano { pessoas: number; origem: 'meta' | 'contratacoes' }

/**
 * Quantas pessoas a empresa terá no ano do plano: a meta de headcount (Metas › Pessoas); sem ela (vazia ou 0),
 * as pessoas de hoje mais as contratações; sem nada, null ("falta informar"). Nunca 0: multiplicar por 0
 * mostrava "R$ 425k × 0" ao lado de outro total.
 */
export function pessoasDoAnoDoPlano(e: { metaHeadcount: unknown; pessoasHoje: unknown; contratacoes: unknown }): PessoasDoPlano | null {
    const meta = positivo(e.metaHeadcount);
    if (meta !== null) return { pessoas: meta, origem: 'meta' };
    const soma = (positivo(e.pessoasHoje) ?? 0) + (positivo(e.contratacoes) ?? 0);
    return soma > 0 ? { pessoas: soma, origem: 'contratacoes' } : null;
}

export type CustoDoTurnover =
    | { tipo: 'semMeta' }
    | { tipo: 'semPessoas' }
    | {
        tipo: 'conta';
        pessoas: number;
        saidasHoje: number | null;
        saidasMeta: number;
        custoHoje: number | null;
        custoMeta: number | null;
        /** Custo da meta − custo de hoje: positivo é custo a mais, negativo é economia. */
        diferenca: number | null;
        /** A meta contra o turnover de hoje: maior é pior. null sem turnover medido hoje. */
        comparacao: 'pior' | 'melhor' | 'igual' | null;
    };

/**
 * Quanto custa o turnover da meta contra o de hoje, os dois sobre as mesmas pessoas do ano do plano (assim a
 * diferença é só a da taxa). Meta vazia ou 0 não é meta. Ex.: 50 pessoas, 8,33% hoje → 4 saídas; meta 12% →
 * 6 saídas; R$ 93.000 por saída → R$ 558.000, R$ 186.000 a mais.
 */
export function custoDoTurnover(e: { turnoverAtualPct: unknown; metaPct: unknown; pessoas: number | null; custoPorSaida: unknown }): CustoDoTurnover {
    const meta = positivo(e.metaPct);
    if (meta === null) return { tipo: 'semMeta' };
    const pessoas = positivo(e.pessoas);
    if (pessoas === null) return { tipo: 'semPessoas' };
    const atual = positivo(e.turnoverAtualPct);
    const custo = positivo(e.custoPorSaida);

    const saidasMeta = Math.round(pessoas * meta / 100);
    const saidasHoje = atual === null ? null : Math.round(pessoas * atual / 100);
    const custoMeta = custo === null ? null : saidasMeta * custo;
    const custoHoje = custo === null || saidasHoje === null ? null : saidasHoje * custo;
    return {
        tipo: 'conta',
        pessoas,
        saidasHoje,
        saidasMeta,
        custoHoje,
        custoMeta,
        diferenca: custoMeta !== null && custoHoje !== null ? custoMeta - custoHoje : null,
        comparacao: atual === null ? null : meta > atual ? 'pior' : meta < atual ? 'melhor' : 'igual',
    };
}
