import { ActionPlanCategory, KeyResult, MONTHS, OKR, SetorDoOkr } from '../../types';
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
export function okrsDasMetas(plano: PlanoParaPonte, anoPlano: number, receitaBase: number): OKR[] {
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
    return [
        okr('comercial', `Bater a meta de faturamento de ${anoPlano}`, [
            ['receita', `Faturamento de ${anoPlano}`, meta, 'currency', positivo(receitaBase)],
            ['vendas', 'Vendas no ano', daDescida('vendas'), 'number'],
            ['ticket', 'Ticket médio por cliente ao mês', positivo(goals?.comerciais?.metaTicketMedio), 'currency'],
            ['clientes', 'Clientes ativos em dezembro', positivo(goals?.comerciais?.metaNumClientes?.[MONTHS[11]]), 'number'],
        ]),
        okr('marketing', 'Gerar a demanda que a meta pede', [
            ['leads', 'Leads no ano', daDescida('leads'), 'number'],
            ['verba', 'Verba de marketing do ano', daDescida('verba'), 'currency'],
        ]),
        okr('pessoas', 'Ter o time que a meta precisa', [
            ['vendedores', 'Vendedores', daDescida('vendedores'), 'number'],
            ['headcount', 'Pessoas no time', positivo(goals?.pessoas?.metaHeadcount), 'number'],
            ['turnover', 'Rotatividade (turnover) máxima', positivo(goals?.pessoas?.metaTurnover), 'percentage'],
            ['td', 'Investimento em treinamento', positivo(goals?.pessoas?.metaInvestimentoTD), 'currency'],
        ]),
        okr('financeiro', 'Crescer sobrando dinheiro', [
            ['lucro', 'Lucro líquido do ano', lucro, 'currency'],
            ['margem', 'Margem (lucro ÷ faturamento)', lucro !== null ? lucro / meta * 100 : null, 'percentage'],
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
    const idsAtuais = new Set(lista.map(o => o.id));
    const mesclados = lista.map(atual => {
        const novo = novos.find(n => n.id === atual.id);
        if (!novo) return atual;
        const krsAtuais = Array.isArray(atual.keyResults) ? atual.keyResults : [];
        const origens = new Set(krsAtuais.map(k => k.origemDaMeta).filter(Boolean));
        const keyResults = [
            ...krsAtuais.map(k => {
                const n = k.origemDaMeta ? novo.keyResults.find(x => x.origemDaMeta === k.origemDaMeta) : undefined;
                return n ? { ...k, targetValue: n.targetValue, startValue: n.startValue } : k;
            }),
            ...novo.keyResults.filter(n => !origens.has(n.origemDaMeta)),
        ];
        return { ...atual, setor: atual.setor ?? novo.setor, origem: atual.origem ?? novo.origem, keyResults };
    });
    return [...mesclados, ...novos.filter(n => !idsAtuais.has(n.id))];
}
