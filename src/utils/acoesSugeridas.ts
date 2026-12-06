import type { AcaoSugerida, ActionPlanCategory, ActionPlanItem, ActionPlanPriority } from '../types';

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

/** A proposta aceita vira ação do plano no mesmo formato de antes: id novo e "Não Iniciado". */
export const acaoDoPlano = (acao: AcaoSugerida, id: string): ActionPlanItem => ({ ...acao, id, status: 'Não Iniciado' });
