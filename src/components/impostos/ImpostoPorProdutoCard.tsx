import React, { useState } from 'react';
import type { ImpostoPorProduto, ProductPortfolioItem } from '../../types';
import CurrencyInput from '../shared/CurrencyInput';
import { contaDoImpostoPorProduto, LIMITE_DE_LINHAS_POR_PRODUTO } from '../../utils/calculos/impostoPorProduto';
import type { FaltaNaLinha } from '../../utils/calculos/impostoPorProduto';
import { aliquotaSugeridaRedonda, num, textoDoMeioPonto } from '../../utils/calculos/impostos';

interface Props {
    linhas: ImpostoPorProduto[];
    ehSimples: boolean;
    /** Faturamento de 12 meses da empresa inteira, para achar a faixa do Simples. Sem ele vale a soma das linhas. */
    faturamento12Meses: number | null;
    /** Produtos e serviços já cadastrados na Coleta de Dados. */
    produtosDaColeta: ProductPortfolioItem[];
    /** Imposto sobre a venda que o plano usa hoje, em %. */
    aliquotaAtual: number;
    onChange: (linhas: ImpostoPorProduto[]) => void;
    /** Grava a média como o imposto sobre a venda do plano. */
    onUsar: (percentual: number) => void;
}

const reais = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 });
const pct = (v: number) => v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const AVISOS: Record<FaltaNaLinha, string> = {
    receita: 'Falta a receita do ano.',
    aliquota: 'Falta o imposto (%) desta linha.',
    anexoOuAliquota: 'Escolha o anexo ou digite o imposto (%).',
    acimaDoSimples: 'Faturamento acima do limite do Simples: digite o imposto (%).',
};

const novoId = () => `imp-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
const campo = 'block w-full rounded-xl border border-gray-300 shadow-sm focus:border-brand-orange focus:ring-brand-orange sm:text-sm p-2';
const mesmoNome = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

const ImpostoPorProdutoCard: React.FC<Props> = ({ linhas, ehSimples, faturamento12Meses, produtosDaColeta, aliquotaAtual, onChange, onUsar }) => {
    const [apagando, setApagando] = useState<string | null>(null);
    const conta = contaDoImpostoPorProduto(linhas, ehSimples, faturamento12Meses);
    const cheia = linhas.length >= LIMITE_DE_LINHAS_POR_PRODUTO;

    const mudar = (id: string, parte: Partial<ImpostoPorProduto>) => onChange(linhas.map(l => (l.id === id ? { ...l, ...parte } : l)));
    const numero = (v: string): number | null => (v.trim() === '' ? null : Math.max(0, parseFloat(v) || 0));
    const acrescentar = () => onChange([...linhas, { id: novoId(), nome: '', receita: null, parteTributada: null, anexo: '', aliquota: null }]);

    const queFaltamDaColeta = produtosDaColeta.filter(p => p.name.trim() && !linhas.some(l => mesmoNome(l.nome, p.name)));
    const trazerDaColeta = () => onChange([
        ...linhas,
        ...queFaltamDaColeta.slice(0, LIMITE_DE_LINHAS_POR_PRODUTO - linhas.length).map(p => ({
            id: novoId(), nome: p.name.trim(), receita: num(p.revenue2025) > 0 ? num(p.revenue2025) : null,
            parteTributada: null, anexo: '', aliquota: null,
        })),
    ]);

    const mediaRedonda = conta.media === null ? null : aliquotaSugeridaRedonda(conta.media);
    const jaEstaNoPlano = mediaRedonda !== null && Math.abs(mediaRedonda - aliquotaAtual) < 0.005;
    const usaAnexo = conta.linhas.some(l => l.origem === 'anexo');
    const mediaZero = mediaRedonda !== null && mediaRedonda <= 0;

    return (
        <section data-testid="imposto-por-produto" data-guia="imp-por-produto" aria-labelledby="titulo-imposto-por-produto" className="bg-white p-5 rounded-2xl shadow-sm border border-gray-100 space-y-4">
            <div className="space-y-1">
                <h3 id="titulo-imposto-por-produto" className="font-bold text-gray-900">Imposto por produto ou serviço</h3>
                <p className="text-sm text-gray-600">
                    Use quando o imposto muda de um produto ou serviço para outro, ou quando uma parte do que você vende não paga imposto.
                    {ehSimples
                        ? ' No Simples, cada linha pode ter o seu anexo.'
                        : ' Digite o imposto (%) de cada linha.'}
                    {' O sistema faz a média pelo peso de cada linha na receita. Nada muda no plano sem o seu clique em "Usar".'}
                </p>
            </div>

            {linhas.length === 0 ? (
                <p className="text-sm text-gray-600">Nenhuma linha ainda. Acrescente os produtos ou serviços que pagam imposto diferente.</p>
            ) : (
                <ul className="space-y-3">
                    {linhas.map((linha, i) => {
                        const c = conta.linhas[i];
                        const n = i + 1;
                        return (
                            <li key={linha.id} data-testid={`linha-por-produto-${n}`} className="rounded-xl border border-gray-200 p-3 space-y-2">
                                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
                                    <div className="lg:col-span-1">
                                        <label htmlFor={`ipp-nome-${linha.id}`} className="block text-xs font-medium text-gray-700">Produto ou serviço</label>
                                        <input
                                            id={`ipp-nome-${linha.id}`} type="text" maxLength={120} value={linha.nome}
                                            onChange={e => mudar(linha.id, { nome: e.target.value })}
                                            className={`mt-1 ${campo}`} placeholder="Ex.: Consultoria"
                                        />
                                    </div>
                                    <div>
                                        <span className="block text-xs font-medium text-gray-700">Receita do ano (R$)</span>
                                        <CurrencyInput
                                            soGravaSeEditou
                                            aria-label={`Receita do ano (R$), linha ${n}`} value={linha.receita}
                                            onChange={v => mudar(linha.id, { receita: numero(v) })}
                                            className={`mt-1 ${campo}`} placeholder="0"
                                        />
                                    </div>
                                    <div>
                                        <span className="block text-xs font-medium text-gray-700">Quanto dessa receita paga imposto (%)</span>
                                        <CurrencyInput
                                            soGravaSeEditou
                                            aria-label={`Quanto dessa receita paga imposto (%), linha ${n}`} percentual value={linha.parteTributada}
                                            onChange={v => { const x = numero(v); mudar(linha.id, { parteTributada: x === null ? null : Math.min(100, x) }); }}
                                            className={`mt-1 ${campo}`} placeholder="100"
                                        />
                                    </div>
                                    {ehSimples && (
                                        <div>
                                            <label htmlFor={`ipp-anexo-${linha.id}`} className="block text-xs font-medium text-gray-700">Anexo do Simples</label>
                                            <select
                                                id={`ipp-anexo-${linha.id}`} value={linha.anexo}
                                                onChange={e => mudar(linha.id, { anexo: e.target.value })}
                                                className={`mt-1 ${campo}`}
                                            >
                                                <option value="">Escolha</option>
                                                <option value="I">Anexo I (comércio)</option>
                                                <option value="II">Anexo II (indústria)</option>
                                                <option value="III">Anexo III (serviços)</option>
                                                <option value="IV">Anexo IV (serviços)</option>
                                                <option value="V">Anexo V (serviços)</option>
                                            </select>
                                        </div>
                                    )}
                                    <div>
                                        <span className="block text-xs font-medium text-gray-700">
                                            {ehSimples ? 'Imposto (%), se souber' : 'Imposto (%)'}
                                        </span>
                                        <CurrencyInput
                                            soGravaSeEditou
                                            aria-label={`Imposto (%), linha ${n}`} percentual value={linha.aliquota}
                                            onChange={v => { const x = numero(v); mudar(linha.id, { aliquota: x === null ? null : Math.min(100, x) }); }}
                                            className={`mt-1 ${campo}`} placeholder={ehSimples ? 'Pela tabela' : '0'}
                                        />
                                    </div>
                                </div>
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                    <p data-testid={`resultado-por-produto-${n}`} className={`text-sm ${c.falta ? 'text-amber-800' : 'text-gray-700'}`}>
                                        {c.falta
                                            ? AVISOS[c.falta]
                                            : c.parteTributada === 0
                                                ? 'Não paga imposto: entra na média como 0%.'
                                                : `${c.parteTributada < 100 ? `${pct(c.parteTributada)}% de ${reais(c.receita)} × ` : `${reais(c.receita)} × `}${pct(c.aliquota ?? 0)}%${c.origem === 'anexo' ? ' (tabela do anexo)' : ''} = ${reais(c.imposto ?? 0)}`}
                                    </p>
                                    {apagando === linha.id ? (
                                        <span className="flex items-center gap-2 text-sm">
                                            <span className="text-gray-700">Apagar esta linha?</span>
                                            <button type="button" onClick={() => { onChange(linhas.filter(l => l.id !== linha.id)); setApagando(null); }} className="font-semibold text-red-700 underline">Sim, apagar</button>
                                            <button type="button" onClick={() => setApagando(null)} className="font-semibold text-gray-700 underline">Não</button>
                                        </span>
                                    ) : (
                                        <button type="button" onClick={() => setApagando(linha.id)} aria-label={`Apagar a linha ${n}${linha.nome ? `: ${linha.nome}` : ''}`} className="text-sm font-semibold text-gray-600 underline">
                                            Apagar linha
                                        </button>
                                    )}
                                </div>
                            </li>
                        );
                    })}
                </ul>
            )}

            <div className="flex flex-wrap gap-3">
                <button type="button" onClick={acrescentar} disabled={cheia} className="rounded-xl border border-gray-300 px-4 py-2 text-sm font-semibold text-gray-800 disabled:cursor-not-allowed disabled:text-gray-400">
                    Acrescentar produto ou serviço
                </button>
                {queFaltamDaColeta.length > 0 && !cheia && (
                    <button type="button" onClick={trazerDaColeta} className="rounded-xl border border-gray-300 px-4 py-2 text-sm font-semibold text-gray-800">
                        {queFaltamDaColeta.length === 1 ? 'Trazer 1 produto da Coleta de Dados' : `Trazer ${queFaltamDaColeta.length} produtos da Coleta de Dados`}
                    </button>
                )}
            </div>
            {cheia && <p className="text-xs text-gray-600">{`Limite de ${LIMITE_DE_LINHAS_POR_PRODUTO} linhas. Junte os produtos que pagam o mesmo imposto numa linha só.`}</p>}

            {linhas.length > 0 && (
                <div data-testid="media-por-produto" className="rounded-xl bg-gray-50 p-4 space-y-2">
                    {conta.media === null ? (
                        <p className="text-sm text-amber-800">Complete as linhas acima para ver a média.</p>
                    ) : (
                        <>
                            <p className="text-sm text-gray-700">{`Imposto das linhas: ${reais(conta.impostoTotal)} ÷ receita das linhas: ${reais(conta.receitaTotal)}`}</p>
                            <p className="text-lg font-bold text-gray-900">{`Média: ${pct(conta.media)}% sobre a venda`}</p>
                        </>
                    )}
                    {ehSimples && usaAnexo && (
                        <p className="text-xs text-gray-600">{`Faixa do Simples achada com ${reais(conta.faturamentoDaFaixa)} de faturamento da empresa inteira em 12 meses${num(faturamento12Meses) > 0 ? '' : ' (soma das linhas)'}.`}</p>
                    )}
                    <p className="text-xs text-gray-600">
                        O plano usa uma alíquota só, igual em todos os meses. Se a mistura de produtos mudar muito ao longo do ano, refaça esta conta. Confirme os números com o contador.
                    </p>
                    {mediaZero && (
                        <p className="text-sm text-amber-800">A média deu 0%. O plano lê 0 como "não informado", por isso não dá para usar. Se a empresa não paga imposto sobre a venda, fale com o contador.</p>
                    )}
                    <button
                        type="button"
                        disabled={mediaRedonda === null || mediaZero || jaEstaNoPlano}
                        onClick={() => mediaRedonda !== null && !mediaZero && onUsar(mediaRedonda)}
                        className="rounded-xl bg-brand-orange px-4 py-2 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:bg-gray-300"
                    >
                        {mediaRedonda === null || mediaZero ? 'Usar a média' : jaEstaNoPlano ? `O plano já usa ${textoDoMeioPonto(mediaRedonda)}%` : `Usar ${textoDoMeioPonto(mediaRedonda)}%`}
                    </button>
                </div>
            )}
        </section>
    );
};

export default ImpostoPorProdutoCard;
