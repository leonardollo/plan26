
import React from 'react';
import { CommercialData2025, Month, MONTHS, MONTH_LABELS } from '../../types';
import { formatCurrency, formatNumber, formatPercentage } from '../../utils/formatters';
import CurrencyInput from './CurrencyInput';
import { TotalDaPlanilha, ValorDaPlanilha } from './ValorDaPlanilha';
import { usePlan } from '../../hooks/usePlanData';

interface CommercialDataSheetProps {
  data: CommercialData2025;
  onUpdate: (section: keyof CommercialData2025, metric: string, month: Month, value: string) => void;
}

const CommercialDataSheet: React.FC<CommercialDataSheetProps> = ({ data, onUpdate }) => {
    const { anoBase } = usePlan();
    
    const sumMonthlyData = (monthlyData: { [key: string]: number | undefined }) => Object.values(monthlyData || {}).reduce((sum, val) => sum + (val || 0), 0);

    const renderInputRow = (section: keyof CommercialData2025, metric: string, label: string, hint: string) => {
        const metricData = (data[section] as any)[metric] || {};
        const total = sumMonthlyData(metricData);
        return (
            <tr className="hover:bg-gray-50">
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
        const formatFn = isPercentage ? formatPercentage : formatNumber;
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

    // --- Calculations ---
    const monthlyRetention = MONTHS.map(m => {
        const total = data.clientes?.totalClientesAtivos?.[m] || 0;
        const lost = data.clientes?.clientesPerdidos?.[m] || 0;
        return total > 0 ? ((total - lost) / total) * 100 : undefined;
    });
    const totalClientesSum = sumMonthlyData(data.clientes?.totalClientesAtivos);
    const totalPerdidosSum = sumMonthlyData(data.clientes?.clientesPerdidos);
    const totalRetention = totalClientesSum > 0 ? ((totalClientesSum - totalPerdidosSum) / totalClientesSum) * 100 : 100;

    const monthlyConversion = MONTHS.map(m => {
        const leads = data.funilComercial?.leadsGerados?.[m] || 0;
        const sales = data.funilComercial?.vendasFechadas?.[m] || 0;
        return leads > 0 ? (sales / leads) * 100 : undefined;
    });
    const totalLeads = sumMonthlyData(data.funilComercial?.leadsGerados);
    const totalSales = sumMonthlyData(data.funilComercial?.vendasFechadas);
    const totalConversion = totalLeads > 0 ? (totalSales / totalLeads) * 100 : 0;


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
                    {/* CLIENTES */}
                    <tr data-guia="col-com-clientes" className="bg-orange-50"><td colSpan={14} className="p-2 font-bold text-orange-800">CLIENTES</td></tr>
                    {renderInputRow('clientes', 'totalClientesAtivos', 'Nº Total Clientes Ativos', 'Quantos clientes p/ mês')}
                    {renderInputRow('clientes', 'novosClientes', 'Nº Clientes Novos', 'Conquistados no mês')}
                    {renderInputRow('clientes', 'clientesPerdidos', 'Nº Clientes Perdidos', 'Clientes que deixaram de comprar')}
                    {renderCalculatedRow('Taxa de Retenção (%)', '(Ficaram / Total) * 100', monthlyRetention, totalRetention, true, 'col-com-retencao')}

                    {/* FUNIL COMERCIAL */}
                    <tr data-guia="col-com-funil" className="bg-blue-50"><td colSpan={14} className="p-2 font-bold text-blue-800">FUNIL COMERCIAL</td></tr>
                    {renderInputRow('funilComercial', 'leadsGerados', 'Nº Leads Gerados', 'Total de leads')}
                    {renderInputRow('funilComercial', 'leadsQualificados', 'Nº Leads Qualificados', 'Leads com fit')}
                    {renderInputRow('funilComercial', 'propostasEnviadas', 'Nº Propostas Enviadas', '')}
                    {renderInputRow('funilComercial', 'vendasFechadas', 'Nº Vendas Fechadas', '')}
                    {renderCalculatedRow('Taxa Conversão Lead->Cliente (%)', '(Vendas / Leads) * 100', monthlyConversion, totalConversion, true, 'col-com-conversao')}
                    
                    {/* PIPELINE */}
                    <tr data-guia="col-com-pipeline" className="bg-yellow-50"><td colSpan={14} className="p-2 font-bold text-yellow-800">PIPELINE</td></tr>
                    {renderInputRow('pipeline', 'pipelineAtual', 'Negócios em aberto (R$)', 'Valor das propostas ainda não fechadas')}
                    {renderInputRow('pipeline', 'ticketMedioPipeline', 'Ticket médio dos negócios em aberto (R$)', '')}
                    {renderInputRow('pipeline', 'cicloVendas', 'Ciclo de Vendas (dias)', 'Lead até fechar')}
                </tbody>
            </table>
        </div>
    );
};

export default CommercialDataSheet;
