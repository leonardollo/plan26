import type { KeyResult } from '../types';

/** Resultado-chave proposto pela IA para um objetivo, até o aluno aceitar. */
export interface ResultadoChaveSugerido {
    nome: string;
    unidade: KeyResult['unit'];
    valorAtual: number | null;
    meta: number | null;
}

const MAXIMO = 4;
const LIMITE_DO_NOME = 200;
const UNIDADES: KeyResult['unit'][] = ['number', 'currency', 'percentage'];

// Resposta da IA é conteúdo de terceiro: só número finito dentro de ±1e12 passa; o resto vira vazio.
const numero = (v: unknown): number | null =>
    typeof v === 'number' && Number.isFinite(v) && Math.abs(v) <= 1e12 ? v : null;

/** Os resultados-chave que podem aparecer na tela: com nome, unidade conhecida, até 4. */
export function validarResultadosSugeridos(resposta: unknown): ResultadoChaveSugerido[] {
    const lista = resposta && typeof resposta === 'object' ? (resposta as { resultados?: unknown }).resultados : null;
    if (!Array.isArray(lista)) return [];
    const validos: ResultadoChaveSugerido[] = [];
    for (const item of lista) {
        if (validos.length >= MAXIMO) break;
        if (!item || typeof item !== 'object') continue;
        const i = item as Record<string, unknown>;
        const nome = typeof i.nome === 'string' ? i.nome.trim().slice(0, LIMITE_DO_NOME) : '';
        if (!nome) continue;
        validos.push({
            nome,
            unidade: UNIDADES.includes(i.unidade as KeyResult['unit']) ? i.unidade as KeyResult['unit'] : 'number',
            valorAtual: numero(i.valorAtual),
            meta: numero(i.meta),
        });
    }
    return validos;
}
