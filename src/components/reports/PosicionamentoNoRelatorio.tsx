import React from 'react';
import type { BlueOceanFourActions, BowmanClockProduct } from '../../types';
import { posicaoNoBowman } from '../../utils/calculos/bowman';
import { BLOCOS_DO_CANVAS, canvasGuardado } from '../../utils/canvasDoNegocio';

// Tabelas simples do relatório: o texto do aluno sai como texto (React escapa), nunca como HTML ou link.

const ROTULOS_DAS_QUATRO_ACOES: readonly (readonly [keyof BlueOceanFourActions, string])[] = [
    ['eliminate', 'Eliminar'], ['reduce', 'Reduzir'], ['raise', 'Elevar'], ['create', 'Criar'],
];

const celula = 'py-2 px-3 text-left align-top';

/** As quatro ações do Oceano Azul que têm texto; sem nenhuma, nada aparece. */
export const QuatroAcoesNoRelatorio: React.FC<{ acoes?: Partial<BlueOceanFourActions> | null }> = ({ acoes }) => {
    const linhas = ROTULOS_DAS_QUATRO_ACOES
        .map(([campo, rotulo]) => [rotulo, typeof acoes?.[campo] === 'string' ? acoes[campo]!.trim() : ''] as const)
        .filter(([, texto]) => texto !== '');
    if (!linhas.length) return null;
    return (
        <div className="mt-8">
            <h3 className="text-lg font-bold text-gray-800 mb-3">Oceano Azul: as quatro ações</h3>
            <table aria-label="Oceano Azul: as quatro ações" className="w-full text-sm border-collapse">
                <thead>
                    <tr className="bg-gray-800 text-white"><th className={celula}>Ação</th><th className={celula}>O que fazer</th></tr>
                </thead>
                <tbody>
                    {linhas.map(([rotulo, texto]) => (
                        <tr key={rotulo} className="border-b border-gray-200">
                            <td className={`${celula} font-semibold text-gray-800`}>{rotulo}</td>
                            <td className={`${celula} text-gray-700 whitespace-pre-line break-words`}>{texto}</td>
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    );
};

/** O canvas do modelo de negócio: só os blocos com texto (cortados como gravados); vazio, nada aparece. */
export const CanvasNoRelatorio: React.FC<{ canvas?: unknown }> = ({ canvas }) => {
    const c = canvasGuardado(canvas);
    const linhas = BLOCOS_DO_CANVAS.filter(b => c[b.campo] !== '');
    if (!linhas.length) return null;
    return (
        <div className="mt-8">
            <h3 className="text-lg font-bold text-gray-800 mb-3">Canvas do modelo de negócio</h3>
            <table aria-label="Canvas do modelo de negócio" className="w-full text-sm border-collapse">
                <thead>
                    <tr className="bg-gray-800 text-white"><th className={celula}>Bloco</th><th className={celula}>O que o dono escreveu</th></tr>
                </thead>
                <tbody>
                    {linhas.map(b => (
                        <tr key={b.campo} className="border-b border-gray-200">
                            <td className={`${celula} font-semibold text-gray-800`}>{b.titulo}</td>
                            <td className={`${celula} text-gray-700 whitespace-pre-line break-words`}>{c[b.campo]}</td>
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    );
};

/** Os produtos do Relógio de Bowman com nome: preço, valor e a posição pela mesma regra da tela. */
export const BowmanNoRelatorio: React.FC<{ produtos?: BowmanClockProduct[] | null }> = ({ produtos }) => {
    const lista = (Array.isArray(produtos) ? produtos : [])
        .filter(p => p && typeof p.name === 'string' && p.name.trim() !== '');
    if (!lista.length) return null;
    const nota = (v: number | null | undefined) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? String(v).replace('.', ',') : '-');
    return (
        <div className="mt-8">
            <h3 className="text-lg font-bold text-gray-800 mb-3">Relógio de Bowman</h3>
            <table aria-label="Relógio de Bowman" className="w-full text-sm border-collapse">
                <thead>
                    <tr className="bg-gray-800 text-white">
                        <th className={celula}>Produto</th><th className={celula}>Preço (1 a 5)</th>
                        <th className={celula}>Valor percebido (1 a 5)</th><th className={celula}>Posição</th>
                    </tr>
                </thead>
                <tbody>
                    {lista.map(p => {
                        const posicao = posicaoNoBowman(Number(p.priceLevel) || 0, Number(p.perceivedValue) || 0);
                        return (
                            <tr key={p.id} className="border-b border-gray-200">
                                <td className={`${celula} font-medium text-gray-800 break-words`}>{p.name}</td>
                                <td className={celula}>{nota(p.priceLevel)}</td>
                                <td className={celula}>{nota(p.perceivedValue)}</td>
                                <td className={celula}>{posicao.posicao === 0 ? 'falta preço ou valor' : `${posicao.posicao}. ${posicao.nome}`}</td>
                            </tr>
                        );
                    })}
                </tbody>
            </table>
        </div>
    );
};
