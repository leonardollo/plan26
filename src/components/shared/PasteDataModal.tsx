import React, { useMemo, useRef, useState } from 'react';
import { MONTHS } from '../../types';
import type { FinancialSheetData, MonthlyData } from '../../types';
import { formatCurrency } from '../../utils/formatters';
import {
  comoCusto, comoLinhaDoSistema, lerPlanilha, modeloDePlanilha, somarNaLinha, substituiPersonalizada,
  LINHAS_DO_SISTEMA, MAX_CARACTERES, ChaveFinanceira, GrupoPersonalizado, LinhaExtra, LinhaReconhecida, MotivoDeFicarFora, PreviaDaPlanilha,
} from '../../utils/importarPlanilha';

interface PasteDataModalProps {
  isOpen: boolean;
  onClose: () => void;
  /** Só é chamado depois da prévia, com o que a pessoa confirmou. */
  onImport: (reconhecidas: LinhaReconhecida[], extras: LinhaExtra[], linhasDaPlanilha: number) => void;
  folhaAtual: FinancialSheetData;
  anoBase: number;
}

type Destino = 'ignorar' | GrupoPersonalizado | `campo:${ChaveFinanceira}`;
const ehGrupo = (d: Destino): d is GrupoPersonalizado => d === 'customCustosFixos' || d === 'customCustosVariaveis';

const MOTIVO: Record<MotivoDeFicarFora, string> = {
  desconhecida: 'o sistema não tem esse campo',
  calculada: 'total, margem ou porcentagem: o sistema calcula sozinho',
  repetida: 'outra linha da planilha já preencheu esse campo',
  incompleta: 'tem menos de 12 meses',
  colunas: 'não deu para saber quais colunas são os 12 meses; copie junto a linha de títulos (Jan, Fev...)',
  invalida: 'tem um número fora do normal',
};

/** O Excel brasileiro salva .csv em ANSI; lido como UTF-8, "Comissões" perde o acento e deixa de bater. */
function decodificar(bytes: ArrayBuffer): string {
  // "Texto Unicode" do Excel é UTF-16 com BOM.
  const [a, b] = new Uint8Array(bytes.slice(0, 2));
  if (a === 0xff && b === 0xfe) return new TextDecoder('utf-16le').decode(bytes);
  if (a === 0xfe && b === 0xff) return new TextDecoder('utf-16be').decode(bytes);
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder('windows-1252').decode(bytes);
  }
}

const somaDoAno = (valores: MonthlyData) => MONTHS.reduce((soma, mes) => soma + (valores[mes] ?? 0), 0);
const temValor = (valores: MonthlyData | undefined) => !!valores && MONTHS.some(mes => (valores[mes] ?? 0) !== 0);

const PasteDataModal: React.FC<PasteDataModalProps> = ({ isOpen, onClose, onImport, folhaAtual, anoBase }) => {
  const [texto, setTexto] = useState('');
  const [previa, setPrevia] = useState<PreviaDaPlanilha | null>(null);
  const [destinos, setDestinos] = useState<Record<number, Destino>>({});
  const [aviso, setAviso] = useState('');
  const arquivoRef = useRef<HTMLInputElement>(null);

  // O que a pessoa escolheu para cada linha de fora: ir para um campo do sistema, virar custo ou não entrar.
  const { reconhecidas, extras, somadas, quantas } = useMemo(() => {
    let linhas: LinhaReconhecida[] = previa ? previa.reconhecidas : [];
    const novas: LinhaExtra[] = [];
    const juntadas: Record<string, string[]> = {};
    let escolhidas = 0;
    (previa ? previa.ignoradas : []).forEach((fora, i) => {
      const destino = destinos[i] ?? 'ignorar';
      if (!fora.podeEntrar || destino === 'ignorar') return;
      escolhidas += 1;
      if (ehGrupo(destino)) {
        novas.push({ destino, nome: fora.rotulo, valores: fora.valores });
        return;
      }
      const chave = destino.slice('campo:'.length) as ChaveFinanceira;
      if (linhas.some(l => l.chave === chave)) {
        linhas = linhas.map(l => (l.chave === chave ? somarNaLinha(l, fora.valores) : l));
        juntadas[chave] = [...(juntadas[chave] ?? []), fora.rotulo];
      } else {
        linhas = [...linhas, comoLinhaDoSistema(chave, fora.rotulo, fora.valores)];
      }
    });
    return { reconhecidas: linhas, extras: novas, somadas: juntadas, quantas: (previa?.reconhecidas.length ?? 0) + escolhidas };
  }, [previa, destinos]);
  const faltando = LINHAS_DO_SISTEMA.filter(l => !reconhecidas.some(r => r.chave === l.chave));

  if (!isOpen) return null;

  const fechar = () => {
    setTexto('');
    setPrevia(null);
    setDestinos({});
    setAviso('');
    onClose();
  };

  const verPrevia = () => {
    if (texto.length > MAX_CARACTERES) {
      setAviso('Essa colagem é grande demais. Copie só as linhas dos indicadores com os 12 meses.');
      return;
    }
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
    if (arquivo.size > MAX_CARACTERES) {
      setAviso('Esse arquivo é grande demais. Use um .csv só com as linhas dos indicadores e os 12 meses.');
      return;
    }
    const leitor = new FileReader();
    leitor.onload = () => {
      setAviso('');
      setTexto(decodificar(leitor.result as ArrayBuffer));
    };
    leitor.readAsArrayBuffer(arquivo);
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
    onImport(reconhecidas, extras, quantas);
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

            {previa.cortada && (
              <p role="alert" className="mb-4 text-sm text-amber-800 bg-amber-50 border border-amber-200 rounded-md p-3">
                A colagem era grande demais e só o começo foi lido. Confira se as suas linhas estão abaixo.
              </p>
            )}

            <section className="mb-5">
              <h3 className="text-sm font-bold text-green-800 mb-2">Vai entrar ({reconhecidas.length})</h3>
              {reconhecidas.length === 0 ? (
                <p className="text-sm text-gray-600">Nenhuma linha da planilha bateu com os campos do sistema.</p>
              ) : (
                <ul className="divide-y divide-gray-100 border border-green-200 rounded-md">
                  {reconhecidas.map(l => (
                    <li key={l.chave} className="p-2.5 text-sm flex flex-wrap items-baseline gap-x-3 gap-y-1">
                      <span className="font-semibold text-gray-900">{l.rotuloDoSistema}</span>
                      <span className="text-gray-500">
                        da linha "{l.rotuloOriginal}"{somadas[l.chave] ? ` somada com "${somadas[l.chave].join('", "')}"` : ''}
                      </span>
                      {temValor(folhaAtual[l.chave]?.values2025) && (
                        <span className="text-xs px-2 py-0.5 rounded bg-amber-100 text-amber-800">substitui o que já está preenchido</span>
                      )}
                      {l.eraNegativa && (
                        <span className="text-xs px-2 py-0.5 rounded bg-blue-100 text-blue-800">veio negativa na planilha; entra como custo positivo</span>
                      )}
                      <span className="ml-auto font-semibold tabular-nums">{formatCurrency(l.total)} no ano</span>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            {previa.ignoradas.length > 0 && (
              <section className="mb-5">
                <h3 className="text-sm font-bold text-amber-800 mb-1">Não entram sozinhas ({previa.ignoradas.length})</h3>
                <p className="text-xs text-gray-600 mb-2">Se alguma for um custo da empresa, escolha onde colocar. O que ficar em "Não importar" não entra.</p>
                <ul className="divide-y divide-gray-100 border border-amber-200 rounded-md">
                  {previa.ignoradas.map((linha, i) => {
                    const destino = destinos[i] ?? 'ignorar';
                    const comoFicaCusto = comoCusto(linha.valores);
                    return (
                      <li key={i} className="p-2.5 text-sm flex flex-wrap items-center gap-x-3 gap-y-1">
                        <span className="font-semibold text-gray-900">{linha.rotulo}</span>
                        <span className="text-gray-500">{MOTIVO[linha.motivo]}</span>
                        {linha.podeEntrar && (
                          <>
                            {ehGrupo(destino) && substituiPersonalizada(folhaAtual, destino, linha.rotulo) && (
                              <span className="text-xs px-2 py-0.5 rounded bg-amber-100 text-amber-800">substitui a linha de mesmo nome que já existe</span>
                            )}
                            {destino !== 'ignorar' && destino !== 'campo:receitaBruta' && comoFicaCusto.inverteu && (
                              <span className="text-xs px-2 py-0.5 rounded bg-blue-100 text-blue-800">veio negativa na planilha; entra como custo positivo</span>
                            )}
                            <span className="ml-auto text-gray-500 tabular-nums">
                              {formatCurrency(somaDoAno(destino === 'ignorar' || destino === 'campo:receitaBruta' ? linha.valores : comoFicaCusto.valores))} no ano
                            </span>
                            <select
                              aria-label={`O que fazer com ${linha.rotulo}`}
                              value={destino}
                              onChange={(e) => setDestinos(d => ({ ...d, [i]: e.target.value as Destino }))}
                              className="w-full sm:w-56 px-2 py-1.5 border border-gray-300 rounded-md text-sm"
                            >
                              <option value="ignorar">Não importar</option>
                              <option value="customCustosFixos">Adicionar como custo fixo</option>
                              <option value="customCustosVariaveis">Adicionar como custo variável</option>
                              {LINHAS_DO_SISTEMA.map(campo => (
                                <option key={campo.chave} value={`campo:${campo.chave}`}>
                                  {previa.reconhecidas.some(l => l.chave === campo.chave) ? 'Somar em' : 'Usar como'} {campo.rotulo}
                                </option>
                              ))}
                            </select>
                          </>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </section>
            )}

            {faltando.length > 0 && (
              <section className="mb-5">
                <h3 className="text-sm font-bold text-red-800 mb-2">Não vieram na planilha ({faltando.length})</h3>
                <p className="text-sm text-gray-600">
                  {faltando.map(f => f.rotulo).join(', ')}. Esses campos continuam como estão; preencha na tela se fizerem parte da empresa.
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
