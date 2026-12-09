import React, { useEffect, useRef, useState } from 'react';
import { usePlan } from '../hooks/usePlanData';
import { iaConfigurada, sugerirCaminhosDeCrescimento } from '../services/geminiService';
import type { View } from '../types';
import { caminhosGuardados, MAX_CAMINHOS_GUARDADOS, type CaminhoDeCrescimento } from '../utils/caminhosDeCrescimento';
import CartaoDeAcaoSugerida from './shared/CartaoDeAcaoSugerida';

const somaDoAno = (v: unknown): number | null => {
    if (!v || typeof v !== 'object') return null;
    const numeros = Object.values(v as Record<string, unknown>).filter((x): x is number => typeof x === 'number' && Number.isFinite(x));
    return numeros.length ? numeros.reduce((s, x) => s + x, 0) : null;
};

interface CaminhoNaTela extends CaminhoDeCrescimento { chave: string; acoesNaTela: { chave: string; acao: CaminhoDeCrescimento['acoes'][number] }[] }

/**
 * "Como crescer: caminhos sugeridos pela IA". Os caminhos vivem na tela; cada ação entra no Plano de Ação só no
 * clique (mesma validação e mesmo cartão das outras propostas); o texto do caminho só com "Guardar este caminho".
 */
const CaminhosDeCrescimento: React.FC<{ onIrPara?: (v: View) => void }> = ({ onIrPara }) => {
    const { planData, goals2026, summary2025, anoPlano, anoBase, adicionarAcoesSugeridas, guardarCaminhoDeCrescimento, removerCaminhoDeCrescimento } = usePlan();
    const [caminhos, setCaminhos] = useState<CaminhoNaTela[]>([]);
    const [pedindo, setPedindo] = useState(false);
    const [erro, setErro] = useState('');
    const [semChave, setSemChave] = useState(false);
    const [adicionadas, setAdicionadas] = useState(0);
    const geracao = useRef(0);
    // Trocar de ano descarta os caminhos e a resposta que ainda estava a caminho.
    useEffect(() => {
        geracao.current += 1;
        setCaminhos([]); setPedindo(false); setErro(''); setAdicionadas(0);
    }, [anoPlano]);

    const guardados = caminhosGuardados(planData?.analysis?.caminhosDeCrescimento);
    const cheio = guardados.length >= MAX_CAMINHOS_GUARDADOS;

    const pedir = async () => {
        setErro('');
        if (!iaConfigurada(planData?.companyProfile)) { setSemChave(true); return; }
        setSemChave(false);
        const minha = ++geracao.current;
        setPedindo(true);
        setCaminhos([]);
        try {
            const numeros = { metaReceita: somaDoAno(goals2026?.financeiras?.metaReceita), receitaBase: summary2025?.receitaBrutaTotal ?? null };
            const resposta = await sugerirCaminhosDeCrescimento(planData, numeros, { anoPlano, anoBase });
            if (minha !== geracao.current) return;
            setCaminhos(resposta.map((c, i) => ({
                ...c, chave: `${minha}-${i}`,
                acoesNaTela: c.acoes.map((acao, j) => ({ chave: `${minha}-${i}-${j}`, acao })),
            })));
            if (resposta.length === 0) setErro('A IA não devolveu nenhum caminho válido. Tente de novo.');
        } catch (e) {
            if (minha !== geracao.current) return;
            setErro(e instanceof Error ? e.message : 'Não foi possível sugerir caminhos agora.');
        } finally {
            if (minha === geracao.current) setPedindo(false);
        }
    };

    const tirarAcao = (chaveDoCaminho: string, chaveDaAcao: string) => setCaminhos(lista => lista.map(c =>
        c.chave !== chaveDoCaminho ? c : { ...c, acoesNaTela: c.acoesNaTela.filter(a => a.chave !== chaveDaAcao) }));
    const adicionar = (c: CaminhoNaTela, chaveDaAcao: string) => {
        const item = c.acoesNaTela.find(a => a.chave === chaveDaAcao);
        if (!item) return;
        adicionarAcoesSugeridas([item.acao]);
        setAdicionadas(n => n + 1);
        tirarAcao(c.chave, chaveDaAcao);
    };

    return (
        <section aria-label="Como crescer: caminhos sugeridos pela IA" className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100 space-y-4 mt-6">
            <h2 className="text-xl font-bold text-gray-900 border-b pb-3">Como crescer: caminhos sugeridos pela IA</h2>
            <p className="text-sm text-gray-600">
                A IA lê o que você preencheu nesta etapa (perfil, canvas, SWOT, Oceano Azul, Bowman, portfólio, crescimento do mercado,
                a sua meta de receita e a pesquisa guardada) e sugere até 3 caminhos, cada um com ações. As ações só entram no
                Plano de Ação com o seu clique; o caminho só fica no plano se você clicar em "Guardar este caminho".
            </p>
            <button type="button" data-guia="ana-caminhos-botao" onClick={pedir} disabled={pedindo}
                className="px-4 py-2 text-sm font-semibold text-white bg-brand-orange rounded-xl hover:opacity-90 disabled:bg-gray-400">
                {pedindo ? 'Pedindo à IA...' : 'Sugerir caminhos de crescimento'}
            </button>
            {semChave && (
                <p className="text-sm text-gray-700 bg-gray-50 border border-gray-200 rounded-lg p-3">
                    Para a IA sugerir caminhos, cole a sua chave em Configurações.{' '}
                    {onIrPara && <button type="button" onClick={() => onIrPara('settings')} className="font-semibold underline">Ir para Configurações</button>}
                </p>
            )}
            {erro && <p role="alert" className="p-3 text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg">{erro}</p>}

            {caminhos.length > 0 && (
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                    {caminhos.map(c => {
                        const jaGuardado = guardados.some(g => g.nome === c.nome && g.tipo === c.tipo);
                        return (
                            <article key={c.chave} aria-label={c.nome} className="p-4 bg-orange-50 border border-orange-200 rounded-xl space-y-2">
                                {/* Texto da IA sempre como texto puro: nunca HTML nem link. */}
                                <h3 className="text-base font-bold text-gray-900 break-words">{c.nome}</h3>
                                <p className="text-xs font-semibold uppercase text-orange-800">{c.tipo}</p>
                                <p className="text-sm text-gray-700 break-words"><span className="font-medium">Por quê:</span> {c.porQue || 'não informado'}</p>
                                <p className="text-sm text-gray-700 break-words"><span className="font-medium">O que precisa:</span> {c.oQuePrecisa || 'não informado'}</p>
                                <p className="text-sm text-gray-700 break-words"><span className="font-medium">Risco:</span> {c.risco || 'não informado'}</p>
                                <button type="button" disabled={jaGuardado || cheio}
                                    onClick={() => guardarCaminhoDeCrescimento({ nome: c.nome, tipo: c.tipo, porQue: c.porQue, oQuePrecisa: c.oQuePrecisa, risco: c.risco })}
                                    className="px-3 py-1.5 text-sm font-semibold text-brand-blue border border-brand-blue rounded-lg hover:bg-blue-50 disabled:opacity-50">
                                    {jaGuardado ? 'Já guardado' : 'Guardar este caminho'}
                                </button>
                                {cheio && !jaGuardado && (
                                    <p className="text-xs text-gray-600">O plano já tem {MAX_CAMINHOS_GUARDADOS} caminhos guardados. Tire um para guardar outro.</p>
                                )}
                                {c.acoesNaTela.length > 0 && (
                                    <ul aria-label={`Ações do caminho ${c.nome}`} className="space-y-2 pt-2">
                                        {c.acoesNaTela.map(({ chave, acao }) => (
                                            <CartaoDeAcaoSugerida key={chave} acao={acao} onAdicionar={() => adicionar(c, chave)} onIgnorar={() => tirarAcao(c.chave, chave)} />
                                        ))}
                                    </ul>
                                )}
                            </article>
                        );
                    })}
                </div>
            )}
            {adicionadas > 0 && (
                <p role="status" className="text-sm text-green-700">
                    Você adicionou {adicionadas === 1 ? '1 ação' : `${adicionadas} ações`} no Plano de Ação.
                </p>
            )}

            {guardados.length > 0 && (
                <div role="region" aria-label="Caminhos guardados no plano" className="rounded-xl border border-gray-200 p-4 space-y-2">
                    <h3 className="text-base font-bold text-gray-900">Caminhos guardados no plano</h3>
                    <ul className="space-y-2">
                        {guardados.map(g => (
                            <li key={`${g.tipo}-${g.nome}`} className="text-sm text-gray-700 border-b border-gray-100 pb-2">
                                <p className="font-semibold text-gray-900 break-words">{g.nome} <span className="text-xs font-normal text-gray-500">({g.tipo})</span></p>
                                {g.porQue && <p className="break-words">{g.porQue}</p>}
                                <button type="button" onClick={() => removerCaminhoDeCrescimento(g)} className="text-xs font-semibold text-red-600 hover:underline">Tirar do plano</button>
                            </li>
                        ))}
                    </ul>
                </div>
            )}
        </section>
    );
};

export default CaminhosDeCrescimento;
