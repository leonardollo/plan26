import React, { useState } from 'react';
import { usePlan } from '../../hooks/usePlanData';
import { MONTH_LABELS, Month, OrcamentoRevisado, View } from '../../types';
import { formatCurrency } from '../../utils/formatters';
import type { LinhaDoMes, PorMes } from '../../utils/calculos/forecast';
import type { SugestaoDeRevisao } from '../../utils/calculos/lancamentoDoMes';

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
}> = ({ sugestao, orcamento, revisado, mesDaAnalise, onIrPara }) => {
    const { updateOrcamentoRevisado, generateMonthlyAnalysis, tracking2026 } = usePlan();
    const [analisando, setAnalisando] = useState(false);

    const jaRevisado = (m: Month): number | undefined =>
        revisado?.receita?.[m] ?? revisado?.custos?.[m] ?? revisado?.despesas?.[m];
    // Despesas fixas não mudam com a venda: a sugestão só grava receita e custos.
    const aplicar = (s: SugestaoDeRevisao['meses'][number]) => {
        updateOrcamentoRevisado(s.mes, 'receita', String(s.receita));
        updateOrcamentoRevisado(s.mes, 'custos', String(s.custos));
    };
    const aplicarEmTodos = () => sugestao.meses.filter(s => jaRevisado(s.mes) === undefined).forEach(aplicar);

    const pedirAnalise = async () => {
        setAnalisando(true);
        try {
            await generateMonthlyAnalysis(mesDaAnalise);
        } finally {
            setAnalisando(false);
        }
    };
    const analise = tracking2026?.[mesDaAnalise]?.analysisText;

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
                                                <span className="text-xs text-gray-500">{`já revisado: ${formatCurrency(revisao)}`}</span>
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
            </div>
            {analise && (
                <div className="text-sm text-gray-700 whitespace-pre-wrap bg-gray-50 p-4 rounded-md font-sans leading-relaxed">
                    {analise}
                </div>
            )}
        </section>
    );
};

export default ReverORestoDoAno;
