import { ActionPlanItem } from '../../types';

const ehObjeto = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

// O importador do diagnóstico dá às ações ids `dpe-acao-…` (src/services/dpeImport.ts). Como cada importação
// trocava a lista inteira, toda ação sem esse prefixo foi criada depois da última importação (à mão, pela IA
// ou a partir de um OKR): não dá para separar "à mão" de "pela IA", e as duas ficam.
const veioDoDiagnostico = (a: Record<string, unknown>) => typeof a.id === 'string' && a.id.startsWith('dpe-');
const ligadaAUmResultado = (a: Record<string, unknown>) => typeof a.keyResultId === 'string' && a.keyResultId !== '';
const fica = (a: unknown): a is ActionPlanItem => ehObjeto(a) && (!veioDoDiagnostico(a) || ligadaAUmResultado(a));

// Texto gravado: só texto ou número; objeto estranho vira vazio (não chega a String()).
const normalizado = (v: unknown): string =>
    (typeof v === 'string' ? v : typeof v === 'number' && Number.isFinite(v) ? String(v) : '')
        .normalize('NFD').replace(/[̀-ͯ]/g, '').trim().replace(/\s+/g, ' ').toLowerCase();

/**
 * Identidade estável de uma ação do diagnóstico. O registro do 5W2H não tem id próprio, então ela sai do conteúdo
 * original (o quê, quem, quando), sem diferença de espaços, maiúsculas e acentos.
 */
// JSON da tupla, não junção com separador: "A|B"+"C" e "A"+"B|C" não podem dar a mesma chave.
export const chaveDaAcaoDoDiagnostico = (oque: unknown, quem: unknown, quando: unknown): string =>
    JSON.stringify([oque, quem, quando].map(normalizado));

/** Grava a identidade em cada ação importada; a mesma ação repetida na importação ganha "#2", "#3"… pela ordem. */
export function comIdentidadeDoDiagnostico(acoes: ActionPlanItem[]): ActionPlanItem[] {
    const vistas = new Map<string, number>();
    return acoes.map(a => {
        const chave = chaveDaAcaoDoDiagnostico(a.what, a.who, a.when);
        const n = (vistas.get(chave) ?? 0) + 1;
        vistas.set(chave, n);
        return { ...a, origemDoDiagnostico: n === 1 ? chave : `${chave}#${n}` };
    });
}

// Importada antes da identidade existir: a melhor pista é o conteúdo atual (se o aluno renomeou, ela se perde).
const identidade = (a: Record<string, unknown>): string | null =>
    typeof a.origemDoDiagnostico === 'string' && a.origemDoDiagnostico !== ''
        ? a.origemDoDiagnostico
        : veioDoDiagnostico(a) ? chaveDaAcaoDoDiagnostico(a.what, a.who, a.when) : null;

/**
 * O plano de ação depois de importar o diagnóstico: as importadas antes, sem ligação a um resultado-chave, dão lugar
 * às novas; as ligadas e as criadas depois da última importação ficam. A nova não entra se uma importada que ficou
 * tem a mesma identidade de origem (mesmo renomeada). Ação manual nunca suprime uma importada, mesmo com o mesmo título.
 */
export function mesclarAcoesDoDiagnostico(atuais: unknown, importadas: ActionPlanItem[]): ActionPlanItem[] {
    const ficam = (Array.isArray(atuais) ? atuais : []).filter(fica);
    const jaTem = new Set(ficam.filter(a => veioDoDiagnostico(a as unknown as Record<string, unknown>))
        .map(a => identidade(a as unknown as Record<string, unknown>)).filter((t): t is string => !!t));
    return [...ficam, ...importadas.filter(n => !jaTem.has(identidade(n as unknown as Record<string, unknown>) ?? ''))];
}

/** Quantas ações atuais a importação troca (a tela avisa antes). */
export const acoesQueAImportacaoTroca = (atuais: unknown): number =>
    (Array.isArray(atuais) ? atuais : []).filter(a => ehObjeto(a) && !fica(a)).length;
