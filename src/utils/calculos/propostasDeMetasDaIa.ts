import { Goals2026, Month, MONTHS, MonthlyData } from '../../types';

export type CategoriaDaMeta = 'financeiras' | 'comerciais' | 'pessoas';
export type UnidadeDaMeta = 'moeda' | 'numero' | 'percentual';

/** Uma sugestão da IA para um campo de Metas, contra o valor de hoje. Nada é gravado até o aluno clicar. */
export interface PropostaDeMeta {
    categoria: CategoriaDaMeta;
    campo: string;
    rotulo: string;
    unidade: UnidadeDaMeta;
    mensal: boolean;
    /** Valor de hoje (o total do ano, se mensal); null quando vazio ou estragado. */
    atual: number | null;
    /** Valor sugerido (o total do ano, se mensal: meses que a IA não devolveu ficam com o de hoje). */
    sugerido: number;
    /** Só nos mensais: os meses que a IA devolveu e que mudam, os únicos que o aceite grava. */
    meses?: MonthlyData;
    /** Só nos mensais: cada mês que muda, de hoje para o sugerido (o total do ano esconde redistribuição). */
    mudancas?: { mes: Month; hoje: number; sugerido: number }[];
    motivo: string;
}

// Lista fechada: só estes campos podem virar proposta. ROI do treinamento, absenteísmo e a margem digitada
// (hoje a margem é lucro ÷ receita) nunca vêm da IA, então "Usar todas" nunca os toca.
const CAMPOS: readonly { categoria: CategoriaDaMeta; campo: string; rotulo: string; unidade: UnidadeDaMeta; mensal?: true }[] = [
    { categoria: 'financeiras', campo: 'metaReceita', rotulo: 'Meta de receita (ano)', unidade: 'moeda', mensal: true },
    { categoria: 'financeiras', campo: 'metaLucroLiquido', rotulo: 'Meta de lucro líquido', unidade: 'moeda' },
    { categoria: 'comerciais', campo: 'metaNumClientes', rotulo: 'Clientes novos (ano)', unidade: 'numero', mensal: true },
    { categoria: 'comerciais', campo: 'metaTicketMedio', rotulo: 'Ticket médio', unidade: 'moeda' },
    { categoria: 'comerciais', campo: 'metaTaxaConversao', rotulo: 'Taxa de conversão', unidade: 'percentual' },
    { categoria: 'pessoas', campo: 'metaHeadcount', rotulo: 'Pessoas na equipe', unidade: 'numero' },
    { categoria: 'pessoas', campo: 'metaTurnover', rotulo: 'Rotatividade (turnover)', unidade: 'percentual' },
    { categoria: 'pessoas', campo: 'metaInvestimentoTD', rotulo: 'Investimento em treinamento', unidade: 'moeda' },
];

const LIMITE = 1e12;
const LIMITE_DO_MOTIVO = 300;

const objeto = (v: unknown): Record<string, unknown> | null =>
    v && typeof v === 'object' && !Array.isArray(v) ? v as Record<string, unknown> : null;

// Da IA, só número de verdade, finito, ≥ 0 e dentro do limite.
const numeroDaIa = (v: unknown, unidade: UnidadeDaMeta): number | null =>
    typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= (unidade === 'percentual' ? 1000 : LIMITE) ? v : null;

// Do plano gravado, número ou texto numérico; o resto vale "vazio".
const numeroGravado = (v: unknown): number | null => {
    if (typeof v === 'number') return Number.isFinite(v) ? v : null;
    if (typeof v === 'string' && v.trim() !== '') { const n = parseFloat(v); return Number.isFinite(n) ? n : null; }
    return null;
};

const iguais = (a: number | null, b: number) => a !== null && Math.abs(a - b) < 0.005;

/**
 * As propostas que a resposta da IA permite, calculadas contra as metas de agora (se o plano mudar, refaça).
 * Resposta é conteúdo de terceiro: campo fora da lista, número inválido ou texto estranho é descartado.
 */
export function propostasDeMetasDaIa(resposta: unknown, goals: Partial<Goals2026> | null | undefined): PropostaDeMeta[] {
    const r = objeto(resposta);
    if (!r) return [];
    const motivos = objeto(r.motivos);
    const propostas: PropostaDeMeta[] = [];
    for (const { categoria, campo, rotulo, unidade, mensal } of CAMPOS) {
        const daIa = objeto(r[categoria])?.[campo];
        const gravado = objeto(objeto(goals?.[categoria])?.[campo]) ?? null;
        const valorGravado = objeto(goals?.[categoria])?.[campo];
        const motivoBruto = motivos?.[campo];
        const motivo = typeof motivoBruto === 'string' ? motivoBruto.trim().slice(0, LIMITE_DO_MOTIVO) : '';
        if (mensal) {
            const meses = objeto(daIa);
            if (!meses) continue;
            const validos: MonthlyData = {};
            for (const m of MONTHS) {
                const n = numeroDaIa(meses[m], unidade);
                if (n !== null) validos[m] = n;
            }
            if (Object.keys(validos).length === 0) continue;
            const hoje = (m: string) => numeroGravado(gravado?.[m]) ?? 0;
            const atual = MONTHS.reduce((s, m) => s + hoje(m), 0);
            const sugerido = MONTHS.reduce((s, m) => s + (m in validos ? validos[m] as number : hoje(m)), 0);
            const mudancas = MONTHS.filter(m => m in validos && !iguais(hoje(m), validos[m] as number))
                .map(m => ({ mes: m, hoje: hoje(m), sugerido: validos[m] as number }));
            if (mudancas.length === 0) continue;
            const mesesQueMudam: MonthlyData = Object.fromEntries(mudancas.map(x => [x.mes, x.sugerido]));
            propostas.push({ categoria, campo, rotulo, unidade, mensal: true, atual, sugerido, meses: mesesQueMudam, mudancas, motivo });
        } else {
            const sugerido = numeroDaIa(daIa, unidade);
            if (sugerido === null) continue;
            const atual = numeroGravado(valorGravado);
            if (iguais(atual, sugerido)) continue;
            propostas.push({ categoria, campo, rotulo, unidade, mensal: false, atual, sugerido, motivo });
        }
    }
    return propostas;
}
