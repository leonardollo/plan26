import { scoreEstrategico } from '../../utils/calculos/analise';
import type { IdDaAlavanca } from '../../utils/calculos/orcamentoPelaMeta';
import type { PlanData } from '../../types';

/**
 * O que cada linha da ponte faz no orçamento (conferido no código em 06/12/2026): mercado e produtividade mudam o
 * crescimento do cenário em %; preço, clientes novos e perdidos só explicam a meta. Nada aqui muda conta.
 */
export interface EntradaDoEfeito { crescimentoMercadoPct: unknown; bonusPct: unknown; anoBase: number }

/** A parcela "Tendência de Mercado" da nota estratégica, pela própria scoreEstrategico, só com o crescimento do mercado. */
export function pontosDoMercado(crescimentoMercadoPct: unknown): number {
    const taxa = typeof crescimentoMercadoPct === 'number' && Number.isFinite(crescimentoMercadoPct) ? crescimentoMercadoPct : 0;
    const mercado = {
        swot: {}, blueOcean: { factors: [] }, bowmanClockProducts: [], marketCompetition: { taxaCrescimentoMercado: taxa },
    } as unknown as PlanData['marketAnalysis'];
    return scoreEstrategico(mercado, []).components.find(c => c.name === 'Tendência de Mercado')?.score ?? 0;
}

const numero = (v: number) => Math.abs(v).toLocaleString('pt-BR', { maximumFractionDigits: 2 });
/** "+1,5 ponto", "+3 pontos", "−1,5 ponto". */
const pontos = (v: number) => `${v < 0 ? '−' : '+'}${numero(v)} ${Math.abs(v) >= 2 ? 'pontos' : 'ponto'}`;

export function oQueFazNoOrcamento(id: IdDaAlavanca, e: EntradaDoEfeito): string {
    switch (id) {
        case 'mercado':
            return `Suposição: você cresce junto com o mercado. No orçamento, o mercado entra só pela nota estratégica: hoje vale ${pontos(pontosDoMercado(e.crescimentoMercadoPct))} de crescimento no cenário em % (até 5% ao ano vale 0,75; acima de 5%, 1,5; acima de 10%, 3; sem crescimento informado, −1,5).`;
        case 'preco':
            return 'Só explica a meta: o reajuste não muda a receita do orçamento.';
        case 'clientesNovos':
            return 'A receita esperada dos canais só explica a meta. O que muda o orçamento é a verba dos canais, que vira o marketing do cenário em modo Partir da meta.';
        case 'clientesPerdidos':
            return `Só explica a meta: mostra quanto da receita de ${e.anoBase} você perde se a retenção continuar igual.`;
        case 'produtividade': {
            // Mesma leitura do recálculo dos cenários (productivityGainFactor || 0).
            const bonus = typeof e.bonusPct === 'number' && Number.isFinite(e.bonusPct) ? e.bonusPct : 0;
            return `No cenário em %, soma ${pontos(bonus)} ao crescimento (bônus de produtividade).`;
        }
    }
}
