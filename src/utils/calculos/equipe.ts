import { num } from './impostos';

/** Só número de verdade e maior que zero; vazio, texto, NaN, zero e negativo são "sem dado". */
const positivo = (v: unknown): number | null => {
    if (v === null || v === undefined || v === '') return null;
    const n = num(v);
    return n > 0 ? n : null;
};

/** Número de verdade (0 incluído); vazio, texto e NaN são "não informado". */
const informado = (v: unknown): number | null => {
    if (typeof v === 'number') return Number.isFinite(v) ? v : null;
    if (typeof v === 'string' && /^\s*-?\d/.test(v)) { const n = num(v); return Number.isFinite(n) ? n : null; }
    return null;
};

/**
 * Pessoas de hoje e contratações, pela aba Vendedores e contratações: hoje é a soma dos setores com "Pessoas hoje"
 * informado (0 digitado conta); se nenhum setor informou, vale o total da Coleta › Pessoas. Ex.: Coleta 50 e um
 * setor contratando 2 sem "hoje" → hoje 50, contratações 2.
 */
export function pessoasHojeEContratacoes(lista: unknown, pessoasNaColeta: unknown): { hoje: number | null; contratacoes: number; origemHoje: 'setores' | 'coleta' | null } {
    const itens = Array.isArray(lista) ? lista : [];
    const doSetor = itens.map(i => informado((i as { currentHeadcount?: unknown } | null)?.currentHeadcount)).filter((n): n is number => n !== null);
    const contratacoes = itens.reduce<number>((s, i) => s + Math.max(0, informado((i as { newHires?: unknown } | null)?.newHires) ?? 0), 0);
    if (doSetor.length > 0) return { hoje: Math.max(0, doSetor.reduce((s, n) => s + n, 0)), contratacoes, origemHoje: 'setores' };
    const coleta = informado(pessoasNaColeta);
    return coleta !== null ? { hoje: Math.max(0, coleta), contratacoes, origemHoje: 'coleta' } : { hoje: null, contratacoes, origemHoje: null };
}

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

export interface ReceitaPelaEquipe {
    pessoas: number;
    origem: 'meta' | 'contratacoes';
    faturamentoPorPessoaBase: number;
    bonusPct: number;
    faturamentoPorPessoaPlano: number;
    receita: number;
}

/**
 * Receita pela equipe: pessoas do ano do plano × faturamento por pessoa do ano base × (1 + bônus de produtividade).
 * A conta da aba Equipe de Comercial e RH e a do quadro "De onde vem a receita" são esta. Sem pessoas ou sem
 * faturamento por pessoa: null ("falta informar"), nunca 0.
 */
export function receitaPelaEquipe(e: { pessoas: PessoasDoPlano | null; faturamentoPorPessoa: number | null | undefined; bonusPct: unknown }): ReceitaPelaEquipe | null {
    if (e.pessoas === null || e.faturamentoPorPessoa === null || e.faturamentoPorPessoa === undefined) return null;
    const bonusPct = num(e.bonusPct);
    const faturamentoPorPessoaPlano = e.faturamentoPorPessoa * (1 + bonusPct / 100);
    return {
        pessoas: e.pessoas.pessoas, origem: e.pessoas.origem, faturamentoPorPessoaBase: e.faturamentoPorPessoa, bonusPct,
        faturamentoPorPessoaPlano, receita: faturamentoPorPessoaPlano * e.pessoas.pessoas,
    };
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
 * diferença é só a da taxa). Meta vazia ou 0 não é meta; turnover de hoje 0 é medido (null é que falta). Ex.: 50 pessoas, 8,33% hoje → 4 saídas; meta 12% →
 * 6 saídas; R$ 93.000 por saída → R$ 558.000, R$ 186.000 a mais.
 */
export function custoDoTurnover(e: { turnoverAtualPct: unknown; metaPct: unknown; pessoas: number | null; custoPorSaida: unknown }): CustoDoTurnover {
    const meta = positivo(e.metaPct);
    if (meta === null) return { tipo: 'semMeta' };
    const pessoas = positivo(e.pessoas);
    if (pessoas === null) return { tipo: 'semPessoas' };
    // 0% medido (equipe informada, nenhum desligamento) é dado; só a ausência (null) fica sem comparação.
    const atualBruto = informado(e.turnoverAtualPct);
    const atual = atualBruto !== null && atualBruto >= 0 ? atualBruto : null;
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
