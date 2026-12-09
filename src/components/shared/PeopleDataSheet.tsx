
import React from 'react';
import { PeopleData2025, Month, MONTHS, MONTH_LABELS } from '../../types';
import { formatCurrency, formatNumber, formatPercentage } from '../../utils/formatters';
import CurrencyInput from './CurrencyInput';
import { TotalDaPlanilha, ValorDaPlanilha } from './ValorDaPlanilha';
import { usePlan } from '../../hooks/usePlanData';

interface PeopleDataSheetProps {
  data: PeopleData2025;
  onUpdate: (section: keyof PeopleData2025, metric: string, month: Month, value: string) => void;
}

const PeopleDataSheet: React.FC<PeopleDataSheetProps> = ({ data, onUpdate }) => {
    const { anoBase } = usePlan();
    
    const sumMonthlyData = (monthlyData: { [key: string]: number | undefined }) => Object.values(monthlyData || {}).reduce((sum, val) => sum + (val || 0), 0);
    
    const getLastFilledValue = (monthlyData: { [key: string]: number | undefined }) => {
        // Look from December backwards to find the first non-null/non-undefined value
        for (let i = MONTHS.length - 1; i >= 0; i--) {
            const m = MONTHS[i];
            if (monthlyData && monthlyData[m] !== undefined && monthlyData[m] !== null && monthlyData[m] !== 0) {
                return monthlyData[m] || 0;
            }
        }
        // Fallback to December if everything is zero or return 0
        return monthlyData?.['dez'] || 0;
    };

    const avgMonthlyData = (monthlyData: { [key: string]: number | undefined }) => {
        const values = Object.values(monthlyData || {}).filter(v => v !== undefined);
        return values.length > 0 ? sumMonthlyData(monthlyData) / values.length : 0;
    }

    const renderInputRow = (section: keyof PeopleData2025, metric: string, label: string, hint: string) => {
        const metricData = (data[section] as any)[metric] || {};
        
        // LOGIC FIX: If it's the total headcount, use the last value. Otherwise, use sum.
        const isStockMetric = metric === 'totalColaboradores';
        const total = isStockMetric ? getLastFilledValue(metricData) : sumMonthlyData(metricData);
        
        return (
            <tr className="hover:bg-gray-50">
                <td className="sticky left-0 bg-inherit z-10 px-2 py-1.5 align-top text-gray-800">
                    {label}
                    {hint && <div className="mt-0.5 text-[11px] font-normal italic leading-tight text-gray-500">{hint}</div>}
                </td>
                <td className="px-1 py-1.5 align-top text-right text-xs font-semibold text-brand-dark bg-gray-50">
                    <div className="flex flex-col items-end">
                        <TotalDaPlanilha valor={total} />
                        {isStockMetric && <span className="text-[10px] text-gray-400 font-normal">(Fechamento)</span>}
                    </div>
                </td>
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
    
    const renderCalculatedRow = (label: string, hint: string, monthlyValues: (number|undefined)[], totalValue: number, formatFn: (v: number | undefined) => string = formatNumber, numerico = false, guia?: string) => {
        return (
             <tr data-guia={guia} className="bg-gray-50 font-semibold">
                <td className="sticky left-0 bg-inherit z-10 px-2 py-1.5 align-top text-gray-800">
                    {label}
                    {hint && <div className="mt-0.5 text-[11px] font-normal italic leading-tight text-gray-500">{hint}</div>}
                </td>
                <td className="px-1 py-1.5 align-top text-right text-xs text-brand-dark font-bold">{numerico ? <TotalDaPlanilha valor={totalValue} /> : formatFn(totalValue)}</td>
                {monthlyValues.map((value, index) => (
                    <td key={MONTHS[index]} className="px-0.5 py-2 text-right text-[11px] tracking-tight tabular-nums text-gray-700 @[1150px]:text-xs @[1150px]:tracking-normal">
                        {value === undefined ? '-' : numerico ? <ValorDaPlanilha valor={value} /> : formatFn(value)}
                    </td>
                ))}
            </tr>
        )
    }

    // --- Calculations ---
    const monthlyTurnover = MONTHS.map(m => {
        const headcount = data.headcount?.totalColaboradores?.[m] || 0;
        const desligamentos = (data.headcount?.desligamentosVoluntarios?.[m] || 0) + (data.headcount?.desligamentosInvoluntarios?.[m] || 0);
        return headcount > 0 ? (desligamentos / headcount) * 100 : undefined;
    });
    const totalDesligamentos = sumMonthlyData(data.headcount?.desligamentosVoluntarios) + sumMonthlyData(data.headcount?.desligamentosInvoluntarios);
    const avgHeadcount = avgMonthlyData(data.headcount?.totalColaboradores);
    const totalTurnover = avgHeadcount > 0 ? (totalDesligamentos / avgHeadcount) * 100 : 0;
    
    const monthlySalarioMedio = MONTHS.map(m => {
        const folha = data.custos?.folhaTotalAnual?.[m] || 0;
        const headcount = data.headcount?.totalColaboradores?.[m] || 0;
        return headcount > 0 ? folha / headcount : undefined;
    });
    const totalFolha = sumMonthlyData(data.custos?.folhaTotalAnual);
    const totalSalarioMedio = avgHeadcount > 0 ? totalFolha / avgHeadcount / 12 : 0;
    
    const monthlyCustoColaborador = MONTHS.map(m => {
        const folha = data.custos?.folhaTotalAnual?.[m] || 0;
        const headcount = data.headcount?.totalColaboradores?.[m] || 0;
        return headcount > 0 ? folha / headcount : undefined;
    });
    const totalCustoColaboradorAno = avgHeadcount > 0 ? totalFolha / avgHeadcount : 0;

    const monthlyRoiTreinamento = MONTHS.map(m => {
        const ganho = data.treinamento?.ganhoTreinamento?.[m] || 0;
        const investimento = data.treinamento?.investimentoTD?.[m] || 0;
        return investimento > 0 ? (ganho / investimento) * 100 : undefined;
    });
    const totalInvestimento = sumMonthlyData(data.treinamento?.investimentoTD);
    const totalGanho = sumMonthlyData(data.treinamento?.ganhoTreinamento);
    const totalRoi = totalInvestimento > 0 ? (totalGanho / totalInvestimento) * 100 : 0;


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
                    {/* HEADCOUNT */}
                    <tr data-guia="col-pes-headcount" className="bg-orange-50"><td colSpan={14} className="p-2 font-bold text-orange-800">HEADCOUNT</td></tr>
                    {renderInputRow('headcount', 'totalColaboradores', 'Nº Total Colaboradores', 'Ponto final do mês (Dezembro no Total)')}
                    {renderInputRow('headcount', 'contratações', 'Nº Contratações', 'Entraram no ano')}
                    {renderInputRow('headcount', 'desligamentosVoluntarios', 'Nº Desligamentos Voluntários', 'Pediram para sair')}
                    {renderInputRow('headcount', 'desligamentosInvoluntarios', 'Nº Desligamentos Involuntários', 'Foram desligados')}
                    {renderCalculatedRow('Taxa Turnover (%)', '(Total de desligamentos ÷ média de pessoas)', monthlyTurnover, totalTurnover, (v) => formatPercentage(v), false, 'col-pes-turnover')}

                    {/* CUSTOS */}
                    <tr data-guia="col-pes-custos" className="bg-blue-50"><td colSpan={14} className="p-2 font-bold text-blue-800">CUSTOS</td></tr>
                    {renderInputRow('custos', 'folhaTotalAnual', 'Folha Total Anual (R$)', 'Salários + Encargos')}
                    {renderCalculatedRow('Salário Médio Mensal (R$)', 'Folha ÷ média de pessoas', monthlySalarioMedio, totalSalarioMedio, (v) => formatCurrency(v), true, 'col-pes-salario-medio')}
                    {renderCalculatedRow('Custo/Colaborador/Ano (R$)', 'Folha total ÷ média de pessoas', monthlyCustoColaborador, totalCustoColaboradorAno, (v) => formatCurrency(v), true)}
                    
                    {/* TREINAMENTO */}
                    <tr data-guia="col-pes-treinamento" className="bg-yellow-50"><td colSpan={14} className="p-2 font-bold text-yellow-800">TREINAMENTO</td></tr>
                    {renderInputRow('treinamento', 'investimentoTD', 'Investimento T&D (R$)', 'Treinamentos')}
                    {renderInputRow('treinamento', 'horasTreinamento', 'Horas de Treinamento', 'Total horas')}
                    {renderInputRow('treinamento', 'ganhoTreinamento', 'Ganho/Resultado do T&D (R$)', 'Ganhos gerados pelo investimento')}
                    {renderCalculatedRow('ROI Treinamento', '(Ganho / Investimento) * 100', monthlyRoiTreinamento, totalRoi, (v) => formatPercentage(v), false, 'col-pes-roi-treinamento')}
                    
                    {/* CLIMA */}
                    <tr data-guia="col-pes-clima" className="bg-green-50"><td colSpan={14} className="p-2 font-bold text-green-800">CLIMA</td></tr>
                    {renderInputRow('clima', 'taxaAbsenteismo', 'Taxa Absenteísmo (%)', '% faltas')}
                    {renderInputRow('clima', 'eNPS', 'eNPS', 'Satisfação equipe')}
                </tbody>
            </table>
        </div>
    );
};

export default PeopleDataSheet;
