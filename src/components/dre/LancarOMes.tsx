import React, { useMemo, useState } from 'react';
import clsx from 'clsx';
import { usePlan } from '../../hooks/usePlanData';
import { MONTHS, MONTH_LABELS, Month, View } from '../../types';
import { formatCurrency, formatPercentage } from '../../utils/formatters';
import { LinhaDoMes, PorMes, gruposDetalhados, origemDosTotais, realizadoDoMes, revisaoSegura } from '../../utils/calculos/forecast';
import {
    chaveDaReceita, diferencaDe, idsValidos, lancadoEmItensRemovidos, lancadoLinhaPorLinha, linhasDoMes, resultadoOrcado,
    resultadoRealizado, sugerirRevisao,
} from '../../utils/calculos/lancamentoDoMes';
import { resumoDoCenario } from '../../utils/calculos/resumo';
import CurrencyInput from '../shared/CurrencyInput';
import ReverORestoDoAno from './ReverORestoDoAno';

type Modo = 'resumo' | 'linhas';

interface LinhaDaTela {
    chave: string; rotulo: string; orcado: number | null; realizado: number | null;
    diferenca: number | null; diferencaPct: number | null; maiorEhMelhor: boolean; editavel: boolean;
}

const GRUPOS: { id: 'receita' | 'impostos' | 'fixas' | 'variaveis'; titulo: string }[] = [
    { id: 'receita', titulo: 'Receita' },
    { id: 'impostos', titulo: 'Impostos sobre vendas' },
    { id: 'fixas', titulo: 'Despesas fixas' },
    { id: 'variaveis', titulo: 'Custos variáveis' },
];

const nomeDoMes = (m: Month) => MONTH_LABELS[m].toLowerCase();
const comSinal = (v: number) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${formatCurrency(Math.abs(v))}`;

/** Verde quando o desvio é bom (receita acima, custo abaixo), vermelho quando é ruim, cinza sem desvio. */
const corDaDiferenca = (d: number | null, maiorEhMelhor: boolean) => {
    if (d === null || d === 0) return 'text-gray-500';
    return (d > 0) === maiorEhMelhor ? 'text-emerald-700' : 'text-red-600';
};

const Diferenca: React.FC<{ linha: LinhaDaTela }> = ({ linha }) => (
    <>
        <span className={corDaDiferenca(linha.diferenca, linha.maiorEhMelhor)}>
            {linha.diferenca === null ? '—' : comSinal(linha.diferenca)}
        </span>
        <span className={clsx('ml-2', corDaDiferenca(linha.diferenca, linha.maiorEhMelhor))}>
            {linha.diferencaPct === null ? '—' : `${linha.diferencaPct > 0 ? '+' : ''}${formatPercentage(linha.diferencaPct, 0)}`}
        </span>
    </>
);

const LinhaDeLancamento: React.FC<{ linha: LinhaDaTela; mes: Month; onChange: (chave: string, v: string) => void }> = ({ linha, mes, onChange }) => (
    <tr className="border-b border-gray-100">
        <th scope="row" className="py-2 pr-3 text-left text-sm font-normal text-gray-800">{linha.rotulo}</th>
        <td className="py-2 px-2 text-right text-sm text-gray-500 whitespace-nowrap">
            {linha.orcado === null ? <span className="text-xs text-gray-400">sem orçamento</span> : formatCurrency(linha.orcado)}
        </td>
        <td className="py-1 px-2 align-top">
            {linha.editavel ? (
                <div className="relative h-9 w-full min-w-[7.5rem] rounded-lg border border-gray-300 bg-white focus-within:ring-2 focus-within:ring-brand-orange">
                    <CurrencyInput
                        modoPlanilha
                        aria-label={`${linha.rotulo} realizado em ${nomeDoMes(mes)}`}
                        value={linha.realizado}
                        onChange={v => onChange(linha.chave, v)}
                        placeholder="—"
                        className="h-full w-full rounded-lg px-2 text-right text-sm tabular-nums border-none bg-transparent focus:outline-none"
                    />
                </div>
            ) : (
                <div className="h-9 px-2 flex items-center justify-end text-sm text-gray-700 bg-gray-50 rounded-lg" aria-label={`${linha.rotulo} realizado em ${nomeDoMes(mes)}`}>
                    {linha.realizado === null ? '—' : formatCurrency(linha.realizado)}
                </div>
            )}
            {/* No celular as diferenças descem para baixo do campo. */}
            <div className="sm:hidden mt-1 text-right text-xs"><Diferenca linha={linha} /></div>
        </td>
        <td className={clsx('hidden sm:table-cell py-2 px-2 text-right text-sm whitespace-nowrap', corDaDiferenca(linha.diferenca, linha.maiorEhMelhor))}>
            {linha.diferenca === null ? '—' : comSinal(linha.diferenca)}
        </td>
        <td className={clsx('hidden sm:table-cell py-2 pl-2 text-right text-sm whitespace-nowrap', corDaDiferenca(linha.diferenca, linha.maiorEhMelhor))}>
            {linha.diferencaPct === null ? '—' : `${linha.diferencaPct > 0 ? '+' : ''}${formatPercentage(linha.diferencaPct, 0)}`}
        </td>
    </tr>
);

/** "Lançar o mês": um mês por vez, orçado ao lado do realizado, pelo resumo ou linha por linha. */
const LancarOMes: React.FC<{ onIrPara?: (v: View) => void }> = ({ onIrPara }) => {
    const { scenarios2026, baseScenario, tracking2026, updateTracking2026, anoPlano, planData } = usePlan();
    const projecao = scenarios2026?.[baseScenario]?.projection;
    const idsVariaveis = idsValidos(projecao?.customCustosVariaveis);
    const idsFixos = idsValidos(projecao?.customCustosFixos);

    const realizado = useMemo(
        () => MONTHS.reduce((acc, m) => ({ ...acc, [m]: realizadoDoMes(tracking2026?.[m], idsVariaveis, idsFixos) }), {} as PorMes<LinhaDoMes | null>),
        // eslint-disable-next-line react-hooks/exhaustive-deps
        [tracking2026, projecao],
    );
    const lancados = MONTHS.filter(m => realizado[m]);
    const orcamentoDoAno = useMemo(() => {
        const r = resumoDoCenario(projecao);
        return MONTHS.reduce((acc, m) => ({ ...acc, [m]: { receita: r.receita[m] ?? 0, custos: r.custos[m] ?? 0, despesas: r.despesas[m] ?? 0 } }), {} as PorMes<LinhaDoMes>);
    }, [projecao]);
    const sugestao = sugerirRevisao(orcamentoDoAno, realizado);

    const ultimoLancado = lancados[lancados.length - 1];
    // O jeito de lançar segue o que já foi lançado; mês vazio segue o jeito do último mês lançado.
    const padraoDe = (m: Month): Modo => lancadoLinhaPorLinha(tracking2026?.[m]) ? 'linhas'
        : realizado[m] ? 'resumo'
            : ultimoLancado && lancadoLinhaPorLinha(tracking2026?.[ultimoLancado]) ? 'linhas' : 'resumo';

    // Abre no primeiro mês ainda não lançado; com o ano todo lançado, em dezembro. Só na abertura.
    const [mes, setMes] = useState<Month>(() => MONTHS.find(m => !realizado[m]) ?? 'dez');
    // O padrão é fixado ao abrir o mês: digitar não pode trocar o jeito no meio do lançamento.
    const [modoFixado, setModoFixado] = useState<Modo>(() => padraoDe(mes));
    const [modoEscolhido, setModoEscolhido] = useState<PorMes<Modo>>({});
    const irPara = (m: Month) => { setMes(m); setModoFixado(padraoDe(m)); };

    const hoje = new Date();
    const mesDeHoje: Month | null = hoje.getFullYear() === anoPlano ? MONTHS[hoje.getMonth()] : null;
    const ehFuturo = hoje.getFullYear() < anoPlano || (mesDeHoje !== null && MONTHS.indexOf(mes) > MONTHS.indexOf(mesDeHoje));

    const track = tracking2026?.[mes];
    const grupos = gruposDetalhados(track);
    const origem = origemDosTotais(track, idsVariaveis, idsFixos);
    const modo = modoEscolhido[mes] ?? modoFixado;
    const removidos = lancadoEmItensRemovidos(track, idsVariaveis, idsFixos);

    const gravar = (chave: string, v: string) => updateTracking2026(mes, chave, v);
    const orcado = resultadoOrcado(projecao, mes);
    const real = resultadoRealizado(track, idsVariaveis, idsFixos);

    const linhasDoResumo = (): LinhaDaTela[] => {
        const campo = (chave: string) => {
            const v = track?.[chave];
            const n = typeof v === 'number' ? v : v === null || v === undefined || v === '' ? NaN : parseFloat(String(v));
            return Number.isFinite(n) ? n : null;
        };
        // Trava por grupo: grupo lançado linha por linha mostra o total dele, só de leitura; o resto continua editável.
        const linha = (chave: string, rotulo: string, o: number | null, r: number | null, maiorEhMelhor: boolean, travado: boolean): LinhaDaTela =>
            ({ chave, rotulo, orcado: o, realizado: r, ...diferencaDe(o, r), maiorEhMelhor, editavel: !travado });
        const chaveReceita = chaveDaReceita(track, 'receitaBruta');
        return [
            linha(chaveReceita, 'Receita bruta', orcado?.receita ?? null, campo(chaveReceita), true, false),
            linha('custosRealizados', 'Custos variáveis e impostos', orcado?.custos ?? null,
                grupos.custos ? real?.custos ?? null : campo('custosRealizados'), false, grupos.custos),
            linha('despesasRealizadas', 'Despesas fixas', orcado?.despesas ?? null,
                grupos.despesas ? real?.despesas ?? null : campo('despesasRealizadas'), false, grupos.despesas),
        ];
    };

    const linhas = linhasDoMes(projecao, track, mes);
    // Em "Linha por linha", grupo cujo total ainda vem do resumo diz isso, para as linhas não parecerem somadas.
    // Total do jeito rápido gravado no mês (diferente de zero): ao passar a contar as linhas, a tela diz os dois números.
    const doJeitoRapido = (chave: string): number | null => {
        const v = track?.[chave];
        const n = typeof v === 'number' ? v : v === null || v === undefined || v === '' ? NaN : parseFloat(String(v));
        return Number.isFinite(n) && n !== 0 ? n : null;
    };
    const trocaDeTotal = (oQue: string, era: number | null, passa: number) => era === null ? null
        : `O total de ${oQue} do mês era ${formatCurrency(era)} pelo jeito rápido; passa a ser ${formatCurrency(passa)}, a soma das linhas. Os ${formatCurrency(era)} continuam guardados: apagar as linhas volta ao total do jeito rápido.`;
    const avisoDoGrupo = (g: typeof GRUPOS[number]['id']): string | null => {
        if (g === 'variaveis' && origem.custos === 'linhas') return trocaDeTotal('custos', doJeitoRapido('custosRealizados'), real?.custos ?? 0);
        if (g === 'fixas' && origem.despesas === 'linhas') return trocaDeTotal('despesas', doJeitoRapido('despesasRealizadas'), real?.despesas ?? 0);
        if (g === 'variaveis' && origem.custos === 'resumo') {
            return `O total deste grupo (${formatCurrency(real?.custos ?? 0)}) ainda vem do jeito rápido (3 números). Ele passa a ser a soma das linhas quando você lançar CMV, comissões ou fretes.`;
        }
        if (g === 'fixas' && origem.despesas === 'resumo') {
            return `O total deste grupo (${formatCurrency(real?.despesas ?? 0)}) ainda vem do jeito rápido (3 números). Ele passa a ser a soma das linhas quando você lançar folha, aluguel, marketing, administrativo ou despesas operacionais.`;
        }
        return null;
    };
    const iMes = MONTHS.indexOf(mes);

    const resultadoLinhas: { rotulo: string; campo: 'receita' | 'custos' | 'despesas' | 'resultado'; maiorEhMelhor: boolean }[] = [
        { rotulo: 'Receita', campo: 'receita', maiorEhMelhor: true },
        { rotulo: 'Custos variáveis e impostos', campo: 'custos', maiorEhMelhor: false },
        { rotulo: 'Despesas fixas', campo: 'despesas', maiorEhMelhor: false },
        { rotulo: 'Resultado', campo: 'resultado', maiorEhMelhor: true },
    ];

    return (
        <div className="space-y-6">
            <section className="bg-white p-4 sm:p-5 rounded-2xl border border-gray-200 space-y-4" aria-label="Escolha do mês">
                <div className="flex items-center justify-between gap-3">
                    <button type="button" aria-label="Mês anterior" disabled={iMes === 0} onClick={() => irPara(MONTHS[iMes - 1])}
                        className="h-10 w-10 rounded-full border border-gray-300 text-xl text-gray-700 hover:bg-gray-50 disabled:opacity-30">‹</button>
                    <h2 className="text-xl font-bold text-gray-900">{`${MONTH_LABELS[mes]} de ${anoPlano}`}</h2>
                    <button type="button" aria-label="Próximo mês" disabled={iMes === 11} onClick={() => irPara(MONTHS[iMes + 1])}
                        className="h-10 w-10 rounded-full border border-gray-300 text-xl text-gray-700 hover:bg-gray-50 disabled:opacity-30">›</button>
                </div>
                <div className="flex justify-between gap-1">
                    {MONTHS.map(m => (
                        <button
                            key={m}
                            type="button"
                            onClick={() => irPara(m)}
                            aria-label={`${MONTH_LABELS[m]}: ${realizado[m] ? 'lançado' : 'não lançado'}${m === mesDeHoje ? ', mês atual' : ''}`}
                            aria-current={m === mes ? 'true' : undefined}
                            title={MONTH_LABELS[m]}
                            className="flex flex-col items-center gap-1 flex-1 py-1"
                        >
                            <span className={clsx(
                                'block h-3 w-3 rounded-full',
                                realizado[m] ? 'bg-emerald-500' : 'bg-gray-200',
                                m === mesDeHoje && 'ring-2 ring-brand-blue ring-offset-1',
                                m === mes && 'outline outline-2 outline-brand-orange outline-offset-2',
                            )} />
                            <span className={clsx('text-[10px]', m === mes ? 'font-bold text-gray-900' : 'text-gray-500')}>{MONTH_LABELS[m].slice(0, 3)}</span>
                        </button>
                    ))}
                </div>
                <p className="text-xs text-gray-500 flex flex-wrap gap-x-4 gap-y-1">
                    <span className="flex items-center gap-1"><span className="inline-block h-2 w-2 rounded-full bg-emerald-500" /> lançado</span>
                    <span className="flex items-center gap-1"><span className="inline-block h-2 w-2 rounded-full bg-gray-200" /> não lançado</span>
                    {mesDeHoje && <span className="flex items-center gap-1"><span className="inline-block h-2 w-2 rounded-full ring-2 ring-brand-blue" /> mês atual</span>}
                </p>
                {lancados.length === 0 && (
                    <p className="text-sm text-gray-600">Nenhum mês lançado ainda. Comece pelo primeiro mês que já fechou.</p>
                )}
                {ehFuturo && (
                    <p className="text-sm text-amber-800 bg-amber-50 border border-amber-200 rounded-lg p-3">
                        Este mês ainda não chegou. Dá para lançar mesmo assim, se você já tiver os números.
                    </p>
                )}
                {!orcado && (
                    <p className="text-sm text-amber-800 bg-amber-50 border border-amber-200 rounded-lg p-3">
                        {`${MONTH_LABELS[mes]} está sem orçamento. Você pode lançar o realizado; a comparação aparece quando o orçamento do cenário estiver pronto.`}
                    </p>
                )}
            </section>

            <section className="bg-white p-4 sm:p-5 rounded-2xl border border-gray-200 space-y-4" aria-label={`Lançamento de ${nomeDoMes(mes)}`}>
                <div className="flex flex-wrap items-center gap-2">
                    {/* Os dois jeitos gravam nos mesmos campos (updateTracking2026); trocar de jeito só muda a vista, não grava. */}
                    <span className="text-sm font-medium text-gray-700">Como lançar:</span>
                    {([['resumo', 'Jeito rápido (3 números)'], ['linhas', 'Jeito detalhado (linha por linha)']] as const).map(([id, rotulo]) => (
                        <button
                            key={id}
                            type="button"
                            aria-pressed={modo === id}
                            onClick={() => setModoEscolhido(prev => ({ ...prev, [mes]: id }))}
                            className={clsx(
                                'px-3 py-1.5 text-sm font-semibold rounded-lg border',
                                modo === id ? 'bg-brand-orange text-white border-brand-orange' : 'bg-white text-gray-600 border-gray-300 hover:bg-gray-50',
                            )}
                        >
                            {rotulo}
                        </button>
                    ))}
                </div>
                <p className="text-xs text-gray-500">
                    {modo === 'resumo'
                        ? 'Três números: a receita bruta, os custos variáveis (com os impostos sobre vendas) e as despesas fixas do mês.'
                        : 'As mesmas linhas da Coleta. Tab ou Enter passa para a linha de baixo; passar pelo campo sem digitar não grava nada.'}
                </p>
                {removidos !== 0 && (
                    <p className="text-sm text-amber-800 bg-amber-50 border border-amber-200 rounded-lg p-3">
                        {`Há ${formatCurrency(removidos)} lançados neste mês em itens que não existem mais no orçamento. Eles não entram no total.`}
                    </p>
                )}
                {modo === 'resumo' && (grupos.custos || grupos.despesas) && (
                    <p className="text-sm text-blue-800 bg-blue-50 border border-blue-200 rounded-lg p-3">
                        Este mês já tem lançamento linha por linha. O jeito rápido mostra o total dele; para mudar, edite as linhas no jeito detalhado.
                    </p>
                )}

                <table className="w-full text-sm" aria-label={`Orçado e realizado de ${nomeDoMes(mes)}`}>
                    <thead>
                        <tr className="border-b-2 border-gray-200 text-xs uppercase text-gray-500">
                            <th className="py-2 pr-3 text-left font-semibold">Linha</th>
                            <th className="py-2 px-2 text-right font-semibold">Orçado</th>
                            <th className="py-2 px-2 text-right font-semibold">Realizado</th>
                            <th className="hidden sm:table-cell py-2 px-2 text-right font-semibold">Diferença R$</th>
                            <th className="hidden sm:table-cell py-2 pl-2 text-right font-semibold">Diferença %</th>
                        </tr>
                    </thead>
                    <tbody>
                        {modo === 'resumo'
                            ? linhasDoResumo().map(l => <LinhaDeLancamento key={l.chave} linha={l} mes={mes} onChange={gravar} />)
                            : GRUPOS.map(g => {
                                const doGrupo = linhas.filter(l => l.grupo === g.id);
                                if (doGrupo.length === 0) return null;
                                return (
                                    <React.Fragment key={g.id}>
                                        <tr className="bg-gray-50">
                                            <th colSpan={5} scope="colgroup" className="py-1.5 px-2 text-left text-xs font-bold uppercase tracking-wide text-brand-blue">
                                                {g.titulo}
                                                {avisoDoGrupo(g.id) && (
                                                    <span className="block mt-0.5 text-xs font-normal normal-case tracking-normal text-amber-800">{avisoDoGrupo(g.id)}</span>
                                                )}
                                            </th>
                                        </tr>
                                        {doGrupo.map(l => (
                                            <LinhaDeLancamento key={l.chave} linha={{ ...l, editavel: true }} mes={mes} onChange={gravar} />
                                        ))}
                                    </React.Fragment>
                                );
                            })}
                    </tbody>
                </table>
            </section>

            <section className="bg-white p-4 sm:p-5 rounded-2xl border border-gray-200 space-y-3" aria-label={`Resultado de ${nomeDoMes(mes)}`}>
                <h3 className="text-lg font-bold text-gray-900">{`Resultado de ${nomeDoMes(mes)}`}</h3>
                <table className="w-full text-sm">
                    <thead>
                        <tr className="border-b border-gray-200 text-xs uppercase text-gray-500">
                            <th className="py-2 pr-3 text-left font-semibold"></th>
                            <th className="py-2 px-2 text-right font-semibold">Orçado</th>
                            <th className="py-2 pl-2 text-right font-semibold">Realizado</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                        {resultadoLinhas.map(l => (
                            <tr key={l.campo} className={clsx(l.campo === 'resultado' && 'font-semibold')}>
                                <th scope="row" className="py-2 pr-3 text-left font-normal text-gray-700">{l.rotulo}</th>
                                <td className="py-2 px-2 text-right text-gray-500 whitespace-nowrap">{orcado ? formatCurrency(orcado[l.campo]) : 'sem orçamento'}</td>
                                <td className={clsx('py-2 pl-2 text-right whitespace-nowrap', real && orcado ? corDaDiferenca(real[l.campo] - orcado[l.campo], l.maiorEhMelhor) : 'text-gray-900')}>
                                    {real ? formatCurrency(real[l.campo]) : '—'}
                                </td>
                            </tr>
                        ))}
                        <tr>
                            <th scope="row" className="py-2 pr-3 text-left font-normal text-gray-700">Margem</th>
                            <td className="py-2 px-2 text-right text-gray-500">{orcado?.margemPct != null ? formatPercentage(orcado.margemPct, 1) : '—'}</td>
                            <td className="py-2 pl-2 text-right text-gray-900">{real?.margemPct != null ? formatPercentage(real.margemPct, 1) : '—'}</td>
                        </tr>
                    </tbody>
                </table>
                {!real && <p className="text-xs text-gray-500">{`${MONTH_LABELS[mes]} ainda não foi lançado.`}</p>}
            </section>

            {sugestao && (
                <ReverORestoDoAno
                    sugestao={sugestao}
                    orcamento={orcamentoDoAno}
                    revisado={revisaoSegura(planData?.orcamentoRevisado)}
                    // A análise é do mês aberto, se já lançado; senão, do último lançado.
                    mesDaAnalise={realizado[mes] ? mes : (ultimoLancado as Month)}
                    onIrPara={onIrPara}
                    realizado={realizado}
                    // A sugestão aparece só com algum mês lançado; o último deles fecha o período.
                    mesFechado={ultimoLancado}
                />
            )}
        </div>
    );
};

export default LancarOMes;
