import React from 'react';
import type { AcaoSugerida } from '../../types';
import { CAMPOS_DA_ACAO_SUGERIDA } from '../../utils/acoesSugeridas';
import { formatCurrency } from '../../utils/formatters';

/**
 * Uma ação proposta (pela IA ou montada de um texto do aluno), com todos os campos que o aceite grava e os botões
 * de adicionar e ignorar. Nada entra no Plano de Ação sem o clique em "Adicionar ao plano de ação".
 */
const CartaoDeAcaoSugerida: React.FC<{
    acao: AcaoSugerida;
    onAdicionar: () => void;
    onIgnorar: () => void;
    /** Linha opcional antes do "o quê" (por exemplo, para que resultado-chave a ação serve). */
    children?: React.ReactNode;
}> = ({ acao, onAdicionar, onIgnorar, children }) => (
    <li className="p-3 bg-white border border-gray-200 rounded-lg space-y-1 list-none">
        {children}
        {/* Texto da IA sempre como texto puro: nunca HTML nem link. */}
        <p className="font-semibold text-gray-900 break-words">{acao.what}</p>
        {/* Todos os campos que o aceite grava, com rótulo: nada escondido do aluno. */}
        {CAMPOS_DA_ACAO_SUGERIDA.filter(([campo]) => campo !== 'what').map(([campo, rotulo]) => {
            const valor = acao[campo];
            const escrito = campo === 'howMuch'
                ? (valor === null ? 'não informado' : formatCurrency(valor as number))
                : (valor ? String(valor) : 'não informado');
            return (
                <p key={campo} className="text-sm text-gray-700 break-words">
                    <span className="font-medium">{rotulo}:</span> {escrito}
                </p>
            );
        })}
        <div className="flex flex-wrap gap-2 pt-2">
            <button type="button" onClick={onAdicionar}
                className="px-3 py-2 text-sm font-semibold text-white bg-brand-blue rounded-lg hover:opacity-90">
                Adicionar ao plano de ação
            </button>
            <button type="button" onClick={onIgnorar}
                className="px-3 py-2 text-sm font-semibold text-gray-700 bg-gray-100 rounded-lg hover:bg-gray-200">
                Ignorar
            </button>
        </div>
    </li>
);

export default CartaoDeAcaoSugerida;
