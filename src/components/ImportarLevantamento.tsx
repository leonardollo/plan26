import React, { useEffect, useRef, useState } from 'react';
import { usePlan } from '../hooks/usePlanData';
import type { View } from '../types';
import { lerXlsx, ArquivoInvalido } from '../utils/levantamento/lerXlsx';
import { interpretar, type Levantamento, type Problema } from '../utils/levantamento/interpretar';
import {
  levantamentoParaOPlano, juntarAbasGuardadas, tamanhoDoGuardado, LIMITE_DO_GUARDADO,
  type ItemDaPrevia, type ResultadoDoLevantamento, type Situacao,
} from '../utils/levantamento/paraOPlano';
import { CAMINHO_DO_MODELO, TAMANHO_MAXIMO_DO_ARQUIVO, nomeDaAba } from '../utils/levantamento/chaves';
import { formatCurrency } from '../utils/formatters';

/**
 * Importar o levantamento: o aluno envia o arquivo .xlsx inteiro, sem colar nada.
 *
 * O arquivo é lido aqui mesmo, no navegador, e não vai para lugar nenhum. Nada é gravado antes do
 * "Confirmar e gravar": a prévia mostra o que entra, o que troca (antes → depois), o que fica só guardado e
 * os totais do ano para conferir com a aba "Conferência" da planilha.
 */

const GRUPOS: { situacao: Situacao; titulo: string; texto: string; cor: string }[] = [
  { situacao: 'novo', titulo: 'Vai entrar', texto: 'Campos que estavam vazios no PLAN.', cor: 'border-green-200' },
  { situacao: 'substitui', titulo: 'Vai substituir', texto: 'Já tinha valor no PLAN; o da planilha fica no lugar.', cor: 'border-amber-200' },
  { situacao: 'igual', titulo: 'Já estava igual', texto: 'Nada muda nestes campos.', cor: 'border-gray-200' },
  { situacao: 'guardado', titulo: 'Fica só guardado', texto: 'Ainda não tem tela no PLAN. Fica salvo junto do plano, para não se perder.', cor: 'border-blue-200' },
];

interface Previa {
  bruto: Levantamento;
  resultado: ResultadoDoLevantamento;
  /** Só os avisos da leitura do arquivo; os do resultado são somados na hora de mostrar. */
  problemasDaLeitura: Problema[];
  problemas: Problema[];
}

/** Uma lista de 1.000 avisos trava a tela e ninguém lê: mostra os primeiros e conta o resto. */
const AVISOS_NA_TELA = 100;
const ListaDeAvisos: React.FC<{ avisos: Problema[]; comoLista?: boolean }> = ({ avisos, comoLista }) => {
  const resto = avisos.length - AVISOS_NA_TELA;
  return (
    <>
      {comoLista ? (
        <ul className="text-sm text-amber-900 mt-2 space-y-1 list-disc list-inside">
          {avisos.slice(0, AVISOS_NA_TELA).map((p, i) => <li key={i}>{p.mensagem}</li>)}
        </ul>
      ) : (
        avisos.slice(0, AVISOS_NA_TELA).map((p, i) => <p key={i}>{p.mensagem}</p>)
      )}
      {resto > 0 && <p className="text-sm font-semibold mt-1">e mais {resto}</p>}
    </>
  );
};

/** Depois do "Confirmar": 'gravando' até o salvamento automático confirmar; só então 'gravado'. */
type Gravacao = 'gravando' | 'gravado' | 'falhou';

const ImportarLevantamento: React.FC<{ onIrPara?: (v: View) => void }> = ({ onIrPara }) => {
  const { aplicarLevantamento, planData, goals2026, taxes, anoBase, anoPlano, saveStatus, motivoDoErroAoSalvar, anosDisponiveis, trocarAno } = usePlan();
  const [lendo, setLendo] = useState(false);
  const [erro, setErro] = useState('');
  const [impedimentos, setImpedimentos] = useState<Problema[]>([]);
  const [previa, setPrevia] = useState<Previa | null>(null);
  const [gravacao, setGravacao] = useState<Gravacao | null>(null);
  const aplicado = gravacao !== null;
  // o status antes do clique pode ser "saved"/"idle" de uma gravação antiga: só vale depois de ver esta começar
  const viuGravarComecar = useRef(false);

  useEffect(() => {
    if (gravacao !== 'gravando') return;
    if (saveStatus === 'unsaved' || saveStatus === 'saving') viuGravarComecar.current = true;
    else if (saveStatus === 'error') setGravacao('falhou');
    else if (saveStatus === 'saved' && viuGravarComecar.current) setGravacao('gravado');
  }, [saveStatus, gravacao]);
  const [arrastando, setArrastando] = useState(false);
  const [previaRefeita, setPreviaRefeita] = useState(false);
  const entradaRef = useRef<HTMLInputElement>(null);
  // Sobe a cada troca de ano: leitura começada antes dela usaria o ano base do plano anterior.
  const geracao = useRef(0);

  useEffect(() => {
    geracao.current += 1;
    setPrevia(null);
    setGravacao(null);
    setErro('');
    setImpedimentos([]);
  }, [anoBase]);

  const limpar = () => {
    setPreviaRefeita(false);
    setErro('');
    setImpedimentos([]);
    setPrevia(null);
    setGravacao(null);
  };

  const ler = async (arquivo: File | undefined) => {
    if (!arquivo) return;
    limpar();
    if (!/\.xlsx$/i.test(arquivo.name)) {
      setErro('Envie o arquivo da planilha no formato .xlsx (o mesmo que você baixou aqui).');
      return;
    }
    if (arquivo.size > TAMANHO_MAXIMO_DO_ARQUIVO) {
      setErro('O arquivo é maior que 5 MB. A planilha de levantamento tem bem menos que isso: confira se é o arquivo certo.');
      return;
    }
    const minhaGeracao = geracao.current;
    setLendo(true);
    try {
      const abas = await lerXlsx(await arquivo.arrayBuffer());
      if (minhaGeracao !== geracao.current) return;
      const lido = interpretar(abas, anoBase);
      if (!lido.levantamento) {
        setImpedimentos(lido.problemas.filter((p) => p.gravidade === 'impede'));
        return;
      }
      const nova = montarPrevia(lido.levantamento, lido.problemas);
      if (nova) setPrevia(nova);
    } catch (e) {
      if (minhaGeracao !== geracao.current) return;
      setErro(e instanceof ArquivoInvalido ? e.message : 'Não consegui ler este arquivo. Abra no Excel, salve de novo como .xlsx e tente outra vez.');
    } finally {
      if (minhaGeracao === geracao.current) setLendo(false);
    }
  };

  // Mede o que vai ficar guardado (o de antes junto com este) e calcula a prévia contra o plano de agora.
  function montarPrevia(bruto: Levantamento, problemasDaLeitura: Problema[]): Previa | null {
    const guardadoAntes = planData.levantamento?.anoBase === bruto.anoBase ? planData.levantamento.abas : undefined;
    if (tamanhoDoGuardado(juntarAbasGuardadas(guardadoAntes, bruto.abas)) > LIMITE_DO_GUARDADO) {
      setPrevia(null);
      setImpedimentos([{ gravidade: 'impede', mensagem: 'O arquivo tem conteúdo demais para um levantamento. Use a planilha original.' }]);
      return null;
    }
    const resultado = levantamentoParaOPlano(bruto, planData, goals2026, taxes);
    return { bruto, resultado, problemasDaLeitura, problemas: [...problemasDaLeitura, ...resultado.problemas] };
  }

  // O plano mudou com a prévia aberta (ex.: números colados em "Trazer meus dados"): a prévia velha diria
  // "já estava igual" de um campo que mudou e a confirmação apagaria a mudança sem mostrar. Refaz contra o plano atual.
  const previaRef = useRef(previa);
  previaRef.current = previa;
  const gravacaoRef = useRef(gravacao);
  gravacaoRef.current = gravacao;
  const planoDaPrevia = useRef({ planData, goals2026, taxes });
  useEffect(() => {
    const antes = planoDaPrevia.current;
    planoDaPrevia.current = { planData, goals2026, taxes };
    const atual = previaRef.current;
    if (!atual || gravacaoRef.current !== null) return;
    if (antes.planData === planData && antes.goals2026 === goals2026 && antes.taxes === taxes) return;
    const nova = montarPrevia(atual.bruto, atual.problemasDaLeitura);
    if (!nova) return;
    if (JSON.stringify(nova.resultado) === JSON.stringify(atual.resultado)) return;
    setPrevia(nova);
    setPreviaRefeita(true);
  }, [planData, goals2026, taxes]);

  const confirmar = () => {
    if (!previa) return;
    viuGravarComecar.current = false;
    aplicarLevantamento(previa.resultado, previa.bruto);
    setGravacao('gravando');
  };

  // Arquivo de outro ano: se o aluno tem o plano daquele ano, um clique leva até ele (depois é só enviar de novo).
  const anoDoArquivo = impedimentos.find((p) => typeof p.anoBaseDoArquivo === 'number')?.anoBaseDoArquivo;
  const planoDoArquivo =
    typeof anoDoArquivo === 'number' && Array.isArray(anosDisponiveis) && anosDisponiveis.includes(anoDoArquivo + 1)
      ? anoDoArquivo + 1
      : null;

  const avisosDeNumero = previa?.problemas.filter((p) => p.tipo === 'numero') ?? [];
  const outrosAvisos = previa?.problemas.filter((p) => p.tipo !== 'numero') ?? [];
  const porSituacao = (s: Situacao): ItemDaPrevia[] => previa?.resultado.previa.filter((i) => i.situacao === s) ?? [];
  const resumo = previa?.resultado.resumoDoAno;

  return (
    <div className="space-y-6">
      <div>
        {/* O título da página é o de "Trazer meus dados", que mostra esta parte logo abaixo dos cartões. */}
        <h2 className="text-2xl font-bold text-brand-dark">Enviar a planilha de levantamento</h2>
        <p className="text-gray-500 mt-1">
          Envie a planilha de levantamento preenchida, o arquivo inteiro. O sistema lê as nove abas, mostra o que
          entendeu e só grava no PLAN {anoPlano} depois que você confirmar.
        </p>
      </div>

      {/* ---------- 1 e 2: baixar e enviar ---------- */}
      {!previa && !aplicado && (
        <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-200 space-y-4">
          <p data-guia="trz-baixar" className="text-sm text-gray-700">
            Ainda não tem a planilha?{' '}
            <a href={CAMINHO_DO_MODELO} download className="font-semibold text-brand-orange hover:underline">
              Baixe o levantamento
            </a>
            , preencha no Excel ou no Google Planilhas e salve como .xlsx.
          </p>
          <div
            data-guia="trz-enviar"
            onDragOver={(e) => { e.preventDefault(); setArrastando(true); }}
            onDragLeave={() => setArrastando(false)}
            onDrop={(e) => { e.preventDefault(); setArrastando(false); void ler(e.dataTransfer.files?.[0]); }}
            className={`rounded-xl border-2 border-dashed p-8 text-center transition-colors ${arrastando ? 'border-brand-orange bg-orange-50' : 'border-gray-300'}`}
          >
            <p className="text-sm text-gray-600">Solte o arquivo aqui</p>
            <p className="text-xs text-gray-400 my-2">ou</p>
            <button
              type="button"
              onClick={() => entradaRef.current?.click()}
              disabled={lendo}
              className="px-6 py-3 bg-brand-orange text-white rounded-lg font-medium hover:bg-orange-600 disabled:bg-gray-300 transition-colors"
            >
              {lendo ? 'Lendo…' : 'Escolher arquivo'}
            </button>
            <input
              ref={entradaRef}
              type="file"
              accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
              className="hidden"
              onChange={(e) => { void ler(e.target.files?.[0]); e.target.value = ''; }}
            />
          </div>
          <p className="text-xs text-gray-500">O arquivo é lido aqui no seu navegador. Ele não é enviado a lugar nenhum.</p>

          {erro && <div className="p-3 bg-red-50 border-l-4 border-red-400 text-red-800 text-sm rounded">{erro}</div>}
          {impedimentos.length > 0 && (
            <div className="p-3 bg-red-50 border-l-4 border-red-400 text-red-800 text-sm rounded space-y-1">
              <p className="font-semibold">Não deu para importar este arquivo:</p>
              <ul className="list-disc list-inside">
                {impedimentos.map((p, i) => <li key={i}>{p.mensagem}</li>)}
              </ul>
              {planoDoArquivo !== null && (
                <button
                  type="button"
                  onClick={() => { void trocarAno(planoDoArquivo); }}
                  className="mt-2 px-3 py-1.5 bg-white border border-red-300 text-red-800 font-semibold rounded-md hover:bg-red-100"
                >
                  Abrir o plano de {planoDoArquivo}
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {/* ---------- 3: prévia ---------- */}
      {previa && !aplicado && (
        <>
          {previaRefeita && (
            <div role="status" className="p-4 bg-blue-50 border-l-4 border-blue-400 text-blue-900 text-sm rounded">
              Os números do plano mudaram depois que você enviou a planilha: a prévia abaixo já foi refeita com eles. Confira de novo antes de confirmar.
            </div>
          )}
          {outrosAvisos.length > 0 && (
            <div className="p-4 bg-amber-50 border-l-4 border-amber-400 text-amber-900 text-sm rounded space-y-1">
              <ListaDeAvisos avisos={outrosAvisos} />
            </div>
          )}

          <div data-guia="trz-previa-abas" className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
            {previa.resultado.resumoPorAba.map((a) => (
              <div key={a.aba} className="bg-white p-3 rounded-lg border border-gray-200">
                <p className="text-sm font-semibold text-brand-dark">{nomeDaAba(a.aba)}</p>
                <p className="text-xs text-gray-500">{a.preenchidos} de {a.total} campos preenchidos</p>
              </div>
            ))}
          </div>

          {/* o bloco "Confira estes valores" fica no fim, junto do botão; esta faixa avisa logo no começo */}
          {avisosDeNumero.length > 0 && (
            <a
              href="#confira-estes-valores"
              className="block p-3 bg-amber-50 border-l-4 border-amber-400 text-amber-900 text-sm font-semibold rounded hover:bg-amber-100"
            >
              {avisosDeNumero.length} {avisosDeNumero.length === 1 ? 'valor' : 'valores'} para conferir antes de confirmar
            </a>
          )}

          {resumo && (
            <section data-guia="trz-previa-resumo" aria-label={`Resumo do ano de ${previa.bruto.anoBase}`} className="bg-white p-6 rounded-xl shadow-sm border border-gray-200">
              <h2 className="text-lg font-bold text-brand-dark">Resumo do ano de {previa.bruto.anoBase}, calculado do arquivo</h2>
              <dl className="mt-3 grid grid-cols-1 sm:grid-cols-5 gap-3 text-sm">
                {([
                  ['Receita bruta', resumo.receita],
                  ['Impostos sobre a venda', resumo.impostos],
                  ['Custos variáveis', resumo.custosVariaveis],
                  ['Custos fixos', resumo.custosFixos],
                  ['Resultado', resumo.resultado],
                ] as const).map(([rotulo, valor]) => (
                  <div key={rotulo}>
                    <dt className="text-gray-500">{rotulo}</dt>
                    <dd className={`font-semibold ${rotulo === 'Resultado' && valor < 0 ? 'text-red-700' : 'text-gray-900'}`}>{formatCurrency(valor)}</dd>
                  </div>
                ))}
              </dl>
              <p className="text-xs text-gray-500 mt-3">Confira com a aba Conferência da sua planilha. Os números têm de ser os mesmos.</p>
            </section>
          )}

          <div data-guia="trz-previa-grupos" className="bg-white p-6 rounded-xl shadow-sm border border-gray-200">
            {GRUPOS.map((g) => {
              const itens = porSituacao(g.situacao);
              if (!itens.length) return null;
              return (
                <div key={g.situacao} className={`mb-5 border ${g.cor} rounded-lg overflow-hidden`}>
                  <div className="px-4 py-3 bg-gray-50 border-b border-gray-100">
                    <span className="font-semibold text-brand-dark">{g.titulo}</span>
                    <span className="ml-2 text-xs text-gray-500">({itens.length})</span>
                    <p className="text-xs text-gray-500 mt-1">{g.texto}</p>
                  </div>
                  <ul className="divide-y divide-gray-100">
                    {itens.map((i, n) => (
                      <li key={n} className="px-4 py-3">
                        <div className="flex flex-wrap items-baseline gap-x-2">
                          <span className="font-medium text-gray-900 text-sm">{i.destino}</span>
                          <span className="text-xs text-gray-400">← {i.origem}</span>
                        </div>
                        {i.situacao === 'substitui' && i.antes !== undefined ? (
                          <p className="text-xs text-gray-700 mt-1">tinha {i.antes}, vai ficar {i.depois}</p>
                        ) : i.depois !== undefined && i.situacao !== 'guardado' ? (
                          <p className="text-xs text-gray-700 mt-1">{i.depois}</p>
                        ) : null}
                        {i.observacao && <p className="text-xs text-gray-500 mt-1 leading-relaxed">{i.observacao}</p>}
                      </li>
                    ))}
                  </ul>
                </div>
              );
            })}
          </div>

          {avisosDeNumero.length > 0 && (
            <section data-guia="trz-previa-conferir" id="confira-estes-valores" aria-label="Confira estes valores" className="p-4 bg-amber-50 border-l-4 border-amber-400 rounded">
              <h2 className="font-semibold text-amber-900 text-sm">Confira estes valores</h2>
              <p className="text-xs text-amber-800 mt-1">Antes de confirmar, olhe cada um na planilha. Se algum estiver errado, corrija lá e envie de novo.</p>
              <ListaDeAvisos avisos={avisosDeNumero} comoLista />
            </section>
          )}

          <div className="flex flex-wrap gap-3">
            <button data-guia="trz-confirmar" type="button" onClick={confirmar} className="px-6 py-3 bg-brand-orange text-white rounded-lg font-medium hover:bg-orange-600 transition-colors">
              Confirmar e gravar
            </button>
            <button data-guia="trz-cancelar" type="button" onClick={limpar} className="px-6 py-3 bg-white border border-gray-300 text-gray-700 rounded-lg font-medium hover:bg-gray-50 transition-colors">
              Cancelar
            </button>
          </div>
        </>
      )}

      {/* ---------- 4: gravando, gravado ou falhou ---------- */}
      {gravacao === 'gravando' && (
        <div role="status" className="bg-white p-6 rounded-xl shadow-sm border border-gray-200">
          <h2 className="text-xl font-bold text-brand-dark">Gravando…</h2>
          <p className="text-gray-600 mt-1 text-sm">Não feche esta página até aparecer “Levantamento importado”.</p>
        </div>
      )}
      {gravacao === 'falhou' && (
        <div role="alert" className="bg-white p-6 rounded-xl shadow-sm border border-red-300">
          <h2 className="text-xl font-bold text-red-800">O levantamento não foi gravado</h2>
          {motivoDoErroAoSalvar && <p className="text-red-800 mt-1 text-sm">{motivoDoErroAoSalvar}</p>}
          <p className="text-gray-600 mt-1 text-sm">Os números entraram no plano aberto nesta tela, mas o banco não os guardou. Se fechar a página agora, eles se perdem.</p>
          <button type="button" onClick={limpar} className="mt-4 px-5 py-2.5 bg-white border border-gray-300 text-gray-700 rounded-lg text-sm font-medium hover:bg-gray-50">
            Enviar o arquivo de novo
          </button>
        </div>
      )}
      {gravacao === 'gravado' && (
        <div data-guia="trz-gravado" className="bg-white p-6 rounded-xl shadow-sm border border-green-200">
          <h2 className="text-xl font-bold text-brand-dark">Levantamento importado</h2>
          <p className="text-gray-600 mt-1 text-sm">
            Os números estão no PLAN {anoPlano}. Comece conferindo a Coleta de Dados {anoBase}. Enviar o mesmo arquivo de novo
            não duplica nada.
          </p>
          <div className="mt-4 flex flex-wrap gap-3">
            {onIrPara && (
              <button type="button" onClick={() => onIrPara('data-collection')} className="px-5 py-2.5 bg-brand-orange text-white rounded-lg text-sm font-medium hover:bg-orange-600">
                Ir para a Coleta de Dados
              </button>
            )}
            <button type="button" onClick={limpar} className="px-5 py-2.5 bg-white border border-gray-300 text-gray-700 rounded-lg text-sm font-medium hover:bg-gray-50">
              Enviar outro arquivo
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default ImportarLevantamento;
