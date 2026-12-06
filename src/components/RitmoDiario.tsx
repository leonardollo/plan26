import React, { useState } from 'react';
import clsx from 'clsx';
import { usePlan } from '../hooks/usePlanData';
import { MONTHS, MONTH_LABELS, View } from '../types';
import { formatCurrency, formatNumber } from '../utils/formatters';
import { resumoDoCenario } from '../utils/calculos/resumo';
import { realizadoDoMes } from '../utils/calculos/forecast';
import { entradaDaDescida } from '../utils/calculos/orcamentoPelaMeta';
import { DIAS_POR_SEMANA_PADRAO, HORAS_POR_DIA_PADRAO, calendarioSeguro, diasUteisPorMes, diasUteisRestantes } from '../utils/calculos/calendario';
import { RitmoDoMes, dividir, ritmoDoAno, ritmoDoQueFalta } from '../utils/calculos/ritmo';
import PassosDaExecucao, { tituloDoPasso } from './shared/PassosDaExecucao';

const positivo = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : null);
const nomeDoMes = (m: keyof typeof MONTH_LABELS) => MONTH_LABELS[m].toLowerCase();
const dias = (n: number) => `${n} ${n === 1 ? 'dia útil' : 'dias úteis'}`;
const dinheiro = (v: number | null) => (v === null ? '—' : formatCurrency(v));
const contagem = (v: number | null) => (v === null ? '—' : formatNumber(v));
const ORIGEM: Record<RitmoDoMes['origem'], string> = { meta: 'meta', orcamento: 'orçamento', nenhuma: 'sem meta' };

interface Props {
    onIrPara?: (v: View) => void;
    /** Só para teste: o dia de hoje. */
    hoje?: Date;
}

/** Ritmo: a meta de cada mês dividida pelos dias úteis e pelas horas de funcionamento. */
const RitmoDiario: React.FC<Props> = ({ onIrPara, hoje: hojeDoTeste }) => {
    const { planData, goals2026, scenarios2026, baseScenario, tracking2026, anoPlano } = usePlan();
    const [hoje] = useState(() => hojeDoTeste ?? new Date());
    const cal = calendarioSeguro(planData?.calendario);
    const horasPorDia = cal?.horasPorDia ?? HORAS_POR_DIA_PADRAO;
    const diasPorSemana = cal?.diasPorSemana ?? DIAS_POR_SEMANA_PADRAO;
    const diasUteis = diasUteisPorMes(anoPlano, cal);

    const projecao = scenarios2026?.[baseScenario]?.projection;
    const orcamento = resumoDoCenario(projecao).receita;
    // Só o ticket POR VENDA e a conversão lead→venda do funil (Comercial e RH). O ticket das Metas é quanto cada
    // cliente paga por mês, não o valor de uma venda; e a "taxa de conversão" das Metas não diz de quê para quê.
    const descida = entradaDaDescida({ planData, goals2026 });
    const ticket = positivo(descida.ticketMedio);
    const conversao = positivo(descida.conversaoLeadEmVendaPct);
    const vendedores = positivo(descida.vendedoresPlanejados);

    const ritmo = ritmoDoAno({
        meta: goals2026?.financeiras?.metaReceita, orcamento, diasUteis, horasPorDia,
        ticketMedio: ticket, taxaConversaoPct: conversao, vendedores,
    });

    const alvoDoAno = ritmo.reduce((s, r) => s + r.alvo, 0);
    // O "por dia" do ano divide só pelos dias úteis dos meses que têm alvo: mês sem alvo não dilui a média.
    const comAlvo = ritmo.filter(r => r.origem !== 'nenhuma');
    const diasDoAno = comAlvo.reduce((s, r) => s + r.diasUteis, 0);
    const porDiaDoAno = alvoDoAno > 0 ? dividir(alvoDoAno, diasDoAno) : null;
    const vendasDoAno = dividir(porDiaDoAno, ticket);
    const leadsDoAno = conversao === null ? null : dividir(vendasDoAno, conversao / 100);
    const total: Omit<RitmoDoMes, 'mes' | 'origem'> = {
        alvo: alvoDoAno, diasUteis: diasDoAno, porDia: porDiaDoAno,
        porHora: dividir(porDiaDoAno, horasPorDia),
        vendasPorDia: vendasDoAno,
        leadsPorDia: leadsDoAno,
        porVendedorPorDia: dividir(porDiaDoAno, vendedores),
        atendimentosPorVendedorPorDia: dividir(leadsDoAno, vendedores),
    };

    // Lista salva pode ter item nulo ou sem id (dado antigo): fica de fora, como no Forecast.
    const idsDe = (lista: unknown) => (Array.isArray(lista) ? lista : [])
        .map(i => (i as { id?: unknown } | null)?.id)
        .filter((id): id is string => typeof id === 'string' && id !== '');

    const noAnoDoPlano = hoje.getFullYear() === anoPlano;
    const mesDoCartao = noAnoDoPlano ? MONTHS[hoje.getMonth()] : MONTHS[0];
    const doCartao = ritmo.find(r => r.mes === mesDoCartao) as RitmoDoMes;

    const linkDaMeta = onIrPara && (
        <button type="button" onClick={() => onIrPara('goal-setting')} className="text-xs font-semibold text-brand-orange hover:underline no-print">
            Definir a meta
        </button>
    );

    const cartao = () => {
        const nome = nomeDoMes(mesDoCartao);
        if (doCartao.origem === 'nenhuma') {
            return <p className="text-sm text-gray-700 flex flex-wrap gap-3 items-center">{`Sem meta nem orçamento para ${nome}.`}{linkDaMeta}</p>;
        }
        if (!noAnoDoPlano) {
            return (
                <p className="text-base font-semibold text-gray-900">
                    {`${MONTH_LABELS[mesDoCartao]}: ${formatCurrency(doCartao.alvo)} em ${dias(doCartao.diasUteis)}: ${dinheiro(doCartao.porDia)} por dia.`}
                </p>
            );
        }
        const realizado = realizadoDoMes(tracking2026?.[mesDoCartao], idsDe(projecao?.customCustosVariaveis), idsDe(projecao?.customCustosFixos))?.receita ?? 0;
        const restantes = diasUteisRestantes(hoje, cal);
        const q = ritmoDoQueFalta(doCartao.alvo, realizado, restantes);
        const doQue = doCartao.origem === 'meta' ? 'meta' : 'orçamento';
        return (
            <div className="space-y-1">
                <p className="text-sm text-gray-600">{`Alvo de ${nome}: ${formatCurrency(doCartao.alvo)} (${doQue}). Realizado até agora: ${formatCurrency(realizado)}.`}</p>
                <p className={clsx('text-base font-semibold', q.falta === 0 ? 'text-emerald-700' : 'text-gray-900')}>
                    {q.falta === 0
                        ? (doCartao.origem === 'meta' ? `Meta de ${nome} já batida.` : `Orçamento de ${nome} já alcançado.`)
                        : q.porDia === null
                            ? `Faltam ${formatCurrency(q.falta)} e não há mais dias úteis em ${nome}.`
                            : `Faltam ${formatCurrency(q.falta)} em ${dias(restantes)}: ${formatCurrency(q.porDia)} por dia.`}
                </p>
            </div>
        );
    };

    const celula = 'py-2 px-2 text-right whitespace-nowrap';
    const linhaDaTabela = (rotulo: string, r: Omit<RitmoDoMes, 'mes' | 'origem'> & { origem?: RitmoDoMes['origem'] }, chave: string, destaque = false, nota?: string) => (
        <tr key={chave} className={clsx(destaque && 'bg-gray-50 font-semibold')}>
            <th scope="row" className="py-2 pr-2 text-left font-medium text-gray-800 whitespace-nowrap">{rotulo}</th>
            <td className={celula}>{r.origem === 'nenhuma' ? '—' : formatCurrency(r.alvo)}</td>
            <td className="py-2 px-2 whitespace-nowrap text-gray-600">
                {r.origem && <span>{ORIGEM[r.origem]}</span>}
                {r.origem === 'nenhuma' && <span className="ml-2">{linkDaMeta}</span>}
                {nota && <span className="font-normal text-xs">{nota}</span>}
            </td>
            <td className={celula}>{r.diasUteis}</td>
            <td className={clsx(celula, 'text-brand-blue font-semibold')}>{dinheiro(r.porDia)}</td>
            <td className={celula}>{dinheiro(r.porHora)}</td>
            <td className={celula}>{contagem(r.vendasPorDia)}</td>
            <td className={celula}>{contagem(r.leadsPorDia)}</td>
            <td className={celula}>{dinheiro(r.porVendedorPorDia)}</td>
            <td className={celula}>{contagem(r.atendimentosPorVendedorPorDia)}</td>
        </tr>
    );

    return (
        <div className="space-y-6">
            <PassosDaExecucao atual="ritmo-diario" onIrPara={onIrPara} />
            <header>
                <h1 className="text-3xl font-extrabold text-gray-900 tracking-tight">{tituloDoPasso('ritmo-diario')}</h1>
                <p className="text-gray-500 mt-2">{`Quanto a empresa precisa vender por dia útil e por hora para bater a meta de ${anoPlano}.`}</p>
                <p className="text-xs text-gray-500 mt-1 flex flex-wrap items-center gap-2">
                    <span>{`${diasPorSemana} dias por semana, ${horasPorDia.toLocaleString('pt-BR')} horas por dia, feriados nacionais descontados.`}</span>
                    {onIrPara && (
                        <button type="button" onClick={() => onIrPara('calendario-economia')} className="font-semibold text-brand-orange hover:underline no-print">
                            Ajustar no Calendário
                        </button>
                    )}
                </p>
            </header>

            <section aria-label={noAnoDoPlano ? 'Este mês' : 'Primeiro mês do plano'} className="bg-white p-5 rounded-2xl border border-gray-200 space-y-2">
                <h2 className="text-lg font-bold text-gray-900">{noAnoDoPlano ? `Este mês (${nomeDoMes(mesDoCartao)})` : 'Primeiro mês do plano'}</h2>
                {cartao()}
            </section>

            <section className="bg-white p-5 rounded-2xl border border-gray-200 space-y-3">
                <h2 className="text-lg font-bold text-gray-900">Mês a mês</h2>
                <p className="text-sm text-gray-500">Mês sem meta usa o orçamento do cenário base, e a coluna "de onde vem" diz isso.</p>
                {(ticket === null || conversao === null) && (
                    <div className="text-sm text-amber-800 bg-amber-50 border border-amber-200 rounded-lg p-3 flex flex-wrap items-center gap-3">
                        <span>Para ver vendas e leads por dia, informe o ticket por venda e a conversão no planejamento comercial.</span>
                        {vendedores !== null && <span>Sem leads por dia, não há atendimentos por vendedor.</span>}
                        {onIrPara && (
                            <button type="button" onClick={() => onIrPara('commercial-planning')} className="font-semibold text-brand-orange hover:underline no-print">
                                Informar ticket e conversão
                            </button>
                        )}
                    </div>
                )}
                {vendedores === null && (
                    <div className="text-sm text-amber-800 bg-amber-50 border border-amber-200 rounded-lg p-3 flex flex-wrap items-center gap-3">
                        <span>Para ver quanto cada vendedor precisa vender por dia, informe o time comercial.</span>
                        <span>Para ver os atendimentos por vendedor por dia, informe os vendedores em Comercial e RH.</span>
                        {onIrPara && (
                            <button type="button" onClick={() => onIrPara('commercial-planning')} className="font-semibold text-brand-orange hover:underline no-print">
                                Informar o time comercial
                            </button>
                        )}
                    </div>
                )}
                <div className="overflow-x-auto">
                    <table className="min-w-full text-xs sm:text-sm" aria-label="Ritmo de cada mês">
                        <thead>
                            <tr className="border-b border-gray-200 text-gray-600">
                                <th className="py-2 pr-2 text-left font-semibold">Mês</th>
                                <th className="py-2 px-2 text-right font-semibold">Alvo</th>
                                <th className="py-2 px-2 text-left font-semibold">De onde vem</th>
                                <th className="py-2 px-2 text-right font-semibold">Dias úteis</th>
                                <th className="py-2 px-2 text-right font-semibold">Por dia</th>
                                <th className="py-2 px-2 text-right font-semibold">Por hora</th>
                                <th className="py-2 px-2 text-right font-semibold">Vendas por dia</th>
                                <th className="py-2 px-2 text-right font-semibold">Leads por dia</th>
                                <th className="py-2 px-2 text-right font-semibold">Por vendedor por dia</th>
                                <th className="py-2 px-2 text-right font-semibold">Atendimentos por vendedor por dia</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-100">
                            {ritmo.map(r => linhaDaTabela(MONTH_LABELS[r.mes], r, r.mes))}
                            {linhaDaTabela('Ano', total, 'ano', true, comAlvo.length < 12 ? `${comAlvo.length} de 12 meses com alvo` : undefined)}
                        </tbody>
                    </table>
                </div>
            </section>
        </div>
    );
};

export default RitmoDiario;
