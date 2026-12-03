import React from 'react';
import { usePlan } from '../../hooks/usePlanData';
import { camposEstimados, rotuloDoCampo } from '../../utils/estimativaInicial';

interface Props {
  /** Ausente na própria Coleta de Dados: a pessoa já está lá. */
  onPreencher?: () => void;
  /** Dentro do relatório: só a nota, que sai no PDF. */
  soTexto?: boolean;
}

/**
 * Enquanto houver linha estimada pelas boas-vindas, toda tela do plano diz isso: dashboard,
 * cenários e relatórios são calculados em cima dela, e sem o aviso parecem dado da empresa.
 * O aviso também é impresso (os botões somem sozinhos na impressão): o PDF é o que circula.
 */
const AvisoDeEstimativa: React.FC<Props> = ({ onPreencher, soTexto = false }) => {
  const { planData, anoBase, confirmarDadosReais, planoDeCliente } = usePlan();
  const campos = camposEstimados(planData);
  if (campos.length === 0) return null;

  const custos = campos.filter(chave => chave !== 'receitaBruta');
  const comoFoiFeito = [
    campos.includes('receitaBruta') ? 'A receita está igual nos 12 meses: é um total do ano dividido por 12.' : '',
    custos.length > 0 ? `${custos.map(rotuloDoCampo).join(' e ')}: calculado a partir de um total ou de uma margem, não lançado mês a mês.` : '',
  ].filter(Boolean).join(' ');

  if (soTexto) {
    return (
      <p className="text-xs text-amber-900 bg-amber-50 border border-amber-300 rounded-md p-3">
        <strong>Atenção: este relatório usa estimativas.</strong> Em {anoBase}, {campos.map(rotuloDoCampo).join(', ')} não
        {campos.length === 1 ? ' é dado lançado' : ' são dados lançados'} pela empresa. {comoFoiFeito}
      </p>
    );
  }

  return (
    <div role="status" className="mb-6 p-4 rounded-2xl border border-amber-300 bg-amber-50 text-sm text-amber-900">
      <p className="font-bold">Parte dos números de {anoBase} é estimativa, não dado da {planoDeCliente ? 'empresa do cliente' : 'sua empresa'}.</p>
      <p className="mt-1">
        O sistema calculou por conta própria, sem lançamento mês a mês: <strong>{campos.map(rotuloDoCampo).join(', ')}</strong>.{' '}
        {comoFoiFeito} Gráficos, cenários e relatórios feitos em cima disso são aproximações.
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        {onPreencher && (
          <button type="button" onClick={onPreencher} className="px-4 py-2 font-semibold text-white bg-brand-orange rounded-lg hover:bg-orange-600">
            Preencher os números reais
          </button>
        )}
        {/* "Esses são os meus números" é declaração do dono do plano: o admin, dentro do plano do cliente, não a faz
            por ele. Editar ou importar uma linha pelo admin conta como preencher, como qualquer outra edição dele. */}
        {!planoDeCliente && (
          <button type="button" onClick={confirmarDadosReais} className="px-4 py-2 font-semibold text-amber-900 border border-amber-400 rounded-lg hover:bg-amber-100">
            Já conferi, esses são os meus números
          </button>
        )}
      </div>
    </div>
  );
};

export default AvisoDeEstimativa;
