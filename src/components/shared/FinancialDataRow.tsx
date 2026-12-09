
import React, { useState, useEffect } from 'react';
import { MONTHS, Month, MonthlyData } from '../../types';
import { formatPercentage } from '../../utils/formatters';
import CurrencyInput from './CurrencyInput';
import { ValorDaPlanilha, TotalDaPlanilha } from './ValorDaPlanilha';
import { usePlan } from '../../hooks/usePlanData';

const DistributeButton: React.FC<{
    total: number;
    onDistribute: (newValues: MonthlyData) => void;
    referenceData?: MonthlyData;
}> = ({ total, onDistribute, referenceData }) => {
    const { anoBase } = usePlan();
    const [isOpen, setIsOpen] = useState(false);

    const handleDistribute = (method: 'linear' | 'seasonal' | 'progressive') => {
        // Sem dados do ano de referência não há o que distribuir: sair antes evita gravar {} e apagar os 12 meses.
        if (method === 'seasonal' && !referenceData) return;
        const newValues: MonthlyData = {};
        if (method === 'linear') {
            const monthlyValue = total / 12;
            MONTHS.forEach(m => { newValues[m] = monthlyValue; });
        } else if (method === 'progressive') {
            const base = total * 2 / (12 * (12 + 1));
            MONTHS.forEach((m, i) => { newValues[m] = base * (i + 1); });
        } else if (method === 'seasonal' && referenceData) {
            const refTotal = Object.values(referenceData).reduce<number>((s, v) => s + (Number(v) || 0), 0);
            if (refTotal > 0) {
                MONTHS.forEach(m => {
                    const seasonality = (Number(referenceData[m]) || 0) / refTotal;
                    newValues[m] = total * seasonality;
                });
            } else {
                 const monthlyValue = total / 12;
                 MONTHS.forEach(m => { newValues[m] = monthlyValue; });
            }
        }
        onDistribute(newValues);
        setIsOpen(false);
    };

    return (
        <div className="relative inline-block text-left">
            {/* tabIndex -1: o Tab corre só pelos meses, de um campo para o seguinte. */}
            <button type="button" tabIndex={-1} onClick={() => setIsOpen(!isOpen)} className="text-xs text-brand-orange hover:underline">
                Distribuir
            </button>
            {isOpen && (
                <div className="origin-top-right absolute right-0 mt-2 w-56 rounded-md shadow-lg bg-white ring-1 ring-black ring-opacity-5 focus:outline-none z-20">
                    <div className="py-1" role="menu" aria-orientation="vertical">
                        <a href="#" tabIndex={-1} onClick={(e) => { e.preventDefault(); handleDistribute('linear'); }} className="block px-4 py-2 text-sm text-gray-700 hover:bg-gray-100">Linear (Igualmente)</a>
                        <a href="#" tabIndex={-1} onClick={(e) => { e.preventDefault(); handleDistribute('progressive'); }} className="block px-4 py-2 text-sm text-gray-700 hover:bg-gray-100">Crescente</a>
                        <a href="#" tabIndex={-1} onClick={(e) => { e.preventDefault(); handleDistribute('seasonal'); }} aria-disabled={!referenceData} className={`block px-4 py-2 text-sm ${!referenceData ? 'text-gray-400 cursor-not-allowed' : 'text-gray-700 hover:bg-gray-100'}`} title={!referenceData ? 'Dados de referência não disponíveis' : ''}>Baseado em {anoBase}</a>
                    </div>
                </div>
            )}
        </div>
    );
};

export type FinancialDataRowProps = {
    label: string;
    hint?: string;
    rowData?: { values: MonthlyData }; 
    onUpdate?: (month: Month, value: string) => void;
    onUpdateAll?: (newValues: MonthlyData) => void;
    onUpdateName?: (newName: string) => void;
    onUpdateHint?: (newHint: string) => void;
    onRemove?: () => void;
    isCustom?: boolean;
    isTotal?: boolean;
    isPercentage?: boolean;
    calculatedValue?: number;
    seasonalReference?: MonthlyData;
    actionButton?: React.ReactNode;
    /** Identifica o campo de nome da linha personalizada, para o foco ir até ele quando a linha é criada. */
    grupoDaLinha?: string;
    /** Marca a linha para o guia de preenchimento (vira `data-guia` no <tr>). */
    guia?: string;
};

const FinancialDataRow: React.FC<FinancialDataRowProps> = ({
    label, hint, rowData, onUpdate, onUpdateAll, onUpdateName, onUpdateHint, onRemove, isCustom = false,
    isTotal = false, isPercentage = false, calculatedValue, seasonalReference, actionButton, grupoDaLinha, guia
}) => {
    const [showZeroAlert, setShowZeroAlert] = useState(false);

    const values = rowData?.values || {};
    const total = calculatedValue !== undefined ? calculatedValue : (rowData ? Object.values(values).reduce((sum: number, m) => sum + (Number(m) || 0), 0) : 0);

    useEffect(() => {
        if (!isTotal && rowData && total > 0 && label.toLowerCase().includes('receita')) {
            const vals = Object.values(values);
            const hasNonZeros = vals.some(v => Number(v) > 0);
            const hasZeros = vals.some(v => v === 0 || v === null);
            setShowZeroAlert(hasZeros && hasNonZeros);
        } else {
            setShowZeroAlert(false);
        }
    }, [rowData, isTotal, total, label, values]);



    return (
        <>
        <tr data-guia={guia} className={isTotal ? 'bg-gray-50 font-semibold' : 'hover:bg-gray-50'}>
            {/* Rótulo + dica embaixo (a antiga coluna "Instruções" virou esta linha pequena, para o ano caber na tela) */}
            <td className="sticky left-0 bg-inherit z-10 px-2 py-1.5 align-top text-gray-800">
                {isCustom && onUpdateName && onRemove ? (
                     <div className="flex items-center">
                        <input
                            type="text"
                            tabIndex={-1}
                            data-nome-linha={grupoDaLinha}
                            value={label}
                            onChange={(e) => onUpdateName(e.target.value)}
                            className="w-full bg-transparent border-b border-transparent focus:border-brand-orange focus:outline-none"
                        />
                        <button type="button" tabIndex={-1} onClick={onRemove} className="ml-2 text-red-400 hover:text-red-600" aria-label="Remover linha">&times;</button>
                     </div>
                ) : (
                    label
                )}
                {isCustom && onUpdateHint ? (
                    <input
                        type="text"
                        tabIndex={-1}
                        value={hint || ''}
                        onChange={(e) => onUpdateHint(e.target.value)}
                        placeholder="Descreva este item..."
                        className="mt-0.5 w-full bg-transparent border-b border-dashed border-gray-300 focus:border-brand-orange focus:outline-none text-[11px] font-normal italic text-gray-500 placeholder-gray-300"
                    />
                ) : (
                    hint && <div className="mt-0.5 text-[11px] font-normal italic leading-tight text-gray-500">{hint}</div>
                )}
                {actionButton}
            </td>

             {/* Total */}
            <td className={`px-0.5 py-1.5 align-top text-right text-xs ${isTotal ? 'text-brand-dark font-bold' : 'text-gray-600'}`}>
                <div className="flex flex-col items-end">
                    {isPercentage ? <span>{formatPercentage(total)}</span> : <TotalDaPlanilha valor={total} />}
                    {!isTotal && onUpdateAll && (
                        <DistributeButton 
                            total={total}
                            onDistribute={onUpdateAll}
                            referenceData={seasonalReference}
                        />
                    )}
                </div>
            </td>
            
            {/* Monthly Inputs/Values */}
            {MONTHS.map(month => (
                <td key={month} className="relative h-9 p-0">
                    {onUpdate && !isTotal && rowData ? (
                        // Em foco o campo cresce por cima dos vizinhos, para valor grande caber enquanto se digita.
                        <CurrencyInput
                            modoPlanilha
                            data-mes={month}
                            value={values?.[month] ?? null}
                            onChange={(v) => onUpdate(month, v)}
                            className="h-full w-full px-0.5 text-right text-xs tabular-nums border-none bg-transparent focus:absolute focus:right-0 focus:top-1/2 focus:-translate-y-1/2 focus:z-20 focus:h-8 focus:w-28 focus:bg-white focus:shadow-md focus:ring-2 focus:ring-brand-orange focus:ring-inset"
                            placeholder="0"
                        />
                    ) : (
                         <span className="block px-0.5 py-2 text-right text-[11px] tracking-tight text-gray-700 @[1150px]:text-xs @[1150px]:tracking-normal">
                            {isPercentage
                                ? (values?.[month] !== undefined && values?.[month] !== null ? formatPercentage(values[month]!) : '-')
                                : <ValorDaPlanilha valor={values?.[month]} />}
                        </span>
                    ) }
                </td>
            ))}
        </tr>
         {showZeroAlert && (
                <tr className="bg-yellow-50 text-yellow-800 text-xs text-center">
                    <td colSpan={14} className="py-1 px-3">
                        Atenção: Você tem meses sem receita. Isso está correto?
                        <button type="button" tabIndex={-1} onClick={() => setShowZeroAlert(false)} className="ml-4 font-bold hover:underline">Sim</button>
                        <span className="mx-2">|</span>
                        {onUpdateAll && <DistributeButton total={total} onDistribute={onUpdateAll} referenceData={seasonalReference} />}
                    </td>
                </tr>
            )}
        </>
    );
};

export default FinancialDataRow;
