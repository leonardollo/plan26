
import React from 'react';
import { MarketingData2025, Month, MONTHS, MONTH_LABELS, Summary2025, FinancialSheetData, CommercialData2025 } from '../../types';
import { formatCurrency, formatNumber, formatPercentage } from '../../utils/formatters';
import CurrencyInput from './CurrencyInput';
import { TotalDaPlanilha, ValorDaPlanilha } from './ValorDaPlanilha';
import { usePlan } from '../../hooks/usePlanData';
import { serieMensalSegura } from '../../utils/calculos/indicadores';

interface MarketingDataSheetProps {
  data: MarketingData2025;
  onUpdate: (section: keyof MarketingData2025, metric: string, month: Month, value: string) => void;
  summary: Summary2025;
  financialSheet: FinancialSheetData;
  commercial?: CommercialData2025;
}

const MarketingDataSheet: React.FC<MarketingDataSheetProps> = ({ data, onUpdate, summary, financialSheet, commercial }) => {
    const { anoBase } = usePlan();
    
    const sumMonthlyData = (monthlyData: { [key: string]: number | undefined } | undefined) => Object.values(monthlyData || {}).reduce((sum, val) => sum + (val || 0), 0);

    const renderInputRow = (section: keyof MarketingData2025, metric: string, label: string, hint: string, guia?: string) => {
        // A seção resultado é opcional (plano antigo não a tem) e é lida mês a mês com o leitor seguro.
        const metricData = section === 'resultado' ? serieMensalSegura((data[section] as any)?.[metric]) : (data[section] as any)?.[metric] ?? {};
        const total = sumMonthlyData(metricData);
        return (
            <tr data-guia={guia} className="hover:bg-gray-50">
                <td className="sticky left-0 bg-inherit z-10 px-2 py-1.5 align-top text-gray-800">
                    {label}
                    {hint && <div className="mt-0.5 text-[11px] font-normal italic leading-tight text-gray-500">{hint}</div>}
                </td>
                <td className="px-1 py-1.5 align-top text-right text-xs font-semibold text-gray-600"><TotalDaPlanilha valor={total} /></td>
                {MONTHS.map(month => (
                    <td key={month} className="relative h-9 p-0">
                        <CurrencyInput
                            modoPlanilha
                            value={metricData?.[month] ?? null}
                            onChange={(v) => onUpdate(section, metric, month, v)}
                            className="h-full w-full px-0.5 text-right text-xs tabular-nums border-none bg-transparent focus:absolute focus:right-0 focus:top-1/2 focus:-translate-y-1/2 focus:z-20 focus:h-8 focus:w-28 focus:bg-white focus:shadow-md focus:ring-2 focus:ring-brand-orange focus:ring-inset"
                            placeholder="0"
                        />
                    </td>
                ))}
            </tr>
        );
    };
    
    const renderCalculatedRow = (label: string, hint: string, monthlyValues: (number|undefined)[], totalValue: number, isPercentage = false, guia?: string) => {
        const formatFn = isPercentage ? (v: number | undefined) => formatPercentage(v) : (v: number | undefined) => formatCurrency(v, false);
        return (
             <tr data-guia={guia} className="bg-gray-50 font-semibold">
                <td className="sticky left-0 bg-inherit z-10 px-2 py-1.5 align-top text-gray-800">
                    {label}
                    {hint && <div className="mt-0.5 text-[11px] font-normal italic leading-tight text-gray-500">{hint}</div>}
                </td>
                <td className="px-1 py-1.5 align-top text-right text-xs text-brand-dark font-bold">{isPercentage ? formatFn(totalValue) : <TotalDaPlanilha valor={totalValue} />}</td>
                {monthlyValues.map((value, index) => (
                    <td key={MONTHS[index]} className="px-0.5 py-2 text-right text-[11px] tracking-tight tabular-nums text-gray-700 @[1150px]:text-xs @[1150px]:tracking-normal">
                        {value === undefined ? '-' : !isPercentage ? <ValorDaPlanilha valor={value} /> : formatFn(value)}
                    </td>
                ))}
            </tr>
        )
    }

     const renderPerformanceRow = (label: string, hint: string, value: number | null, monthlyValues: (number|undefined)[], formatFn: (v: number) => string, numerico = false, naoMedido = 'não medido', guia?: string) => {
        return (
             <tr data-guia={guia} className="bg-gray-50 font-semibold">
                <td className="sticky left-0 bg-inherit z-10 px-2 py-1.5 align-top text-gray-800">
                    {label}
                    {hint && <div className="mt-0.5 text-[11px] font-normal italic leading-tight text-gray-500">{hint}</div>}
                </td>
                <td className="px-1 py-1.5 align-top text-right text-xs text-brand-dark font-bold">{value === null ? <span className="font-normal text-gray-400">{naoMedido}</span> : numerico ? <TotalDaPlanilha valor={value} /> : formatFn(value)}</td>
                {MONTHS.map((month, index) => (
                    <td key={month} className="px-0.5 py-2 text-right text-[11px] tracking-tight tabular-nums text-gray-700 @[1150px]:text-xs @[1150px]:tracking-normal">
                        {monthlyValues[index] !== undefined && monthlyValues[index] !== Infinity && !isNaN(monthlyValues[index]!) ? (numerico ? <ValorDaPlanilha valor={monthlyValues[index]} /> : formatFn(monthlyValues[index]!)) : '-'}
                    </td>
                ))}
            </tr>
        )
     }

    // --- Calculations ---
    const monthlyPercentReceita = MONTHS.map(m => {
        const invest = data.investimentos.investimentoTotal[m] || 0;
        const receita = financialSheet.receitaBruta.values2025[m] || 0;
        return receita > 0 ? (invest / receita) * 100 : undefined;
    });
    const totalPercentReceita = summary.receitaBrutaTotal > 0 ? (summary.investimentoMarketingTotal / summary.receitaBrutaTotal) * 100 : 0;
    
    const monthlyClicks = data.performance?.cliques || {};
    const monthlyImpressoes = data.performance?.impressoes || {};
    const monthlyConversoes = data.performance?.conversoes || {};
    const monthlyMidiaPaga = data.investimentos.midiaPaga;

    const totalClicks = sumMonthlyData(monthlyClicks);
    const totalImpressoes = sumMonthlyData(monthlyImpressoes);
    const totalConversoes = sumMonthlyData(monthlyConversoes);
    const totalMidiaPaga = sumMonthlyData(monthlyMidiaPaga);

    const monthlyCtr = MONTHS.map(m => {
        const clicks = monthlyClicks[m] || 0;
        const impressoes = monthlyImpressoes[m] || 0;
        return impressoes > 0 ? (clicks / impressoes) * 100 : undefined;
    });
    const totalCtr = totalImpressoes > 0 ? (totalClicks / totalImpressoes) * 100 : 0;

    const monthlyCpc = MONTHS.map(m => {
        const custo = monthlyMidiaPaga[m] || 0;
        const clicks = monthlyClicks[m] || 0;
        return clicks > 0 ? custo / clicks : undefined;
    });
    const totalCpc = totalClicks > 0 ? totalMidiaPaga / totalClicks : 0;
    
    const monthlyCpa = MONTHS.map(m => {
        const custo = monthlyMidiaPaga[m] || 0;
        const conversoes = monthlyConversoes[m] || 0;
        return conversoes > 0 ? custo / conversoes : undefined;
    });
    const totalCpa = totalConversoes > 0 ? totalMidiaPaga / totalConversoes : 0;

    // Monthly Performance Calculations
    const monthlyCac = MONTHS.map(m => {
        const invest = data.investimentos.investimentoTotal[m] || 0;
        // Use data from Commercial tab if available
        const novosClientes = commercial?.clientes.novosClientes[m] || 0;
        return novosClientes > 0 ? invest / novosClientes : undefined;
    });

    const monthlyLtvCac = MONTHS.map((m, i) => {
        const cac = monthlyCac[i];
        // LTV não medido (sem base de retenção): o mês fica "-".
        if (!cac || cac === 0 || summary.ltv == null) return undefined;
        // Using average annual LTV for monthly estimation simplicity
        return summary.ltv / cac;
    });

    // ROI só com a receita que veio do marketing, informada no mês; sem ela, "-" (a receita inteira não é do marketing).
    const receitaDoMarketing = serieMensalSegura(data.resultado?.receitaDoMarketing);
    const monthlyRoi = MONTHS.map(m => {
        const invest = data.investimentos.investimentoTotal[m] || 0;
        const receita = receitaDoMarketing[m] ?? 0;
        return invest > 0 && receita > 0 ? ((receita - invest) / invest) * 100 : undefined;
    });

    return (
        <div className="@container -mx-4 sm:-mx-6 overflow-x-auto xl:overflow-x-hidden border-y border-gray-100 bg-white">
            <table className="w-full table-fixed min-w-[1100px] xl:min-w-0 text-sm">
                <thead className="bg-gray-100 text-gray-600">
                    <tr>
                        <th className="sticky left-0 bg-gray-100 z-10 w-44 px-2 py-3 text-left font-semibold">Indicador</th>
                        <th className="w-[84px] px-1 py-3 text-right text-xs font-semibold">Total {anoBase}</th>
                        {MONTHS.map(m => <th key={`25-${m}`} title={MONTH_LABELS[m]} aria-label={MONTH_LABELS[m]} className="px-0 py-3 text-center text-xs font-medium">{MONTH_LABELS[m].slice(0, 3)}</th>)}
                    </tr>
                </thead>
                <tbody className="divide-y divide-gray-200">
                    {/* INVESTIMENTOS */}
                    <tr data-guia="col-mkt-investimentos" className="bg-orange-50"><td colSpan={14} className="p-2 font-bold text-orange-800">INVESTIMENTOS</td></tr>
                    {renderInputRow('investimentos', 'investimentoTotal', 'Investimento Total (R$)', 'Gasto total marketing')}
                    {renderCalculatedRow('% da Receita', '(Invest / Receita)', monthlyPercentReceita, totalPercentReceita, true)}
                    {renderInputRow('investimentos', 'midiaPaga', 'Mídia Paga (R$)', 'Ads')}
                    {renderInputRow('investimentos', 'conteudo', 'Conteúdo (R$)', 'Blog, vídeos')}

                    {/* PERFORMANCE DE MARKETING DIGITAL */}
                    <tr data-guia="col-mkt-digital" className="bg-green-50"><td colSpan={14} className="p-2 font-bold text-green-800">PERFORMANCE DE MARKETING DIGITAL</td></tr>
                    {renderInputRow('performance', 'impressoes', 'Impressões', 'Nº de vezes que o anúncio foi visto')}
                    {renderInputRow('performance', 'cliques', 'Cliques', 'Nº de cliques nos anúncios')}
                    {renderCalculatedRow('CTR (%)', '(Cliques / Impressões)', monthlyCtr, totalCtr, true, 'col-mkt-ctr')}
                    {renderCalculatedRow('CPC (R$)', '(Custo Mídia Paga / Cliques)', monthlyCpc, totalCpc)}
                    {renderInputRow('performance', 'conversoes', 'Conversões (Leads)', 'Leads gerados via marketing')}
                    {renderCalculatedRow('CPA (R$)', '(Custo Mídia Paga / Conversões)', monthlyCpa, totalCpa)}

                    {/* PERFORMANCE GERAL */}
                    <tr data-guia="col-mkt-geral" className="bg-blue-50"><td colSpan={14} className="p-2 font-bold text-blue-800">PERFORMANCE GERAL</td></tr>
                    {renderPerformanceRow('CAC (R$)', 'Invest. Total / Novos Clientes (Comercial)', summary.cac, monthlyCac, formatCurrency, true, undefined, 'col-mkt-cac')}
                    {renderPerformanceRow('Relação LTV/CAC', 'Ideal: >3', summary.relacaoLtvCac, monthlyLtvCac, (v) => `${formatNumber(v, false)}x`)}
                    {renderInputRow('resultado', 'receitaDoMarketing', 'Receita que veio do marketing (R$)', 'Quanto da receita do mês você sabe que veio das ações de marketing. Se não sabe, deixe vazio.', 'col-mkt-receita-do-marketing')}
                    {renderPerformanceRow('ROI Marketing (%)', '(Receita do marketing − Invest) ÷ Invest', summary.roiMarketing == null ? null : summary.roiMarketing * 100, monthlyRoi, (v) => formatPercentage(v), false,
                        'não medido: informe a receita que veio do marketing em Coleta › Marketing', 'col-mkt-roi')}
                </tbody>
            </table>
        </div>
    );
};

export default MarketingDataSheet;
