import { MONTHS, Month, MonthlyData, MonthlyTrackingData, OrcamentoRevisado } from '../../types';
import { LIMITE_MENSAL, metaSegura, totalDoAno } from './orcamentoPelaMeta';

export type { OrcamentoRevisado };
/** Uma linha do mês: receita bruta, custos (variáveis + impostos sobre vendas) e despesas fixas. */
export interface LinhaDoMes { receita: number; custos: number; despesas: number }
export type PorMes<T> = Partial<Record<Month, T>>;

const limitar = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

/** Número lançado num campo do acompanhamento: vazio, texto ou NaN contam como não lançado. */
const lido = (v: unknown): number | null => {
    if (v === null || v === undefined || v === '') return null;
    const n = typeof v === 'number' ? v : parseFloat(String(v));
    return Number.isFinite(n) ? limitar(n, -LIMITE_MENSAL, LIMITE_MENSAL) : null;
};
/** Valor em reais que entra na conta: nunca NaN nem Infinity, sempre dentro do limite. */
const seguro = (v: unknown): number => lido(v) ?? 0;

// Zero sozinho não é lançamento: o campo antigo gravava 0 só de entrar e sair dele.
const algumLancado = (track: MonthlyTrackingData, campos: string[]) => campos.some(c => { const v = lido(track[c]); return v !== null && v !== 0; });
const soma = (track: MonthlyTrackingData, campos: string[]) => campos.reduce((s, c) => s + seguro(track[c]), 0);

/** Os itens principais do detalhe: lançar um deles troca o total simples pela soma das linhas. */
export const ITENS_VARIAVEIS = ['cmv', 'comissoes', 'fretes'];
export const ITENS_FIXOS = ['folha', 'aluguel', 'marketing', 'administrativo', 'operacional'];

/** O mês foi lançado linha por linha (algum item principal, variável ou fixo, diferente de zero). */
export const lancadoLinhaPorLinha = (track: MonthlyTrackingData | undefined): boolean =>
    !!track && typeof track === 'object' && algumLancado(track, [...ITENS_VARIAVEIS, ...ITENS_FIXOS]);

/** Grupos lançados linha por linha (algum item principal ≠ 0): o total deles só muda pelas linhas. */
export const gruposDetalhados = (track: MonthlyTrackingData | undefined): { custos: boolean; despesas: boolean } => {
    const ok = !!track && typeof track === 'object';
    return { custos: ok && algumLancado(track, ITENS_VARIAVEIS), despesas: ok && algumLancado(track, ITENS_FIXOS) };
};

/** A receita do mês: a bruta, salvo quando é zero e a do Acompanhamento foi lançada. */
export const receitaLida = (track: MonthlyTrackingData | undefined): number | null => {
    if (!track || typeof track !== 'object') return null;
    const bruta = lido(track.receitaBruta);
    const informada = lido(track.receitaRealizada);
    return bruta !== null && (bruta !== 0 || informada === null) ? bruta : informada;
};

const customDe = (ids: string[]) => (Array.isArray(ids) ? ids : []).map(id => `custom_${id}`);
const linhasDeCustos = (ids: string[]) => ['impostos', ...ITENS_VARIAVEIS, ...customDe(ids)];
const linhasDeDespesas = (ids: string[]) => [...ITENS_FIXOS, ...customDe(ids)];

export type OrigemDoTotal = 'linhas' | 'resumo' | 'nada';
/**
 * De onde sai o total de cada grupo: das linhas, quando algum item principal foi lançado, ou quando o total simples
 * não foi lançado (ou é zero) e alguma linha foi (empresa de serviço lança impostos sem CMV); do resumo, quando o
 * total simples foi lançado; senão, de nada (zero).
 */
export function origemDosTotais(track: MonthlyTrackingData | undefined, idsCustomVariaveis: string[], idsCustomFixos: string[]):
    { custos: OrigemDoTotal; despesas: OrigemDoTotal } {
    const origem = (principais: string[], linhas: string[], total: string): OrigemDoTotal => {
        if (!track || typeof track !== 'object') return 'nada';
        if (algumLancado(track, principais)) return 'linhas';
        const t = lido(track[total]);
        if ((t === null || t === 0) && algumLancado(track, linhas)) return 'linhas';
        return t !== null ? 'resumo' : 'nada';
    };
    return {
        custos: origem(ITENS_VARIAVEIS, linhasDeCustos(idsCustomVariaveis), 'custosRealizados'),
        despesas: origem(ITENS_FIXOS, linhasDeDespesas(idsCustomFixos), 'despesasRealizadas'),
    };
}

/**
 * O realizado de um mês: receita sempre BRUTA; cada total (custos, despesas) sai das linhas ou do resumo conforme
 * `origemDosTotais`. Só impostos ou só item personalizado não trocam um total simples lançado, que já os inclui.
 * Sem receita lançada, ou tudo zero, o mês não foi lançado: null.
 */
export function realizadoDoMes(
    track: MonthlyTrackingData | undefined, idsCustomVariaveis: string[], idsCustomFixos: string[],
): LinhaDoMes | null {
    if (!track || typeof track !== 'object') return null;
    const receita = receitaLida(track);
    if (receita === null) return null;
    const origem = origemDosTotais(track, idsCustomVariaveis, idsCustomFixos);
    const total = (o: OrigemDoTotal, linhas: string[], campo: string) => (o === 'linhas' ? soma(track, linhas) : seguro(track[campo]));
    const custos = total(origem.custos, linhasDeCustos(idsCustomVariaveis), 'custosRealizados');
    const despesas = total(origem.despesas, linhasDeDespesas(idsCustomFixos), 'despesasRealizadas');
    if (receita === 0 && custos === 0 && despesas === 0) return null;
    return { receita, custos, despesas };
}

export interface EntradaDoForecast {
    metaReceita?: MonthlyData;
    metaLucro?: number;
    orcamento: PorMes<LinhaDoMes>;
    realizado: PorMes<LinhaDoMes | null>;
    revisado?: OrcamentoRevisado;
    /** lucroLiquidoMensal já com os impostos do plano. */
    lucroLiquido: (receita: MonthlyData, resultado: MonthlyData) => MonthlyData;
}
export interface Leitura { receita: number; custos: number; despesas: number; resultado: number; lucroLiquido: number }
export interface Forecast {
    temMeta: boolean; alvoDoAno: number;
    mesesLancados: Month[]; mesesPulados: Month[]; mesesRestantes: Month[]; ultimoMes: Month | null;
    realizado: Leitura; alvoAteOMes: number; pctDoAlvoAteOMes: number | null;
    peloOrcamento: Leitura;
    peloRevisado: Leitura | null;
    peloRitmo: Leitura | null;
    faltaPorMes: number | null;
    orcamentoPreviaPorMes: number | null;
    metaLucro: number | null;
}

type Campo = keyof LinhaDoMes;
const CAMPOS: Campo[] = ['receita', 'custos', 'despesas'];
const ZERO: LinhaDoMes = { receita: 0, custos: 0, despesas: 0 };

const linhaSegura = (l: LinhaDoMes | null | undefined): LinhaDoMes =>
    l && typeof l === 'object' ? { receita: seguro(l.receita), custos: seguro(l.custos), despesas: seguro(l.despesas) } : ZERO;

const ehObjeto = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

/** Valor revisado de um mês: só número finito e não negativo vale; acima do limite, o limite. */
const revisaoDoMes = (revisado: unknown, campo: Campo, m: Month): number | null => {
    if (!ehObjeto(revisado)) return null;
    const porMes = revisado[campo];
    if (!ehObjeto(porMes)) return null;
    const v = porMes[m];
    if (typeof v !== 'number' || !Number.isFinite(v) || v < 0) return null;
    return Math.min(v, LIMITE_MENSAL);
};

/**
 * O orçamento revisado só com o que vale (mês conhecido, número finito, não negativo, dentro do limite).
 * Nada que valha: undefined, como num plano que nunca teve revisão.
 */
export function revisaoSegura(revisado: unknown): OrcamentoRevisado | undefined {
    const limpo: OrcamentoRevisado = {};
    CAMPOS.forEach(c => {
        const porMes: MonthlyData = {};
        MONTHS.forEach(m => {
            const v = revisaoDoMes(revisado, c, m);
            if (v !== null) porMes[m] = v;
        });
        if (Object.keys(porMes).length > 0) limpo[c] = porMes;
    });
    return Object.keys(limpo).length > 0 ? limpo : undefined;
}

/**
 * Revisa um mês a partir do texto digitado. Vazio apaga a revisão do mês (volta ao original); texto, NaN,
 * Infinity ou negativo não mudam nada; acima do limite grava o limite.
 */
export function revisarMes(revisado: unknown, mes: Month, campo: Campo, valor: string): OrcamentoRevisado | undefined {
    const atual = revisaoSegura(revisado);
    if (!MONTHS.includes(mes) || !CAMPOS.includes(campo)) return atual;
    if (valor.trim() === '') {
        const { [mes]: _apagado, ...resto } = atual?.[campo] ?? {};
        return revisaoSegura({ ...atual, [campo]: resto });
    }
    const n = Number(valor);
    if (!Number.isFinite(n) || n < 0) return atual;
    return { ...atual, [campo]: { ...atual?.[campo], [mes]: Math.min(n, LIMITE_MENSAL) } };
}

/** Duas revisões valem o mesmo, mês a mês, sem ligar para a ordem das chaves. */
export const mesmaRevisao = (a: unknown, b: unknown): boolean =>
    CAMPOS.every(c => MONTHS.every(m => revisaoDoMes(a, c, m) === revisaoDoMes(b, c, m)));

/**
 * Custos que acompanham a receita revisada quando os custos do mês não foram revisados: custos são variáveis
 * (custo da venda e impostos), então crescem na mesma proporção. Receita original zero: custos originais.
 */
export const custosQueAcompanham = (original: LinhaDoMes, receitaRevisada: number): number =>
    original.receita !== 0 ? seguro(original.custos * receitaRevisada / original.receita) : original.custos;

/** O mês pelo orçamento revisado; o que não foi revisado vem do original (despesas fixas não escalam). */
export function linhaRevisada(original: LinhaDoMes, revisado: unknown, m: Month): LinhaDoMes {
    const receita = revisaoDoMes(revisado, 'receita', m);
    const custos = revisaoDoMes(revisado, 'custos', m);
    return {
        receita: receita ?? original.receita,
        custos: custos ?? (receita !== null ? custosQueAcompanham(original, receita) : original.custos),
        despesas: revisaoDoMes(revisado, 'despesas', m) ?? original.despesas,
    };
}

export function calcularForecast(e: EntradaDoForecast): Forecast {
    const orcamento = (m: Month) => linhaSegura(e.orcamento?.[m]);
    const realizadoPorMes = MONTHS.reduce((acc, m) => {
        const l = e.realizado?.[m];
        if (l && typeof l === 'object') acc[m] = linhaSegura(l);
        return acc;
    }, {} as PorMes<LinhaDoMes>);

    const mesesLancados = MONTHS.filter(m => realizadoPorMes[m]);
    const ultimoMes = mesesLancados.length > 0 ? mesesLancados[mesesLancados.length - 1] : null;
    const iUltimo = ultimoMes ? MONTHS.indexOf(ultimoMes) : -1;
    // Mês não lançado entra pelo orçamento, inclusive o que ficou para trás.
    const mesesRestantes = MONTHS.filter(m => !realizadoPorMes[m]);
    const mesesPulados = mesesRestantes.filter(m => MONTHS.indexOf(m) < iUltimo);

    const leitura = (linhaDoMes: (m: Month) => LinhaDoMes): Leitura => {
        const receita: MonthlyData = {};
        const resultado: MonthlyData = {};
        const soma = { receita: 0, custos: 0, despesas: 0 };
        MONTHS.forEach(m => {
            const l = linhaDoMes(m);
            CAMPOS.forEach(c => { soma[c] += l[c]; });
            receita[m] = l.receita;
            resultado[m] = l.receita - l.custos - l.despesas;
        });
        const lucro = e.lucroLiquido(receita, resultado);
        const lucroLiquido = MONTHS.reduce((s, m) => s + seguro(lucro?.[m]), 0);
        return { ...soma, resultado: soma.receita - soma.custos - soma.despesas, lucroLiquido };
    };
    const realOu = (outro: (m: Month) => LinhaDoMes) => (m: Month) => realizadoPorMes[m] ?? outro(m);

    const somaLancada = (de: (m: Month) => LinhaDoMes, campo: Campo) => mesesLancados.reduce((s, m) => s + de(m)[campo], 0);
    const real = (m: Month) => realizadoPorMes[m] ?? ZERO;
    const realizado = leitura(real);
    const peloOrcamento = leitura(realOu(orcamento));

    const temRevisao = mesesRestantes.some(m => CAMPOS.some(c => revisaoDoMes(e.revisado, c, m) !== null));
    const peloRevisado = temRevisao
        ? leitura(realOu(m => linhaRevisada(orcamento(m), e.revisado, m)))
        : null;

    let peloRitmo: Leitura | null = null;
    if (mesesLancados.length > 0) {
        const n = mesesLancados.length;
        const receitaReal = somaLancada(real, 'receita');
        const custosReal = somaLancada(real, 'custos');
        const despesasReal = somaLancada(real, 'despesas');
        const receitaOrcada = somaLancada(orcamento, 'receita');
        const despesasOrcadas = somaLancada(orcamento, 'despesas');
        // Sem orçamento nos meses lançados não há proporção: o ritmo é a média mensal do realizado.
        const receitaNoRitmo = (m: Month) => receitaOrcada > 0 ? orcamento(m).receita * receitaReal / receitaOrcada : receitaReal / n;
        peloRitmo = leitura(realOu(m => {
            const receita = seguro(receitaNoRitmo(m));
            // Proporção sobre orçado minúsculo pode estourar: cada mês volta ao limite.
            return linhaSegura({
                receita,
                custos: receitaReal > 0 ? receita * custosReal / receitaReal : orcamento(m).custos,
                despesas: despesasOrcadas > 0 ? orcamento(m).despesas * despesasReal / despesasOrcadas : despesasReal / n,
            });
        }));
    }

    const meta = metaSegura(e.metaReceita);
    const temMeta = totalDoAno(meta) > 0;
    // Sem meta, o alvo é o orçamento: o sistema não inventa meta.
    const alvoDoMes = (m: Month) => (temMeta ? meta[m] ?? 0 : orcamento(m).receita);
    const alvoDoAno = MONTHS.reduce((s, m) => s + alvoDoMes(m), 0);
    // Só os meses lançados: mês pulado não tem realizado para comparar com a meta dele.
    const alvoAteOMes = mesesLancados.reduce((s, m) => s + alvoDoMes(m), 0);
    const pctDoAlvoAteOMes = ultimoMes && alvoAteOMes > 0 ? realizado.receita / alvoAteOMes * 100 : null;

    const nRestantes = mesesRestantes.length;
    const faltaPorMes = nRestantes > 0 ? Math.max(0, (alvoDoAno - realizado.receita) / nRestantes) : null;
    const orcamentoPreviaPorMes = nRestantes > 0
        ? mesesRestantes.reduce((s, m) => s + orcamento(m).receita, 0) / nRestantes
        : null;
    const metaLucro = typeof e.metaLucro === 'number' && Number.isFinite(e.metaLucro) && e.metaLucro > 0
        ? Math.min(e.metaLucro, LIMITE_MENSAL * 12)
        : null;

    return {
        temMeta, alvoDoAno, mesesLancados, mesesPulados, mesesRestantes, ultimoMes,
        realizado, alvoAteOMes, pctDoAlvoAteOMes, peloOrcamento, peloRevisado, peloRitmo,
        faltaPorMes, orcamentoPreviaPorMes, metaLucro,
    };
}
