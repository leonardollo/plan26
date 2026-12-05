import React, { useState } from 'react';
import clsx from 'clsx';
import type { View } from '../../types';
import { usePlan } from '../../hooks/usePlanData';
import { progressoDoPlano } from '../../utils/trilha';
import type { EstadoDaEtapa } from '../../utils/trilha';

const TEXTO_DO_ESTADO: Record<EstadoDaEtapa, string> = { 'feita': 'Feita', 'comecada': 'Começada', 'em-branco': 'Em branco' };
const COR_DO_ESTADO: Record<EstadoDaEtapa, string> = {
    'feita': 'bg-emerald-100 text-emerald-700',
    'comecada': 'bg-amber-100 text-amber-700',
    'em-branco': 'bg-gray-100 text-gray-500',
};

/** Onde o aluno está no plano e o que fazer agora. Só lê o plano: nada aqui é gravado. */
const CartaoDaTrilha: React.FC<{ onIrPara: (view: View) => void }> = ({ onIrPara }) => {
    const { planData, goals2026, scenarios2026, taxes, anoPlano, anoBase, planoDeCliente } = usePlan();
    const [aberta, setAberta] = useState(false);
    const { feitas, total, proxima, etapas } = progressoDoPlano({ planData, goals2026, scenarios2026, taxes }, anoBase);
    const titulo = `${planoDeCliente ? 'Plano do cliente' : 'Seu plano'} ${anoPlano}`;
    const botao = 'px-4 py-2 rounded-lg text-sm font-semibold';

    return (
        <section aria-label="Trilha do plano" className="no-print bg-white p-5 sm:p-6 rounded-2xl shadow-sm border border-gray-100">
            <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
                <h2 className="text-lg font-bold text-gray-900">{titulo}</h2>
                <p className="text-sm font-medium text-gray-600">{feitas} de {total} etapas feitas</p>
            </div>
            <div
                role="progressbar" aria-label="Etapas feitas do plano" aria-valuemin={0} aria-valuemax={total} aria-valuenow={feitas}
                className="mt-3 h-2 rounded-full bg-gray-100 overflow-hidden"
            >
                <div className="h-full bg-brand-orange transition-all" style={{ width: `${(feitas / total) * 100}%` }} />
            </div>

            {proxima ? (
                <p className="mt-4 text-sm text-gray-700">
                    <span className="font-semibold">Próximo passo: {proxima.rotulo}</span> · {proxima.oQueFalta}
                </p>
            ) : (
                <p className="mt-4 text-sm font-semibold text-emerald-700">Plano completo</p>
            )}

            <div className="mt-4 flex flex-wrap items-center gap-2">
                {proxima ? (
                    <button type="button" onClick={() => onIrPara(proxima.view)} className={clsx(botao, 'bg-brand-orange text-white hover:opacity-90')}>
                        Continuar
                    </button>
                ) : null}
                {proxima?.id === 'numeros' && (
                    // Atalho: quem tem a planilha de levantamento preenchida não precisa digitar os números.
                    <button type="button" onClick={() => onIrPara('importar-levantamento')} className={clsx(botao, 'bg-gray-100 text-gray-800 hover:bg-gray-200')}>
                        Enviar o levantamento (.xlsx)
                    </button>
                )}
                {proxima ? null : (
                    <>
                        <button type="button" onClick={() => onIrPara('financial-planning')} className={clsx(botao, 'bg-brand-orange text-white hover:opacity-90')}>Ver o plano financeiro</button>
                        <button type="button" onClick={() => onIrPara('plan-summary')} className={clsx(botao, 'bg-gray-100 text-gray-800 hover:bg-gray-200')}>Ver o resumo</button>
                        <button type="button" onClick={() => onIrPara('report-generator')} className={clsx(botao, 'bg-gray-100 text-gray-800 hover:bg-gray-200')}>Gerar o relatório</button>
                    </>
                )}
                <button
                    type="button" aria-expanded={aberta} onClick={() => setAberta(v => !v)}
                    className="ml-auto text-sm font-medium text-gray-600 underline underline-offset-2 hover:text-gray-900"
                >
                    {aberta ? 'Esconder as etapas' : 'Ver as etapas'}
                </button>
            </div>

            {aberta && (
                <ol className="mt-4 divide-y divide-gray-100 border-t border-gray-100">
                    {etapas.map((etapa, i) => (
                        <li key={etapa.id} className="flex items-center justify-between gap-3 py-2.5">
                            <span className="flex items-center gap-3 min-w-0">
                                <span className="text-xs font-bold text-gray-400 w-4">{i + 1}</span>
                                <button type="button" onClick={() => onIrPara(etapa.view)} className="text-sm font-medium text-gray-800 hover:text-brand-orange text-left truncate">
                                    {etapa.rotulo}
                                </button>
                                {/* O nome no menu nem sempre é o da etapa: ajuda a achar o item na barra lateral. */}
                                {etapa.noMenu.toLowerCase() !== etapa.rotulo.toLowerCase() && (
                                    <span className="text-xs text-gray-400 truncate">no menu: {etapa.noMenu}</span>
                                )}
                            </span>
                            <span className={clsx('flex-shrink-0 text-xs font-semibold px-2 py-0.5 rounded-full', COR_DO_ESTADO[etapa.estado])}>
                                {TEXTO_DO_ESTADO[etapa.estado]}
                            </span>
                        </li>
                    ))}
                </ol>
            )}
        </section>
    );
};

export default CartaoDaTrilha;
