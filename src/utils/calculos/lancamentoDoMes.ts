import { MONTHS, Month, MonthlyTrackingData, ScenarioProjectionData } from '../../types';
import { LinhaDoMes, PorMes, lancadoLinhaPorLinha, realizadoDoMes } from './forecast';
import { resumoDoCenario } from './resumo';
import { LIMITE_MENSAL } from './orcamentoPelaMeta';

export { lancadoLinhaPorLinha };

/** As linhas do lançamento, na ordem da tela, com o orçado e o realizado de um mês. */
export interface LinhaDoLancamento {
    chave: string; rotulo: string; grupo: 'receita' | 'impostos' | 'variaveis' | 'fixas';
    orcado: number | null; realizado: number | null; diferenca: number | null; diferencaPct: number | null; maiorEhMelhor: boolean;
}
export interface ResultadoDoMes { receita: number; custos: number; despesas: number; resultado: number; margemPct: number | null }
export interface SugestaoDeRevisao { fator: number; meses: { mes: Month; receita: number; custos: number; despesas: number }[]; motivo: string }

/** Número lançado: vazio, texto, NaN e Infinity não valem. */
const lido = (v: unknown): number | null => {
    if (v === null || v === undefined || v === '') return null;
    const n = typeof v === 'number' ? v : parseFloat(String(v));
    return Number.isFinite(n) ? n : null;
};
const centavos = (v: number) => Math.round(v * 100) / 100;

type ItemPersonalizado = { id?: unknown; name?: unknown; values?: Record<string, unknown> } | null;
/** Lista salva pode ter item nulo ou sem id (dado antigo ou importado): fica de fora, sem derrubar a tela. */
export const itensValidos = (lista: unknown): { id: string; name: string; values: Record<string, unknown> }[] =>
    (Array.isArray(lista) ? (lista as ItemPersonalizado[]) : [])
        .filter((i): i is NonNullable<ItemPersonalizado> => !!i && typeof i === 'object' && typeof i.id === 'string' && i.id !== '')
        .map(i => ({ id: i.id as string, name: typeof i.name === 'string' ? i.name : '', values: i.values && typeof i.values === 'object' ? i.values : {} }));
export const idsValidos = (lista: unknown): string[] => itensValidos(lista).map(i => i.id);

/**
 * A chave em que a receita do mês está gravada. Quem lançou pelo Acompanhamento tem `receitaRealizada`; quem lançou
 * pelo DRE, `receitaBruta`. Editar a outra chave não mudaria nada (a bruta ganha na leitura), então a tela edita a que
 * o mês já usa; mês sem receita usa o padrão da tela.
 */
export function chaveDaReceita(track: MonthlyTrackingData | undefined, padrao: 'receitaBruta' | 'receitaRealizada'): string {
    if (!track || typeof track !== 'object') return padrao;
    const bruta = lido(track.receitaBruta);
    const informada = lido(track.receitaRealizada);
    // A mesma regra da leitura (receitaLida): bruta zero com a do Acompanhamento lançada vale a do Acompanhamento.
    if (bruta !== null && (bruta !== 0 || informada === null)) return 'receitaBruta';
    if (informada !== null) return 'receitaRealizada';
    return padrao;
}

/**
 * Soma do que foi lançado (diferente de zero) em item personalizado que não existe mais no orçamento. Não entra em
 * total nenhum (não dá para saber se era custo ou despesa); a tela só avisa, nada é apagado.
 */
export function lancadoEmItensRemovidos(track: MonthlyTrackingData | undefined, idsVar: string[], idsFixos: string[]): number {
    if (!track || typeof track !== 'object') return 0;
    const atuais = new Set([...idsVar, ...idsFixos].map(id => `custom_${id}`));
    return Object.keys(track)
        .filter(k => k.startsWith('custom_') && !atuais.has(k))
        .reduce((s, k) => { const v = lido(track[k]); return v ? s + v : s; }, 0);
}

const CHAVES_DO_LANCAMENTO = new Set([
    'receitaBruta', 'impostos', 'cmv', 'comissoes', 'fretes', 'folha', 'aluguel', 'marketing', 'administrativo', 'operacional',
    'receitaRealizada', 'custosRealizados', 'despesasRealizadas',
]);
/**
 * O que gravar no realizado do mês a partir do texto do campo. Vazio apaga (null, não 0: zero sozinho não é
 * lançamento); só número finito, dentro do limite; só chave conhecida ou `custom_<id>`. null = não gravar nada.
 */
export function valorDoLancamento(campo: string, texto: string): { valor: number | string | null } | null {
    if (campo === 'analysisText') return { valor: texto };
    if (!CHAVES_DO_LANCAMENTO.has(campo) && !/^custom_.+$/.test(campo)) return null;
    if (texto.trim() === '') return { valor: null };
    const n = Number(texto);
    if (!Number.isFinite(n)) return null;
    return { valor: Math.min(LIMITE_MENSAL, Math.max(-LIMITE_MENSAL, n)) };
}

/** As linhas da Coleta, na mesma ordem e com os mesmos nomes, mais os itens personalizados do cenário. */
export function linhasDoMes(projecao: ScenarioProjectionData | undefined, track: MonthlyTrackingData | undefined, mes: Month): LinhaDoLancamento[] {
    const p = projecao && typeof projecao === 'object' ? projecao : undefined;
    // Mês sem orçamento (sem cenário ou tudo zero): "sem orçamento" e "—" em todas as linhas.
    const semOrcamento = !p || resultadoOrcado(p, mes) === null;
    const orcadoDe = (serie: unknown): number | null => {
        if (semOrcamento) return null;
        return lido((serie as Record<string, unknown> | undefined)?.[mes]) ?? 0;
    };
    const fixos = itensValidos(p?.customCustosFixos);
    const variaveis = itensValidos(p?.customCustosVariaveis);
    const base: Omit<LinhaDoLancamento, 'realizado' | 'diferenca' | 'diferencaPct' | 'maiorEhMelhor'>[] = [
        { chave: chaveDaReceita(track, 'receitaBruta'), rotulo: 'Receita Bruta Total', grupo: 'receita', orcado: orcadoDe(p?.receitaBruta) },
        { chave: 'impostos', rotulo: '(-) Impostos', grupo: 'impostos', orcado: orcadoDe(p?.impostosSobreFaturamento) },
        { chave: 'folha', rotulo: 'Folha de Pagamento', grupo: 'fixas', orcado: orcadoDe(p?.folhaPagamento) },
        { chave: 'aluguel', rotulo: 'Aluguel', grupo: 'fixas', orcado: orcadoDe(p?.aluguel) },
        { chave: 'operacional', rotulo: 'Despesas Operacionais', grupo: 'fixas', orcado: orcadoDe(p?.despesasOperacionais) },
        { chave: 'marketing', rotulo: 'Marketing', grupo: 'fixas', orcado: orcadoDe(p?.marketingFixo) },
        { chave: 'administrativo', rotulo: 'Administrativo', grupo: 'fixas', orcado: orcadoDe(p?.administrativo) },
        ...fixos.map(i => ({ chave: `custom_${i.id}`, rotulo: i.name, grupo: 'fixas' as const, orcado: orcadoDe(i.values) })),
        { chave: 'cmv', rotulo: 'CMV', grupo: 'variaveis', orcado: orcadoDe(p?.cmv) },
        { chave: 'comissoes', rotulo: 'Comissões', grupo: 'variaveis', orcado: orcadoDe(p?.comissoes) },
        { chave: 'fretes', rotulo: 'Fretes', grupo: 'variaveis', orcado: orcadoDe(p?.fretes) },
        ...variaveis.map(i => ({ chave: `custom_${i.id}`, rotulo: i.name, grupo: 'variaveis' as const, orcado: orcadoDe(i.values) })),
    ];
    return base.map(l => {
        const realizado = track && typeof track === 'object' ? lido(track[l.chave]) : null;
        return { ...l, realizado, ...diferencaDe(l.orcado, realizado), maiorEhMelhor: l.grupo === 'receita' };
    });
}

/** Diferença realizado − orçado. Sem um dos dois: null. Sem base (orçado zero ou sem orçamento): % null ("—"). */
export function diferencaDe(orcado: number | null, realizado: number | null): { diferenca: number | null; diferencaPct: number | null } {
    const diferenca = orcado !== null && realizado !== null ? realizado - orcado : null;
    return { diferenca, diferencaPct: diferenca !== null && orcado ? diferenca / Math.abs(orcado) * 100 : null };
}

const comResultado = (l: LinhaDoMes): ResultadoDoMes => {
    const resultado = l.receita - l.custos - l.despesas;
    return { ...l, resultado, margemPct: l.receita !== 0 ? resultado / l.receita * 100 : null };
};

/** O orçado do mês (custos com impostos, como no resumo do cenário). Sem cenário ou tudo zero: null. */
export function resultadoOrcado(projecao: ScenarioProjectionData | undefined, mes: Month): ResultadoDoMes | null {
    if (!projecao || typeof projecao !== 'object') return null;
    const r = resumoDoCenario(projecao);
    const linha = { receita: r.receita[mes] ?? 0, custos: r.custos[mes] ?? 0, despesas: r.despesas[mes] ?? 0 };
    if (linha.receita === 0 && linha.custos === 0 && linha.despesas === 0) return null;
    return comResultado(linha);
}

/** O realizado do mês, pela mesma leitura do Forecast e do Acompanhamento (`realizadoDoMes`). */
export function resultadoRealizado(track: MonthlyTrackingData | undefined, idsVar: string[], idsFixos: string[]): ResultadoDoMes | null {
    const l = realizadoDoMes(track, idsVar, idsFixos);
    return l ? comResultado(l) : null;
}

const FATOR_MIN = 0.5;
const FATOR_MAX = 1.5;

/**
 * Sugestão de revisão para os meses não lançados, pelo ritmo dos lançados: fator = receita realizada ÷ orçada nos
 * meses lançados, limitado a 0,5..1,5. Receita e custos (acompanham a venda) × fator; despesas fixas ficam.
 * Só sugere quando a receita ficou MAIS de 10% fora; é uma conta, não uma previsão.
 */
export function sugerirRevisao(orcamento: PorMes<LinhaDoMes>, realizado: PorMes<LinhaDoMes | null>): SugestaoDeRevisao | null {
    const orcadoDe = (m: Month) => {
        const o = orcamento?.[m];
        return { receita: lido(o?.receita) ?? 0, custos: lido(o?.custos) ?? 0, despesas: lido(o?.despesas) ?? 0 };
    };
    const lancados = MONTHS.filter(m => { const r = realizado?.[m]; return !!r && typeof r === 'object'; });
    const restantes = MONTHS.filter(m => !lancados.includes(m));
    if (lancados.length === 0 || restantes.length === 0) return null;
    const receitaReal = lancados.reduce((s, m) => s + (lido(realizado[m]?.receita) ?? 0), 0);
    const receitaOrcada = lancados.reduce((s, m) => s + orcadoDe(m).receita, 0);
    if (receitaOrcada <= 0) return null;
    const bruto = receitaReal / receitaOrcada;
    // Arredondado a 0,01%: 90.000 sobre 100.000 é exatamente 10% e não pode virar 9,99999% pela vírgula flutuante.
    const desvioPct = Math.round(Math.abs(bruto - 1) * 10000) / 100;
    if (desvioPct <= 10) return null;
    const fator = Math.min(FATOR_MAX, Math.max(FATOR_MIN, bruto));
    const n = lancados.length;
    let motivo = `A receita lançada está ${Math.round(desvioPct)}% ${bruto < 1 ? 'abaixo' : 'acima'} do orçado em ${n} ${n === 1 ? 'mês' : 'meses'}.`;
    if (fator !== bruto) motivo += ` Para não exagerar, a sugestão usa no máximo 50% a ${bruto < 1 ? 'menos' : 'mais'}.`;
    return {
        fator,
        meses: restantes.map(mes => {
            const o = orcadoDe(mes);
            return { mes, receita: centavos(o.receita * fator), custos: centavos(o.custos * fator), despesas: o.despesas };
        }),
        motivo,
    };
}
