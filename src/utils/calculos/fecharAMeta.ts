import { DecisaoDaMeta, FechamentoDaMetaGravado, MONTHS, MonthlyData } from '../../types';
import {
    distribuirMeta, entradaDaPonte, metaEstaExplicada, Ponte, PlanoParaPonte, ponteDaMeta, receitaEsperadaDosCanais,
} from './orcamentoPelaMeta';

/**
 * Fechar a meta: as propostas para a soma da ponte bater com a meta. Nada aqui grava; cada proposta só existe se,
 * aplicada, a ponte passa a dizer "A meta está explicada" (o número anunciado é o que fica gravado).
 */
export type CasoDaMeta = 'sem-meta' | 'sem-historico' | 'explicada' | 'passa' | 'falta';

// Mesma tolerância da ponte e da trilha (metaEstaExplicada).
export const casoDaMeta = (ponte: Ponte): CasoDaMeta =>
    ponte.meta <= 0 ? 'sem-meta'
        : ponte.semHistorico ? 'sem-historico'
            : metaEstaExplicada(ponte) ? 'explicada'
                : ponte.faltaExplicar > 0 ? 'falta' : 'passa';

const centavos = (v: number) => Math.round(v * 100) / 100;
const ponteDe = (plano: PlanoParaPonte) => ponteDaMeta(entradaDaPonte(plano));

/** A meta do ano pelos meses (desenho do ano base), em centavos; dezembro leva o arredondamento: a soma é o total. */
export function metaEmMeses(total: number, receitaBase: MonthlyData | undefined): MonthlyData {
    const desenho = distribuirMeta(total, receitaBase);
    const meses = {} as MonthlyData;
    let soma = 0;
    MONTHS.forEach((m, i) => {
        const v = i < MONTHS.length - 1 ? centavos(desenho[m] || 0) : centavos(total - soma);
        meses[m] = v;
        soma += v;
    });
    return meses;
}

export interface PropostaDaMeta { total: number; meses: MonthlyData; totalAtual: number; mesesAtuais: MonthlyData }

/** O plano com outra meta de receita mês a mês; o resto fica como está. */
export function comMeta<T extends PlanoParaPonte>(plano: T, meses: MonthlyData): T {
    const goals = plano.goals2026 ?? {};
    return { ...plano, goals2026: { ...goals, financeiras: { ...goals.financeiras, metaReceita: meses } } };
}

/** Subir (passa) ou baixar (falta) a meta para a soma da ponte. */
export function propostaDaMeta(plano: PlanoParaPonte): PropostaDaMeta | null {
    const ponte = ponteDe(plano);
    const caso = casoDaMeta(ponte);
    if (caso !== 'passa' && caso !== 'falta') return null;
    const total = centavos(ponte.entregue);
    if (!(total > 0)) return null;
    const meses = metaEmMeses(total, plano.planData?.financialSheet?.receitaBruta?.values2025);
    if (!metaEstaExplicada(ponteDe(comMeta(plano, meses)))) return null;
    const mesesAtuais = MONTHS.reduce((acc, m) => ({ ...acc, [m]: Number(plano.goals2026?.financeiras?.metaReceita?.[m]) || 0 }), {} as MonthlyData);
    return { total, meses, totalAtual: ponte.meta, mesesAtuais };
}

export interface CanalProposto { indice: number; nome: string; antes: number; depois: number }
export interface PropostaDosCanais { totalAntes: number; total: number; canais: CanalProposto[] }

// O mesmo critério de receitaEsperadaDosCanais: só receita positiva e finita conta (e só ela é dividida).
const receitaQueConta = (canal: unknown): number | null => {
    const v = typeof canal === 'object' && canal !== null ? (canal as Record<string, unknown>).expectedRevenue : null;
    return typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : null;
};

/** O plano com a receita esperada nova nos canais da proposta; os outros canais ficam como estão (mesmo objeto). */
export function comCanais<T extends PlanoParaPonte>(plano: T, proposta: PropostaDosCanais): T {
    const p = plano.planData ?? {};
    const canais = p.commercialPlanning?.demandPlanning?.channels;
    if (!Array.isArray(canais)) return plano;
    const porIndice = new Map(proposta.canais.map(c => [c.indice, c.depois]));
    const novos = canais.map((c, i) => (porIndice.has(i) ? { ...c, expectedRevenue: porIndice.get(i) as number } : c));
    return {
        ...plano,
        planData: {
            ...p,
            commercialPlanning: { ...p.commercialPlanning, demandPlanning: { ...p.commercialPlanning?.demandPlanning, channels: novos } },
        },
    } as T;
}

/** Baixar a receita esperada dos canais, na mesma proporção, até a soma da ponte ser a meta. Só quando a soma passa. */
export function propostaDosCanais(plano: PlanoParaPonte): PropostaDosCanais | null {
    const ponte = ponteDe(plano);
    if (casoDaMeta(ponte) !== 'passa') return null;
    const totalAntes = receitaEsperadaDosCanais(plano.planData);
    if (!(totalAntes > 0)) return null;
    const total = centavos(totalAntes + ponte.faltaExplicar);
    if (total < 0) return null;
    const lista = plano.planData?.commercialPlanning?.demandPlanning?.channels;
    const contados = (Array.isArray(lista) ? lista : [])
        .map((c, indice) => ({ indice, canal: c, antes: receitaQueConta(c) }))
        .filter((c): c is { indice: number; canal: any; antes: number } => c.antes !== null);
    if (contados.length === 0) return null;
    const fator = total / totalAntes;
    let resto = total;
    // O último canal leva o arredondamento: a soma nova é exatamente o total proposto.
    const canais = contados.map((c, k) => {
        const depois = k === contados.length - 1 ? Math.max(0, centavos(resto)) : centavos(c.antes * fator);
        resto -= depois;
        const nome = typeof c.canal?.name === 'string' && c.canal.name.trim() !== '' ? c.canal.name : `Canal ${c.indice + 1}`;
        return { indice: c.indice, nome, antes: c.antes, depois };
    });
    const proposta = { totalAntes, total, canais };
    if (!metaEstaExplicada(ponteDe(comCanais(plano, proposta)))) return null;
    return proposta;
}

export const LIMITE_DO_MOTIVO = 300;
const DECISOES: DecisaoDaMeta[] = ['subir-meta', 'baixar-meta', 'baixar-canais', 'manter'];
const ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/;

/** Motivo como texto puro: sem marcação HTML (e sem < ou > soltos), sem espaço nas pontas, até 300 caracteres. */
export const motivoLimpo = (texto: string): string =>
    texto.replace(/<\/?[a-zA-Z!][^>]*>/g, '').replace(/[<>]/g, '').trim().slice(0, LIMITE_DO_MOTIVO);

const numeroFinito = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

/** A decisão gravada como o plano a aceita; qualquer coisa fora do formato vale ausente (nunca derruba a tela). */
export function fechamentoSeguro(v: unknown): FechamentoDaMetaGravado | undefined {
    if (typeof v !== 'object' || v === null || Array.isArray(v)) return undefined;
    const f = v as Record<string, unknown>;
    if (!DECISOES.includes(f.decisao as DecisaoDaMeta)) return undefined;
    if (typeof f.em !== 'string' || !ISO.test(f.em) || !Number.isFinite(Date.parse(f.em))) return undefined;
    const r = f.retrato as Record<string, unknown> | null | undefined;
    if (typeof r !== 'object' || r === null || !numeroFinito(r.meta) || !numeroFinito(r.entregue) || r.meta <= 0) return undefined;
    if (f.motivo !== undefined && typeof f.motivo !== 'string') return undefined;
    const motivo = typeof f.motivo === 'string' ? motivoLimpo(f.motivo) : '';
    if (f.decisao === 'manter' && motivo === '') return undefined;
    return {
        decisao: f.decisao as DecisaoDaMeta,
        ...(motivo !== '' ? { motivo } : {}),
        em: f.em,
        retrato: { meta: r.meta, entregue: r.entregue },
    };
}

/**
 * A decisão ainda vale: meta e soma de hoje iguais às do retrato, com a tolerância de metaEstaExplicada
 * (diferença abaixo de 0,5% da meta). Se os números mudaram, a pessoa decide de novo.
 */
export function decisaoValida(f: FechamentoDaMetaGravado | undefined, ponte: Ponte): boolean {
    if (!f || ponte.meta <= 0) return false;
    const igual = (diferenca: number) => metaEstaExplicada({ ...ponte, faltaExplicar: diferenca });
    return igual(ponte.meta - f.retrato.meta) && igual(ponte.entregue - f.retrato.entregue);
}

/** A meta não fecha (passa ou falta) e não há decisão que ainda valha: é a hora de pedir para decidir. */
export function precisaDecidir(plano: PlanoParaPonte): boolean {
    const ponte = ponteDe(plano);
    const caso = casoDaMeta(ponte);
    return (caso === 'passa' || caso === 'falta') && !decisaoValida(fechamentoSeguro(plano.planData?.fechamentoDaMeta), ponte);
}
