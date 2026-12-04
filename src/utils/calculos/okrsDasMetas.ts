import { ActionPlanCategory, ActionPlanItem, KeyResult, MONTHS, OKR, SetorDoOkr } from '../../types';
import { num } from './impostos';
import { descidaDaMeta, entradaDaDescida, IdDaDescida, metaSegura, PlanoParaPonte, totalDoAno } from './orcamentoPelaMeta';

export const SETORES_DO_OKR: { id: SetorDoOkr; nome: string }[] = [
    { id: 'comercial', nome: 'Comercial' },
    { id: 'marketing', nome: 'Marketing' },
    { id: 'pessoas', nome: 'Pessoas' },
    { id: 'financeiro', nome: 'Financeiro' },
    { id: 'operacao', nome: 'Operação' },
];

export const ehSetorDoOkr = (v: unknown): v is SetorDoOkr => SETORES_DO_OKR.some(s => s.id === v);

/** Categoria do plano de ação mais próxima do setor do OKR; sem setor, "Estratégico". */
export const categoriaDoSetor = (setor: SetorDoOkr | undefined): ActionPlanCategory => {
    switch (setor) {
        case 'comercial': return 'Comercial';
        case 'marketing': return 'Marketing';
        case 'pessoas': return 'Pessoas';
        case 'financeiro': return 'Financeiro';
        case 'operacao': return 'Operacional';
        default: return 'Estratégico';
    }
};

const positivo = (v: unknown): number | null => {
    const n = num(v);
    return Number.isFinite(n) && n > 0 ? n : null;
};

/**
 * Os OKRs por setor que a meta pede. Sem meta de receita, nada. Resultado-chave só nasce de número > 0:
 * o sistema não inventa alvo. Ids determinísticos para que montar de novo atualize em vez de duplicar.
 */
export function okrsDasMetas(plano: PlanoParaPonte, anoPlano: number, receitaBase: number, turnoverBasePct?: number | null): OKR[] {
    const goals = plano.goals2026;
    const meta = totalDoAno(metaSegura(goals?.financeiras?.metaReceita));
    if (!(meta > 0)) return [];

    const descida = descidaDaMeta(entradaDaDescida(plano));
    const daDescida = (id: IdDaDescida) => positivo(descida.find(l => l.id === id)?.necessario);

    const okr = (setor: SetorDoOkr, objective: string,
        resultados: [origem: string, nome: string, alvo: number | null, unit: KeyResult['unit'], inicio?: number | null][]): OKR => ({
        id: `meta-${setor}`,
        objective,
        setor,
        origem: 'metas',
        keyResults: resultados
            .filter(([, , alvo]) => alvo !== null)
            .map(([origem, name, alvo, unit, inicio]) => ({
                id: `meta-${setor}-${origem}`, name, unit, origemDaMeta: origem,
                startValue: inicio ?? null, currentValue: null, targetValue: alvo,
            })),
    });

    const lucro = positivo(goals?.financeiras?.metaLucroLiquido);
    // lucro × 100 antes de dividir: lucro absurdo vira Infinity e é descartado, não uma margem gigante.
    const margemBruta = lucro !== null ? lucro * 100 / meta : null;
    const margem = margemBruta !== null && Number.isFinite(margemBruta) ? Math.min(1000, margemBruta) : null;
    // A meta de clientes é de clientes novos por mês (como no resumo do plano): o resultado é a soma do ano.
    const novosNoAno = MONTHS.reduce((s, m) => s + Math.max(0, num(goals?.comerciais?.metaNumClientes?.[m])), 0);
    const metaTurnover = positivo(goals?.pessoas?.metaTurnover);
    const turnoverBase = positivo(turnoverBasePct);
    // Rotatividade é "quanto menos, melhor": só há de onde partir se o ano base estava acima da meta.
    const inicioTurnover = metaTurnover !== null && turnoverBase !== null && turnoverBase > metaTurnover ? turnoverBase : null;
    return [
        okr('comercial', `Bater a meta de faturamento de ${anoPlano}`, [
            ['receita', `Faturamento de ${anoPlano}`, meta, 'currency', positivo(receitaBase)],
            ['vendas', 'Vendas no ano', daDescida('vendas'), 'number'],
            ['ticket', 'Ticket médio por cliente ao mês', positivo(goals?.comerciais?.metaTicketMedio), 'currency'],
            ['clientes', 'Clientes novos no ano', positivo(novosNoAno), 'number'],
        ]),
        okr('marketing', 'Gerar a demanda que a meta pede', [
            ['leads', 'Leads no ano', daDescida('leads'), 'number'],
            ['verba', 'Verba de marketing do ano', daDescida('verba'), 'currency'],
        ]),
        okr('pessoas', 'Ter o time que a meta precisa', [
            ['vendedores', 'Vendedores', daDescida('vendedores'), 'number'],
            ['headcount', 'Pessoas no time', positivo(goals?.pessoas?.metaHeadcount), 'number'],
            ['turnover', 'Rotatividade (turnover) máxima', metaTurnover, 'percentage', inicioTurnover],
            ['td', 'Investimento em treinamento', positivo(goals?.pessoas?.metaInvestimentoTD), 'currency'],
        ]),
        okr('financeiro', 'Crescer sobrando dinheiro', [
            ['lucro', 'Lucro líquido do ano', lucro, 'currency'],
            ['margem', 'Margem (lucro ÷ faturamento)', margem, 'percentage'],
        ]),
        okr('operacao', 'Entregar o que foi vendido sem perder qualidade', []),
    ];
}

/**
 * Junta os OKRs das metas aos que o aluno já tem. Os atuais ficam na ordem; no OKR de mesmo id, só alvo e início
 * dos resultados de mesma origem mudam (valor atual, nomes e responsável ficam) e os resultados que faltam são
 * acrescentados. OKRs novos vão para o fim. Nunca remove.
 */
export function mesclarOkrs(atuais: OKR[], novos: OKR[]): OKR[] {
    const lista = Array.isArray(atuais) ? atuais : [];
    const idsAtuais = new Set(lista.map(o => o?.id));
    const mesclados = lista.map(atual => {
        const novo = novos.find(n => n.id === atual?.id);
        if (!novo) return atual;
        const krsAtuais = Array.isArray(atual.keyResults) ? atual.keyResults : [];
        const usados = new Set<string>();
        const keyResults = krsAtuais.map(k => {
            // Mesmo número de origem, ou o mesmo resultado (id) que tinha perdido a origem e a recuperou.
            const n = novo.keyResults.find(x => !usados.has(x.id) && ((k?.origemDaMeta && x.origemDaMeta === k.origemDaMeta) || x.id === k?.id));
            if (n) {
                usados.add(n.id);
                // Meta sem início (ex.: sem ano base) não apaga o início que o aluno digitou.
                return { ...k, targetValue: n.targetValue, startValue: n.startValue ?? k.startValue, origemDaMeta: n.origemDaMeta };
            }
            if (!k?.origemDaMeta) return k;
            // O número de origem deixou de existir: o resultado fica, com o alvo que tinha, como resultado comum.
            const { origemDaMeta: _semOrigem, ...comum } = k;
            return comum;
        });
        keyResults.push(...novo.keyResults.filter(n => !usados.has(n.id)));
        return { ...atual, setor: atual.setor ?? novo.setor, origem: atual.origem ?? novo.origem, keyResults };
    });
    return [...mesclados, ...novos.filter(n => !idsAtuais.has(n.id))];
}

const ehObjeto = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const idValido = (v: unknown): v is string => typeof v === 'string' && v.length > 0;

/**
 * OKRs lidos do banco ou vindos da IA: descarta o que não é objeto, dá id a quem não tem (sem id, editar um
 * mexeria em todos os outros sem id) e tira setor fora da lista. OKR já válido sai igual.
 */
export function okrsSeguros(lido: unknown, novoId: () => string): OKR[] {
    if (!Array.isArray(lido)) return [];
    return lido.filter(ehObjeto).map(o => {
        const { setor, ...resto } = o as unknown as OKR;
        const id = idValido(o.id) ? o.id : novoId();
        const keyResults = Array.isArray(o.keyResults)
            ? (o.keyResults as unknown[]).filter(ehObjeto).map(k => (idValido(k.id) ? k : { ...k, id: novoId() }) as unknown as KeyResult)
            : [];
        return {
            ...resto,
            id,
            ...(ehSetorDoOkr(setor) ? { setor } : {}),
            keyResults,
        } as OKR;
    });
}

/** Ações lidas do banco: descarta o que não é objeto e dá id a quem não tem. */
export function acoesSeguras(lido: unknown, novoId: () => string): ActionPlanItem[] {
    if (!Array.isArray(lido)) return [];
    return lido.filter(ehObjeto).map(a => (idValido(a.id) ? a : { ...a, id: novoId() }) as unknown as ActionPlanItem);
}
