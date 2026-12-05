import { ActionPlanItem } from '../../types';

const ehObjeto = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

// O importador do diagnóstico dá às ações ids `dpe-acao-…` (src/services/dpeImport.ts). Como cada importação
// trocava a lista inteira, toda ação sem esse prefixo foi criada depois da última importação (à mão, pela IA
// ou a partir de um OKR): não dá para separar "à mão" de "pela IA", e as duas ficam.
const veioDoDiagnostico = (a: Record<string, unknown>) => typeof a.id === 'string' && a.id.startsWith('dpe-');
const ligadaAUmResultado = (a: Record<string, unknown>) => typeof a.keyResultId === 'string' && a.keyResultId !== '';
const fica = (a: unknown): a is ActionPlanItem => ehObjeto(a) && (!veioDoDiagnostico(a) || ligadaAUmResultado(a));
const oQue = (a: unknown) => (ehObjeto(a) && typeof a.what === 'string' ? a.what.trim().toLowerCase() : '');

/**
 * O plano de ação depois de importar o diagnóstico: as importadas antes, sem ligação a um resultado-chave, dão lugar
 * às novas; as ligadas e as criadas depois da última importação ficam. A nova com o mesmo "o quê" de uma que ficou
 * não entra (seria a mesma ação duas vezes).
 */
export function mesclarAcoesDoDiagnostico(atuais: unknown, importadas: ActionPlanItem[]): ActionPlanItem[] {
    const ficam = (Array.isArray(atuais) ? atuais : []).filter(fica);
    const jaTem = new Set(ficam.map(oQue).filter(t => t !== ''));
    return [...ficam, ...importadas.filter(n => !jaTem.has(oQue(n)))];
}

/** Quantas ações atuais a importação troca (a tela avisa antes). */
export const acoesQueAImportacaoTroca = (atuais: unknown): number =>
    (Array.isArray(atuais) ? atuais : []).filter(a => ehObjeto(a) && !fica(a)).length;
