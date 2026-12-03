import React from 'react';
import { usePlan } from '../../hooks/usePlanData';
import { camposEstimados, rotuloDoCampo } from '../../utils/estimativaInicial';

interface Props {
  /** Ausente na própria Coleta de Dados: a pessoa já está lá. */
  onPreencher?: () => void;
}

/**
 * Enquanto houver linha estimada pelas boas-vindas, toda tela do plano diz isso: dashboard,
 * cenários e relatórios são calculados em cima dela, e sem o aviso parecem dado da empresa.
 */
const AvisoDeEstimativa: React.FC<Props> = ({ onPreencher }) => {
  const { planData, anoBase, confirmarDadosReais } = usePlan();
  const campos = camposEstimados(planData.estimativaInicial);
  if (campos.length === 0) return null;

  return (
    <div role="status" className="no-print mb-6 p-4 rounded-2xl border border-amber-300 bg-amber-50 text-sm text-amber-900">
      <p className="font-bold">Parte dos números de {anoBase} é estimativa, não dado da sua empresa.</p>
      <p className="mt-1">
        Nas boas-vindas, o sistema preencheu por conta própria: <strong>{campos.map(rotuloDoCampo).join(', ')}</strong>.
        A receita foi dividida igualmente pelos 12 meses e os custos foram calculados pela margem que você informou.
        Gráficos, cenários e relatórios feitos em cima disso são aproximações.
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        {onPreencher && (
          <button type="button" onClick={onPreencher} className="px-4 py-2 font-semibold text-white bg-brand-orange rounded-lg hover:bg-orange-600">
            Preencher os números reais
          </button>
        )}
        <button type="button" onClick={confirmarDadosReais} className="px-4 py-2 font-semibold text-amber-900 border border-amber-400 rounded-lg hover:bg-amber-100">
          Já conferi, esses são os meus números
        </button>
      </div>
    </div>
  );
};

export default AvisoDeEstimativa;
