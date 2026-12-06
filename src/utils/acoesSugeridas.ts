import type { AcaoSugerida, ActionPlanCategory, ActionPlanItem, ActionPlanPriority, BlueOceanFourActions } from '../types';

// A resposta da IA é conteúdo de terceiro (pode carregar texto de página pesquisada): só passa o que a tela
// sabe mostrar, com limite, e nada entra no plano sem o clique do aluno.
const LIMITE_DO_TEXTO = 500;
const MAXIMO_DE_PROPOSTAS = 15;
const CATEGORIAS: ActionPlanCategory[] = ['Comercial', 'Financeiro', 'Pessoas', 'Operacional', 'Marketing', 'Estratégico'];
const PRIORIDADES: ActionPlanPriority[] = ['Alta', 'Média', 'Baixa'];

/**
 * Os campos que a proposta leva, com o rótulo da tela, na ordem do quadro. Lista fechada: a validação monta a
 * proposta só com eles e o quadro mostra todos — campo que o aluno não vê não é gravado.
 */
export const CAMPOS_DA_ACAO_SUGERIDA: readonly (readonly [keyof AcaoSugerida, string])[] = [
    ['what', 'O quê'],
    ['why', 'Por quê'],
    ['how', 'Como'],
    ['where', 'Onde'],
    ['who', 'Quem'],
    ['when', 'Quando'],
    ['howMuch', 'Quanto custa'],
    ['expectedResult', 'Resultado esperado'],
    ['category', 'Categoria'],
    ['priority', 'Prioridade'],
];

const texto = (v: unknown): string => (typeof v === 'string' ? v.trim().slice(0, LIMITE_DO_TEXTO) : '');

/** Ações propostas que podem aparecer na tela: com "o quê", textos curtos, custo finito ≥ 0 ou vazio, até 15. */
export function validarAcoesSugeridas(lista: unknown): AcaoSugerida[] {
    if (!Array.isArray(lista)) return [];
    const validas: AcaoSugerida[] = [];
    for (const item of lista) {
        if (validas.length >= MAXIMO_DE_PROPOSTAS) break;
        if (!item || typeof item !== 'object') continue;
        const i = item as Record<string, unknown>;
        const what = texto(i.what);
        if (!what) continue;
        const custo = typeof i.howMuch === 'number' && Number.isFinite(i.howMuch) && i.howMuch >= 0 ? i.howMuch : null;
        validas.push({
            what, why: texto(i.why), who: texto(i.who), when: texto(i.when), where: texto(i.where), how: texto(i.how),
            howMuch: custo,
            // Padrões de antes desta entrega, quando a IA gravava direto: Estratégico e Alta.
            category: CATEGORIAS.includes(i.category as ActionPlanCategory) ? i.category as ActionPlanCategory : 'Estratégico',
            priority: PRIORIDADES.includes(i.priority as ActionPlanPriority) ? i.priority as ActionPlanPriority : 'Alta',
            expectedResult: texto(i.expectedResult),
        });
    }
    return validas;
}

const VERBOS_DAS_QUATRO_ACOES: Record<keyof BlueOceanFourActions, string> = {
    eliminate: 'Eliminar', reduce: 'Reduzir', raise: 'Elevar', create: 'Criar',
};

/**
 * Uma das quatro ações do Oceano Azul como proposta para o Plano de Ação: o texto do aluno (linhas juntadas numa
 * só, sem os marcadores "- ") no "o quê", categoria Estratégico, prioridade Média e nada inventado nos outros campos.
 * Passa pela mesma validação das propostas da IA. Sem texto, null (sem proposta).
 */
export function acaoDasQuatroAcoes(campo: keyof BlueOceanFourActions, texto: unknown): AcaoSugerida | null {
    if (typeof texto !== 'string') return null;
    const linhas = texto.split('\n').map(l => l.replace(/^\s*[-•*]\s*/, '').replace(/\s+/g, ' ').trim()).filter(Boolean);
    if (!linhas.length) return null;
    const [acao] = validarAcoesSugeridas([{
        what: `${VERBOS_DAS_QUATRO_ACOES[campo]}: ${linhas.join('; ')}`,
        why: 'Veio da Matriz das Quatro Ações (Oceano Azul).',
        category: 'Estratégico', priority: 'Média', howMuch: null,
    }]);
    return acao ?? null;
}

/** A proposta aceita vira ação do plano no mesmo formato de antes: id novo e "Não Iniciado". */
export const acaoDoPlano = (acao: AcaoSugerida, id: string): ActionPlanItem => ({ ...acao, id, status: 'Não Iniciado' });

/** Ação proposta para um resultado-chave: a ação e a ligação (só com resultado que estava no pedido). */
export interface AcaoParaResultado { acao: AcaoSugerida; okrId: string; keyResultId: string }
/** Referência curta que vai no pedido à IA ("R1", "R2"...): a IA nunca vê nem devolve os ids do plano. */
export interface ResultadoPedido { ref: string; okrId: string; keyResultId: string }

const MAXIMO_POR_RESULTADO = 3;

/**
 * Valida a resposta de "Sugerir ações para o que está sem ação": cada ação precisa citar um resultado pedido
 * (ref), até 3 por resultado e 15 no total, e passa pela mesma validação das outras propostas.
 */
export function validarAcoesParaResultados(resposta: unknown, pedidos: ResultadoPedido[]): AcaoParaResultado[] {
    const lista = resposta && typeof resposta === 'object' ? (resposta as { acoes?: unknown }).acoes : null;
    if (!Array.isArray(lista)) return [];
    const saida: AcaoParaResultado[] = [];
    const porResultado = new Map<string, number>();
    for (const item of lista) {
        if (saida.length >= MAXIMO_DE_PROPOSTAS) break;
        if (!item || typeof item !== 'object') continue;
        const ref = (item as Record<string, unknown>).resultado;
        const pedido = pedidos.find(p => p.ref === ref);
        if (!pedido) continue;
        const usadas = porResultado.get(pedido.ref) ?? 0;
        if (usadas >= MAXIMO_POR_RESULTADO) continue;
        const [acao] = validarAcoesSugeridas([item]);
        if (!acao) continue;
        porResultado.set(pedido.ref, usadas + 1);
        saida.push({ acao, okrId: pedido.okrId, keyResultId: pedido.keyResultId });
    }
    return saida;
}
