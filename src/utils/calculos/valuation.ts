import type { InvestmentData2025, ScenarioProjectionData, Summary2025, ValuationDoPlano } from '../../types';
import { num } from './impostos';
import { resumoDoCenario } from './resumo';

/**
 * Valuation simples por múltiplo: valor da empresa = resultado da operação (EBITDA) × múltiplo digitado; valor para
 * os sócios = valor da empresa − dívida líquida. O sistema não sugere o múltiplo. É conta de referência.
 */

/** Acima disto o múltiplo não é referência (e a conta poderia estourar): a tela pede para conferir. */
export const MULTIPLO_MAXIMO = 100;

export interface ColunaDoValuation {
    ebitda: number | null;
    empresa: number | null;
    /** null sem dívida líquida informada: vazio não é zero. */
    socios: number | null;
    /** Por que a coluna não tem número (ou null quando tem). */
    motivo: string | null;
}

export interface ResultadoDoValuation {
    multiplo: number | null;
    motivoDoMultiplo: string | null;
    hoje: ColunaDoValuation;
    plano: ColunaDoValuation;
    /** Valor da empresa batendo o plano − hoje, em R$ e %; null quando falta um dos dois. */
    diferenca: { reais: number; pct: number } | null;
}

export interface EntradaDoValuation {
    ebitdaBase: number | null | undefined;
    ebitdaPlano: number | null | undefined;
    multiplo: unknown;
    dividaLiquida: unknown;
}

const finito = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const resultadoFinito = (v: number): number | null => (Number.isFinite(v) ? v : null);

const motivoDoMultiplo = (m: number | null, bruto: unknown): string | null => {
    if (bruto === Infinity || (m !== null && m > MULTIPLO_MAXIMO)) {
        return `Um múltiplo acima de ${MULTIPLO_MAXIMO} vezes o resultado anual não serve de referência: confira o número.`;
    }
    if (m === null || m <= 0) return 'Informe o múltiplo para ver a conta.';
    return null;
};

const coluna = (ebitdaBruto: number | null | undefined, multiplo: number | null, divida: number | null): ColunaDoValuation => {
    const ebitda = finito(ebitdaBruto);
    if (ebitda === null) return { ebitda: null, empresa: null, socios: null, motivo: 'sem o resultado (EBITDA) esta conta não se aplica' };
    if (ebitda < 0) return { ebitda, empresa: null, socios: null, motivo: 'com resultado negativo esta conta não se aplica' };
    if (ebitda === 0) return { ebitda, empresa: null, socios: null, motivo: 'com resultado zero esta conta não se aplica' };
    if (multiplo === null) return { ebitda, empresa: null, socios: null, motivo: null };
    const empresa = resultadoFinito(ebitda * multiplo);
    const socios = empresa === null || divida === null ? null : resultadoFinito(empresa - divida);
    return { ebitda, empresa, socios, motivo: null };
};

export function valuation({ ebitdaBase, ebitdaPlano, multiplo, dividaLiquida }: EntradaDoValuation): ResultadoDoValuation {
    const m = finito(multiplo);
    const motivo = motivoDoMultiplo(m, multiplo);
    const multiploValido = motivo === null ? m : null;
    const divida = finito(dividaLiquida);
    const hoje = coluna(ebitdaBase, multiploValido, divida);
    const plano = coluna(ebitdaPlano, multiploValido, divida);
    let diferenca: ResultadoDoValuation['diferenca'] = null;
    if (hoje.empresa !== null && plano.empresa !== null && hoje.empresa > 0) {
        const reais = plano.empresa - hoje.empresa;
        const pct = (reais / hoje.empresa) * 100;
        if (Number.isFinite(reais) && Number.isFinite(pct)) diferenca = { reais, pct };
    }
    return { multiplo: multiploValido, motivoDoMultiplo: motivo, hoje, plano, diferenca };
}

const somaDoAno = (v: Record<string, number | null> | undefined): number =>
    Object.values(v || {}).reduce<number>((s, x) => s + (typeof x === 'number' && Number.isFinite(x) ? x : 0), 0);

/**
 * Os dois resultados da conta: o do ano base (o mesmo do Resumo do Plano) e o do ano do plano, do cenário base,
 * pela mesma leitura do Resumo (resumoDoCenario). Sem resumo ou sem cenário, null.
 */
export function ebitdasDoValuation(
    resumoDoAnoBase: Pick<Summary2025, 'ebitda'> | undefined,
    projecaoDoCenarioBase: Partial<ScenarioProjectionData> | undefined,
): { ebitdaBase: number | null; ebitdaPlano: number | null } {
    return {
        ebitdaBase: finito(resumoDoAnoBase?.ebitda),
        ebitdaPlano: projecaoDoCenarioBase ? resultadoFinito(somaDoAno(resumoDoCenario(projecaoDoCenarioBase).ebitda)) : null,
    };
}

/** Dívida líquida pré-sugerida da Coleta: dívidas (curto + longo prazo) − caixa. Sem nenhum dos três, null. */
export function dividaLiquidaSugerida(financing: Partial<InvestmentData2025['financing']> | undefined): { valor: number; dividas: number; caixa: number } | null {
    const campos = [financing?.financiamentoCurtoPrazo, financing?.financiamentoLongoPrazo, financing?.saldoCaixaFinal2025];
    // num() transforma vazio em 0: confere a ausência antes, porque vazio não é "sem dívida".
    if (campos.every(v => finito(v) === null)) return null;
    const dividas = num(financing?.financiamentoCurtoPrazo) + num(financing?.financiamentoLongoPrazo);
    const caixa = num(financing?.saldoCaixaFinal2025);
    return { valor: dividas - caixa, dividas, caixa };
}

/** O valuation do plano com o campo digitado: vazio vira null, texto que não é número não muda nada; mesmo valor, mesmo objeto. */
export function valuationComMudanca(atual: ValuationDoPlano | undefined, campo: keyof ValuationDoPlano, digitado: string): ValuationDoPlano | undefined {
    const texto = digitado.trim();
    let valor: number | null;
    if (texto === '') valor = null;
    else {
        const n = Number(texto);
        if (!Number.isFinite(n)) return atual;
        valor = n;
    }
    const antes = atual?.[campo];
    if (antes === valor || (antes === undefined && valor === null)) return atual;
    return { ...(atual ?? {}), [campo]: valor };
}
