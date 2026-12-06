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

/**
 * Reparte um total em centavos pelos pesos, pelo método dos maiores restos: cada parte é o piso da sua fatia e os
 * centavos que sobram vão às maiores frações (empate: maior peso, depois a ordem). Soma exata, nenhuma parte negativa.
 */
export function ratearEmCentavos(totalCentavos: number, pesos: number[]): number[] {
    const total = Math.max(0, Math.round(totalCentavos));
    const limpos = pesos.map(p => (Number.isFinite(p) && p > 0 ? p : 0));
    const soma = limpos.reduce((s, p) => s + p, 0);
    if (!(soma > 0) || pesos.length === 0) return pesos.map(() => 0);
    const brutos = limpos.map(p => total * p / soma);
    const partes = brutos.map(Math.floor);
    let resto = total - partes.reduce((s, v) => s + v, 0);
    const ordem = brutos.map((b, i) => i).sort((a, b) => (brutos[b] - partes[b]) - (brutos[a] - partes[a]) || limpos[b] - limpos[a] || a - b);
    for (let k = 0; resto > 0 && k < ordem.length; k++, resto--) partes[ordem[k]] += 1;
    return partes;
}

/** A meta do ano pelos meses (desenho do ano base), em centavos pelos maiores restos: a soma é o total, sem mês negativo. */
export function metaEmMeses(total: number, receitaBase: MonthlyData | undefined): MonthlyData {
    const desenho = distribuirMeta(total, receitaBase);
    const partes = ratearEmCentavos(total * 100, MONTHS.map(m => desenho[m] || 0));
    return MONTHS.reduce((acc, m, i) => ({ ...acc, [m]: partes[i] / 100 }), {} as MonthlyData);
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
    // Mesma proporção para todos, em centavos pelos maiores restos: a soma nova é exatamente o total proposto.
    const partes = ratearEmCentavos(total * 100, contados.map(c => c.antes));
    const canais = contados.map((c, k) => {
        const depois = partes[k] / 100;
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

// Motivo maior que isto, gravado fora da tela, é descartado antes de qualquer limpeza (a tela grava no máximo 300).
const MOTIVO_GRANDE_DEMAIS = 2000;

/**
 * Motivo como texto puro, até 300 caracteres: corta primeiro, depois tira as marcações (<b>, </b>, <!-- …) e os < e >
 * soltos numa passada só, de custo linear (regex de marcação sobre texto gigante trava a tela).
 */
export function motivoLimpo(texto: string): string {
    const curto = texto.slice(0, LIMITE_DO_MOTIVO);
    // Posição do próximo '>' a partir de cada ponto, de trás para frente: uma passada.
    const proximoFecha: number[] = new Array(curto.length + 1).fill(-1);
    for (let i = curto.length - 1; i >= 0; i--) proximoFecha[i] = curto[i] === '>' ? i : proximoFecha[i + 1];
    let saida = '';
    for (let i = 0; i < curto.length; i++) {
        const c = curto[i];
        if (c === '<' && /[a-zA-Z/!]/.test(curto[i + 1] ?? '') && proximoFecha[i] !== -1) { i = proximoFecha[i]; continue; }
        if (c === '<' || c === '>') continue;
        saida += c;
    }
    return saida.trim();
}

const numeroFinito = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

/** A decisão gravada como o plano a aceita; qualquer coisa fora do formato vale ausente (nunca derruba a tela). */
export function fechamentoSeguro(v: unknown): FechamentoDaMetaGravado | undefined {
    if (typeof v !== 'object' || v === null || Array.isArray(v)) return undefined;
    const f = v as Record<string, unknown>;
    if (!DECISOES.includes(f.decisao as DecisaoDaMeta)) return undefined;
    if (typeof f.em !== 'string' || !ISO.test(f.em) || !Number.isFinite(Date.parse(f.em))) return undefined;
    const r = f.retrato as Record<string, unknown> | null | undefined;
    if (typeof r !== 'object' || r === null || !numeroFinito(r.meta) || !numeroFinito(r.entregue) || r.meta <= 0) return undefined;
    // Motivo que não é texto, gigante ou vazio sai; a decisão continua (quem exige motivo é a gravação, manterAMeta).
    const motivo = typeof f.motivo === 'string' && f.motivo.length <= MOTIVO_GRANDE_DEMAIS ? motivoLimpo(f.motivo) : '';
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
