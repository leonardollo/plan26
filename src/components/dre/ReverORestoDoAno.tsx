import React, { useEffect, useRef, useState } from 'react';
import { usePlan } from '../../hooks/usePlanData';
import { MONTHS, MONTH_LABELS, Month, OrcamentoRevisado, View } from '../../types';
import { formatCurrency } from '../../utils/formatters';
import type { LinhaDoMes, PorMes } from '../../utils/calculos/forecast';
import type { SugestaoDeRevisao } from '../../utils/calculos/lancamentoDoMes';
import { iaConfigurada, sugerirRevisaoDoAno, type MesRevisadoPelaIa } from '../../services/geminiService';

const nomeDoMes = (m: Month) => MONTH_LABELS[m].toLowerCase();

/**
 * "Rever o resto do ano": a sugestão é uma conta pelo ritmo dos meses lançados. Nada é aplicado sozinho; o aluno
 * aplica mês a mês ou em todos, e mês que ele já revisou só muda por clique nele.
 */
const ReverORestoDoAno: React.FC<{
    sugestao: SugestaoDeRevisao;
    orcamento: PorMes<LinhaDoMes>;
    revisado: OrcamentoRevisado | undefined;
    mesDaAnalise: Month;
    onIrPara?: (v: View) => void;
    /** Para a sugestão da IA: o realizado por mês e o último mês lançado (só os meses depois dele são revistos). */
    realizado?: PorMes<LinhaDoMes | null>;
    mesFechado?: Month;
}> = ({ sugestao, orcamento, revisado, mesDaAnalise, onIrPara, realizado, mesFechado }) => {
    const { updateOrcamentoRevisado, generateMonthlyAnalysis, tracking2026, planData, anoPlano, anoBase } = usePlan();
    const [analisando, setAnalisando] = useState(false);
    const [erroDaAnalise, setErroDaAnalise] = useState(false);

    // Sugestão da IA: fica só na tela até o aluno clicar em "Usar".
    const [daIa, setDaIa] = useState<{ meses: (MesRevisadoPelaIa & { usado: boolean })[]; avisos: string[]; vazia: boolean } | null>(null);
    const [pensando, setPensando] = useState(false);
    const [erroDaIa, setErroDaIa] = useState('');
    const [semChave, setSemChave] = useState(false);
    // Mês com qualquer campo revisado à mão só muda por clique nele.
    const mesJaRevisado = (m: Month) => (['receita', 'custos', 'despesas'] as const).some(c => revisado?.[c]?.[m] !== undefined);

    // A sugestão vale para o mês fechado e o ano em que foi pedida. Mudou um deles (outro mês lançado, outro plano):
    // a sugestão na tela sai, e resposta que ainda estava a caminho é descartada (geração, como no ImportarLevantamento).
    const geracao = useRef(0);
    useEffect(() => {
        geracao.current += 1;
        setDaIa(null);
        setPensando(false);
        setErroDaIa('');
    }, [mesFechado, anoPlano]);
    // Mês que ainda pode ser revisto agora: depois do mês fechado de agora.
    const mesAindaAberto = (m: Month) => !!mesFechado && MONTHS.indexOf(m) > MONTHS.indexOf(mesFechado);

    const pedirSugestaoDaIa = async () => {
        if (!realizado || !mesFechado) return;
        setErroDaIa('');
        setDaIa(null);
        if (!iaConfigurada(planData?.companyProfile)) { setSemChave(true); return; }
        setSemChave(false);
        setPensando(true);
        const minha = ++geracao.current;
        try {
            const r = await sugerirRevisaoDoAno({
                orcamento, realizado, mesFechado, anos: { anoPlano, anoBase }, perfil: planData?.companyProfile,
            });
            if (minha !== geracao.current) return;
            setDaIa({ meses: r.meses.map(m => ({ ...m, usado: false })), avisos: r.avisos, vazia: r.meses.length === 0 });
        } catch (error) {
            if (minha !== geracao.current) return;
            setErroDaIa(error instanceof Error ? error.message : 'Não foi possível pedir a sugestão agora.');
        } finally {
            if (minha === geracao.current) setPensando(false);
        }
    };
    // Grava pelo mesmo atualizador da edição manual no Forecast, os três campos do mês. Confere o mês de novo no clique.
    const usarDaIa = (meses: Month[]) => {
        if (!daIa) return;
        const aUsar = daIa.meses.filter(m => !m.usado && meses.includes(m.mes) && mesAindaAberto(m.mes));
        aUsar.forEach(m => {
            updateOrcamentoRevisado(m.mes, 'receita', String(m.receita));
            updateOrcamentoRevisado(m.mes, 'custos', String(m.custos));
            updateOrcamentoRevisado(m.mes, 'despesas', String(m.despesas));
        });
        setDaIa({ ...daIa, meses: daIa.meses.map(m => (aUsar.includes(m) ? { ...m, usado: true } : m)) });
    };
    const ignorarDaIa = (mes: Month) => daIa && setDaIa({ ...daIa, meses: daIa.meses.filter(m => m.mes !== mes) });

    // A sugestão revisa a receita: é ela que decide se o mês já foi revisado.
    const jaRevisado = (m: Month): number | undefined => revisado?.receita?.[m];
    // Grava só a receita: no Forecast os custos não revisados acompanham a receita revisada (linhaRevisada) e as
    // despesas fixas não mudam com a venda.
    const aplicar = (s: SugestaoDeRevisao['meses'][number]) => updateOrcamentoRevisado(s.mes, 'receita', String(s.receita));
    const aplicarEmTodos = () => sugestao.meses.filter(s => jaRevisado(s.mes) === undefined).forEach(aplicar);

    const pedirAnalise = async () => {
        setAnalisando(true);
        setErroDaAnalise(false);
        try {
            await generateMonthlyAnalysis(mesDaAnalise);
        } catch {
            setErroDaAnalise(true);
        } finally {
            setAnalisando(false);
        }
    };
    const textoSalvo = tracking2026?.[mesDaAnalise]?.analysisText;
    const analise = typeof textoSalvo === 'string' && textoSalvo !== '' ? textoSalvo : null;

    return (
        <section className="bg-white p-4 sm:p-5 rounded-2xl border-2 border-amber-300 space-y-3" aria-label="Rever o resto do ano">
            <h3 className="text-lg font-bold text-gray-900">Rever o resto do ano</h3>
            <p className="text-sm font-semibold text-amber-800">{sugestao.motivo}</p>
            <p className="text-sm text-gray-600">
                A sugestão abaixo é uma conta pelo ritmo dos meses lançados, não uma previsão da IA: receita e custos
                seguem o mesmo ritmo, e as despesas fixas ficam como estão. Nada muda no seu orçamento até você aplicar.
            </p>
            <div className="overflow-x-auto">
                <table className="min-w-full text-sm" aria-label="Sugestão para os meses que faltam">
                    <thead>
                        <tr className="border-b border-gray-200 text-xs uppercase text-gray-500">
                            <th className="py-2 pr-3 text-left font-semibold">Mês</th>
                            <th className="py-2 px-2 text-right font-semibold">Receita</th>
                            <th className="py-2 px-2 text-right font-semibold">Custos</th>
                            <th className="py-2 px-2 text-right font-semibold">Despesas</th>
                            <th className="py-2 pl-2"></th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                        {sugestao.meses.map(s => {
                            const o = orcamento[s.mes] ?? { receita: 0, custos: 0, despesas: 0 };
                            const revisao = jaRevisado(s.mes);
                            return (
                                <tr key={s.mes}>
                                    <th scope="row" className="py-2 pr-3 text-left font-medium text-gray-800 whitespace-nowrap">{MONTH_LABELS[s.mes]}</th>
                                    <td className="py-2 px-2 text-right whitespace-nowrap">
                                        <span className="text-gray-400">{formatCurrency(o.receita)} → </span>
                                        <span className="font-semibold text-gray-900">{formatCurrency(s.receita)}</span>
                                    </td>
                                    <td className="py-2 px-2 text-right whitespace-nowrap">
                                        <span className="text-gray-400">{formatCurrency(o.custos)} → </span>
                                        <span className="font-semibold text-gray-900">{formatCurrency(s.custos)}</span>
                                    </td>
                                    <td className="py-2 px-2 text-right whitespace-nowrap text-gray-500">{formatCurrency(s.despesas)}</td>
                                    <td className="py-2 pl-2 text-right whitespace-nowrap">
                                        {revisao !== undefined ? (
                                            <span className="flex flex-col items-end gap-0.5">
                                                <span className="text-xs text-gray-500">{`receita já revisada: ${formatCurrency(revisao)}`}</span>
                                                <button type="button" onClick={() => aplicar(s)} aria-label={`Trocar pela sugestão em ${nomeDoMes(s.mes)}`}
                                                    className="text-xs font-semibold text-brand-orange hover:underline no-print">
                                                    Trocar pela sugestão
                                                </button>
                                            </span>
                                        ) : (
                                            <button type="button" onClick={() => aplicar(s)} aria-label={`Aplicar em ${nomeDoMes(s.mes)}`}
                                                className="px-2 py-1 text-xs font-semibold text-brand-orange border border-brand-orange rounded-lg hover:bg-orange-50 no-print">
                                                Aplicar
                                            </button>
                                        )}
                                    </td>
                                </tr>
                            );
                        })}
                    </tbody>
                </table>
            </div>
            <div className="flex flex-wrap gap-2 no-print">
                <button type="button" onClick={aplicarEmTodos} className="px-3 py-2 bg-brand-orange text-white text-sm font-semibold rounded-xl hover:opacity-90">
                    Aplicar em todos
                </button>
                {onIrPara && (
                    <button type="button" onClick={() => onIrPara('forecast')} className="px-3 py-2 border border-gray-300 text-sm font-semibold rounded-xl text-gray-700 hover:bg-gray-50">
                        Ver no Forecast
                    </button>
                )}
                <button type="button" onClick={pedirAnalise} disabled={analisando}
                    className="px-3 py-2 border border-gray-300 text-sm font-semibold rounded-xl text-gray-700 hover:bg-gray-50 disabled:opacity-50">
                    {analisando ? 'Analisando...' : 'Pedir análise à IA'}
                </button>
                {realizado && mesFechado && (
                    <button type="button" onClick={pedirSugestaoDaIa} disabled={pensando}
                        className="px-3 py-2 border border-brand-orange text-sm font-semibold rounded-xl text-brand-orange hover:bg-orange-50 disabled:opacity-50">
                        {pensando ? 'A IA está pensando...' : 'Pedir sugestão à IA'}
                    </button>
                )}
            </div>
            {semChave && (
                <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800 space-y-1">
                    <p>Para usar a IA, cole a sua chave em Configurações.</p>
                    {onIrPara && (
                        <button type="button" onClick={() => onIrPara('settings')} className="font-semibold underline">
                            Ir para Configurações
                        </button>
                    )}
                </div>
            )}
            {erroDaIa && <p role="alert" className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg p-3">{erroDaIa}</p>}
            {daIa && (
                <div className="rounded-xl border border-gray-200 p-3 sm:p-4 space-y-3" aria-label="Sugestão da IA para os meses que faltam">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <h4 className="text-sm font-bold text-gray-900">Sugestão da IA</h4>
                        {daIa.meses.some(m => !m.usado && !mesJaRevisado(m.mes)) && (
                            <button type="button"
                                onClick={() => usarDaIa(daIa.meses.filter(m => !mesJaRevisado(m.mes)).map(m => m.mes))}
                                className="px-3 py-2 bg-brand-orange text-white text-sm font-semibold rounded-xl hover:opacity-90 no-print">
                                Usar todos
                            </button>
                        )}
                    </div>
                    <p className="text-xs text-gray-500">Orçado → sugerido. Nada muda até você clicar em Usar. "Usar todos" pula o mês que você já revisou.</p>
                    {daIa.avisos.map(a => <p key={a} className="text-sm text-amber-800 bg-amber-50 border border-amber-200 rounded-lg p-2">{a}</p>)}
                    {daIa.vazia && <p className="text-sm text-gray-700">A IA não conseguiu sugerir os meses. Tente de novo ou revise à mão no Forecast.</p>}
                    <ul className="divide-y divide-gray-100">
                        {daIa.meses.map(s => {
                            const o = orcamento[s.mes] ?? { receita: 0, custos: 0, despesas: 0 };
                            return (
                                <li key={s.mes} data-testid={`revisao-ia-${s.mes}`} className="py-2 flex flex-col sm:flex-row sm:items-center gap-2">
                                    <div className="flex-1 min-w-0 text-sm">
                                        <p className="font-semibold text-gray-900">{MONTH_LABELS[s.mes]}</p>
                                        <p className="text-gray-700">{`Receita: ${formatCurrency(o.receita)} → ${formatCurrency(s.receita)}`}</p>
                                        <p className="text-gray-700">{`Custos: ${formatCurrency(o.custos)} → ${formatCurrency(s.custos)}`}</p>
                                        <p className="text-gray-700">{`Despesas: ${formatCurrency(o.despesas)} → ${formatCurrency(s.despesas)}`}</p>
                                        {s.motivo && <p className="text-xs text-gray-500">{s.motivo}</p>}
                                        {mesJaRevisado(s.mes) && !s.usado && <p className="text-xs text-gray-500">Você já revisou este mês.</p>}
                                    </div>
                                    {s.usado ? (
                                        <span className="text-sm font-semibold text-green-700">Usado</span>
                                    ) : (
                                        <div className="flex gap-2 no-print">
                                            <button type="button" onClick={() => usarDaIa([s.mes])}
                                                className="px-3 py-1 text-sm font-semibold text-white bg-brand-orange rounded-lg">
                                                Usar
                                            </button>
                                            <button type="button" onClick={() => ignorarDaIa(s.mes)}
                                                className="px-3 py-1 text-sm font-semibold text-gray-700 border border-gray-300 rounded-lg hover:bg-gray-50">
                                                Ignorar
                                            </button>
                                        </div>
                                    )}
                                </li>
                            );
                        })}
                    </ul>
                </div>
            )}
            {erroDaAnalise && (
                <p role="alert" className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg p-3">
                    Não foi possível gerar a análise agora. Confira a chave da IA em Perfil e tente de novo.
                </p>
            )}
            {analise && (
                <div className="bg-gray-50 p-4 rounded-md space-y-2">
                    <h4 className="text-sm font-bold text-gray-800">{`Análise de ${nomeDoMes(mesDaAnalise)}`}</h4>
                    <div className="text-sm text-gray-700 whitespace-pre-wrap font-sans leading-relaxed">{analise}</div>
                </div>
            )}
        </section>
    );
};

export default ReverORestoDoAno;
