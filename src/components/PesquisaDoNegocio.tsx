import React, { useState } from 'react';
import { usePlan } from '../hooks/usePlanData';
import { iaConfigurada, pesquisarONegocio } from '../services/geminiService';
import type { PesquisaDoNegocio as Resultado } from '../services/geminiService';
import type { GrupoDaPesquisa, ItemDaPesquisa, View } from '../types';
import { fonteSegura, GRUPOS_DA_PESQUISA, MAX_GUARDADOS, mesmoItem, pesquisaGuardada } from '../utils/pesquisaDoNegocio';

const TITULOS: Record<GrupoDaPesquisa, string> = { mercado: 'Mercado', concorrentes: 'Concorrentes', ferramentas: 'Ferramentas' };

/**
 * A fonte de um item: nome e endereço como texto simples, nunca link. O endereço vem da IA e o caminho ou o
 * subdomínio podem carregar dado do plano; um clique o entregaria. O aluno copia e abre se quiser conferir.
 */
const Fonte: React.FC<{ item: ItemDaPesquisa }> = ({ item }) => {
    const url = fonteSegura(item.fonte);
    if (!url) return null;
    return (
        <p className="text-xs text-gray-500">
            {'Fonte: '}
            <span className="font-semibold text-gray-700">{item.nomeDaFonte}</span>
            {' — '}
            <span className="select-all break-all">{url}</span>
        </p>
    );
};
const AVISO_DA_FONTE = 'Confira a fonte antes de confiar: copie o endereço e abra no navegador.';

/** "Pesquisa sobre o seu negócio": a IA pesquisa na web; o aluno guarda no plano só o que escolher, item a item. */
const PesquisaDoNegocio: React.FC<{ onIrPara?: (v: View) => void }> = ({ onIrPara }) => {
    const { planData, anoPlano, anoBase, guardarPesquisaDoNegocio, removerPesquisaDoNegocio } = usePlan();
    const [resultado, setResultado] = useState<Resultado | null>(null);
    const [pesquisando, setPesquisando] = useState(false);
    const [erro, setErro] = useState('');
    const [semChave, setSemChave] = useState(false);

    const guardados = pesquisaGuardada(planData?.analysis?.pesquisaDoNegocio);
    const cheio = guardados.length >= MAX_GUARDADOS;

    const pesquisar = async () => {
        setErro('');
        if (!iaConfigurada(planData?.companyProfile)) { setSemChave(true); return; }
        setSemChave(false);
        setPesquisando(true);
        try {
            setResultado(await pesquisarONegocio(planData?.companyProfile, { anoPlano, anoBase }));
        } catch (e) {
            setErro(e instanceof Error ? e.message : 'Não foi possível pesquisar agora.');
        } finally {
            setPesquisando(false);
        }
    };
    const ignorar = (item: ItemDaPesquisa) => resultado && setResultado({
        ...resultado,
        [item.grupo]: resultado[item.grupo].filter(i => !mesmoItem(i, item)),
    });

    return (
        <section className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100 space-y-4" aria-label="Pesquisa sobre o seu negócio">
            <h2 className="text-xl font-bold text-gray-900 border-b pb-3">Pesquisa sobre o seu negócio</h2>
            <p className="text-sm text-gray-600">
                A IA pesquisa na internet sobre o seu mercado, os concorrentes da sua cidade e as ferramentas do seu ramo.
                Cada item mostra de onde veio. Nada entra no plano até você clicar em "Guardar no plano". Ficam guardados no
                plano e entram na análise estratégica como informação. As ações que a IA sugerir você aprova uma a uma.
            </p>
            <button type="button" data-guia="ana-pesquisa-botao" onClick={pesquisar} disabled={pesquisando}
                className="px-4 py-2 bg-brand-orange text-white text-sm font-semibold rounded-xl hover:opacity-90 disabled:opacity-50">
                {pesquisando ? 'Pesquisando (pode levar até 1 minuto)...' : 'Pesquisar'}
            </button>

            {semChave && (
                <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800 space-y-1">
                    <p>Para usar a IA, cole a sua chave em Configurações.</p>
                    {onIrPara && (
                        <button type="button" onClick={() => onIrPara('settings')} className="font-semibold underline">Ir para Configurações</button>
                    )}
                </div>
            )}
            {erro && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">{erro}</p>}

            {resultado && (
                <div className="space-y-4">
                    <p className="text-xs text-gray-600">{AVISO_DA_FONTE}</p>
                    {cheio && (
                        <p className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
                            {`Você já guardou ${MAX_GUARDADOS} itens, o máximo. Remova algum para guardar outro.`}
                        </p>
                    )}
                    {resultado.descartados > 0 && (
                        <p className="text-xs text-gray-500">
                            {`${resultado.descartados} ${resultado.descartados === 1 ? 'item veio' : 'itens vieram'} sem fonte válida e ficaram de fora.`}
                        </p>
                    )}
                    {GRUPOS_DA_PESQUISA.map(grupo => (
                        <div key={grupo} className="space-y-2">
                            <h3 className="text-md font-bold text-gray-800">{TITULOS[grupo]}</h3>
                            {grupo === 'concorrentes' && resultado.semCidade && (
                                <div className="text-sm text-gray-600 space-y-1">
                                    <p>Para ver os concorrentes da sua cidade, informe a cidade em Configurações.</p>
                                    {onIrPara && (
                                        <button type="button" onClick={() => onIrPara('settings')} className="font-semibold text-brand-orange underline">
                                            Informar a cidade
                                        </button>
                                    )}
                                </div>
                            )}
                            {resultado[grupo].length === 0 && !(grupo === 'concorrentes' && resultado.semCidade) && (
                                <p className="text-sm text-gray-500">A IA não trouxe nada com fonte para este grupo.</p>
                            )}
                            <ul className="divide-y divide-gray-100">
                                {resultado[grupo].map((item, i) => {
                                    const jaGuardado = guardados.some(g => mesmoItem(g, item));
                                    return (
                                        <li key={`${item.fonte}|${item.titulo}`} data-testid={`pesquisa-${grupo}-${i}`} className="py-3 flex flex-col sm:flex-row sm:items-start gap-2">
                                            <div className="flex-1 min-w-0 space-y-1">
                                                <p className="text-sm font-semibold text-gray-900">{item.titulo}</p>
                                                <p className="text-sm text-gray-700">{item.resumo}</p>
                                                <Fonte item={item} />
                                            </div>
                                            {jaGuardado ? (
                                                <span className="text-sm font-semibold text-green-700">Guardado</span>
                                            ) : (
                                                <div className="flex gap-2 shrink-0">
                                                    <button type="button" disabled={cheio} onClick={() => guardarPesquisaDoNegocio(item)}
                                                        className="px-3 py-1 text-sm font-semibold text-white bg-brand-orange rounded-lg disabled:cursor-not-allowed disabled:bg-gray-300">
                                                        Guardar no plano
                                                    </button>
                                                    <button type="button" onClick={() => ignorar(item)}
                                                        className="px-3 py-1 text-sm font-semibold text-gray-700 border border-gray-300 rounded-lg hover:bg-gray-50">
                                                        Ignorar
                                                    </button>
                                                </div>
                                            )}
                                        </li>
                                    );
                                })}
                            </ul>
                        </div>
                    ))}
                </div>
            )}

            {guardados.length > 0 && (
                <div className="space-y-2 border-t pt-4">
                    <h3 className="text-md font-bold text-gray-800">{`Guardados (${guardados.length} de ${MAX_GUARDADOS})`}</h3>
                    <p className="text-xs text-gray-600">{AVISO_DA_FONTE}</p>
                    <ul aria-label="Guardados" className="divide-y divide-gray-100">
                        {guardados.map(item => (
                            <li key={`${item.fonte}|${item.titulo}`} className="py-2 flex flex-col sm:flex-row sm:items-start gap-2">
                                <div className="flex-1 min-w-0 space-y-1">
                                    <p className="text-sm font-semibold text-gray-900">{item.titulo}</p>
                                    <p className="text-sm text-gray-700">{item.resumo}</p>
                                    <Fonte item={item} />
                                </div>
                                <button type="button" onClick={() => removerPesquisaDoNegocio({ fonte: item.fonte, titulo: item.titulo })}
                                    className="px-3 py-1 text-sm font-semibold text-gray-700 border border-gray-300 rounded-lg hover:bg-gray-50 shrink-0">
                                    Remover
                                </button>
                            </li>
                        ))}
                    </ul>
                </div>
            )}
        </section>
    );
};

export default PesquisaDoNegocio;
