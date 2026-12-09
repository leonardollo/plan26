import React, { useEffect, useRef, useState } from 'react';
import { usePlan } from '../hooks/usePlanData';
import { DataMarcada, EconomiaGuardada, Indicador, MONTHS, MONTH_LABELS, Month, PlanData, View } from '../types';
import { formatCurrency } from '../utils/formatters';
import {
    DIAS_POR_SEMANA_PADRAO, HORAS_POR_DIA_PADRAO, MAX_DATAS, MAX_NOME_DA_DATA,
    calendarioSeguro, dataMarcadaSegura, datasDoComercio, diasUteisPorMes, feriadosNacionais,
} from '../utils/calculos/calendario';
import {
    FAIXA_DA_INFLACAO_SUGERIDA, MENSAGEM_SEM_ECONOMIA, buscarEconomia, guardarEconomia,
    lerEconomiaGuardada, precisaBuscar,
} from '../services/bancoCentral';
import { dataDaFoto, fotoDaConsulta, fotoDaEconomiaSegura, fotoVelha, telaDifereDaFoto, textoDaFotoParaIa } from '../utils/economiaDoPlano';
import CamposDeFuncionamento, { horasValidas } from './shared/CamposDeFuncionamento';

const dataBr = (iso: string) => iso.split('-').reverse().join('/');
const pct = (v: number) => `${v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%`;
const juntarComE = (itens: string[]) => (itens.length <= 1 ? itens.join('') : `${itens.slice(0, -1).join(', ')} e ${itens[itens.length - 1]}`);

/** Valor de um campo da aba 1 do levantamento (coluna B), como veio da planilha. */
function campoDoLevantamento(planData: Partial<PlanData> | undefined, chave: string): unknown {
    const campos = planData?.levantamento?.abas?.['1-empresa']?.campos as Record<string, { colunas?: Record<string, unknown> }> | undefined;
    return campos?.[chave]?.colunas?.B ?? null;
}
const diasValidos = (v: unknown) => (typeof v === 'number' && Number.isInteger(v) && v >= 1 && v <= 7 ? v : null);

/** Junta a busca nova com a guardada: indicador que falhou agora fica com o último valor (e a data dele). */
function juntarEconomia(anterior: EconomiaGuardada | undefined, nova: EconomiaGuardada, anoPlano: number): EconomiaGuardada {
    const focusAnterior = anterior?.focus?.ano === anoPlano ? anterior.focus : undefined;
    const focus = focusAnterior || nova.focus ? { ...focusAnterior, ...nova.focus, ano: anoPlano } : undefined;
    return {
        ...(anterior?.selic ? { selic: anterior.selic } : {}),
        ...(anterior?.ipca12m ? { ipca12m: anterior.ipca12m } : {}),
        ...(anterior?.dolar ? { dolar: anterior.dolar } : {}),
        ...nova,
        ...(focus ? { focus } : {}),
    };
}

const LinhaDaEconomia: React.FC<{ rotulo: string; indicador?: Indicador; formato: (v: number) => string; frase?: string; paraQueServe?: string }> = ({ rotulo, indicador, formato, frase, paraQueServe }) => (
    <div className="py-2 flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <span className="text-sm text-gray-700 sm:w-72">{rotulo}</span>
        {indicador ? (
            <>
                <span className="text-base font-bold text-gray-900">{formato(indicador.valor)}</span>
                <span className="text-xs text-gray-500">{`em ${dataBr(indicador.data)}`}</span>
            </>
        ) : (
            <span className="text-sm text-gray-400">sem dado</span>
        )}
        {frase && <p className="w-full text-xs text-gray-500">{frase}</p>}
        {paraQueServe && <p className="w-full text-xs text-brand-blue">{`Para que serve no plano: ${paraQueServe}`}</p>}
    </div>
);

interface Props {
    onIrPara?: (v: View) => void;
    /** Só para teste: o fetch e o dia de hoje. */
    buscar?: typeof fetch;
    hoje?: Date;
}

/** Calendário do ano (dias úteis, feriados e datas do comércio), economia do Banco Central e sazonalidade. */
const CalendarioEEconomia: React.FC<Props> = ({ onIrPara, buscar, hoje: hojeDoTeste }) => {
    const { planData, anoPlano, goals2026, updateCalendario, updateCommercialPlanning, updateInflation, guardarFotoDaEconomia } = usePlan();
    const [hoje] = useState(() => hojeDoTeste ?? new Date());
    const cal = calendarioSeguro(planData?.calendario);
    const diasPorSemana = cal?.diasPorSemana ?? DIAS_POR_SEMANA_PADRAO;
    const horasPorDia = cal?.horasPorDia ?? HORAS_POR_DIA_PADRAO;
    const datas = cal?.datas ?? [];

    const uteis = diasUteisPorMes(anoPlano, cal);
    const totalDoAno = MONTHS.reduce((s, m) => s + uteis[m], 0);
    const diasDoFunilBruto = planData?.commercialPlanning?.salesFunnel?.workingDays;
    // Mesmo número que Comercial e RH mostra: sem dias no funil, ele usa 252.
    const diasDoFunil = typeof diasDoFunilBruto === 'number' && Number.isFinite(diasDoFunilBruto) && diasDoFunilBruto > 0 ? diasDoFunilBruto : 252;

    const sugestaoDias = diasValidos(campoDoLevantamento(planData, 'campo/dias-de-funcionamento-por-semana'));
    const sugestaoHoras = horasValidas(campoDoLevantamento(planData, 'campo/horas-de-funcionamento-por-dia'));
    const sugestaoDiferente = (sugestaoDias !== null && sugestaoDias !== diasPorSemana) || (sugestaoHoras !== null && sugestaoHoras !== horasPorDia);

    // Economia: a consulta fica no navegador (abrir a tela não grava nada). Busca ao abrir, no máximo uma
    // vez por dia, salvo indicador que faltou na última consulta. A do calendário (versão antiga) é ignorada.
    // Só o clique em "Atualizar" grava a foto em planData.economia, que é a que a IA lê.
    const [economia, setEconomia] = useState<EconomiaGuardada | undefined>(() => lerEconomiaGuardada(anoPlano));
    const [estado, setEstado] = useState<'parado' | 'buscando' | 'falhou'>('parado');
    const montado = useRef(true);
    const jaBuscouAoAbrir = useRef(false);

    // `noClique`: só o clique em "Atualizar" grava a foto no plano (é a que a IA lê). A busca ao abrir não grava.
    const atualizar = async (noClique = false) => {
        setEstado('buscando');
        try {
            const nova = await buscarEconomia(anoPlano, buscar);
            if (!montado.current) return;
            const junta = juntarEconomia(lerEconomiaGuardada(anoPlano), nova, anoPlano);
            guardarEconomia(anoPlano, junta);
            // A foto leva só o que veio nesta busca: número antigo guardado não ganha a data de hoje.
            if (noClique) guardarFotoDaEconomia(fotoDaConsulta(nova, new Date()));
            setEconomia(junta);
            setEstado('parado');
        } catch {
            if (montado.current) setEstado('falhou');
        }
    };

    useEffect(() => {
        montado.current = true;
        if (!jaBuscouAoAbrir.current && precisaBuscar(economia, hoje)) {
            jaBuscouAoAbrir.current = true;
            void atualizar();
        }
        return () => { montado.current = false; };
        // Só ao abrir a tela: a busca não se repete a cada mudança do plano.
    }, []);

    const focus = economia?.focus?.ano === anoPlano ? economia.focus : undefined;
    const fotoDoPlano = fotoDaEconomiaSegura(planData?.economia);
    const [infMin, infMax] = FAIXA_DA_INFLACAO_SUGERIDA;
    const inflacaoSugerida = focus?.ipca && focus.ipca.valor >= infMin && focus.ipca.valor <= infMax
        ? Math.round(focus.ipca.valor * 100) / 100 : null;
    const inflacaoDasMetas = typeof goals2026?.inflacaoPrevista === 'number' && Number.isFinite(goals2026.inflacaoPrevista)
        ? goals2026.inflacaoPrevista : null;
    const metasJaUsam = inflacaoSugerida !== null && inflacaoDasMetas !== null && Math.round(inflacaoDasMetas * 100) / 100 === inflacaoSugerida;

    // Datas do aluno: só do ano do plano.
    const [novaData, setNovaData] = useState(`${anoPlano}-01-01`);
    const [novoNome, setNovoNome] = useState('');
    const [novoTipo, setNovoTipo] = useState<'feriado' | 'data'>('feriado');
    const [erroDaData, setErroDaData] = useState('');
    const acrescentar = () => {
        const nova = dataMarcadaSegura({ id: `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`, data: novaData, nome: novoNome, tipo: novoTipo });
        if (!nova) { setErroDaData('Escolha a data e escreva o nome.'); return; }
        if (!nova.data.startsWith(`${anoPlano}-`)) { setErroDaData(`A data precisa ser de ${anoPlano}.`); return; }
        if (datas.length >= MAX_DATAS) { setErroDaData(`Cabem até ${MAX_DATAS} datas.`); return; }
        updateCalendario({ datas: [...datas, nova] });
        setNovaData(`${anoPlano}-01-01`); setNovoNome(''); setErroDaData('');
    };
    // Pela posição na lista: id repetido (dado antigo) não pode levar outra data junto.
    const tirar = (indice: number) => updateCalendario({ datas: datas.filter((_, j) => j !== indice) });

    const feriados = feriadosNacionais(anoPlano);
    // Data do comércio igual a um feriado (mesmo dia, mesmo nome, como o Natal) aparece uma vez, como feriado.
    const comercio = datasDoComercio(anoPlano).filter(c => !feriados.some(f => f.data === c.data && f.nome === c.nome));
    const doMes = <T extends { data: string }>(lista: T[], i: number) => lista.filter(x => x.data.startsWith(`${anoPlano}-${String(i + 1).padStart(2, '0')}-`));
    const dia = (iso: string) => `${Number(iso.slice(8, 10))}/${Number(iso.slice(5, 7))}`;

    // Sazonalidade
    const receitaBase = planData?.financialSheet?.receitaBruta?.values2025;
    const comReceita = MONTHS
        .map(m => ({ m, v: typeof receitaBase?.[m] === 'number' && Number.isFinite(receitaBase[m]) ? (receitaBase[m] as number) : 0 }))
        .filter(x => x.v > 0);
    const maior = comReceita.reduce((s, x) => Math.max(s, x.v), 0);
    const ordenados = [...comReceita].sort((a, b) => b.v - a.v);
    // Até metade dos meses com receita em cada lista (teto 3): fortes e fracos nunca repetem mês.
    const quantos = Math.min(3, Math.floor(comReceita.length / 2));
    const fortes = ordenados.slice(0, quantos);
    const fracos = quantos > 0 ? ordenados.slice(-quantos).reverse() : [];
    const nomes = (xs: { m: Month }[]) => juntarComE(xs.map(x => MONTH_LABELS[x.m].toLowerCase()));
    const fortesDoLevantamento = campoDoLevantamento(planData, 'campo/meses-mais-fortes-do-ano');
    const fracosDoLevantamento = campoDoLevantamento(planData, 'campo/meses-mais-fracos-do-ano');
    const texto = (v: unknown) => {
        const t = typeof v === 'string' ? v.trim() : typeof v === 'number' ? String(v) : '';
        return t === '' ? null : t.slice(0, 200);
    };

    const caixa = 'bg-white p-5 rounded-2xl border border-gray-200 space-y-3';
    const botao = 'px-3 py-2 bg-brand-orange text-white text-sm font-semibold rounded-xl hover:opacity-90 disabled:opacity-50 no-print';
    const campo = 'p-2 border border-gray-300 rounded-lg bg-white text-gray-900 text-sm';

    return (
        <div className="space-y-6">
            <header>
                <h1 className="text-3xl font-extrabold text-gray-900 tracking-tight">Calendário e economia {anoPlano}</h1>
                <p className="text-gray-500 mt-2">Quantos dias a sua empresa trabalha em cada mês, as datas que vendem mais e o que a economia espera para {anoPlano}.</p>
            </header>

            <section className={caixa} aria-label="Como a sua empresa funciona">
                <h2 className="text-lg font-bold text-gray-900">Como a sua empresa funciona</h2>
                <div className="flex flex-wrap gap-4 items-end">
                    <CamposDeFuncionamento campo={campo} />
                    <label data-guia="cal-facultativos" className="text-sm text-gray-700 flex items-center gap-2">
                        <input
                            type="checkbox"
                            aria-label="Contar Carnaval e Corpus Christi como folga"
                            checked={cal?.contarPontosFacultativos === true}
                            onChange={e => updateCalendario({ contarPontosFacultativos: e.target.checked })}
                        />
                        Contar Carnaval e Corpus Christi como folga
                    </label>
                </div>
                {sugestaoDiferente && (
                    <div data-guia="cal-levantamento" className="p-3 bg-amber-50 border border-amber-200 rounded-lg text-sm text-amber-800 flex flex-wrap items-center gap-3">
                        <span>{`No levantamento: ${[
                            sugestaoDias !== null ? `${sugestaoDias} dias por semana` : null,
                            sugestaoHoras !== null ? `${sugestaoHoras.toLocaleString('pt-BR')} horas por dia` : null,
                        ].filter(Boolean).join(', ')}.`}</span>
                        <button
                            type="button"
                            onClick={() => updateCalendario({
                                ...(sugestaoDias !== null ? { diasPorSemana: sugestaoDias } : {}),
                                ...(sugestaoHoras !== null ? { horasPorDia: sugestaoHoras } : {}),
                            })}
                            className="font-semibold text-brand-orange hover:underline no-print"
                        >
                            Usar o que veio do levantamento
                        </button>
                    </div>
                )}
            </section>

            <section className={caixa} aria-label="O ano mês a mês">
                <div className="flex flex-wrap items-baseline justify-between gap-3">
                    <h2 className="text-lg font-bold text-gray-900">O ano mês a mês</h2>
                    <p data-guia="cal-total" className="text-base font-bold text-brand-blue">{`${totalDoAno} dias úteis no ano`}</p>
                </div>
                <div data-guia="cal-funil" className="flex flex-wrap items-center gap-3 text-sm text-gray-700">
                    <span>{`O Funil de Vendas usa ${diasDoFunil} dias úteis nas contas dele. A Rotina do time (Comercial e RH) já usa os ${totalDoAno} do calendário.`}</span>
                    {diasDoFunil !== totalDoAno && (
                        <button type="button" onClick={() => updateCommercialPlanning('salesFunnel', 'workingDays', String(totalDoAno))} className={botao}>
                            {`Usar os ${totalDoAno} do calendário`}
                        </button>
                    )}
                </div>
                <div data-guia="cal-meses" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                    {MONTHS.map((m, i) => {
                        const feriadosDoMes = doMes(feriados, i);
                        const comercioDoMes = doMes(comercio, i);
                        const doAluno = doMes(datas, i);
                        return (
                            <section key={m} aria-label={MONTH_LABELS[m]} className="border border-gray-200 rounded-xl p-3 space-y-1">
                                <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                                    <h3 className="font-semibold text-gray-900">{MONTH_LABELS[m]}</h3>
                                    <span className="text-sm font-bold text-brand-blue">{`${uteis[m]} dias úteis`}</span>
                                </div>
                                <ul className="text-xs text-gray-600 space-y-0.5">
                                    {feriadosDoMes.map(f => (
                                        <li key={`f${f.data}${f.nome}`}>{`${dia(f.data)} ${f.nome}${f.facultativo ? ' (ponto facultativo)' : ''}`}</li>
                                    ))}
                                    {doAluno.map(d => (
                                        <li key={`a${d.id}`} className="text-gray-800">{`${dia(d.data)} ${d.nome}${d.tipo === 'feriado' ? ' (feriado seu)' : ' (data sua)'}`}</li>
                                    ))}
                                    {comercioDoMes.map(c => (
                                        <li key={`c${c.data}${c.nome}`} className="text-brand-orange">{`${dia(c.data)} ${c.nome}`}</li>
                                    ))}
                                </ul>
                            </section>
                        );
                    })}
                </div>
            </section>

            <section className={caixa} aria-label="Feriados da sua cidade e datas do seu setor">
                <h2 className="text-lg font-bold text-gray-900">Feriados da sua cidade e datas do seu setor</h2>
                <p className="text-sm text-gray-500">Feriado em dia que a empresa abre tira um dia útil. Data importante só aparece no calendário.</p>
                {datas.length > 0 && (
                    <ul className="divide-y divide-gray-100 text-sm">
                        {datas.map((d: DataMarcada, indice) => ({ d, indice })).sort((a, b) => a.d.data.localeCompare(b.d.data)).map(({ d, indice }) => (
                            <li key={`${indice}-${d.id}`} className="py-1.5 flex flex-wrap items-center gap-3">
                                <span className="text-gray-500 w-24">{dataBr(d.data)}</span>
                                <span className="text-gray-900">{d.nome}</span>
                                <span className="text-xs text-gray-500">{d.tipo === 'feriado' ? 'feriado' : 'data importante'}</span>
                                <button type="button" aria-label={`Tirar ${d.nome}`} onClick={() => tirar(indice)} className="text-xs text-brand-orange font-semibold hover:underline no-print">
                                    Tirar
                                </button>
                            </li>
                        ))}
                    </ul>
                )}
                <div data-guia="cal-nova-data" className="flex flex-wrap gap-3 items-end">
                    <label className="text-sm text-gray-700 flex flex-col gap-1">
                        Data
                        <input type="date" aria-label="Data" min={`${anoPlano}-01-01`} max={`${anoPlano}-12-31`} value={novaData} onChange={e => setNovaData(e.target.value)} className={campo} />
                    </label>
                    <label className="text-sm text-gray-700 flex flex-col gap-1">
                        Nome
                        <input type="text" aria-label="Nome" maxLength={MAX_NOME_DA_DATA} value={novoNome} onChange={e => setNovoNome(e.target.value)} placeholder="Ex: Aniversário da cidade" className={`${campo} w-64`} />
                    </label>
                    <label className="text-sm text-gray-700 flex flex-col gap-1">
                        Tipo
                        <select aria-label="Tipo" value={novoTipo} onChange={e => setNovoTipo(e.target.value === 'data' ? 'data' : 'feriado')} className={campo}>
                            <option value="feriado">Feriado (a empresa fecha)</option>
                            <option value="data">Data importante (abre normal)</option>
                        </select>
                    </label>
                    <button type="button" onClick={acrescentar} disabled={datas.length >= MAX_DATAS} className={botao}>Acrescentar</button>
                </div>
                {erroDaData && <p className="text-sm text-red-600">{erroDaData}</p>}
            </section>

            <section className={caixa} aria-label="Economia">
                <div className="flex flex-wrap items-baseline justify-between gap-3">
                    <h2 className="text-lg font-bold text-gray-900">Economia</h2>
                    <button type="button" data-guia="cal-atualizar" onClick={() => void atualizar(true)} disabled={estado === 'buscando'} className={botao}>
                        {estado === 'buscando' ? 'Buscando...' : 'Atualizar'}
                    </button>
                </div>
                <p className="text-xs text-gray-500">
                    {`Fonte: Banco Central do Brasil (Selic, IPCA, dólar e a pesquisa Focus).${economia ? ` Buscado em ${dataBr(economia.consultadoEm)}.` : ''} Não é a IA que gera estes números.`}
                </p>
                {/* Linha própria com a foto do plano: é ela, e não os números da tela, que a IA lê. */}
                {fotoDoPlano ? (
                    <>
                        <p className="text-sm text-gray-700">{textoDaFotoParaIa(fotoDoPlano, anoPlano)}</p>
                        {fotoVelha(fotoDoPlano, hoje) && (
                            <p className="text-sm text-amber-800 bg-amber-50 border border-amber-200 rounded-lg p-3">{`Dados de ${dataDaFoto(fotoDoPlano).slice(0, 5)}; atualize.`}</p>
                        )}
                    </>
                ) : (
                    <p className="text-sm text-gray-700">A IA ainda não usa estes números: clique em Atualizar.</p>
                )}
                {estado === 'falhou' && (
                    <p className="text-sm text-amber-800 bg-amber-50 border border-amber-200 rounded-lg p-3">
                        {economia ? 'Não foi possível atualizar agora. Estes são os últimos números guardados.' : `${MENSAGEM_SEM_ECONOMIA} A inflação prevista fica em Metas.`}
                    </p>
                )}
                {estado !== 'falhou' && (economia?.faltaram?.length ?? 0) > 0 && (
                    <p className="text-sm text-amber-800 bg-amber-50 border border-amber-200 rounded-lg p-3">Parte dos números não veio. Clique em Atualizar.</p>
                )}
                <div data-guia="cal-economia-hoje" className="divide-y divide-gray-100">
                    <LinhaDaEconomia rotulo="Selic hoje (juro básico)" indicador={economia?.selic} formato={v => `${pct(v)} ao ano`}
                        frase="Juro alto encarece empréstimo e parcelamento, para você e para o seu cliente." />
                    <LinhaDaEconomia rotulo="Inflação dos últimos 12 meses (IPCA)" indicador={economia?.ipca12m} formato={pct} />
                    <LinhaDaEconomia rotulo="Dólar hoje" indicador={economia?.dolar} formato={v => formatCurrency(v)}
                        frase="Dólar alto encarece o que é importado ou cotado em dólar." paraQueServe="só para quem importa ou exporta." />
                </div>
                <h3 className="text-sm font-bold text-gray-900 pt-2">{`O que o mercado espera para ${anoPlano} (boletim Focus)`}</h3>
                <div data-guia="cal-economia-focus" className="divide-y divide-gray-100">
                    <LinhaDaEconomia rotulo="Inflação esperada (IPCA)" indicador={focus?.ipca} formato={pct}
                        frase="A inflação esperada é o piso do seu reajuste de preço."
                        paraQueServe="inflação das despesas fixas (o botão abaixo leva para as Metas)." />
                    <LinhaDaEconomia rotulo="Selic no fim do ano" indicador={focus?.selic} formato={v => `${pct(v)} ao ano`}
                        paraQueServe="referência para o juro de empréstimo novo (Planejamento Financeiro)." />
                    <LinhaDaEconomia rotulo="Crescimento da economia (PIB)" indicador={focus?.pib} formato={pct}
                        frase="Economia crescendo ajuda a vender; parada pede cuidado com a meta."
                        paraQueServe="comparar com o crescimento da sua meta (Metas)." />
                    <LinhaDaEconomia rotulo="Dólar no fim do ano" indicador={focus?.cambio} formato={v => formatCurrency(v)}
                        paraQueServe="só para quem importa ou exporta." />
                </div>
                {telaDifereDaFoto(fotoDoPlano, economia, anoPlano) && (
                    <p className="text-sm text-amber-800 bg-amber-50 border border-amber-200 rounded-lg p-3">Os números acima são mais novos; clique em Atualizar para a IA passar a usá-los.</p>
                )}
                {inflacaoSugerida !== null && (
                    <div data-guia="cal-inflacao" className="flex flex-wrap items-center gap-3 text-sm text-gray-700">
                        <span>{inflacaoDasMetas === null
                            ? 'As Metas ainda não têm inflação prevista.'
                            : `Hoje as Metas usam ${pct(inflacaoDasMetas)} de inflação prevista.`}</span>
                        {!metasJaUsam && (
                            <button type="button" onClick={() => updateInflation(String(inflacaoSugerida))} className={botao}>
                                {`Usar ${pct(inflacaoSugerida)} como inflação prevista nas Metas`}
                            </button>
                        )}
                    </div>
                )}
                {!economia && onIrPara && (
                    <button type="button" onClick={() => onIrPara('goal-setting')} className="text-sm font-semibold text-brand-orange hover:underline no-print">
                        Digitar a inflação prevista em Metas
                    </button>
                )}
            </section>

            <section data-guia="cal-sazonalidade" className={caixa} aria-label="Clima e sazonalidade">
                <h2 className="text-lg font-bold text-gray-900">Clima e sazonalidade</h2>
                <p className="text-sm text-gray-600">
                    Não existe previsão do tempo confiável para o ano inteiro. O que dá para planejar são os meses fortes e fracos do seu próprio negócio.
                </p>
                {(texto(fortesDoLevantamento) || texto(fracosDoLevantamento)) && (
                    <div className="text-sm text-gray-700 space-y-1">
                        {texto(fortesDoLevantamento) && <p>Meses mais fortes, no levantamento: <span className="font-semibold">{texto(fortesDoLevantamento)}</span></p>}
                        {texto(fracosDoLevantamento) && <p>Meses mais fracos, no levantamento: <span className="font-semibold">{texto(fracosDoLevantamento)}</span></p>}
                    </div>
                )}
                {comReceita.length > 0 ? (
                    <>
                        {quantos > 0 && <p className="text-sm text-gray-700">{`Meses mais fortes no ano base: ${nomes(fortes)}.`}</p>}
                        {quantos > 0 && <p className="text-sm text-gray-700">{`Meses mais fracos no ano base: ${nomes(fracos)}.`}</p>}
                        <div className="space-y-1" aria-label="Receita do ano base por mês">
                            {MONTHS.map(m => {
                                const v = comReceita.find(x => x.m === m)?.v ?? 0;
                                return (
                                    <div key={m} className="flex items-center gap-2 text-xs">
                                        <span className="w-20 text-gray-600">{MONTH_LABELS[m]}</span>
                                        <div className="flex-1 h-3 bg-gray-100 rounded">
                                            <div className="h-3 bg-brand-blue rounded" style={{ width: `${maior > 0 ? (v / maior) * 100 : 0}%` }} />
                                        </div>
                                        <span className="w-28 text-right text-gray-700">{formatCurrency(v)}</span>
                                    </div>
                                );
                            })}
                        </div>
                    </>
                ) : (
                    <p className="text-sm text-gray-500">Sem a receita do ano base mês a mês na Coleta de Dados.</p>
                )}
            </section>
        </div>
    );
};

export default CalendarioEEconomia;
