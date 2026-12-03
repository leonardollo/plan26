import React, { useMemo, useRef, useState } from 'react';
import { MONTHS } from '../../types';
import type { FinancialSheetData, MonthlyData } from '../../types';
import { formatCurrency } from '../../utils/formatters';
import {
  lerPlanilha, modeloDePlanilha,
  GrupoPersonalizado, LinhaExtra, LinhaReconhecida, MotivoDeFicarFora, PreviaDaPlanilha,
} from '../../utils/importarPlanilha';

interface PasteDataModalProps {
  isOpen: boolean;
  onClose: () => void;
  /** Só é chamado depois da prévia, com o que a pessoa confirmou. */
  onImport: (reconhecidas: LinhaReconhecida[], extras: LinhaExtra[]) => void;
  folhaAtual: FinancialSheetData;
  anoBase: number;
}

type Destino = 'ignorar' | GrupoPersonalizado;

const MOTIVO: Record<Exclude<MotivoDeFicarFora, 'desconhecida'>, string> = {
  calculada: 'o sistema calcula sozinho',
  repetida: 'outra linha da planilha já preencheu esse campo',
  incompleta: 'tem menos de 12 meses',
};

const somaDoAno = (valores: MonthlyData) => MONTHS.reduce((soma, mes) => soma + (valores[mes] ?? 0), 0);
const temValor = (valores: MonthlyData | undefined) => !!valores && MONTHS.some(mes => (valores[mes] ?? 0) !== 0);

const PasteDataModal: React.FC<PasteDataModalProps> = ({ isOpen, onClose, onImport, folhaAtual, anoBase }) => {
  const [texto, setTexto] = useState('');
  const [previa, setPrevia] = useState<PreviaDaPlanilha | null>(null);
  const [destinos, setDestinos] = useState<Record<number, Destino>>({});
  const [aviso, setAviso] = useState('');
  const arquivoRef = useRef<HTMLInputElement>(null);

  const desconhecidas = useMemo(
    () => (previa ? previa.ignoradas.map((linha, i) => ({ linha, i })).filter(x => x.linha.motivo === 'desconhecida') : []),
    [previa],
  );
  const deFora = previa ? previa.ignoradas.filter(l => l.motivo !== 'desconhecida') : [];
  const extras: LinhaExtra[] = desconhecidas
    .filter(x => (destinos[x.i] ?? 'ignorar') !== 'ignorar')
    .map(x => ({ destino: destinos[x.i] as GrupoPersonalizado, nome: x.linha.rotulo, valores: x.linha.valores }));
  const quantas = (previa?.reconhecidas.length ?? 0) + extras.length;

  if (!isOpen) return null;

  const fechar = () => {
    setTexto('');
    setPrevia(null);
    setDestinos({});
    setAviso('');
    onClose();
  };

  const verPrevia = () => {
    const lida = lerPlanilha(texto);
    if (lida.reconhecidas.length === 0 && lida.ignoradas.length === 0) {
      setAviso('Não encontrei nenhuma linha com números. Copie da planilha o nome do indicador e os 12 meses, lado a lado.');
      return;
    }
    setAviso('');
    setDestinos({});
    setPrevia(lida);
  };

  const abrirArquivo = (e: React.ChangeEvent<HTMLInputElement>) => {
    const arquivo = e.target.files?.[0];
    e.target.value = '';
    if (!arquivo) return;
    if (/\.xlsx?$/i.test(arquivo.name)) {
      setAviso('Arquivo do Excel (.xlsx) não abre direto aqui. Abra no Excel, selecione as linhas, copie e cole no campo abaixo.');
      return;
    }
    const leitor = new FileReader();
    leitor.onload = () => {
      setAviso('');
      setTexto(String(leitor.result ?? ''));
    };
    leitor.readAsText(arquivo);
  };

  const baixarModelo = () => {
    const url = URL.createObjectURL(new Blob([modeloDePlanilha(anoBase)], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `modelo-coleta-de-dados-${anoBase}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const importar = () => {
    if (!previa || quantas === 0) return;
    onImport(previa.reconhecidas, extras);
    fechar();
  };

  return (
    <div className="fixed inset-0 bg-black/50 z-50 flex justify-center items-center p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="titulo-importar-planilha"
        className="bg-white rounded-lg shadow-xl p-6 w-full max-w-3xl max-h-[90vh] overflow-y-auto"
      >
        <h2 id="titulo-importar-planilha" className="text-xl font-bold text-brand-dark mb-4">
          Importar dados financeiros de {anoBase}
        </h2>

        {!previa && (
          <>
            <div className="text-sm text-gray-700 space-y-2 mb-4">
              <p>Copie da sua planilha (Excel ou Google Sheets) o nome de cada indicador e os 12 meses, e cole abaixo. Antes de gravar, você vê o que vai entrar.</p>
              <ul className="list-disc list-inside space-y-1 bg-gray-50 p-3 rounded-md border border-gray-200">
                <li>Uma linha por indicador: o nome primeiro, depois Janeiro a Dezembro.</li>
                <li>Pode copiar junto a linha de títulos (Jan, Fev...), os totais e as porcentagens: o sistema separa.</li>
                <li>Não tem planilha? Baixe o modelo, preencha e cole aqui.</li>
              </ul>
            </div>
            <div className="flex flex-wrap gap-2 mb-3">
              <button type="button" onClick={baixarModelo} className="px-3 py-2 text-sm font-medium text-brand-orange border border-brand-orange rounded-md hover:bg-orange-50">
                Baixar planilha modelo
              </button>
              <button type="button" onClick={() => arquivoRef.current?.click()} className="px-3 py-2 text-sm font-medium text-gray-700 border border-gray-300 rounded-md hover:bg-gray-50">
                Abrir arquivo .csv
              </button>
              <input ref={arquivoRef} type="file" accept=".csv,.tsv,.txt,.xlsx,.xls" onChange={abrirArquivo} className="hidden" aria-label="Arquivo da planilha" />
            </div>
            <textarea
              aria-label="Dados copiados da planilha"
              className="w-full h-48 p-2 border border-gray-300 rounded-md font-mono text-sm focus:ring-brand-orange focus:border-brand-orange"
              value={texto}
              onChange={(e) => { setTexto(e.target.value); setAviso(''); }}
              placeholder="Cole seus dados aqui..."
            />
            {aviso && <p role="alert" className="mt-2 text-sm text-red-700">{aviso}</p>}
            <div className="mt-6 flex justify-end gap-3">
              <button type="button" onClick={fechar} className="px-4 py-2 text-sm font-medium text-gray-700 bg-gray-200 rounded-md hover:bg-gray-300">Cancelar</button>
              <button type="button" onClick={verPrevia} disabled={!texto.trim()} className="px-4 py-2 text-sm font-medium text-white bg-brand-orange rounded-md hover:opacity-80 disabled:bg-gray-400">
                Ver o que vai entrar
              </button>
            </div>
          </>
        )}

        {previa && (
          <>
            <p className="text-sm text-gray-600 mb-4">Nada foi gravado ainda. Confira e confirme no final.</p>

            <section className="mb-5">
              <h3 className="text-sm font-bold text-green-800 mb-2">Vai entrar ({previa.reconhecidas.length})</h3>
              {previa.reconhecidas.length === 0 ? (
                <p className="text-sm text-gray-600">Nenhuma linha da planilha bateu com os campos do sistema.</p>
              ) : (
                <ul className="divide-y divide-gray-100 border border-green-200 rounded-md">
                  {previa.reconhecidas.map(l => (
                    <li key={l.chave} className="p-2.5 text-sm flex flex-wrap items-baseline gap-x-3 gap-y-1">
                      <span className="font-semibold text-gray-900">{l.rotuloDoSistema}</span>
                      <span className="text-gray-500">da linha "{l.rotuloOriginal}"</span>
                      {temValor(folhaAtual[l.chave]?.values2025) && (
                        <span className="text-xs px-2 py-0.5 rounded bg-amber-100 text-amber-800">substitui o que já está preenchido</span>
                      )}
                      <span className="ml-auto font-semibold tabular-nums">{formatCurrency(l.total)} no ano</span>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            {desconhecidas.length > 0 && (
              <section className="mb-5">
                <h3 className="text-sm font-bold text-amber-800 mb-1">O sistema não conhece ({desconhecidas.length})</h3>
                <p className="text-xs text-gray-600 mb-2">Se for um custo da empresa, escolha onde colocar. O que ficar em "Não importar" não entra.</p>
                <ul className="divide-y divide-gray-100 border border-amber-200 rounded-md">
                  {desconhecidas.map(({ linha, i }) => (
                    <li key={i} className="p-2.5 text-sm flex flex-wrap items-center gap-x-3 gap-y-1">
                      <span className="font-semibold text-gray-900">{linha.rotulo}</span>
                      <span className="text-gray-500 tabular-nums">{formatCurrency(somaDoAno(linha.valores))} no ano</span>
                      <select
                        aria-label={`O que fazer com ${linha.rotulo}`}
                        value={destinos[i] ?? 'ignorar'}
                        onChange={(e) => setDestinos(d => ({ ...d, [i]: e.target.value as Destino }))}
                        className="ml-auto px-2 py-1.5 border border-gray-300 rounded-md text-sm"
                      >
                        <option value="ignorar">Não importar</option>
                        <option value="customCustosFixos">Adicionar como custo fixo</option>
                        <option value="customCustosVariaveis">Adicionar como custo variável</option>
                      </select>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            {deFora.length > 0 && (
              <section className="mb-5">
                <h3 className="text-sm font-bold text-gray-700 mb-2">Ficam de fora ({deFora.length})</h3>
                <ul className="text-sm text-gray-600 space-y-1">
                  {deFora.map((l, i) => (
                    <li key={i}><span className="font-medium text-gray-800">{l.rotulo}</span>: {MOTIVO[l.motivo as keyof typeof MOTIVO]}</li>
                  ))}
                </ul>
              </section>
            )}

            {previa.faltando.length > 0 && (
              <section className="mb-5">
                <h3 className="text-sm font-bold text-red-800 mb-2">Não vieram na planilha ({previa.faltando.length})</h3>
                <p className="text-sm text-gray-600">
                  {previa.faltando.map(f => f.rotulo).join(', ')}. Esses campos continuam como estão; preencha na tela se fizerem parte da empresa.
                </p>
              </section>
            )}

            <div className="mt-6 flex flex-wrap justify-end gap-3">
              <button type="button" onClick={() => setPrevia(null)} className="px-4 py-2 text-sm font-medium text-gray-700 bg-gray-200 rounded-md hover:bg-gray-300">Voltar</button>
              <button type="button" onClick={fechar} className="px-4 py-2 text-sm font-medium text-gray-700 bg-gray-200 rounded-md hover:bg-gray-300">Cancelar</button>
              <button type="button" onClick={importar} disabled={quantas === 0} className="px-4 py-2 text-sm font-medium text-white bg-brand-orange rounded-md hover:opacity-80 disabled:bg-gray-400">
                {quantas === 1 ? 'Importar 1 linha' : `Importar ${quantas} linhas`}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
};

export default PasteDataModal;
