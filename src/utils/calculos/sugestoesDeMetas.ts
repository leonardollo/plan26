import { Goals2026, MONTHS, PlanData, Summary2025, View } from '../../types';
import { formatCurrency, formatNumber, formatPercentage } from '../formatters';
import { num } from './impostos';
import { entradaDaDescida, entradaDaPonte, metaSegura, totalDoAno } from './orcamentoPelaMeta';
import { pessoasHojeEContratacoes } from './equipe';

/** Os campos de Metas que têm sugestão calculada. */
export type CampoComSugestao =
    'metaTicketMedio' | 'metaTaxaConversao' | 'metaNumClientes' | 'metaHeadcount' | 'metaTurnover' | 'metaInvestimentoTD';

/**
 * Sugestão de um campo: valor calculado com a conta por extenso, ou (sem dado) o que falta informar e onde.
 * O sistema não chuta: sem dado, valor é null e `falta` diz o que preencher.
 */
export interface SugestaoDeMeta { valor: number | null; conta: string; falta: string | null; view: View | null; aba?: string }

/**
 * Meses que um cliente novo paga no ano, em média, com entradas iguais todo mês: quem entra em janeiro paga 12,
 * quem entra em dezembro paga 1. É a mesma conta da conferência das metas (`conferirMetas`).
 */
export const MESES_PAGOS_PELO_CLIENTE_NOVO = 6.5;

// Só número finito (ou texto numérico) vale; objeto, lista, NaN, Infinity, texto vazio ou que não é número não
// viram número: o num() sozinho daria 0 para '' e 'abc', e a tela sugeriria R$ 0 em vez de "falta informar".
const finito = (v: unknown): number | null => {
    if (typeof v === 'number') return Number.isFinite(v) ? v : null;
    if (typeof v !== 'string' || !/^\s*-?\d/.test(v)) return null;
    const n = num(v);
    return Number.isFinite(n) ? n : null;
};
const positivo = (v: unknown): number | null => {
    const n = finito(v);
    return n !== null && n > 0 ? n : null;
};
const centavos = (v: number) => Math.round(v * 100) / 100;
const umaCasa = (v: number) => Math.round(v * 10) / 10;
// Contagem: fração vira a unidade seguinte; a folga absorve o erro de ponto flutuante (120,0000001 não vira 121).
const contagem = (v: number) => Math.ceil(v - 1e-9) + 0;

const sugerida = (valor: number, conta: string): SugestaoDeMeta => ({ valor, conta, falta: null, view: null });
const faltando = (falta: string, view: View | null, aba?: string): SugestaoDeMeta =>
    ({ valor: null, conta: '', falta, view, ...(aba ? { aba } : {}) });

/** Último mês lançado (não vazio) de uma série mensal; zero lançado vale zero. null se nenhum. */
export function ultimoLancado(serie: unknown): number | null {
    if (!serie || typeof serie !== 'object') return null;
    const s = serie as Record<string, unknown>;
    for (let i = MONTHS.length - 1; i >= 0; i--) {
        // Vazio ou inválido não é lançado: segue para o mês anterior.
        const n = finito(s[MONTHS[i]]);
        if (n !== null) return n;
    }
    return null;
}

/** Soma de uma série mensal; null quando nenhum mês foi lançado. */
function somaLancada(serie: unknown): number | null {
    if (!serie || typeof serie !== 'object') return null;
    const s = serie as Record<string, unknown>;
    let algum = false;
    let soma = 0;
    for (const m of MONTHS) {
        const n = finito(s[m]);
        if (n === null) continue;
        algum = true;
        soma += n;
    }
    return algum && Number.isFinite(soma) ? soma : null;
}

/**
 * Sugestões calculadas para os campos de Metas. Nada aqui grava: a tela mostra e o aluno decide com "Usar".
 * Roda sobre dado gravado (pode vir estragado): nenhum caminho devolve NaN ou Infinity.
 */
export function sugestoesDeMetas(
    planData: Partial<PlanData> | null | undefined,
    goals: Partial<Goals2026> | null | undefined,
    summary: Partial<Summary2025> | null | undefined,
    anoBase: number,
): Record<CampoComSugestao, SugestaoDeMeta> {
    // Ticket: receita bruta do ano base ÷ 12 ÷ média de clientes ativos (o do diagnóstico).
    const ticketBase = positivo(summary?.ticketMedio);
    const metaTicketMedio = ticketBase !== null
        ? sugerida(centavos(ticketBase), `receita de ${anoBase} ÷ 12 meses ÷ clientes ativos (média do ano)`)
        : faltando(`a receita e os clientes ativos de ${anoBase} em Coleta de Dados`, 'data-collection', 'commercial');

    const taxa = positivo(summary?.taxaConversaoLeadCliente);
    const metaTaxaConversao = summary?.temBaseConversao === true && taxa !== null
        ? sugerida(centavos(taxa), `vendas ÷ leads de ${anoBase}`)
        : faltando('leads e vendas em Coleta › Comercial', 'data-collection', 'commercial');

    // Clientes novos: o que falta da meta depois do que os clientes de hoje já trazem (a base da ponte, a mesma
    // da descida: receita do ano base − clientes perdidos + preço + mercado + produtividade), dividido pelo que
    // cada cliente novo paga no ano.
    let metaNumClientes: SugestaoDeMeta;
    const meta = totalDoAno(metaSegura(goals?.financeiras?.metaReceita));
    const ponte = entradaDaPonte({ planData, goals2026: goals });
    const ticket = positivo(goals?.comerciais?.metaTicketMedio) ?? ticketBase;
    if (!(meta > 0)) metaNumClientes = faltando('a meta de receita, acima', null);
    else if (!(ponte.receitaBase > 0)) metaNumClientes = faltando(`a receita de ${anoBase} em Coleta de Dados`, 'data-collection', 'financialSheet');
    else if (ticket === null) metaNumClientes = faltando('o ticket médio, acima', null);
    else {
        const base = num(entradaDaDescida({ planData, goals2026: goals }).receitaDaBaseAtual);
        const falta = meta - base;
        if (falta <= 0) {
            metaNumClientes = sugerida(0, `os clientes de hoje já trazem ${formatCurrency(base)} e já cobrem a meta de ${formatCurrency(meta)}`);
        } else {
            const porMes = falta / (ticket * MESES_PAGOS_PELO_CLIENTE_NOVO) / MONTHS.length;
            metaNumClientes = Number.isFinite(porMes)
                ? sugerida(contagem(porMes),
                    `(meta ${formatCurrency(meta)} − ${formatCurrency(base)} que os clientes de hoje já trazem) ÷ (ticket ${formatCurrency(ticket)} × ${formatNumber(MESES_PAGOS_PELO_CLIENTE_NOVO)} meses que o cliente novo paga no ano, em média) ÷ 12 meses`)
                : faltando('o ticket médio, acima', null);
        }
    }

    // Headcount: pessoas de hoje + contratações planejadas, pela mesma regra de Comercial e RH › Equipe
    // (setores informados na aba de contratações; sem nenhum, a Coleta › Pessoas).
    const equipe = pessoasHojeEContratacoes(planData?.hiringProjection, ultimoLancado(planData?.people?.headcount?.totalColaboradores));
    const metaHeadcount = equipe.hoje !== null && Number.isFinite(equipe.hoje + equipe.contratacoes)
        ? sugerida(equipe.hoje + equipe.contratacoes,
            `${formatNumber(equipe.hoje)} ${equipe.origemHoje === 'coleta' ? `pessoas no fim de ${anoBase}` : 'pessoas hoje nos setores'} + ${formatNumber(equipe.contratacoes)} contratações da aba Vendedores e contratações`)
        : faltando(`as pessoas de ${anoBase} em Coleta › Pessoas`, 'data-collection', 'people');

    const turnover = finito(summary?.turnoverPercent);
    const metaTurnover = positivo(summary?.headcountMedio) !== null && turnover !== null && turnover >= 0
        ? sugerida(umaCasa(turnover), `o turnover de ${anoBase} (${formatPercentage(turnover)}): manter ou reduzir`)
        : faltando(`as pessoas e os desligamentos de ${anoBase} em Coleta › Pessoas`, 'data-collection', 'people');

    const td = somaLancada(planData?.people?.treinamento?.investimentoTD);
    const inflacao = finito(goals?.inflacaoPrevista);
    let metaInvestimentoTD: SugestaoDeMeta;
    if (td === null || td < 0) metaInvestimentoTD = faltando(`o investimento em treinamento de ${anoBase} em Coleta › Pessoas`, 'data-collection', 'people');
    else if (inflacao === null || inflacao === 0) {
        metaInvestimentoTD = sugerida(centavos(td), `${formatCurrency(td)} investidos em ${anoBase}, sem inflação prevista`);
    } else {
        const corrigido = td * (1 + inflacao / 100);
        metaInvestimentoTD = Number.isFinite(corrigido)
            ? sugerida(centavos(Math.max(0, corrigido)), `${formatCurrency(td)} investidos em ${anoBase} + inflação prevista de ${formatPercentage(inflacao)}`)
            : sugerida(centavos(td), `${formatCurrency(td)} investidos em ${anoBase}, sem inflação prevista`);
    }

    return { metaTicketMedio, metaTaxaConversao, metaNumClientes, metaHeadcount, metaTurnover, metaInvestimentoTD };
}
