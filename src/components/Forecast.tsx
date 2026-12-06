import React from 'react';
import clsx from 'clsx';
import { usePlan } from '../hooks/usePlanData';
import { MONTHS, MONTH_LABELS, Month, View } from '../types';
import { formatCurrency, formatPercentage } from '../utils/formatters';
import { lucroLiquidoMensal } from '../utils/calculos/impostos';
import { resumoDoCenario } from '../utils/calculos/resumo';
import { calcularForecast, custosQueAcompanham, Leitura, LinhaDoMes, PorMes, realizadoDoMes, revisaoSegura } from '../utils/calculos/forecast';
import CurrencyInput from './shared/CurrencyInput';
import PassosDaExecucao, { tituloDoPasso } from './shared/PassosDaExecucao';

type Campo = 'receita' | 'custos' | 'despesas';
const CAMPOS: { id: Campo; rotulo: string; revisado: string }[] = [
    { id: 'receita', rotulo: 'Receita', revisado: 'Receita revisada' },
    { id: 'custos', rotulo: 'Custos variáveis e impostos', revisado: 'Custos revisados' },
    { id: 'despesas', rotulo: 'Despesas fixas', revisado: 'Despesas revisadas' },
];
const LINHAS_DA_LEITURA: { id: keyof Leitura; rotulo: string }[] = [
    { id: 'receita', rotulo: 'Receita' },
    { id: 'custos', rotulo: 'Custos variáveis e impostos' },
    { id: 'despesas', rotulo: 'Despesas fixas' },
    { id: 'resultado', rotulo: 'Resultado antes do imposto de renda' },
    { id: 'lucroLiquido', rotulo: 'Lucro líquido' },
];

const nomeDoMes = (m: Month) => MONTH_LABELS[m].toLowerCase();
const comSinal = (v: number) => `${v >= 0 ? '+' : '−'}${formatCurrency(Math.abs(v))}`;

const LinhaDoResumo: React.FC<{ rotulo: string; valor: number; detalhe?: string; destaque?: boolean }> = ({ rotulo, valor, detalhe, destaque }) => (
    <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 py-2">
        <span className="text-sm text-gray-700 sm:w-72">{rotulo}</span>
        <span className={clsx('text-base font-bold', destaque ? 'text-brand-blue' : 'text-gray-900')}>{formatCurrency(valor)}</span>
        {detalhe && <span className="text-sm text-gray-500">{detalhe}</span>}
    </div>
);

/** Forecast: no ritmo atual o ano fecha em quanto, e quanto falta por mês para bater a meta. */
const Forecast: React.FC<{ onIrPara?: (v: View) => void }> = ({ onIrPara }) => {
    const { planData, goals2026, scenarios2026, baseScenario, tracking2026, taxes, updateOrcamentoRevisado, anoPlano } = usePlan();
    const projecao = scenarios2026?.[baseScenario]?.projection;
    const resumo = resumoDoCenario(projecao);
    const orcamento = MONTHS.reduce((acc, m) => ({
        ...acc, [m]: { receita: resumo.receita[m] ?? 0, custos: resumo.custos[m] ?? 0, despesas: resumo.despesas[m] ?? 0 },
    }), {} as PorMes<LinhaDoMes>);
    // Lista salva pode ter item nulo ou sem id (dado antigo ou importado): fica de fora, sem derrubar a tela.
    const idsDe = (lista: unknown) => (Array.isArray(lista) ? lista : [])
        .map(i => (i as { id?: unknown } | null)?.id)
        .filter((id): id is string => typeof id === 'string' && id !== '');
    const idsVariaveis = idsDe(projecao?.customCustosVariaveis);
    const idsFixos = idsDe(projecao?.customCustosFixos);
    const realizado = MONTHS.reduce((acc, m) => ({ ...acc, [m]: realizadoDoMes(tracking2026?.[m], idsVariaveis, idsFixos) }), {} as PorMes<LinhaDoMes | null>);
    const revisado = revisaoSegura(planData?.orcamentoRevisado);

    const f = calcularForecast({
        metaReceita: goals2026?.financeiras?.metaReceita,
        metaLucro: goals2026?.financeiras?.metaLucroLiquido ?? undefined,
        orcamento, realizado, revisado,
        lucroLiquido: (receita, resultado) => lucroLiquidoMensal(taxes || {}, receita, resultado),
    });

    const alvo = f.temMeta ? 'meta' : 'orçamento';
    const semLancamento = f.ultimoMes === null;
    const anoCompleto = f.mesesRestantes.length === 0;
    const diferenca = (valor: number) => {
        const d = valor - f.alvoDoAno;
        return `${formatCurrency(Math.abs(d))} ${d >= 0 ? 'acima' : 'abaixo'} ${f.temMeta ? 'da meta' : 'do orçamento'}`;
    };
    // Com mês pulado, "de maio a dezembro" mentiria: os meses que faltam não são seguidos.
    const periodoQueFalta = f.mesesRestantes.length === 1
        ? `em ${nomeDoMes(f.mesesRestantes[0])}`
        : f.mesesPulados.length === 0 && f.mesesRestantes.length > 0
            ? `de ${nomeDoMes(f.mesesRestantes[0])} a dezembro`
            : `nos ${f.mesesRestantes.length} meses que faltam`;
    // Com mês pulado, a comparação é só com a meta dos meses lançados (a do mês pulado não tem realizado).
    const alvoComparado = f.mesesPulados.length > 0
        ? `${alvo} dos meses lançados`
        : `${alvo} até ${f.ultimoMes ? nomeDoMes(f.ultimoMes) : ''}`;

    // Custos não revisados num mês com receita revisada acompanham a receita: o campo vazio mostra esse valor.
    const dicaDoCampo = (campo: Campo, m: Month, original: LinhaDoMes) => {
        const receitaRevisada = revisado?.receita?.[m];
        if (campo !== 'custos' || receitaRevisada === undefined || revisado?.custos?.[m] !== undefined) return 'original';
        return new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2 }).format(custosQueAcompanham(original, receitaRevisada));
    };

    const colunas: { titulo: string; leitura: Leitura }[] = [
        { titulo: 'Pelo orçamento', leitura: f.peloOrcamento },
        ...(f.peloRevisado ? [{ titulo: 'Orçamento revisado', leitura: f.peloRevisado }] : []),
        ...(f.peloRitmo ? [{ titulo: 'No ritmo atual', leitura: f.peloRitmo }] : []),
    ];

    return (
        <div className="space-y-6">
            <PassosDaExecucao atual="forecast" onIrPara={onIrPara} />
            <header>
                <h1 className="text-3xl font-extrabold text-gray-900 tracking-tight">{tituloDoPasso('forecast')}</h1>
                <p className="text-gray-500 mt-2">{`No ritmo atual, ${anoPlano} fecha em quanto? E quanto falta por mês para bater a meta?`}</p>
                <p className="text-xs text-brand-orange font-bold mt-1">Cenário base: {baseScenario}</p>
            </header>

            <section className="bg-white p-5 rounded-2xl border border-gray-200 space-y-3" aria-label="Resumo do forecast">
                {!f.temMeta && (
                    <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg text-sm text-amber-800 flex flex-wrap items-center gap-3">
                        <span>Você ainda não definiu a meta do ano. Comparando com o orçamento.</span>
                        {onIrPara && (
                            <button type="button" onClick={() => onIrPara('goal-setting')} className="font-semibold text-brand-orange hover:underline no-print">
                                Definir a meta
                            </button>
                        )}
                    </div>
                )}

                <div className="divide-y divide-gray-100">
                    {f.temMeta && <LinhaDoResumo rotulo="Meta do ano" valor={f.alvoDoAno} />}
                    {semLancamento ? (
                        <LinhaDoResumo rotulo="Orçamento do ano" valor={f.peloOrcamento.receita} />
                    ) : (
                        <LinhaDoResumo
                            rotulo={`Realizado até ${nomeDoMes(f.ultimoMes as Month)}`}
                            valor={f.realizado.receita}
                            detalhe={`(${alvoComparado}: ${formatCurrency(f.alvoAteOMes)}${f.pctDoAlvoAteOMes === null ? '' : ` · ${formatPercentage(f.pctDoAlvoAteOMes, 0)}`})`}
                        />
                    )}
                    {!semLancamento && !anoCompleto && f.peloRitmo && (
                        <LinhaDoResumo rotulo="No ritmo atual, o ano fecha em" valor={f.peloRitmo.receita} detalhe={diferenca(f.peloRitmo.receita)} destaque />
                    )}
                    {!semLancamento && !anoCompleto && f.faltaPorMes === 0 && (
                        <p className="py-2 text-sm font-semibold text-emerald-700">
                            {f.temMeta ? 'Meta do ano já batida.' : 'Orçamento do ano já alcançado.'}
                        </p>
                    )}
                    {!semLancamento && !anoCompleto && f.faltaPorMes !== null && f.faltaPorMes > 0 && (
                        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 py-2">
                            <span className="text-sm text-gray-700 sm:w-72">{`${f.temMeta ? 'Para bater a meta' : 'Para chegar ao orçamento'}, ${periodoQueFalta}:`}</span>
                            <span className="text-base font-bold text-gray-900">{`${formatCurrency(f.faltaPorMes)} por mês`}</span>
                            {f.orcamentoPreviaPorMes !== null && (
                                <span className="text-sm text-gray-500">{`(o orçamento previa ${formatCurrency(f.orcamentoPreviaPorMes)})`}</span>
                            )}
                        </div>
                    )}
                </div>

                {semLancamento && (
                    <div className="flex flex-wrap items-center gap-3">
                        <span className="text-sm text-gray-600">Lance o que já aconteceu no passo 1, Lançar o mês, para ver o ritmo do ano.</span>
                        {onIrPara && (
                            <button type="button" onClick={() => onIrPara('dre-comparison')}
                                className="px-3 py-2 bg-brand-orange text-white text-sm font-semibold rounded-xl hover:opacity-90 no-print">
                                Lançar o realizado
                            </button>
                        )}
                    </div>
                )}
                {f.mesesPulados.length > 0 && (
                    <p className="text-sm text-amber-800 bg-amber-50 border border-amber-200 rounded-lg p-3">
                        {`Faltam lançar: ${f.mesesPulados.join(', ')}. Entraram pelo orçamento.`}
                    </p>
                )}
                {anoCompleto && (
                    <p className={clsx('text-sm font-semibold', f.realizado.receita >= f.alvoDoAno ? 'text-emerald-700' : 'text-red-600')}>
                        {`O ano fechou em ${formatCurrency(f.realizado.receita)}: ${diferenca(f.realizado.receita)}.`}
                    </p>
                )}
            </section>

            <section className="bg-white p-5 rounded-2xl border border-gray-200 space-y-3">
                <h2 className="text-lg font-bold text-gray-900">O ano em três leituras</h2>
                <p className="text-sm text-gray-500">Os meses lançados entram pelo realizado; os que faltam, pelo orçamento, pela sua revisão ou pelo ritmo de até agora.</p>
                <div className="overflow-x-auto">
                    <table className="min-w-full text-sm" aria-label="Três leituras do ano">
                        <thead>
                            <tr className="border-b border-gray-200">
                                <th className="py-2 pr-3 text-left font-semibold text-gray-600"></th>
                                {colunas.map(c => <th key={c.titulo} className="py-2 px-3 text-right font-semibold text-gray-600 whitespace-nowrap">{c.titulo}</th>)}
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-100">
                            {LINHAS_DA_LEITURA.map(l => (
                                <tr key={l.id} className={clsx(l.id === 'lucroLiquido' && 'bg-gray-50 font-semibold')}>
                                    <td className="py-2 pr-3 text-gray-700 whitespace-nowrap">{l.rotulo}</td>
                                    {colunas.map(c => (
                                        <td key={c.titulo} className={clsx('py-2 px-3 text-right whitespace-nowrap', c.leitura[l.id] < 0 ? 'text-red-600' : 'text-gray-900')}>
                                            {formatCurrency(c.leitura[l.id])}
                                        </td>
                                    ))}
                                </tr>
                            ))}
                            {f.metaLucro !== null && (
                                <tr>
                                    <td className="py-2 pr-3 text-gray-700 whitespace-nowrap">Meta de lucro</td>
                                    {colunas.map(c => {
                                        const d = c.leitura.lucroLiquido - (f.metaLucro as number);
                                        return (
                                            <td key={c.titulo} className={clsx('py-2 px-3 text-right whitespace-nowrap', d >= 0 ? 'text-emerald-700' : 'text-red-600')}>
                                                {`${formatCurrency(f.metaLucro)} (${comSinal(d)})`}
                                            </td>
                                        );
                                    })}
                                </tr>
                            )}
                        </tbody>
                    </table>
                </div>
            </section>

            <section className="bg-white p-5 rounded-2xl border border-gray-200 space-y-3">
                <h2 className="text-lg font-bold text-gray-900">Rever o resto do ano</h2>
                <p className="text-sm text-gray-500">O orçamento original fica como está. Digite o que você espera agora para os meses que faltam; campo vazio usa o original.</p>
                <div className="overflow-x-auto">
                    <table className="min-w-full text-sm" aria-label="Rever o resto do ano">
                        <thead>
                            <tr className="border-b border-gray-200 text-gray-600">
                                <th className="py-2 pr-3 text-left font-semibold">Mês</th>
                                {CAMPOS.map(c => (
                                    <React.Fragment key={c.id}>
                                        <th className="py-2 px-2 text-right font-semibold whitespace-nowrap">{c.rotulo} (orçamento)</th>
                                        <th className="py-2 px-2 text-right font-semibold whitespace-nowrap">{c.revisado}</th>
                                    </React.Fragment>
                                ))}
                                <th className="py-2 pl-2"></th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-100">
                            {MONTHS.map(m => {
                                const real = realizado[m];
                                const o = orcamento[m] as LinhaDoMes;
                                const temRevisao = CAMPOS.some(c => revisado?.[c.id]?.[m] !== undefined);
                                return (
                                    <tr key={m} className={clsx(real && 'bg-gray-50')}>
                                        <th scope="row" className="py-2 pr-3 text-left font-medium text-gray-800 whitespace-nowrap">{MONTH_LABELS[m]}</th>
                                        {CAMPOS.map(c => (
                                            <React.Fragment key={c.id}>
                                                <td className="py-2 px-2 text-right text-gray-500 whitespace-nowrap">{formatCurrency(real ? real[c.id] : o[c.id])}</td>
                                                <td className="py-1 px-2 text-right">
                                                    {real ? (
                                                        <span className="text-xs text-gray-400">{c.id === 'receita' ? 'lançado' : ''}</span>
                                                    ) : (
                                                        <CurrencyInput
                                                            aria-label={`${c.revisado} de ${nomeDoMes(m)}`}
                                                            value={revisado?.[c.id]?.[m] ?? null}
                                                            onChange={v => updateOrcamentoRevisado(m, c.id, v)}
                                                            placeholder={dicaDoCampo(c.id, m, o)}
                                                            className="w-28 p-1.5 text-right border border-gray-300 rounded-lg bg-white text-gray-900"
                                                        />
                                                    )}
                                                </td>
                                            </React.Fragment>
                                        ))}
                                        <td className="py-2 pl-2 whitespace-nowrap">
                                            {!real && temRevisao && (
                                                <button
                                                    type="button"
                                                    aria-label={`Voltar ao original em ${nomeDoMes(m)}`}
                                                    onClick={() => CAMPOS.forEach(c => updateOrcamentoRevisado(m, c.id, ''))}
                                                    className="text-xs text-brand-orange font-semibold hover:underline no-print"
                                                >
                                                    Voltar ao original
                                                </button>
                                            )}
                                        </td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                </div>
            </section>
        </div>
    );
};

export default Forecast;
