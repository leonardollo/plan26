import React, { useEffect, useMemo, useRef, useState } from 'react';
import clsx from 'clsx';
import { usePlan } from '../hooks/usePlanData';
import { iaConfigurada, sugerirCanvas } from '../services/geminiService';
import type { CanvasDoNegocio as Canvas, View } from '../types';
import { BLOCOS_DO_CANVAS, canvasGuardado, LIMITE_DO_BLOCO, sugestoesDoCanvas, type BlocoDoCanvas } from '../utils/canvasDoNegocio';

// Desenho clássico no computador (5 colunas em cima, custos e receitas embaixo); no celular, um bloco por linha.
const LUGAR_NA_GRADE: Record<BlocoDoCanvas, string> = {
    parceirosPrincipais: 'md:col-span-2 md:row-span-2',
    atividadesPrincipais: 'md:col-span-2',
    recursosPrincipais: 'md:col-span-2 md:col-start-3 md:row-start-2',
    propostaDeValor: 'md:col-span-2 md:row-span-2 md:col-start-5 md:row-start-1',
    relacionamento: 'md:col-span-2 md:col-start-7 md:row-start-1',
    canais: 'md:col-span-2 md:col-start-7 md:row-start-2',
    segmentosDeClientes: 'md:col-span-2 md:row-span-2 md:col-start-9 md:row-start-1',
    estruturaDeCustos: 'md:col-span-5 md:row-start-3',
    fontesDeReceita: 'md:col-span-5 md:row-start-3',
};

const TITULO = Object.fromEntries(BLOCOS_DO_CANVAS.map(b => [b.campo, b.titulo])) as Record<BlocoDoCanvas, string>;

/**
 * Canvas do modelo de negócio: nove blocos de texto. As sugestões (do que o aluno já informou, ou da IA) só entram
 * no clique; o texto vai para a análise da IA e para o relatório. Não entra na nota estratégica.
 */
const CanvasDoNegocio: React.FC<{ onIrPara?: (v: View) => void }> = ({ onIrPara }) => {
    const { planData, anoPlano, anoBase, updateCanvas } = usePlan();
    const canvas = canvasGuardado(planData?.marketAnalysis?.canvas);
    // O campo mostra o texto como foi digitado (sem trim): senão o espaço no fim sumiria no meio da digitação.
    const digitado = (campo: BlocoDoCanvas): string => {
        const v = planData?.marketAnalysis?.canvas?.[campo];
        return typeof v === 'string' ? v : '';
    };
    const sugestoes = useMemo(() => sugestoesDoCanvas(planData), [planData]);

    const [propostas, setPropostas] = useState<Partial<Canvas>>({});
    const [pedindo, setPedindo] = useState(false);
    const [erro, setErro] = useState('');
    const [semChave, setSemChave] = useState(false);
    const geracao = useRef(0);
    // Trocar de ano descarta as propostas e a resposta que ainda estava a caminho.
    useEffect(() => {
        geracao.current += 1;
        setPropostas({}); setPedindo(false); setErro('');
    }, [anoPlano]);

    const pedirAIa = async () => {
        setErro('');
        if (!iaConfigurada(planData?.companyProfile)) { setSemChave(true); return; }
        setSemChave(false);
        const minha = ++geracao.current;
        setPedindo(true);
        setPropostas({});
        try {
            const resposta = await sugerirCanvas(planData, { anoPlano, anoBase });
            if (minha !== geracao.current) return;
            setPropostas(resposta);
            if (Object.keys(resposta).length === 0) setErro('A IA não devolveu nenhuma proposta aproveitável. Tente de novo.');
        } catch (e) {
            if (minha !== geracao.current) return;
            setErro(e instanceof Error ? e.message : 'Não foi possível pedir ajuda à IA agora.');
        } finally {
            if (minha === geracao.current) setPedindo(false);
        }
    };

    const tirar = (campos: BlocoDoCanvas[]) => setPropostas(p => {
        const resto = { ...p };
        for (const c of campos) delete resto[c];
        return resto;
    });
    const usar = (campo: BlocoDoCanvas) => {
        const texto = propostas[campo];
        if (texto) updateCanvas({ [campo]: texto });
        tirar([campo]);
    };
    // Só os blocos que estão na tela: o que a IA não devolveu (ou o aluno ignorou) fica como está.
    const usarTodas = () => {
        const campos = BLOCOS_DO_CANVAS.map(b => b.campo).filter(c => propostas[c]);
        if (campos.length) updateCanvas(Object.fromEntries(campos.map(c => [c, propostas[c]])) as Partial<Canvas>);
        tirar(campos);
    };
    const camposPropostos = BLOCOS_DO_CANVAS.map(b => b.campo).filter(c => propostas[c]);

    return (
        <section aria-label="Canvas do modelo de negócio" className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100 space-y-4 mt-6">
            <h2 className="text-xl font-bold text-gray-900 border-b pb-3">Canvas do modelo de negócio</h2>
            <div role="note" aria-label="O que você ganha com o canvas" className="rounded-xl border border-emerald-100 bg-emerald-50/60 p-3 text-sm text-gray-700 space-y-1">
                <p><strong>O que você ganha:</strong> o seu negócio inteiro numa página: para quem vende, o que entrega, como ganha dinheiro e com o que gasta.</p>
                <p><strong>O que o sistema faz com isso:</strong> usa o texto na análise da IA e no relatório. O canvas não muda a nota estratégica.</p>
            </div>
            <p className="text-sm text-gray-600">
                Quando o plano já tem a informação, o bloco mostra uma sugestão e de onde ela veio. Nada é gravado até você clicar em "Usar".
            </p>

            <div data-guia="ana-canvas-blocos" className="grid grid-cols-1 md:grid-cols-10 gap-3">
                {BLOCOS_DO_CANVAS.map(({ campo, titulo, pergunta }) => {
                    const sugestao = sugestoes[campo];
                    const id = `canvas-${campo}`;
                    return (
                        <div key={campo} className={clsx('rounded-xl border border-gray-200 bg-gray-50 p-3 flex flex-col gap-1', LUGAR_NA_GRADE[campo])}>
                            <label htmlFor={id} className="text-sm font-bold text-gray-800">{titulo}</label>
                            <p className="text-xs text-gray-500">{pergunta}</p>
                            <textarea id={id} value={digitado(campo)} maxLength={LIMITE_DO_BLOCO}
                                onChange={e => updateCanvas({ [campo]: e.target.value })}
                                className="w-full min-h-[6rem] flex-grow p-2 text-sm bg-white text-gray-900 border border-gray-200 rounded-lg focus:ring-2 focus:ring-brand-orange resize-y" />
                            {sugestao && (
                                <div role="note" aria-label={`Sugestão para ${titulo}`} className="rounded-lg border border-blue-100 bg-blue-50 p-2 text-xs text-gray-700 space-y-1">
                                    <p className="break-words"><span className="font-semibold">Sugestão:</span> {sugestao.texto}</p>
                                    <p className="text-gray-500">({sugestao.origem})</p>
                                    <button type="button" onClick={() => updateCanvas({ [campo]: sugestao.texto })}
                                        className="font-semibold text-brand-orange hover:underline">Usar</button>
                                </div>
                            )}
                        </div>
                    );
                })}
            </div>

            <div className="space-y-2">
                <button type="button" data-guia="ana-canvas-ia" onClick={pedirAIa} disabled={pedindo}
                    className="px-4 py-2 text-sm font-semibold text-white bg-brand-orange rounded-xl hover:opacity-90 disabled:bg-gray-400">
                    {pedindo ? 'Pedindo à IA...' : 'Pedir ajuda à IA para completar'}
                </button>
                {semChave && (
                    <p className="text-sm text-gray-700 bg-gray-50 border border-gray-200 rounded-lg p-3">
                        Para a IA ajudar no canvas, cole a sua chave em Configurações.{' '}
                        {onIrPara && <button type="button" onClick={() => onIrPara('settings')} className="font-semibold underline">Ir para Configurações</button>}
                    </p>
                )}
                {erro && <p role="alert" className="p-3 text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg">{erro}</p>}
            </div>

            {camposPropostos.length > 0 && (
                <div role="region" aria-label="Propostas da IA para o canvas" className="p-4 bg-orange-50 border border-orange-200 rounded-xl space-y-3">
                    <div className="flex flex-wrap gap-3 justify-between items-center">
                        <h3 className="text-base font-bold text-gray-900">Propostas da IA para o canvas</h3>
                        <button type="button" onClick={usarTodas}
                            className="px-4 py-2 text-sm font-semibold text-white bg-brand-orange rounded-xl hover:bg-orange-700">Usar todas</button>
                    </div>
                    <p className="text-sm text-gray-600">Cada proposta aparece ao lado do que está escrito hoje. Só o bloco que você aceitar muda; os outros ficam como estão.</p>
                    <ul className="space-y-3">
                        {camposPropostos.map(campo => (
                            <li key={campo} aria-label={TITULO[campo]} className="p-3 bg-white border border-gray-200 rounded-lg space-y-1">
                                <p className="font-semibold text-gray-900">{TITULO[campo]}</p>
                                {/* Texto da IA e do aluno sempre como texto puro: nunca HTML nem link. */}
                                <p className="text-sm text-gray-600 break-words whitespace-pre-line"><span className="font-medium">Hoje:</span> {canvas[campo] || 'vazio'}</p>
                                <p className="text-sm text-gray-900 break-words whitespace-pre-line"><span className="font-medium">Proposta da IA:</span> {propostas[campo]}</p>
                                <div className="flex flex-wrap gap-2 pt-1">
                                    <button type="button" onClick={() => usar(campo)}
                                        className="px-3 py-2 text-sm font-semibold text-white bg-brand-blue rounded-lg hover:opacity-90">Usar esta</button>
                                    <button type="button" onClick={() => tirar([campo])}
                                        className="px-3 py-2 text-sm font-semibold text-gray-700 bg-gray-100 rounded-lg hover:bg-gray-200">Ignorar</button>
                                </div>
                            </li>
                        ))}
                    </ul>
                </div>
            )}
        </section>
    );
};

export default CanvasDoNegocio;
