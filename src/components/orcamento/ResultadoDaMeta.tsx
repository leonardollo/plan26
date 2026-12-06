import React from 'react';
import clsx from 'clsx';
import { usePlan } from '../../hooks/usePlanData';
import { formatCurrency } from '../../utils/formatters';
import { entradaDaPonte, ponteDaMeta } from '../../utils/calculos/orcamentoPelaMeta';
import { casoDaMeta, precisaDecidir } from '../../utils/calculos/fecharAMeta';
import type { IrPara } from '../shared/ComoSeConecta';

/**
 * Uma linha com o resultado do quadro "De onde vem a receita" (que mora em Fechar a meta) e o atalho para lá.
 * `comFaixa`: a tela também mostra a FaixaFecharAMeta; quando ela aparece, o botão fica só nela.
 */
const ResultadoDaMeta: React.FC<{ onIrPara?: IrPara; comFaixa?: boolean }> = ({ onIrPara, comFaixa = false }) => {
    const { planData, goals2026, anoBase } = usePlan();
    const ponte = ponteDaMeta(entradaDaPonte({ planData, goals2026 }));
    const caso = casoDaMeta(ponte);
    const texto = {
        'sem-meta': 'Falta a meta de receita, em Metas e Objetivos.',
        'sem-historico': `Não há receita de ${anoBase} para comparar. A receita do orçamento é a própria meta.`,
        explicada: 'A meta está explicada.',
        passa: `A soma passa da meta em ${formatCurrency(-ponte.faltaExplicar)}.`,
        falta: `Faltam ${formatCurrency(ponte.faltaExplicar)} para a meta.`,
    }[caso];
    return (
        <section
            aria-label="Resultado da meta"
            className={clsx('flex flex-wrap items-center justify-between gap-3 rounded-2xl border p-4 text-sm',
                caso === 'explicada' ? 'bg-emerald-50 border-emerald-200 text-emerald-800' : 'bg-amber-50 border-amber-200 text-amber-800')}
        >
            <p className="font-semibold">{texto}</p>
            {onIrPara && !(comFaixa && precisaDecidir({ planData, goals2026 })) && (
                <button type="button" onClick={() => onIrPara('fechar-a-meta')} className="px-3 py-1.5 bg-brand-orange text-white text-sm font-semibold rounded-lg hover:bg-orange-600 no-print">
                    Fechar a meta
                </button>
            )}
        </section>
    );
};

export default ResultadoDaMeta;
