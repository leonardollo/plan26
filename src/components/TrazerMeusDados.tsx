import React, { useRef, useState } from 'react';
import { usePlan } from '../hooks/usePlanData';
import ImportarLevantamento from './ImportarLevantamento';
import PasteDataModal from './shared/PasteDataModal';
import type { IrPara } from './shared/ComoSeConecta';

/**
 * Trazer meus dados: a única porta de entrada para as três importações.
 *
 * Cada caminho continua o mesmo de antes (mesmas funções, mesma prévia); esta tela só explica qual usar.
 * A planilha de levantamento é enviada aqui mesmo, logo abaixo dos cartões.
 */

interface Caminho {
  nome: string;
  oQueE: string;
  quandoUsar: string;
  oQuePreenche: string;
  botao: string;
  recomendado?: boolean;
  /** Marca do cartão para o guia de preenchimento. */
  guia: string;
}

const CAMINHOS: Caminho[] = [
  {
    nome: 'Planilha de levantamento (Excel)',
    oQueE: 'A planilha de 9 abas que você baixa aqui, preenche e envia.',
    quandoUsar: 'Quando dá para juntar os números do ano com calma. É o caminho mais completo.',
    oQuePreenche: 'A Coleta de Dados inteira, os impostos e as metas.',
    botao: 'Enviar a planilha',
    guia: 'trz-cartao-planilha',
    recomendado: true,
  },
  {
    nome: 'Respostas do Diagnóstico',
    oQueE: 'O formulário de diagnóstico que você respondeu no site.',
    quandoUsar: 'Quando você já respondeu o diagnóstico e tem o link dele.',
    oQuePreenche: 'Números do ano (parte deles estimada), portfólio, concorrência, SWOT, metas e plano de ação.',
    botao: 'Abrir o Diagnóstico',
    guia: 'trz-cartao-diagnostico',
  },
  {
    nome: 'Colar números do Excel',
    oQueE: 'Para quem tem só a tabela financeira em outra planilha: copia e cola.',
    quandoUsar: 'Quando você não vai usar a planilha de levantamento, mas tem o financeiro mês a mês.',
    oQuePreenche: 'Só os Dados Financeiros da Coleta.',
    botao: 'Colar números',
    guia: 'trz-cartao-colar',
  },
];

const TrazerMeusDados: React.FC<{ onIrPara?: IrPara }> = ({ onIrPara }) => {
  const { planData, anoBase, importarPlanilhaFinanceira } = usePlan();
  const [colarAberto, setColarAberto] = useState(false);
  const [avisoDoColar, setAvisoDoColar] = useState('');
  const envioRef = useRef<HTMLDivElement>(null);

  const acoes: (() => void)[] = [
    () => envioRef.current?.scrollIntoView?.({ behavior: 'smooth', block: 'start' }),
    () => onIrPara?.('import-dpe'),
    () => setColarAberto(true),
  ];

  return (
    <div className="space-y-6">
      <div data-guia="trz-intro">
        <h1 className="text-3xl font-bold text-brand-dark">Trazer meus dados</h1>
        <p className="text-gray-500 mt-1">
          Três jeitos de trazer os números de {anoBase} para o plano sem digitar tudo. Escolha o que você tem em mãos.
          Nenhum deles grava nada antes de você conferir.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {CAMINHOS.map((c, i) => (
          <section
            key={c.nome}
            data-guia={c.guia}
            aria-label={c.nome}
            className={`flex flex-col bg-white p-5 rounded-xl shadow-sm border ${c.recomendado ? 'border-brand-orange' : 'border-gray-200'}`}
          >
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-lg font-bold text-brand-dark">{c.nome}</h2>
              {c.recomendado && (
                <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-orange-100 text-brand-orange">Recomendada</span>
              )}
            </div>
            <dl className="mt-3 space-y-2 text-sm flex-1">
              <div>
                <dt className="font-semibold text-gray-700">O que é</dt>
                <dd className="text-gray-600">{c.oQueE}</dd>
              </div>
              <div>
                <dt className="font-semibold text-gray-700">Quando usar</dt>
                <dd className="text-gray-600">{c.quandoUsar}</dd>
              </div>
              <div>
                <dt className="font-semibold text-gray-700">O que preenche</dt>
                <dd className="text-gray-600">{c.oQuePreenche}</dd>
              </div>
            </dl>
            <button
              type="button"
              onClick={acoes[i]}
              className={`mt-4 px-4 py-2.5 rounded-lg text-sm font-semibold transition-colors ${
                c.recomendado ? 'bg-brand-orange text-white hover:bg-orange-600' : 'bg-white border border-gray-300 text-gray-800 hover:bg-gray-50'
              }`}
            >
              {c.botao}
            </button>
          </section>
        ))}
      </div>

      {avisoDoColar && (
        <div role="status" className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-xl border border-green-200 bg-green-50 text-sm text-green-900">
          <span>{avisoDoColar} Confira os totais na Coleta de Dados.</span>
          <span className="flex gap-3">
            {onIrPara && (
              <button type="button" onClick={() => onIrPara('data-collection')} className="font-semibold hover:underline">
                Ir para a Coleta de Dados
              </button>
            )}
            <button type="button" onClick={() => setAvisoDoColar('')} className="font-semibold hover:underline">Fechar</button>
          </span>
        </div>
      )}

      <div ref={envioRef} className="scroll-mt-6">
        <ImportarLevantamento onIrPara={onIrPara} />
      </div>

      <PasteDataModal
        isOpen={colarAberto}
        onClose={() => setColarAberto(false)}
        onImport={(reconhecidas, extras, quantas) => {
          importarPlanilhaFinanceira(reconhecidas, extras);
          setAvisoDoColar(quantas === 1 ? '1 linha importada da planilha.' : `${quantas} linhas importadas da planilha.`);
        }}
        folhaAtual={planData.financialSheet}
        anoBase={anoBase}
      />
    </div>
  );
};

export default TrazerMeusDados;
