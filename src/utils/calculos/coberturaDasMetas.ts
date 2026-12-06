import type { KeyResult } from '../../types';

export interface ResultadoNaCobertura {
    okrId: string;
    krId: string;
    objetivo: string;
    nome: string;
    unidade: KeyResult['unit'];
    inicio: number | null;
    meta: number | null;
    acoes: number;
}
export interface ObjetivoNaCobertura { okrId: string; objetivo: string; resultados: ResultadoNaCobertura[] }
export interface Cobertura {
    objetivos: ObjetivoNaCobertura[];
    /** Resultados-chave sem nenhuma ação ligada, na ordem da tela. */
    semAcao: ResultadoNaCobertura[];
    /** Ações sem ligação, ou ligadas a OKR/resultado que não existe mais. */
    acoesSemMeta: number;
}

const ehObjeto = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const texto = (v: unknown) => (typeof v === 'string' ? v : '');
const numero = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const UNIDADES: KeyResult['unit'][] = ['number', 'currency', 'percentage'];

/**
 * As metas estão cobertas? Para cada OKR e resultado-chave, quantas ações do Plano de Ação estão ligadas a ele.
 * Só lê. Dado estragado (OKR sem id, resultado que não é objeto, ação nula) é ignorado; ação ligada a OKR ou
 * resultado removido conta como "sem meta", sem quebrar.
 */
export function coberturaDasMetas(okrs: unknown, acoes: unknown): Cobertura {
    const listaDeAcoes = (Array.isArray(acoes) ? acoes : []).filter(ehObjeto);
    const objetivos: ObjetivoNaCobertura[] = [];
    const existentes = new Set<string>();
    for (const o of Array.isArray(okrs) ? okrs : []) {
        if (!ehObjeto(o) || typeof o.id !== 'string' || !o.id) continue;
        const okrId = o.id;
        const objetivo = texto(o.objective);
        const resultados: ResultadoNaCobertura[] = [];
        for (const k of Array.isArray(o.keyResults) ? o.keyResults : []) {
            if (!ehObjeto(k) || typeof k.id !== 'string' || !k.id) continue;
            existentes.add(`${okrId}::${k.id}`);
            resultados.push({
                okrId, krId: k.id, objetivo, nome: texto(k.name),
                unidade: UNIDADES.includes(k.unit as KeyResult['unit']) ? k.unit as KeyResult['unit'] : 'number',
                inicio: numero(k.startValue), meta: numero(k.targetValue),
                acoes: listaDeAcoes.filter(a => a.okrId === okrId && a.keyResultId === k.id).length,
            });
        }
        objetivos.push({ okrId, objetivo, resultados });
    }
    const acoesSemMeta = listaDeAcoes.filter(a => !(typeof a.okrId === 'string' && typeof a.keyResultId === 'string'
        && existentes.has(`${a.okrId}::${a.keyResultId}`))).length;
    return { objetivos, semAcao: objetivos.flatMap(o => o.resultados.filter(r => r.acoes === 0)), acoesSemMeta };
}
