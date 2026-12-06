import React from 'react';
import { usePlan } from '../../hooks/usePlanData';
import { precisaDecidir } from '../../utils/calculos/fecharAMeta';
import type { IrPara } from '../shared/ComoSeConecta';

/**
 * Faixa âmbar enquanto a meta não fecha e não há decisão válida. Só avisa: nenhuma tela é bloqueada.
 * Sem meta, sem ano base ou com a meta explicada, não aparece.
 */
const FaixaFecharAMeta: React.FC<{ onIrPara?: IrPara }> = ({ onIrPara }) => {
    const { planData, goals2026 } = usePlan();
    if (!precisaDecidir({ planData, goals2026 })) return null;
    return (
        <div role="status" className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800 no-print">
            <p className="font-semibold">A meta ainda não fecha com o que você planejou. Decida como fechar.</p>
            {onIrPara && (
                <button type="button" onClick={() => onIrPara('fechar-a-meta')} className="px-3 py-1.5 bg-brand-orange text-white text-sm font-semibold rounded-lg hover:bg-orange-600">
                    Fechar a meta
                </button>
            )}
        </div>
    );
};

export default FaixaFecharAMeta;
