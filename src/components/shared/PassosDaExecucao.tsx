import React from 'react';
import clsx from 'clsx';
import type { View } from '../../types';

export type ViewDaExecucao = 'dre-comparison' | 'monthly-tracking' | 'forecast' | 'ritmo-diario';

/** Os quatro passos da execução, na ordem do menu. Os ids das telas não mudam (trilha e atalhos usam). */
export const PASSOS_DA_EXECUCAO: { numero: number; rotulo: string; view: ViewDaExecucao }[] = [
    { numero: 1, rotulo: 'Lançar o mês', view: 'dre-comparison' },
    { numero: 2, rotulo: 'Como está o ano', view: 'monthly-tracking' },
    { numero: 3, rotulo: 'Previsão de fechamento', view: 'forecast' },
    { numero: 4, rotulo: 'Ritmo por dia', view: 'ritmo-diario' },
];

/** O título da tela: igual ao rótulo do menu. */
export const tituloDoPasso = (view: ViewDaExecucao): string => {
    const p = PASSOS_DA_EXECUCAO.find(x => x.view === view)!;
    return `${p.numero}. ${p.rotulo}`;
};

/** Faixa no topo das quatro telas da execução: mostra onde a pessoa está e leva aos outros passos. */
const PassosDaExecucao: React.FC<{ atual: ViewDaExecucao; onIrPara?: (v: View) => void }> = ({ atual, onIrPara }) => (
    <nav aria-label="Passos da execução" className="no-print">
        {/* Grade de 2 no celular, 4 a partir do tablet: a faixa nunca alarga a página. */}
        <ol className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {PASSOS_DA_EXECUCAO.map(p => {
                const eAtual = p.view === atual;
                const conteudo = (
                    <>
                        <span className={clsx('flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold',
                            eAtual ? 'bg-white text-brand-orange' : 'bg-gray-100 text-gray-600')}>{p.numero}</span>
                        <span className="min-w-0 text-left text-sm font-semibold leading-tight">{p.rotulo}</span>
                    </>
                );
                const classe = clsx('flex w-full items-center gap-2 rounded-xl border px-3 py-2',
                    eAtual ? 'border-brand-orange bg-brand-orange text-white' : 'border-gray-200 bg-white text-gray-700');
                return (
                    <li key={p.view} className="min-w-0">
                        {onIrPara && !eAtual ? (
                            <button type="button" onClick={() => onIrPara(p.view)} className={clsx(classe, 'hover:bg-gray-50')}>{conteudo}</button>
                        ) : (
                            <span aria-current={eAtual ? 'step' : undefined} className={classe}>{conteudo}</span>
                        )}
                    </li>
                );
            })}
        </ol>
    </nav>
);

export default PassosDaExecucao;
