
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { usePlan } from '../hooks/usePlanData';
import ComoSeConecta, { IrPara } from './shared/ComoSeConecta';
import MetasXFunil from './shared/MetasXFunil';
import { FinancialGoals, CommercialGoals, PeopleGoals, StrategicObjectives, MonthlyData, Month, MONTHS, MONTH_LABELS } from '../types';
import { formatCurrency, formatNumber, formatPercentage } from '../utils/formatters';
import CurrencyInput from './shared/CurrencyInput';
import { clientesAtivosNoFimDoAnoBase, compararMetasComFunil, conferirMetas, contaDasMetasComerciais } from '../utils/calculos/metas';
import { divergeMaisDe5Pct, paraGravar } from '../utils/calculos/comercial';
import { num } from '../utils/calculos/impostos';
import { jaEhOkr, SETORES_DO_OKR, situacaoDoObjetivo } from '../utils/calculos/okrsDasMetas';
import { iaConfigurada, sugerirResultadosChave } from '../services/geminiService';
import type { ResultadoChaveSugerido } from '../utils/resultadosSugeridos';
import type { SetorDoOkr } from '../types';
import { lucroLiquidoMensal } from '../utils/calculos/impostos';
import { totalDoAno } from '../utils/calculos/orcamentoPelaMeta';
import { metaDoAnoPorMes, referenciaDasMetas } from '../utils/calculos/referenciaDasMetas';
import ReferenciaParaAsMetas from './shared/ReferenciaParaAsMetas';
import { fotoDaEconomiaSegura, fraseDaMetaComEconomia } from '../utils/economiaDoPlano';
import { CampoComSugestao, SugestaoDeMeta, sugestoesDeMetas, ultimoLancado } from '../utils/calculos/sugestoesDeMetas';
import { pessoasHojeEContratacoes } from '../utils/calculos/equipe';
import { PropostaDeMeta, UnidadeDaMeta, propostasDeMetasDaIa } from '../utils/calculos/propostasDeMetasDaIa';

const sumMonthlyData = (data: MonthlyData): number => Object.values(data).reduce((sum, val) => sum + (val || 0), 0);

// Plano novo nasce com 0 em todas as metas: para o destaque, 0 e vazio contam igual (o destaque não grava nada).
const semValor = (v: unknown): boolean => v === null || v === undefined || v === '' || Number(v) === 0;

/** Uma linha: para que serve o campo, conferido no código. */
const ParaQueServe: React.FC<{ children: React.ReactNode }> = ({ children }) => (
    <p className="mt-1 text-xs text-gray-600"><strong>Para que serve:</strong> {children}</p>
);

/**
 * O que o Planejamento Comercial já tem para este campo. Nada troca sozinho: "Usar" grava só no clique, e o número
 * é lido do plano a cada desenho (se o Comercial mudar antes do clique, o botão já mostra o novo).
 */
const NoComercial: React.FC<{
    la: number | null;
    aqui: number | null;
    formatar: (v: number) => string;
    onUsar?: () => void;
    observacao?: string;
}> = ({ la, aqui, formatar, onUsar, observacao }) => {
    if (la === null) return null;
    const diverge = divergeMaisDe5Pct(aqui, la);
    const igual = aqui !== null && Math.abs(aqui - la) < 1e-9;
    return (
        <div className="mt-1 text-xs text-gray-700 space-y-0.5">
            <p>
                {`No Planejamento Comercial está ${formatar(la)}.`}{observacao ? ` ${observacao}` : ''}
                {onUsar && !igual && (
                    <button type="button" onClick={onUsar} className="ml-1 text-brand-orange font-semibold hover:underline">{`Usar ${formatar(la)}`}</button>
                )}
            </p>
            {diverge && aqui !== null && <p className="font-medium text-amber-800">{`Aqui está ${formatar(aqui)}, no Comercial está ${formatar(la)}: qual vale?`}</p>}
        </div>
    );
};

/** A sugestão calculada ao lado do campo: valor com a conta e o botão "Usar", ou o que falta informar. */
const SugestaoDoCampo: React.FC<{
    nome: string;
    sugestao: SugestaoDeMeta;
    formatar: (v: number) => string;
    onUsar: (valor: number) => void;
    onIrPara?: IrPara;
}> = ({ nome, sugestao, formatar, onUsar, onIrPara }) => {
    if (sugestao.valor === null) {
        return (
            <p className="mt-1 text-xs text-gray-500">
                Sem sugestão: falta informar {sugestao.falta}.
                {sugestao.view && onIrPara && (
                    <button type="button" onClick={() => onIrPara(sugestao.view!, sugestao.aba)}
                        className="ml-1 text-brand-orange font-semibold hover:underline">Abrir</button>
                )}
            </p>
        );
    }
    const valor = sugestao.valor;
    return (
        <p className="mt-1 text-xs text-gray-600">
            Sugestão: <strong>{formatar(valor)}</strong> ({sugestao.conta}).
            <button type="button" onClick={() => onUsar(valor)} aria-label={`Usar a sugestão em ${nome}`}
                className="ml-2 px-2 py-0.5 text-xs font-semibold text-white bg-brand-blue rounded-md hover:opacity-90">Usar</button>
        </p>
    );
};

const escreverValor = (v: number | null, unidade: UnidadeDaMeta) =>
    v === null ? 'vazio' : unidade === 'moeda' ? formatCurrency(v) : unidade === 'percentual' ? formatPercentage(v, 2) : formatNumber(v);

const UNIDADE_DO_RESULTADO: Record<ResultadoChaveSugerido['unidade'], string> = { number: 'número', currency: 'R$', percentage: '%' };
const escreverDoResultado = (v: number | null, unidade: ResultadoChaveSugerido['unidade']) =>
    v === null ? 'não informado' : unidade === 'currency' ? formatCurrency(v) : unidade === 'percentage' ? formatPercentage(v) : formatNumber(v);

/**
 * "Virar OKR" de um objetivo: escolhe o setor e, com IA configurada, recebe resultados-chave propostos, aceitos um a
 * um. Nada é gravado até "Criar OKR"; propostas pedidas para outro título ou setor são descartadas.
 */
const VirarOkr: React.FC<{ titulo: unknown; onIrPara?: IrPara }> = ({ titulo, onIrPara }) => {
    const { planData, goals2026, summary2025, anoPlano, anoBase, criarOkrDoObjetivo } = usePlan();
    const [aberto, setAberto] = useState(false);
    const [setor, setSetor] = useState<SetorDoOkr | ''>('');
    const [propostas, setPropostas] = useState<{ chave: string; resultado: ResultadoChaveSugerido; aceito: boolean }[]>([]);
    const [pedidoPara, setPedidoPara] = useState('');
    const [pedindo, setPedindo] = useState(false);
    const [erro, setErro] = useState('');
    const [semChave, setSemChave] = useState(false);
    // Título que virou OKR neste clique: a tela já diz "Já é OKR" antes de o plano voltar atualizado.
    const [criadoPara, setCriadoPara] = useState('');
    const geracao = useRef(0);
    const limpo = typeof titulo === 'string' ? titulo.trim() : '';
    const chaveAtual = `${limpo.toLowerCase()}|${setor}`;
    // Pedido para outro título ou setor não vale mais: some da tela (e do que "Criar OKR" grava).
    const validas = pedidoPara === chaveAtual ? propostas : [];
    useEffect(() => { geracao.current += 1; setPedindo(false); }, [chaveAtual, anoPlano]);

    if (!limpo) return null;
    const situacao = situacaoDoObjetivo(planData?.okrsAndKpis?.okrs, planData?.actionPlan, limpo);
    if (situacao || criadoPara === limpo.toLowerCase() || jaEhOkr(planData?.okrsAndKpis?.okrs, limpo)) {
        return (
            <p data-guia="met-virar-okr" className="mt-1 text-xs text-gray-500">
                {situacao ? `Já é OKR: ${situacao.resultados} ${situacao.resultados === 1 ? 'resultado' : 'resultados'}, ${situacao.acoes} ${situacao.acoes === 1 ? 'ação' : 'ações'}.` : 'Já é OKR.'}
                {onIrPara && <button type="button" onClick={() => onIrPara('okrs-kpis')} className="ml-1 text-brand-orange font-semibold hover:underline">Abrir em OKRs</button>}
            </p>
        );
    }
    if (!criarOkrDoObjetivo) return null;
    if (!aberto) {
        return (
            <button type="button" data-guia="met-virar-okr" onClick={() => setAberto(true)}
                className="mt-1 text-xs text-brand-orange font-semibold hover:underline">Virar OKR</button>
        );
    }

    const pedir = async () => {
        setErro('');
        if (!iaConfigurada(planData?.companyProfile)) { setSemChave(true); return; }
        setSemChave(false);
        const minha = ++geracao.current;
        const para = chaveAtual;
        setPedindo(true);
        try {
            const nomeDoSetor = SETORES_DO_OKR.find(s => s.id === setor)?.nome ?? '';
            const resultados = await sugerirResultadosChave(limpo, nomeDoSetor, {
                perfil: planData?.companyProfile,
                receitaBase: summary2025?.receitaBrutaTotal ?? 0,
                metaReceita: totalDoAno(goals2026?.financeiras?.metaReceita),
            }, { anoPlano, anoBase });
            if (minha !== geracao.current) return;
            setPropostas(resultados.map((resultado, i) => ({ chave: `${minha}-${i}`, resultado, aceito: false })));
            setPedidoPara(para);
        } catch (e) {
            if (minha !== geracao.current) return;
            setErro(e instanceof Error ? e.message : 'Não foi possível pedir à IA agora.');
        } finally {
            if (minha === geracao.current) setPedindo(false);
        }
    };
    const alternar = (chave: string) => setPropostas(l => l.map(p => p.chave === chave ? { ...p, aceito: !p.aceito } : p));
    const aceitos = validas.filter(p => p.aceito).map(p => p.resultado);
    const criar = () => {
        if (criarOkrDoObjetivo(limpo, setor || undefined, aceitos)) { setCriadoPara(limpo.toLowerCase()); setAberto(false); }
    };

    return (
        <div data-guia="met-virar-okr" role="group" aria-label={`Virar OKR: ${limpo}`} className="mt-2 p-3 border border-orange-200 bg-orange-50 rounded-lg space-y-2 text-sm">
            <label className="block text-xs font-medium text-gray-700">
                Setor do OKR
                <select value={setor} onChange={e => setSetor(e.target.value as SetorDoOkr | '')}
                    className="mt-1 block w-full max-w-xs p-1.5 border border-gray-300 rounded-md bg-white">
                    <option value="">Sem setor</option>
                    {SETORES_DO_OKR.map(s => <option key={s.id} value={s.id}>{s.nome}</option>)}
                </select>
            </label>
            <button type="button" onClick={pedir} disabled={pedindo}
                className="px-3 py-1.5 text-xs font-semibold text-white bg-brand-orange rounded-lg disabled:bg-gray-400">
                {pedindo ? 'Pedindo...' : 'Pedir resultados-chave à IA'}
            </button>
            {semChave && (
                <p className="text-xs text-gray-700">
                    Para pedir à IA, cole a sua chave em Configurações. Sem IA, o OKR nasce com um resultado-chave em branco para você preencher.
                    {onIrPara && <button type="button" onClick={() => onIrPara('settings')} className="ml-1 font-semibold underline">Ir para Configurações</button>}
                </p>
            )}
            {erro && <p role="alert" className="text-xs text-red-700">{erro}</p>}
            {validas.length > 0 && (
                <ul className="space-y-1">
                    {validas.map(({ chave, resultado, aceito }) => (
                        <li key={chave} className="p-2 bg-white border border-gray-200 rounded-md">
                            {/* Texto da IA sempre como texto puro. */}
                            <p className="font-medium text-gray-900 break-words">{resultado.nome}</p>
                            <p className="text-xs text-gray-600">
                                Unidade: {UNIDADE_DO_RESULTADO[resultado.unidade]} · ponto de partida: {escreverDoResultado(resultado.valorAtual, resultado.unidade)} · meta: {escreverDoResultado(resultado.meta, resultado.unidade)}
                            </p>
                            <button type="button" onClick={() => alternar(chave)} aria-pressed={aceito}
                                className={`mt-1 px-2 py-1 text-xs font-semibold rounded-md ${aceito ? 'text-white bg-brand-blue' : 'text-gray-700 bg-gray-100'}`}>
                                {aceito ? 'Aceito (clique para tirar)' : 'Aceitar'}
                            </button>
                        </li>
                    ))}
                </ul>
            )}
            <div className="flex gap-2">
                <button type="button" onClick={criar}
                    className="px-3 py-1.5 text-xs font-semibold text-white bg-brand-blue rounded-lg">
                    {aceitos.length > 0 ? `Criar OKR com ${aceitos.length} ${aceitos.length === 1 ? 'resultado-chave' : 'resultados-chave'}` : 'Criar OKR com um resultado-chave em branco'}
                </button>
                <button type="button" onClick={() => setAberto(false)} className="px-3 py-1.5 text-xs font-semibold text-gray-700 bg-gray-100 rounded-lg">Cancelar</button>
            </div>
        </div>
    );
};

const destaque = (vazio: boolean, sugestao: SugestaoDeMeta) =>
    vazio && sugestao.valor !== null ? 'p-2 -m-2 rounded-xl bg-orange-50 ring-1 ring-orange-200' : '';

const DiagnosticItem: React.FC<{ label: string; value: string | number; hint?: string }> = ({ label, value, hint }) => (
    <div className="flex justify-between items-baseline py-2 border-b border-gray-100">
        <div>
            <dt className="text-sm font-medium text-gray-500">{label}</dt>
            {hint && <dd className="text-xs text-gray-400">{hint}</dd>}
        </div>
        <dd className="text-base font-semibold text-gray-900">{value}</dd>
    </div>
);

const MonthlyGoalInput: React.FC<{
    label: string;
    monthlyData: MonthlyData;
    onUpdate: (month: Month, value: string) => void;
    isCurrency?: boolean;
    /** Nome do ponto no guia de preenchimento (data-guia). */
    guia?: string;
}> = ({ label, monthlyData, onUpdate, isCurrency = false, guia }) => {
    const total = useMemo(() => sumMonthlyData(monthlyData), [monthlyData]);
    return (
        <div data-guia={guia} className="p-4 border rounded-lg bg-gray-50/50">
            <label className="block text-sm font-medium text-gray-700 mb-2">{label}</label>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-x-3 gap-y-2">
                {MONTHS.map(month => (
                    <div key={month}>
                        <label className="text-xs text-gray-500">{MONTH_LABELS[month]}</label>
                        <CurrencyInput
                            value={monthlyData[month] ?? null}
                            onChange={(v) => onUpdate(month, v)}
                            className="w-full p-1 border border-gray-300 rounded-md text-sm bg-white text-gray-900 focus:border-brand-orange focus:ring-1 focus:ring-brand-orange"
                        />
                    </div>
                ))}
            </div>
            <div className="mt-3 text-right">
                <span className="text-sm font-semibold">Total Anual: </span>
                <span className="text-lg font-bold text-gray-900">
                    {isCurrency ? formatCurrency(total) : formatNumber(total)}
                </span>
            </div>
        </div>
    );
};


const GoalSetting: React.FC<{ onIrPara?: IrPara }> = ({ onIrPara }) => {
    const { goals2026, generateGoalSuggestions, updateGoal, updateObjective, updateInflation, summary2025, anoPlano, anoBase, planData, taxes, scenarios2026, baseScenario } = usePlan();
    const [isLoading, setIsLoading] = useState(false);

    const conferencia = useMemo(() => {
        // Lucro do ano base pela mesma conta da Coleta: sem depreciação nem juros, o LAIR é o EBITDA.
        const mensal = summary2025?.monthlySummary;
        let lucroLiquido: number | undefined;
        if (Array.isArray(mensal) && mensal.length > 0) {
            const lair: MonthlyData = {};
            mensal.forEach(m => { lair[m.month as Month] = m.ebitda; });
            lucroLiquido = totalDoAno(lucroLiquidoMensal(taxes || {}, planData?.financialSheet?.receitaBruta?.values2025 || {}, lair));
        }
        return conferirMetas(goals2026, { receitaBrutaTotal: summary2025?.receitaBrutaTotal ?? 0, lucroLiquido },
            clientesAtivosNoFimDoAnoBase(planData));
    }, [goals2026, summary2025, planData, taxes]);

    const conta = useMemo(() => contaDasMetasComerciais(conferencia, goals2026), [conferencia, goals2026]);
    // O lado do Comercial: as mesmas contas do quadro Metas × Funil (conversão, ticket por venda, vendas da descida).
    const noFunil = useMemo(() => {
        const linhas = compararMetasComFunil({ planData, goals2026 });
        const de = (campo: string) => linhas.find(l => l.campo === campo)?.noFunil ?? null;
        return { conversao: de('conversao'), ticket: de('ticket'), clientesNovos: de('clientesNovos') };
    }, [planData, goals2026]);
    // Equipe no fim do ano pela aba Vendedores e contratações: pessoas de hoje + as que entram.
    const equipeNoComercial = useMemo(() => {
        // Mesma regra de Comercial e RH › Equipe: setores informados; sem nenhum, a Coleta › Pessoas.
        const e = pessoasHojeEContratacoes(planData?.hiringProjection, ultimoLancado(planData?.people?.headcount?.totalColaboradores));
        const soma = (e.hoje ?? 0) + e.contratacoes;
        return soma > 0 ? soma : null;
    }, [planData?.hiringProjection, planData?.people?.headcount?.totalColaboradores]);
    const positivoOuNulo = (v: unknown): number | null => (v === null || v === undefined || v === '' ? null : num(v) > 0 ? num(v) : null);
    const sugestoes = useMemo(() => sugestoesDeMetas(planData, goals2026, summary2025, anoBase), [planData, goals2026, summary2025, anoBase]);
    // "Usar" grava só o campo da sugestão, e só no clique.
    const usar = (categoria: 'comerciais' | 'pessoas', campo: CampoComSugestao) => (valor: number) => {
        if (campo === 'metaNumClientes') MONTHS.forEach(m => updateGoal('comerciais', 'metaNumClientes', String(valor), m));
        else updateGoal(categoria, campo, String(valor));
    };
    const sugestaoDe = (categoria: 'comerciais' | 'pessoas', campo: CampoComSugestao, nome: string, formatar: (v: number) => string) => (
        <SugestaoDoCampo nome={nome} sugestao={sugestoes[campo]} formatar={formatar} onUsar={usar(categoria, campo)} onIrPara={onIrPara} />
    );

    // Resposta da IA vive só na tela; as propostas são refeitas contra as metas de agora a cada mudança do plano.
    // Campo usado ou ignorado sai da lista e não volta: um clique depois nunca reaplica resposta antiga.
    const [respostaDaIa, setRespostaDaIa] = useState<unknown>(null);
    const [resolvidas, setResolvidas] = useState<string[]>([]);
    const [erroDaIa, setErroDaIa] = useState('');
    const geracao = useRef(0);
    useEffect(() => {
        geracao.current += 1;
        setRespostaDaIa(null);
        setResolvidas([]);
        setErroDaIa('');
        setIsLoading(false);
    }, [anoPlano]);
    const propostasDaIa = useMemo(
        () => propostasDeMetasDaIa(respostaDaIa, goals2026).filter(p => !resolvidas.includes(p.campo)),
        [respostaDaIa, goals2026, resolvidas],
    );

    const handleGenerateSuggestions = async () => {
        const minha = ++geracao.current;
        setIsLoading(true);
        setErroDaIa('');
        setRespostaDaIa(null);
        setResolvidas([]);
        try {
            const resposta = await generateGoalSuggestions();
            if (minha !== geracao.current) return;
            setRespostaDaIa(resposta ?? {});
        } catch (error) {
            if (minha !== geracao.current) return;
            setErroDaIa(error instanceof Error ? error.message : 'Não foi possível gerar as sugestões agora.');
        } finally {
            if (minha === geracao.current) setIsLoading(false);
        }
    };

    // Grava só o campo da proposta (nos mensais, só os meses que a IA devolveu).
    const usarProposta = (p: PropostaDeMeta) => {
        if (p.mensal && p.meses) {
            Object.entries(p.meses).forEach(([m, v]) => updateGoal(p.categoria, p.campo, String(v), m as Month));
        } else {
            updateGoal(p.categoria, p.campo, String(p.sugerido));
        }
        setResolvidas(r => [...r, p.campo]);
    };
    const usarTodas = () => {
        propostasDaIa.forEach(usarProposta);
        setRespostaDaIa(null);
    };
    const ignorarProposta = (p: PropostaDeMeta) => setResolvidas(r => [...r, p.campo]);

    // Só com a foto do Banco Central guardada no plano (Calendário e economia › Atualizar).
    const fraseDaEconomia = fraseDaMetaComEconomia(
        totalDoAno(goals2026?.financeiras?.metaReceita), summary2025?.receitaBrutaTotal ?? 0,
        fotoDaEconomiaSegura(planData?.economia), { anoPlano, anoBase },
    );

    // Só leitura: o ano que passou e o cenário base do orçamento, para a meta não ser chute.
    const referencia = useMemo(() => referenciaDasMetas({
        resumoDoAnoBase: summary2025,
        cenarioBase: baseScenario,
        projecaoDoCenarioBase: baseScenario ? scenarios2026?.[baseScenario]?.projection : undefined,
        modoDoCenarioBase: baseScenario ? planData?.scenariosInputMode?.[baseScenario] : undefined,
        metaReceita: goals2026?.financeiras?.metaReceita,
    }), [summary2025, baseScenario, scenarios2026, planData?.scenariosInputMode, goals2026?.financeiras?.metaReceita]);

    // Meta do ano digitada de uma vez: só vai para os 12 meses no clique, no desenho do ano base.
    const [metaDoAno, setMetaDoAno] = useState('');
    useEffect(() => { setMetaDoAno(''); }, [anoPlano]);
    const metaDoAnoValida = num(metaDoAno) > 0;
    const distribuirMetaDoAno = () => {
        if (!metaDoAnoValida) return;
        const meses = metaDoAnoPorMes(metaDoAno, planData?.financialSheet?.receitaBruta?.values2025);
        MONTHS.forEach(m => updateGoal('financeiras', 'metaReceita', String(meses[m]), m));
        setMetaDoAno('');
    };
    const temMetaDigitada = totalDoAno(goals2026?.financeiras?.metaReceita) > 0;

    const inputClass = "mt-1 block w-full rounded-xl border border-gray-300 shadow-sm focus:border-brand-orange focus:ring-1 focus:ring-brand-orange sm:text-sm p-2.5 bg-white text-gray-900";

    const renderFinancialGoals = (goals: FinancialGoals) => (
        <div className="space-y-4">
            <ReferenciaParaAsMetas referencia={referencia} anoBase={anoBase} anoPlano={anoPlano} onIrPara={onIrPara} />
            <div data-guia="met-atalho-ano" className="p-4 border rounded-lg bg-gray-50/50">
                <p className="block text-sm font-medium text-gray-700">Atalho: meta de receita do ano inteiro (R$)</p>
                <div className="mt-1 flex flex-wrap gap-2 items-center">
                    <CurrencyInput
                        aria-label="Meta de receita do ano inteiro"
                        value={metaDoAno === '' ? null : num(metaDoAno)}
                        onChange={(v) => setMetaDoAno(v)}
                        className="w-56 rounded-xl border border-gray-300 p-2.5 bg-white text-gray-900 sm:text-sm focus:border-brand-orange focus:ring-1 focus:ring-brand-orange"
                        placeholder="Ex: 1.200.000"
                    />
                    <button type="button" onClick={distribuirMetaDoAno} disabled={!metaDoAnoValida}
                        className="px-4 py-2 text-sm font-semibold text-white bg-brand-orange rounded-xl hover:bg-orange-700 disabled:bg-gray-300 disabled:cursor-not-allowed">
                        Distribuir pelos 12 meses
                    </button>
                </div>
                <p className="mt-2 text-xs text-gray-600">
                    Digite o total e clique: os 12 meses abaixo são preenchidos seguindo o peso de cada mês em {anoBase} (sem {anoBase}, partes iguais).
                    {temMetaDigitada ? ' Atenção: troca os valores que já estão nos meses.' : ''} Depois você pode ajustar mês a mês.
                </p>
            </div>
            <MonthlyGoalInput
                label="Meta de Receita (R$)"
                guia="met-receita"
                monthlyData={goals.metaReceita}
                onUpdate={(month, value) => updateGoal('financeiras', 'metaReceita', value, month)}
                isCurrency={true}
            />
            {fraseDaEconomia && <p className="text-sm text-gray-700">{fraseDaEconomia}</p>}
            <div data-guia="met-lucro">
                <label className="block text-sm font-medium text-gray-700">Meta de lucro líquido (R$)</label>
                <CurrencyInput
                    value={goals.metaLucroLiquido ?? null}
                    onChange={(v) => updateGoal('financeiras', 'metaLucroLiquido', v)}
                    className={inputClass}
                    placeholder="Ex: 500.000"
                />
            </div>
            <p data-guia="met-margem" className="text-sm text-gray-700 bg-gray-50 border border-gray-200 rounded-lg p-3">
                {conferencia.margemPct !== null
                    ? <>Margem que essa meta dá: <strong>{formatPercentage(conferencia.margemPct)}</strong>
                        {conferencia.margemBasePct !== null && <> (em {anoBase} foi {formatPercentage(conferencia.margemBasePct)})</>}</>
                    : 'Preencha a meta de receita e a de lucro para ver a margem que elas dão.'}
            </p>
            {/* A margem passou a ser conta (lucro ÷ receita); o campo digitado fica guardado aqui, sem perder o valor. */}
            <details data-guia="met-margem-ebitda" open={Number(goals.metaMargemEbitda) > 0} className="text-sm">
                <summary className="cursor-pointer text-gray-500">Detalhes</summary>
                <div className="mt-2">
                    <label className="block text-sm font-medium text-gray-700">Meta de Margem EBITDA (%)</label>
                    <CurrencyInput
                        value={goals.metaMargemEbitda ?? null}
                        onChange={(v) => updateGoal('financeiras', 'metaMargemEbitda', v)}
                        className={inputClass}
                        placeholder="Ex: 25"
                    />
                </div>
            </details>
        </div>
    );

    const textoDaConferencia = () => {
        const { receitaMeta, receitaPelasMetasComerciais: comerciais, diferenca, clientesAtivosBase, ticket } = conferencia;
        if (!(receitaMeta > 0)) return 'Defina a meta de faturamento para conferir.';
        if (ticket === null) return 'Preencha clientes e ticket para conferir com a meta.';
        if (clientesAtivosBase === null) return `Informe os clientes ativos de ${anoBase} na Coleta de Dados para conferir.`;
        if (comerciais === null || diferenca === null) return 'Preencha clientes e ticket para conferir com a meta.';
        const inicio = `Com os ${formatNumber(clientesAtivosBase)} clientes de hoje, mais os novos de cada mês, pagando ${formatCurrency(ticket)} por mês cada (sem contar clientes perdidos): ${formatCurrency(comerciais)}. A meta de faturamento é ${formatCurrency(receitaMeta)}`;
        if (Math.abs(diferenca) < receitaMeta * 0.01) return `${inicio}; as metas batem.`;
        const fim = diferenca > 0 ? `faltam ${formatCurrency(diferenca)}` : `sobram ${formatCurrency(-diferenca)}`;
        return `${inicio}; ${fim}.`;
    };

    const renderCommercialGoals = (goals: CommercialGoals) => (
         <div className="space-y-4">
            <div data-guia="met-clientes" className={destaque(sumMonthlyData(goals.metaNumClientes ?? {}) === 0, sugestoes.metaNumClientes)}>
                <MonthlyGoalInput
                    label="Meta de Clientes novos por mês"
                    monthlyData={goals.metaNumClientes}
                    onUpdate={(month, value) => updateGoal('comerciais', 'metaNumClientes', value, month)}
                />
                {sugestaoDe('comerciais', 'metaNumClientes', 'clientes novos por mês', v => `${formatNumber(v)} por mês`)}
                <NoComercial
                    la={noFunil.clientesNovos}
                    aqui={positivoOuNulo(sumMonthlyData(goals.metaNumClientes ?? {}))}
                    formatar={v => `${formatNumber(v)} no ano`}
                    observacao="São as vendas que a descida da meta pede."
                    onUsar={noFunil.clientesNovos === null ? undefined : () => MONTHS.forEach(m => updateGoal('comerciais', 'metaNumClientes', paraGravar((noFunil.clientesNovos as number) / 12, 2), m))}
                />
                <ParaQueServe>a conferência com a meta de faturamento (logo abaixo), a comparação Metas × Funil, o OKR de clientes novos, o resumo do plano e o relatório.</ParaQueServe>
            </div>
            <div data-guia="met-ticket" className={destaque(semValor(goals.metaTicketMedio), sugestoes.metaTicketMedio)}>
                <label className="block text-sm font-medium text-gray-700">Meta de ticket médio (R$)</label>
                <CurrencyInput
                    value={goals.metaTicketMedio ?? null}
                    onChange={(v) => updateGoal('comerciais', 'metaTicketMedio', v)}
                    className={inputClass}
                    placeholder="Ex: 3.000"
                    soGravaSeEditou
                />
                <p className="text-xs text-gray-500 mt-1">Quanto cada cliente paga por mês, em média.</p>
                {sugestaoDe('comerciais', 'metaTicketMedio', 'ticket médio', v => formatCurrency(v))}
                {/* Medidas diferentes (por venda × por cliente ao mês): só mostra, sem "Usar" nem "qual vale?". */}
                <NoComercial
                    la={noFunil.ticket}
                    aqui={null}
                    formatar={v => `${formatCurrency(v)} por venda`}
                    observacao="Aqui é por cliente por mês: são contas diferentes, por isso não há botão para copiar."
                />
                <ParaQueServe>a conferência com a meta de faturamento, a comparação Metas × Funil, o KPI e o OKR de ticket, o resumo do plano e o relatório.</ParaQueServe>
            </div>
            <div data-guia="met-conversao" className={destaque(semValor(goals.metaTaxaConversao), sugestoes.metaTaxaConversao)}>
                <label className="block text-sm font-medium text-gray-700">Meta de taxa de conversão (%)</label>
                <CurrencyInput
                    value={goals.metaTaxaConversao ?? null}
                    onChange={(v) => updateGoal('comerciais', 'metaTaxaConversao', v)}
                    className={inputClass}
                    placeholder="Ex: 5"
                    percentual
                    soGravaSeEditou
                />
                {sugestaoDe('comerciais', 'metaTaxaConversao', 'taxa de conversão', v => formatPercentage(v, 2))}
                <NoComercial
                    la={noFunil.conversao}
                    aqui={positivoOuNulo(goals.metaTaxaConversao)}
                    formatar={v => formatPercentage(v, 2)}
                    observacao="As três taxas do funil multiplicadas."
                    // Grava o valor calculado inteiro (0,375 e não 0,38): arredondar faria o aviso "qual vale?" não sumir.
                    onUsar={noFunil.conversao === null ? undefined : () => updateGoal('comerciais', 'metaTaxaConversao', String(noFunil.conversao))}
                />
                <ParaQueServe>a comparação Metas × Funil, o KPI de conversão e o relatório. O orçamento e o ritmo por dia usam a do funil.</ParaQueServe>
            </div>
            <p data-guia="met-conferencia" className="text-sm text-gray-700 bg-gray-50 border border-gray-200 rounded-lg p-3">
                {textoDaConferencia()}
                {conta && <span className="block mt-1 text-gray-600">
                    Conta: {formatNumber(conta.ativos)} clientes de hoje + {formatNumber(conta.novosPorMes)} novos por mês{conta.emMedia ? ' (em média)' : ''} × ticket {formatCurrency(conta.ticket)} = {formatCurrency(conta.receitaNoAno)} no ano.
                </span>}
            </p>
            <MetasXFunil onde="metas" onIrPara={onIrPara} />
        </div>
    );
    
    const renderPeopleGoals = (goals: PeopleGoals) => (
        <div className="space-y-4">
            <div data-guia="met-headcount" className={destaque(semValor(goals.metaHeadcount), sugestoes.metaHeadcount)}>
                <label className="block text-sm font-medium text-gray-700">Meta de pessoas na equipe (headcount)</label>
                <CurrencyInput
                    value={goals.metaHeadcount ?? null}
                    onChange={(v) => updateGoal('pessoas', 'metaHeadcount', v)}
                    className={inputClass}
                    placeholder="Ex: 25"
                    soGravaSeEditou
                />
                {sugestaoDe('pessoas', 'metaHeadcount', 'pessoas na equipe', v => `${formatNumber(v)} pessoas`)}
                <NoComercial
                    la={equipeNoComercial}
                    aqui={positivoOuNulo(goals.metaHeadcount)}
                    formatar={v => `${formatNumber(v)} pessoas`}
                    observacao="É a equipe no fim do ano da aba Vendedores e contratações."
                    onUsar={equipeNoComercial === null ? undefined : () => updateGoal('pessoas', 'metaHeadcount', String(equipeNoComercial))}
                />
                <ParaQueServe>as pessoas do ano do plano em Comercial e RH › Equipe (custo do turnover e receita pela equipe), o OKR e o KPI de pessoas, o resumo do plano e o relatório.</ParaQueServe>
            </div>
            <div data-guia="met-turnover" className={destaque(semValor(goals.metaTurnover), sugestoes.metaTurnover)}>
                <label className="block text-sm font-medium text-gray-700">Meta de rotatividade, turnover (%)</label>
                <CurrencyInput
                    value={goals.metaTurnover ?? null}
                    onChange={(v) => updateGoal('pessoas', 'metaTurnover', v)}
                    className={inputClass}
                    placeholder="Ex: 10"
                    percentual
                    soGravaSeEditou
                />
                {sugestaoDe('pessoas', 'metaTurnover', 'rotatividade', v => formatPercentage(v))}
                <ParaQueServe>o bônus de produtividade dos cenários (só soma se for menor que o turnover de hoje), o custo do turnover em Comercial e RH › Equipe, o OKR e o KPI, o resumo do plano e o relatório.</ParaQueServe>
            </div>
             <div data-guia="met-treinamento" className={destaque(semValor(goals.metaInvestimentoTD), sugestoes.metaInvestimentoTD)}>
                <label className="block text-sm font-medium text-gray-700">Meta de investimento em treinamento (R$)</label>
                <CurrencyInput
                    value={goals.metaInvestimentoTD ?? null}
                    onChange={(v) => updateGoal('pessoas', 'metaInvestimentoTD', v)}
                    className={inputClass}
                    placeholder="Ex: 50.000"
                    soGravaSeEditou
                />
                {sugestaoDe('pessoas', 'metaInvestimentoTD', 'investimento em treinamento', v => formatCurrency(v))}
                <ParaQueServe>o OKR de treinamento e o relatório. Não entra no bônus: o bônus usa o investimento lançado em Coleta › Pessoas e o retorno esperado, mais abaixo.</ParaQueServe>
            </div>
            <div data-guia="met-absenteismo">
                <label className="block text-sm font-medium text-gray-700">Meta de absenteísmo (%)</label>
                <CurrencyInput
                    value={goals.metaAbsenteismo ?? null}
                    onChange={(v) => updateGoal('pessoas', 'metaAbsenteismo', v)}
                    className={inputClass}
                    placeholder="Ex: 3"
                    aria-label="Meta de absenteísmo (%)"
                    percentual
                    soGravaSeEditou
                />
                <p className="text-xs text-gray-500 mt-1">Faltas ao trabalho sobre os dias previstos. Aparece em Comercial e RH e no relatório.</p>
            </div>
            <div data-guia="met-retorno-treinamento">
                <label className="block text-sm font-medium text-gray-700">Retorno esperado do treinamento (vezes o investido)</label>
                {/* Mesma unidade de analise.ts: ganho do treinamento ÷ investimento em T&D (2 = "2x"). */}
                <CurrencyInput
                    value={goals.metaRoiTreinamento ?? null}
                    // Retorno não é negativo: abaixo de 0 grava 0, que a conta lê como "sem meta".
                    onChange={(v) => updateGoal('pessoas', 'metaRoiTreinamento', parseFloat(v) < 0 ? '0' : v)}
                    className={inputClass}
                    placeholder="Ex: 2"
                    aria-label="Retorno esperado do treinamento (vezes o investido)"
                    // "2.5" é 2,5 vezes, não 25: aqui o ponto com 1 ou 2 casas é decimal.
                    percentual
                />
                <p className="text-xs text-gray-500 mt-1">
                    2 quer dizer que cada R$ 1 investido em treinamento volta R$ 2 de ganho. Ele entra no bônus de produtividade da equipe,
                    que soma ao crescimento dos cenários. Vazio, o bônus vem do retorno de hoje: metade dele, até 2 pontos. Preencher a meta
                    nunca diminui o bônus: ele sobe quando a meta fica bem acima do retorno de hoje, a 1,5 ponto para cada 1x de diferença
                    entre a meta e o retorno de hoje, até 3 pontos.
                </p>
            </div>
        </div>
    );
    
    const virarOkr = (titulo: unknown) => <VirarOkr titulo={titulo} onIrPara={onIrPara} />;

     const renderStrategicObjectives = (objectives: StrategicObjectives) => (
        <div className="space-y-4">
            <div>
                <label className="block text-sm font-medium text-gray-700">Objetivo Estratégico 1</label>
                <input
                    type="text"
                    value={objectives.objective1}
                    onChange={(e) => updateObjective('objective1', e.target.value)}
                    className={inputClass}
                    placeholder="Ex: Expandir para o mercado do Sudeste"
                />
                {virarOkr(objectives.objective1)}
            </div>
            <div>
                <label className="block text-sm font-medium text-gray-700">Objetivo Estratégico 2</label>
                <input
                    type="text"
                    value={objectives.objective2}
                    onChange={(e) => updateObjective('objective2', e.target.value)}
                    className={inputClass}
                    placeholder="Ex: Lançar novo produto X"
                />
                {virarOkr(objectives.objective2)}
            </div>
            <div>
                <label className="block text-sm font-medium text-gray-700">Objetivo Estratégico 3</label>
                <input
                    type="text"
                    value={objectives.objective3}
                    onChange={(e) => updateObjective('objective3', e.target.value)}
                    className={inputClass}
                    placeholder="Ex: Atingir NPS 80"
                />
                {virarOkr(objectives.objective3)}
            </div>
        </div>
    );

    return (
        <div className="space-y-8">
            <header className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100 gradient-border">
                <div className="flex flex-wrap justify-between items-start gap-4">
                    <div>
                        <h1 className="text-3xl font-extrabold text-gray-900 tracking-tight">Metas & Objetivos para {anoPlano}</h1>
                        <p className="text-gray-500 mt-2">Defina as metas do ano e os objetivos estratégicos que vão guiar o seu planejamento.</p>
                    </div>
                     <button data-guia="met-ia" onClick={handleGenerateSuggestions} disabled={isLoading} className="flex-shrink-0 px-5 py-2.5 text-sm font-semibold text-white bg-brand-orange rounded-xl hover:bg-orange-700 shadow-md shadow-orange-200 btn-glow shadow-sm disabled:bg-gray-400 transition-colors">
                        {isLoading ? 'Gerando...' : 'Gerar sugestões com IA'}
                     </button>
                </div>
            </header>

            {erroDaIa && <p role="alert" className="p-3 text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg">{erroDaIa}</p>}
            {respostaDaIa !== null && (
                <section aria-label="Sugestões da IA" className="p-4 bg-orange-50 border border-orange-200 rounded-xl space-y-3">
                    <div className="flex flex-wrap gap-3 justify-between items-center">
                        <h2 className="text-lg font-bold text-gray-900">Sugestões da IA</h2>
                        {propostasDaIa.length > 0 && (
                            <button type="button" onClick={usarTodas}
                                className="px-4 py-2 text-sm font-semibold text-white bg-brand-orange rounded-xl hover:bg-orange-700">Usar todas</button>
                        )}
                    </div>
                    {propostasDaIa.length === 0
                        ? <p className="text-sm text-gray-600">Nenhuma sugestão diferente das metas de hoje.</p>
                        : <p className="text-sm text-gray-600">Nada muda sem o seu clique. Só o campo que você usar é trocado; o resto fica como está.</p>}
                    <ul className="space-y-2">
                        {propostasDaIa.map(p => (
                            <li key={p.campo} className="p-3 bg-white border border-gray-200 rounded-lg">
                                <p className="font-semibold text-gray-900">{p.rotulo}</p>
                                <p className="text-sm text-gray-700">
                                    Hoje: {escreverValor(p.atual, p.unidade)}{p.mensal ? ' no ano' : ''} → sugestão: <strong>{escreverValor(p.sugerido, p.unidade)}</strong>{p.mensal ? ' no ano' : ''}
                                </p>
                                {p.mudancas && (
                                    <ul aria-label={`Meses que mudam em ${p.rotulo}`} className="mt-1 text-sm text-gray-700">
                                        {p.mudancas.map(x => (
                                            <li key={x.mes}>{MONTH_LABELS[x.mes]}: {escreverValor(x.hoje, p.unidade)} → <strong>{escreverValor(x.sugerido, p.unidade)}</strong></li>
                                        ))}
                                    </ul>
                                )}
                                {/* Texto da IA sempre como texto puro: nunca HTML nem link. */}
                                {p.motivo && <p className="text-sm text-gray-600 break-words">Motivo: {p.motivo}</p>}
                                <div className="flex gap-2 pt-2">
                                    <button type="button" onClick={() => usarProposta(p)} aria-label={`Usar: ${p.rotulo}`}
                                        className="px-3 py-1.5 text-sm font-semibold text-white bg-brand-blue rounded-lg hover:opacity-90">Usar</button>
                                    <button type="button" onClick={() => ignorarProposta(p)} aria-label={`Ignorar: ${p.rotulo}`}
                                        className="px-3 py-1.5 text-sm font-semibold text-gray-700 bg-gray-100 rounded-lg hover:bg-gray-200">Ignorar</button>
                                </div>
                            </li>
                        ))}
                    </ul>
                </section>
            )}

            <ComoSeConecta
                paraQueServe="Aqui você diz o que quer do ano. O orçamento e os OKRs partem daqui."
                vemDe={[
                    { texto: 'a sua decisão' },
                    { texto: 'a inflação que o Calendário e economia sugere, se você aceitar', view: 'calendario-economia', rotuloDoAtalho: 'Abrir Calendário e economia' },
                ]}
                vaiPara={[
                    { texto: 'o cenário em modo meta, que projeta a receita a partir da meta de faturamento (e a inflação entra nos cenários que não estão em modo manual)', view: 'scenario-planning', rotuloDoAtalho: 'Ver Cenários' },
                    { texto: 'os OKRs montados a partir das metas', view: 'okrs-kpis', rotuloDoAtalho: 'Ver OKRs' },
                    { texto: 'o ritmo por semana e por dia', view: 'ritmo-diario', rotuloDoAtalho: 'Ver Ritmo por dia' },
                    { texto: 'as metas de pessoas entram na conta do bônus de produtividade, que soma ao crescimento dos cenários em modo % de crescimento' },
                ]}
                onIrPara={onIrPara}
            />

            <section data-guia="met-como-preencher" aria-label="Como preencher" className="bg-white p-5 rounded-2xl shadow-sm border border-gray-100">
                <h2 className="text-lg font-bold text-gray-900 mb-3">Como preencher</h2>
                <ol className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3 text-sm text-gray-700">
                    <li className="p-3 bg-gray-50 rounded-lg"><strong>1. Receita e lucro.</strong> Para onde vai: o orçamento (cenário em modo meta), os OKRs financeiros e o ritmo por dia.</li>
                    <li className="p-3 bg-gray-50 rounded-lg"><strong>2. Comercial.</strong> Para onde vai: a conferência com o funil de Comercial e RH e os OKRs comerciais.</li>
                    <li className="p-3 bg-gray-50 rounded-lg"><strong>3. Pessoas.</strong> Para onde vai: os OKRs de pessoas e o bônus de produtividade dos cenários.</li>
                    <li className="p-3 bg-gray-50 rounded-lg"><strong>4. Objetivos.</strong> Para onde vai: cada objetivo pode virar um OKR, com resultados-chave e ações.</li>
                </ol>
                <p className="mt-3 text-xs text-gray-500">Ao lado de cada campo aparece uma sugestão calculada com os seus números de {anoBase}. Nada é preenchido sozinho: use o botão "Usar" se fizer sentido.</p>
            </section>

            <section data-guia="met-ordem" aria-label="Por que tudo se conecta" className="bg-white p-5 rounded-2xl shadow-sm border border-gray-100">
                <h2 className="text-lg font-bold text-gray-900">Por que tudo se conecta</h2>
                <p className="text-sm text-gray-700 mt-1">Meta e orçamento andam juntos: um diz aonde você quer chegar, o outro mostra se a conta fecha. A ordem que funciona é um vai e volta:</p>
                <ol className="mt-3 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3 text-sm text-gray-700">
                    {([
                        ['1. O ano que passou.', `A Coleta de Dados de ${anoBase} é o chão: dela saem o orçamento e as sugestões desta tela.`, 'data-collection', 'Abrir a Coleta de Dados'],
                        ['2. O orçamento "se nada mudar".', `Em Orçamento e Cenários, no modo "% Crescimento", você vê quanto ${anoPlano} fatura, custa e sobra partindo de ${anoBase}.`, 'scenario-planning', 'Abrir o Orçamento e Cenários'],
                        ['3. A meta.', 'Com esses dois números na frente (o quadro azul abaixo), você digita aqui a receita e o lucro que quer.', null, ''],
                        ['4. O orçamento pela meta.', 'De volta ao cenário base, escolha "Partir da meta": a receita dele passa a ser a sua meta e você confere se o EBITDA fecha.', 'scenario-planning', 'Abrir o Orçamento e Cenários'],
                        ['5. De onde vem o que falta.', 'Em Fechar a meta você decide o que cobre a diferença: preço, clientes novos ou canais.', 'fechar-a-meta', 'Abrir o Fechar a meta'],
                        ['6. O caixa.', 'O Planejamento Financeiro segue o cenário base, mês a mês. Mudou a meta, muda o caixa.', 'financial-planning', 'Abrir o Planejamento Financeiro'],
                    ] as const).map(([titulo, texto, view, rotulo]) => (
                        <li key={titulo} className="p-3 bg-gray-50 rounded-lg">
                            <strong>{titulo}</strong> {texto}
                            {view && onIrPara && <> <button type="button" onClick={() => onIrPara(view)} className="text-brand-orange font-semibold hover:underline">{rotulo}</button></>}
                        </li>
                    ))}
                </ol>
                <p className="mt-3 text-xs text-gray-500">Não precisa acertar de primeira: mude a meta quantas vezes quiser. O orçamento, o Fechar a meta e o caixa acompanham.</p>
            </section>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
                <div data-guia="met-diagnostico" className="lg:col-span-1 bg-white p-6 rounded-2xl shadow-sm border border-gray-100 hover:shadow-md transition-shadow duration-300">
                    <h2 className="text-lg font-bold text-gray-900 border-b pb-2 mb-4">Diagnóstico Rápido {anoBase}</h2>
                    <dl className="space-y-1">
                        <DiagnosticItem label="Receita líquida" value={formatCurrency(summary2025.receitaTotal)} />
                        <DiagnosticItem label="Margem EBITDA" value={formatPercentage(summary2025.margemEbitda)} />
                        <DiagnosticItem label="Clientes novos" value={formatNumber(summary2025.novosClientesTotal)} />
                        <DiagnosticItem label="Ticket médio" value={formatCurrency(summary2025.ticketMedio)} />
                        <DiagnosticItem label="Turnover do ano" value={formatPercentage(summary2025.turnoverPercent)} hint="Rotatividade de pessoal" />
                        <DiagnosticItem label="Pessoas no fim do ano" value={formatNumber(summary2025.headcountFinal)} hint="Total de colaboradores" />
                    </dl>
                </div>

                <div className="lg:col-span-2 space-y-6">
                    <div className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100 hover:shadow-md transition-shadow duration-300">
                        <h2 className="text-lg font-bold text-gray-900 border-b pb-2 mb-4">Metas de Crescimento {anoPlano}</h2>
                        <div data-guia="met-inflacao" className="mb-4">
                             <label className="block text-sm font-medium text-gray-700">Inflação prevista para {anoPlano} (%)</label>
                            <CurrencyInput
                                value={goals2026.inflacaoPrevista ?? null}
                                onChange={(v) => updateInflation(v)}
                                className="mt-1 block w-full max-w-xs rounded-xl border border-gray-300 shadow-sm focus:border-brand-orange focus:ring-1 focus:ring-brand-orange sm:text-sm p-2.5 bg-white text-gray-900"
                                placeholder="Ex: 4,5"
                            />
                            <p className="text-xs text-gray-500 mt-1">Isso ajuda a calcular o crescimento real desejado.</p>
                        </div>
                        <div className="space-y-6">
                            <div>
                                <h3 className="font-semibold text-lg text-gray-800 mb-2">Financeiras</h3>
                                {renderFinancialGoals(goals2026.financeiras)}
                            </div>
                            <div>
                                <h3 className="font-semibold text-lg text-gray-800 mb-2">Comerciais</h3>
                                {renderCommercialGoals(goals2026.comerciais)}
                            </div>
                             <div>
                                <h3 className="font-semibold text-lg text-gray-800 mb-2">Pessoas</h3>
                                {renderPeopleGoals(goals2026.pessoas)}
                            </div>
                        </div>
                    </div>
                    <div data-guia="met-objetivos" className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100 hover:shadow-md transition-shadow duration-300">
                        <h2 className="text-lg font-bold text-gray-900 border-b pb-2 mb-4">Objetivos estratégicos</h2>
                        {renderStrategicObjectives(goals2026.objetivosEstrategicos)}
                    </div>
                </div>
            </div>
        </div>
    );
};

export default GoalSetting;
