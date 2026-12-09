
import React, { createContext, useContext, useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { PatchPlano } from '../services/dpeImport';
import {
    StatusAcesso, ehAdministrador, obterAcesso,
} from '../services/acesso';
import { v4 as uuidv4 } from 'uuid';
import * as api from '../services/geminiService';
import {
    PlanData, Goals2026, Scenarios2026, Tracking2026, TaxesData, Summary2025,
    PlanContextType, PlanoDeCliente, User, ScenarioName, Month, MONTHS,
    CommercialData2025, PeopleData2025, MarketingData2025, InvestmentData2025,
    SubscriptionStatus, CompanyProfile, FinancialSheetData, OkrsAndKpis, CommercialPlanning2026,
    FinancialPlan2026, ProductPortfolioItem, MarketCompetitionData, SWOTData, BlueOceanData, BowmanClockProduct,
    ActionPlanItem, ScenarioData, DriverBasedPlanningData, MonthlyData, DRE2026, DFC2026, BP2026,
    LiquidityMetrics, FinancialKPIs, SensitivityMatrix, SaveStatus, EstadoDaCarga, PricingItem, FinancialSheetRow, CustomLineItem,
    BlueOceanFactor, BlueOceanFourActions, ScenarioProjectionData, StrategicObjectives, CustomProjectionLineItem,
    ListaInvestimento2026, ScenarioInputMode, Investimento2026, CalendarioDoPlano, FotoDaEconomia
} from '../types';
import { projetarCenario } from '../utils/calculos/cenario';
import { entradaDaPonte, metaAtiva, ponteDaMeta, projetarPelaMeta, totalDoAno, verbaDeMarketingDosCanais } from '../utils/calculos/orcamentoPelaMeta';
import { casoDaMeta, comCanais, comMeta, fechamentoSeguro, motivoLimpo, propostaDaMeta, propostaDosCanais } from '../utils/calculos/fecharAMeta';
import { mesmaRevisao, realizadoDoMes, revisaoSegura, revisarMes } from '../utils/calculos/forecast';
import { idsValidos, valorDoLancamento } from '../utils/calculos/lancamentoDoMes';
import { calendarioComEconomia } from '../services/bancoCentral';
import { fotoDaEconomiaSegura } from '../utils/economiaDoPlano';
import { calcularPlanoFinanceiro2026 } from '../utils/calculos/planoFinanceiro';
import { custoContratacoesMensal } from '../utils/calculos/contratacoes';
import { custoDaAcao, descricaoDaAcao, gastosDasAcoes, sincronizarGastosNaProjecao } from '../utils/calculos/gastosDasAcoes';
import { investimento2026Vazio, normalizarInvestimento2026 } from '../utils/calculos/investimentos';
import { aliquotaDeducao, aliquotaDoAnoDoPlano, irpjCsllAnual, num } from '../utils/calculos/impostos';
import { impostoPorProdutoLido } from '../utils/calculos/impostoPorProduto';
import type { ImpostoPorProduto } from '../types';
import { cicloFinanceiro, situacaoDoCiclo } from '../utils/calculos/cicloFinanceiro';
import { divergenciaDaFolha, ltvPelaRetencao, nopat, paybackCacMeses, porPessoa, relacaoLtvCac, roiDoMarketing, somaDaSerie, valorMensalValido } from '../utils/calculos/indicadores';
import { resumoDoCenario } from '../utils/calculos/resumo';
import { aplicarNaFolha, ChaveFinanceira, LinhaExtra, LinhaReconhecida } from '../utils/importarPlanilha';
import { estimativaAtual, mesmosValores, semOsCampos } from '../utils/estimativaInicial';
import { juntarAbasGuardadas, juntarImpostos, juntarMetas, juntarNoPlano, type ResultadoDoLevantamento } from '../utils/levantamento/paraOPlano';
import type { Levantamento } from '../utils/levantamento/interpretar';
import { bonusDeProdutividade, scoreEstrategico } from '../utils/calculos/analise';
import { mesclarAcoesDoDiagnostico } from '../utils/calculos/acoesDoDiagnostico';
import { acoesSeguras, atualizarResultadosDaMeta, categoriaDoSetor, ehSetorDoOkr, jaEhOkr, mesclarOkrs, okrsDasMetasDoPlano, okrsSeguros } from '../utils/calculos/okrsDasMetas';
import {
    aberturaDoPlano, anoDoPlanoAtual, anosDoPlano, criarPlanoSeNaoExistir,
    montarPlanoDoAnoSeguinte, proximoAnoDoPlano, taxesLidos, type DadosDoPlano,
} from '../services/planos';
import { semServidor, supabase, usuarioDoSupabase, type UsuarioDoApp } from '../services/supabase';
import { repositorioDoCliente, repositorioProprio, type RepositorioDoPlano } from '../services/repositorioDoPlano';
import {
    chaveLocalDaEmpresa, criarEmpresa as criarEmpresaNoBanco, criarPlanoDaEmpresaSeNaoExistir, EMPRESA_PRINCIPAL,
    EMPRESA_CRIADA_EM_OUTRA_ABA, empresaValida, LIMITE_DE_EMPRESAS_ATINGIDO, listarEmpresas, listarEmpresasLocais, listarPlanosLocaisDaEmpresa,
    MAXIMO_DE_EMPRESAS, proximoNumeroDeEmpresa, type Empresa,
} from '../services/empresas';
import { situacaoDoAcesso } from '../utils/telaDoApp';
import { esquecerIaDoNavegador, espelharIaDoPlano } from '../services/ia/provedor';
import { guardarItem, removerItem } from '../utils/pesquisaDoNegocio';
import type { CaminhoDeCrescimentoGuardado, CanvasDoNegocio, ItemDaPesquisa, KeyResult, OKR, ValuationDoPlano } from '../types';
import { canvasComMudancas } from '../utils/canvasDoNegocio';
import { guardarCaminho, removerCaminho } from '../utils/caminhosDeCrescimento';
import { valuationComMudanca } from '../utils/calculos/valuation';
import { acaoDoPlano, validarAcoesSugeridas } from '../utils/acoesSugeridas';
import { validarResultadosSugeridos } from '../utils/resultadosSugeridos';
import { INDICADORES_DO_KPI, kpisDasMetas } from '../utils/calculos/indicadoresDosKpis';

// Sem servidor configurado, o app roda no "modo local": login fictício e plano só neste navegador.
const isOfflineMode = semServidor;

if (isOfflineMode) {
    console.log("ℹ️ Modo Local Ativado: sem servidor, o plano fica só neste navegador.");
}

// O cliente do Supabase devolve { error } em vez de lançar; sem isto uma senha errada passaria calada.
function semErro<T extends { error: unknown }>(r: T): T {
    if (r.error) throw r.error;
    return r;
}

// O último usuário que o Supabase entregou: emailAtual() é síncrona e a tela de verificação a usa direto.
let usuarioAtual: UsuarioDoApp | null = null;

export type EventoDeEntrada = { recuperandoSenha: boolean };

export const authService = {
    login: async (email: string, password: string) => {
        if (!isOfflineMode) return semErro(await supabase.auth.signInWithPassword({ email, password })).data;
        const storedUserJSON = localStorage.getItem('local_user');
        if (storedUserJSON) {
            const user = JSON.parse(storedUserJSON);
            if (user.email === email) {
                localStorage.setItem('local_session_active', 'true');
                return { user };
            }
        }
        const demoUser = { uid: 'local-user-123', email, displayName: 'Usuário Local' };
        localStorage.setItem('local_user', JSON.stringify(demoUser));
        localStorage.setItem('local_session_active', 'true');
        return { user: demoUser };
    },
    signup: async (email: string, password: string, name: string) => {
        if (!isOfflineMode) {
            return semErro(await supabase.auth.signUp({
                email,
                password,
                // O link de confirmação volta para este mesmo endereço (produção, prévia ou local).
                options: { data: { name }, emailRedirectTo: window.location.origin },
            })).data;
        }
        const user = { uid: 'local-user-' + Date.now(), email, displayName: name };
        localStorage.setItem('local_user', JSON.stringify(user));
        localStorage.setItem('local_session_active', 'true');
        return { user };
    },
    logout: async () => {
        // O próximo usuário deste navegador não pode herdar a chave (nem a IA escolhida) de quem saiu.
        esquecerIaDoNavegador();
        if (!isOfflineMode) {
            semErro(await supabase.auth.signOut());
            return;
        }
        localStorage.removeItem('local_session_active');
    },
    loginWithGoogle: async () => {
        if (!isOfflineMode) {
            // Redirecionamento, não popup: o navegador sai daqui e volta com a sessão na URL.
            return semErro(await supabase.auth.signInWithOAuth({
                provider: 'google',
                options: { redirectTo: window.location.origin },
            })).data;
        }
        throw new Error("Login com Google indisponível no Modo Local.");
    },
    resetPassword: async (email: string) => {
        if (!isOfflineMode) {
            semErro(await supabase.auth.resetPasswordForEmail(email, { redirectTo: window.location.origin }));
            return;
        }
        alert(`[MODO LOCAL] Simulação: um link de redefinição foi enviado para ${email}`);
    },
    definirSenha: async (senha: string): Promise<void> => {
        if (isOfflineMode) return;
        semErro(await supabase.auth.updateUser({ password: senha }));
    },
    emailAtual: (): string | null => usuarioAtual?.email ?? null,
    enviarVerificacaoDeEmail: async (email?: string): Promise<void> => {
        const destino = email ?? usuarioAtual?.email;
        if (isOfflineMode || !destino) return;
        // Como no cadastro: sem a origem, o link reenviado cai na Site URL (produção) mesmo vindo da prévia ou do local.
        semErro(await supabase.auth.resend({ type: 'signup', email: destino, options: { emailRedirectTo: window.location.origin } }));
    },
    recarregarUsuario: async (): Promise<void> => {
        if (isOfflineMode) return;
        // Sessão nova: o token passa a trazer o e-mail confirmado, que é o que o banco confere.
        const { data } = semErro(await supabase.auth.refreshSession());
        usuarioAtual = usuarioDoSupabase(data.session?.user ?? data.user);
    },
    subscribe: (callback: (user: UsuarioDoApp | null, evento?: EventoDeEntrada) => void) => {
        if (!isOfflineMode) {
            const { data } = supabase.auth.onAuthStateChange((evento, session) => {
                usuarioAtual = usuarioDoSupabase(session?.user);
                callback(usuarioAtual, { recuperandoSenha: evento === 'PASSWORD_RECOVERY' });
            });
            return () => data.subscription.unsubscribe();
        }
        const isActive = localStorage.getItem('local_session_active') === 'true';
        const storedUserJSON = localStorage.getItem('local_user');
        if (isActive && storedUserJSON) {
            callback(JSON.parse(storedUserJSON));
        } else {
            callback(null);
        }
        return () => {}; 
    }
};

const initialCompanyProfile: CompanyProfile = { name: '', cnpj: '', industry: '', geminiApiKey: '' };
const initialFinancialSheet: FinancialSheetData = {
    receitaBruta: { values2025: {} },
    impostosSobreFaturamento: { values2025: {} },
    folhaPagamento: { values2025: {} },
    aluguel: { values2025: {} },
    despesasOperacionais: { values2025: {} },
    marketingFixo: { values2025: {} },
    administrativo: { values2025: {} },
    customCustosFixos: [],
    cmv: { values2025: {} },
    comissoes: { values2025: {} },
    fretes: { values2025: {} },
    customCustosVariaveis: []
};
const initialCommercial: CommercialData2025 = {
    clientes: { totalClientesAtivos: {}, novosClientes: {}, clientesPerdidos: {} },
    funilComercial: { leadsGerados: {}, leadsQualificados: {}, propostasEnviadas: {}, vendasFechadas: {} },
    pipeline: { pipelineAtual: {}, ticketMedioPipeline: {}, cicloVendas: {} }
};
const initialPeople: PeopleData2025 = {
    headcount: { totalColaboradores: {}, contratacoes: {}, desligamentosVoluntarios: {}, desligamentosInvoluntarios: {} },
    custos: { folhaTotalAnual: {} },
    treinamento: { investimentoTD: {}, horasTreinamento: {}, ganhoTreinamento: {} },
    clima: { taxaAbsenteismo: {}, eNPS: {} }
};
const initialMarketing: MarketingData2025 = {
    investimentos: { investimentoTotal: {}, midiaPaga: {}, conteudo: {} },
    performance: { impressoes: {}, cliques: {}, conversoes: {} }
};
const initialInvestment: InvestmentData2025 = {
    capex: { maquinasEquipamentos: 0, software: 0, pesquisaDesenvolvimento: 0, totalCapex: 0 },
    workingCapital: { prazoMedioRecebimento: 0, prazoMedioEstocagem: 0, prazoMedioPagamento: 0, cicloFinanceiro: 0 },
    financing: { financiamentoCurtoPrazo: 0, financiamentoLongoPrazo: 0, aporteCapital: 0, saldoCaixaFinal2025: 0 }
};
const initialAnalysis = {
    benchmarkAnalysis: '',
    strategicSummary: '',
    diagnosisReportAnalysis: null,
    planReportAnalysis: null,
    marketingFunnelAnalysis: '',
    strategicScore: { total: 0, components: [] },
    peopleAnalytics: { productivityGainFactor: 0, projectedRevenue: 0 }
};
const defaultBlueOceanFactors = [
    { id: 'price', name: 'Preço', yourCompanyScore: 3, competitorScore: 3 },
    { id: 'quality', name: 'Qualidade do Produto', yourCompanyScore: 3, competitorScore: 3 },
    { id: 'support', name: 'Atendimento/Suporte', yourCompanyScore: 3, competitorScore: 3 },
    { id: 'tech', name: 'Inovação/Tecnologia', yourCompanyScore: 3, competitorScore: 3 },
    { id: 'speed', name: 'Rapidez de Entrega', yourCompanyScore: 3, competitorScore: 3 },
];
const initialPlanData: PlanData = {
    companyProfile: initialCompanyProfile,
    financialSheet: initialFinancialSheet,
    commercial: initialCommercial,
    people: initialPeople,
    marketing: initialMarketing,
    investment: initialInvestment,
    investment2026: investimento2026Vazio(),
    productPortfolio: [],
    marketAnalysis: {
        marketCompetition: { tamanhoMercado: 0, taxaCrescimentoMercado: 0, suaParticipacao: 0, numConcorrentesDiretos: 0, principalConcorrente: '', seuDiferencial: '' },
        swot: { strengths: '', strengthsImpact: 1, weaknesses: '', weaknessesImpact: 1, opportunities: '', opportunitiesImpact: 1, threats: '', threatsImpact: 1 },
        blueOcean: { 
            factors: defaultBlueOceanFactors, 
            fourActions: { eliminate: '', reduce: '', raise: '', create: '' } 
        },
        bowmanClockProducts: []
    },
    okrsAndKpis: { okrs: [], kpis: { financeiro: [], comercial: [], pessoas: [], operacoes: [] } },
    commercialPlanning: {
        demandPlanning: { channels: [], analysis: '' },
        salesFunnel: { workingDays: 252, conversionRateLeadToMql: 0, conversionRateMqlToSql: 0, conversionRateSqlToSale: 0, activitiesPerRep: 0, avgTicket: 0, rampUpTime: 0 },
        funnelSuggestions: '',
        driverBasedPlanning: { leadsQualificados: {}, taxaConversao: {}, clientesRecorrentes: {}, ticketMedio: {} }
    },
    hiringProjection: [],
    actionPlan: [],
    financialPlan2026: { dre: {} as any, dfc: {} as any, bp: {} as any },
    scenarioRelatedData: {
        'Otimista': { decisionTriggers: '', strategicActions: '', scenarioAnalysis: '' },
        'Conservador': { decisionTriggers: '', strategicActions: '', scenarioAnalysis: '' },
        'Disruptivo': { decisionTriggers: '', strategicActions: '', scenarioAnalysis: '' }
    },
    scenariosInputMode: { 'Otimista': 'percentage', 'Conservador': 'percentage', 'Disruptivo': 'percentage' },
    analysis: initialAnalysis
};
const initialGoals: Goals2026 = {
    inflacaoPrevista: 4.5,
    financeiras: { metaReceita: {}, metaMargemEbitda: 0, metaLucroLiquido: 0 },
    comerciais: { metaNumClientes: {}, metaTicketMedio: 0, metaTaxaConversao: 0 },
    pessoas: { metaHeadcount: 0, metaTurnover: 0, metaInvestimentoTD: 0, metaRoiTreinamento: 0, metaAbsenteismo: 0 },
    objetivosEstrategicos: { objective1: '', objective2: '', objective3: '' }
};
const initialScenarioData: ScenarioData = {
    growthPercentage: 0,
    projection: {
        receitaBruta: {}, impostosSobreFaturamento: {}, folhaPagamento: {}, aluguel: {}, despesasOperacionais: {},
        marketingFixo: {}, administrativo: {}, customCustosFixos: [], cmv: {}, comissoes: {}, fretes: {}, customCustosVariaveis: []
    },
};
const initialScenarios: Scenarios2026 = {
    'Otimista': { ...initialScenarioData, growthPercentage: 20 },
    'Conservador': { ...initialScenarioData, growthPercentage: 10 },
    'Disruptivo': { ...initialScenarioData, growthPercentage: -5 }
};

const initialTaxes: TaxesData = {
    regimeTributario: 'Simples Nacional', anexoSimples: '', aliquotaEfetiva: 0, simplesNacional: 0,
    iss: 0, icms: 0, pis: 0, cofins: 0, irpj: 0, csll: 0, inssPatronal: 0, fgts: 0, ratTerceiros: 0,
    totalEncargosFolha: 0, totalImpostos2024: 0, totalImpostos2025: 0, cbsEfetiva: null
};

// Cenários em modo percentual e DRE do plano lido, pelas regras atuais e com os mesmos padrões que os setters da carga usam.
// Campo apagado ou inválido vira null (nunca NaN), como no resto do plano.
const numeroOuNulo = (value: string): number | null => {
    if (value === '') return null;
    const n = parseFloat(value);
    // Infinity também é inválido: parseFloat('Infinity') passa pelo isNaN e quebraria as contas.
    return Number.isFinite(n) ? n : null;
};

const novoItemInvestimento2026 = (lista: ListaInvestimento2026) => {
    const base = { id: uuidv4(), descricao: '', mes: 'jan' as Month, valor: null };
    if (lista === 'investimentos') return { ...base, vidaUtilAnos: null };
    if (lista === 'emprestimos') return { ...base, jurosMensalPct: null, parcelas: null };
    return base;
};

// --- Custo da ação no orçamento: compra de um bem (Investimentos) ou gasto do ano (custos fixos). ---
// Uma ação nunca fica nos dois: levar como bem exige tipo 'bem' (ou vazio), e trocar o tipo move o lançamento.

/** Cria (ou atualiza) o item de Investimentos da ação. Ação de gasto, sem valor ou inexistente: nada muda. */
const levarComoBem = (p: PlanData, acaoId: string): PlanData => {
    if (!acaoId) return p;
    const acao = p.actionPlan.find(a => a?.id === acaoId);
    const valor = custoDaAcao(acao);
    if (!acao || valor === null || acao.tipoDoCusto === 'gasto') return p;
    const bloco = normalizarInvestimento2026(p.investment2026);
    const descricao = descricaoDaAcao(acao);
    // Mês escolhido na ação (o mesmo campo do gasto); sem mês, janeiro no item novo e o mês que o item já tem.
    const mesDaAcao = MONTHS.includes(acao.mesDoGasto as Month) ? acao.mesDoGasto as Month : null;
    const existente = acao.investimentoId ? bloco.investimentos.find(i => i?.id === acao.investimentoId) : undefined;
    if (existente) {
        return {...p, investment2026: {...bloco, investimentos: bloco.investimentos.map(i => i?.id === existente.id ? {...i, descricao, valor, ...(mesDaAcao ? { mes: mesDaAcao } : {})} : i)}};
    }
    const novo = { ...novoItemInvestimento2026('investimentos'), descricao, valor, ...(mesDaAcao ? { mes: mesDaAcao } : {}) } as Investimento2026;
    return {
        ...p,
        investment2026: {...bloco, investimentos: [...bloco.investimentos, novo]},
        actionPlan: p.actionPlan.map(a => a?.id === acaoId ? {...a, investimentoId: novo.id} : a),
    };
};

/** Apaga o item de Investimentos que a ação criou e desliga o gasto: a ação sai do orçamento. */
const tirarDoOrcamento = (p: PlanData, acaoId: string): PlanData => {
    const acao = acaoId ? p.actionPlan.find(a => a?.id === acaoId) : undefined;
    if (!acao) return p;
    const bloco = normalizarInvestimento2026(p.investment2026);
    const { investimentoId, ...semInvestimento } = acao;
    return {
        ...p,
        investment2026: investimentoId ? {...bloco, investimentos: bloco.investimentos.filter(i => i?.id !== investimentoId)} : p.investment2026,
        actionPlan: p.actionPlan.map(a => a?.id === acaoId ? {...semInvestimento, levadaComoGasto: false} : a),
    };
};

/** Troca bem/gasto. Ação já levada leva o lançamento junto; ainda não levada só muda o tipo. */
const trocarTipoDoCusto = (p: PlanData, acaoId: string, tipo: 'bem' | 'gasto'): PlanData => {
    const acao = acaoId ? p.actionPlan.find(a => a?.id === acaoId) : undefined;
    if (!acao || (tipo !== 'bem' && tipo !== 'gasto')) return p;
    const tipoAtual = acao.tipoDoCusto === 'gasto' ? 'gasto' : 'bem';
    if (tipo === tipoAtual) return p;
    const bloco = normalizarInvestimento2026(p.investment2026);
    const levada = tipoAtual === 'bem'
        ? !!acao.investimentoId && bloco.investimentos.some(i => i?.id === acao.investimentoId)
        : acao.levadaComoGasto === true;
    const semNada = tirarDoOrcamento(p, acaoId);
    const comTipo: PlanData = {
        ...semNada,
        actionPlan: semNada.actionPlan.map(a => a?.id === acaoId
            ? {...a, tipoDoCusto: tipo, levadaComoGasto: tipo === 'gasto' && levada && custoDaAcao(a) !== null}
            : a),
    };
    return tipo === 'bem' && levada ? levarComoBem(comTipo, acaoId) : comTipo;
};

const NOMES_DOS_CENARIOS: ScenarioName[] = ['Otimista', 'Conservador', 'Disruptivo'];
// Plano antigo não tem o campo; valor estranho também não pode virar cenário base.
const cenarioBaseValido = (valor: unknown): ScenarioName =>
    NOMES_DOS_CENARIOS.includes(valor as ScenarioName) ? valor as ScenarioName : 'Conservador';

const temReceitaNoAnoBase = (sheet: FinancialSheetData) =>
    MONTHS.some(m => (sheet.receitaBruta?.values2025?.[m] || 0) > 0);


/** Projeção de um cenário pelo modo dele. Usada na carga e no recálculo, para os dois darem o mesmo número. */
const projecaoDoCenario = (
    modo: ScenarioInputMode | undefined,
    financialSheet: FinancialSheetData,
    crescimentoTotalPct: number,
    inflacaoPct: number,
    taxes: Partial<TaxesData>,
    anoPlano: number,
    custoContratacoes: MonthlyData | undefined,
    metaReceita: MonthlyData | undefined,
    verbaDeMarketingAnual: number,
    gastosDoAno: CustomProjectionLineItem[],
): ScenarioProjectionData => metaAtiva(modo, metaReceita)
    // A verba dos canais só entra no modo meta: plano em % ou manual não muda de número.
    ? projetarPelaMeta(financialSheet, metaReceita as MonthlyData, inflacaoPct, taxes, anoPlano, custoContratacoes, verbaDeMarketingAnual, gastosDoAno)
    : projetarCenario(financialSheet, crescimentoTotalPct, inflacaoPct, taxes, anoPlano, custoContratacoes, gastosDoAno);

// `anoPlano` é o do plano que está sendo lido, não o do estado anterior: a alíquota do ano do plano depende dele.
const recalcularPlanoLido = (data: any, baseScenario: ScenarioName, anoPlano: number) => {
    const lido = data.planData || {};
    const financialSheet: FinancialSheetData = lido.financialSheet ?? initialPlanData.financialSheet;
    const modos = lido.scenariosInputMode ?? initialPlanData.scenariosInputMode;
    const investment = lido.investment ?? initialPlanData.investment;
    const investment2026 = normalizarInvestimento2026(lido.investment2026);
    const custoContratacoes = custoContratacoesMensal(lido.hiringProjection);
    const inflacao = { ...initialGoals, ...data.goals2026 }.inflacaoPrevista ?? 0;
    const taxes: TaxesData = { ...initialTaxes, ...taxesLidos(data.taxes) };
    const cenarios: Scenarios2026 = { ...initialScenarios, ...data.scenarios2026 };
    const recalculados: Partial<Scenarios2026> = {};
    // Score e bônus recalculados dos dados lidos, mesclados como no setter da carga: o valor gravado pode
    // estar desatualizado, e se os efeitos o corrigissem depois da carga, abrir o plano gravaria.
    const loadedFactors = lido.marketAnalysis?.blueOcean?.factors;
    const marketAnalysis: PlanData['marketAnalysis'] = {
        ...initialPlanData.marketAnalysis,
        ...lido.marketAnalysis,
        blueOcean: {
            ...initialPlanData.marketAnalysis.blueOcean,
            ...lido.marketAnalysis?.blueOcean,
            factors: (loadedFactors && loadedFactors.length > 0) ? loadedFactors : defaultBlueOceanFactors,
        },
    };
    const strategicScore = scoreEstrategico(marketAnalysis, lido.productPortfolio ?? initialPlanData.productPortfolio);
    const peopleAnalytics = bonusDeProdutividade(
        lido.people ?? initialPlanData.people,
        financialSheet.receitaBruta?.values2025,
        { ...initialGoals, ...data.goals2026 }.pessoas,
    );
    const score = strategicScore.total;
    const bonus = peopleAnalytics.productivityGainFactor;
    const metaReceita: MonthlyData | undefined = data.goals2026?.financeiras?.metaReceita;
    // Mesma condição do efeito de cenários: sem receita do ano base não há base para projetar,
    // salvo no modo meta com meta definida (empresa nova: a meta vira a receita).
    const temReceita = temReceitaNoAnoBase(financialSheet);
    const verbaDeMarketing = verbaDeMarketingDosCanais(lido);
    const gastosDoAno = gastosDasAcoes(lido.actionPlan);
    NOMES_DOS_CENARIOS.forEach(nome => {
        const cenario = cenarios[nome];
        // Manual e plano sem base não são recalculados, mas as linhas das ações (acao-*) acompanham as ações:
        // senão um gasto trocado para bem contaria nos dois lugares. Despesa não depende de receita.
        if (modos?.[nome] === 'manual' || (!temReceita && !metaAtiva(modos?.[nome], metaReceita))) {
            const sincronizada = sincronizarGastosNaProjecao(cenario?.projection, gastosDoAno);
            if (sincronizada !== cenario?.projection) recalculados[nome] = { ...cenario, projection: sincronizada };
            return;
        }
        const crescimento = (cenario?.growthPercentage || 0) + score + bonus;
        recalculados[nome] = {
            ...cenario,
            projection: projecaoDoCenario(modos?.[nome], financialSheet, crescimento, inflacao, taxes, anoPlano, custoContratacoes, metaReceita, verbaDeMarketing, gastosDoAno),
        };
    });
    const projecaoBase = (recalculados[baseScenario] ?? cenarios[baseScenario])?.projection;
    const financialPlan2026 = calcularPlanoFinanceiro2026(projecaoBase, taxes, investment, investment2026, financialSheet);
    return { recalculados, financialPlan2026, strategicScore, peopleAnalytics, investment2026 };
};

// "Erro" sozinho não ajuda ninguém. Quando o banco recusa por permissão, o problema é de acesso e não de
// rede — e a pessoa precisa saber disso para não ficar tentando de novo à toa.
const traduzirErroDeGravacao = (error: unknown): string => {
    // O erro do Supabase nem sempre é um Error: vem como objeto com `message` e `code`.
    const e = error as { message?: unknown; code?: unknown } | null;
    const bruto = typeof e?.message === 'string' ? e.message : String(error);
    // 23514: o check de planos.dados (até 1 MB) recusou o plano
    if (e?.code === '23514') return 'O plano ficou grande demais para gravar.';
    return e?.code === '42501' || /permission|insufficient|row-level security/i.test(bruto)
        ? 'O banco recusou a gravação: seu acesso não está liberado. Fale com a Gestão de Impacto.'
        : /offline|network|unavailable|failed to fetch|load failed/i.test(bruto)
            ? 'Sem conexão com o banco. O que você escreveu não se perdeu; assim que voltar, salvo de novo.'
            : bruto;
};

const PlanContext = createContext<PlanContextType | undefined>(undefined);

export const usePlan = () => {
    const context = useContext(PlanContext);
    if (!context) {
        throw new Error('usePlan must be used within a PlanProvider');
    }
    return context;
};

/**
 * `planoDeCliente`: o admin abriu o plano deste cliente pela Administração. Lê e grava pelas funções de admin
 * do banco, não confere o acesso do admin, não cria ano e não toca no localStorage do admin.
 */
export const PlanProvider: React.FC<{ children: React.ReactNode, user: User, planoDeCliente?: PlanoDeCliente }> = ({ children, user, planoDeCliente }) => {
    const modoCliente = !!planoDeCliente;
    // Escolhido uma vez por pessoa/cliente: o resto do provider não sabe de quem é o plano que lê e grava.
    // No plano próprio há um repositório por empresa do login; o plano de um cliente (admin) é sempre o da empresa 1.
    const repositorioDa = useCallback(
        (empresa: number): RepositorioDoPlano => planoDeCliente
            ? repositorioDoCliente(supabase, planoDeCliente.uid)
            : repositorioProprio(supabase, user.uid, empresa),
        [user.uid, planoDeCliente?.uid],
    );
    // Empresa cujos dados estão na tela: entra no estado no mesmo commit dos dados, e é para ela que a gravação vai.
    const [empresaCarregada, setEmpresaCarregada] = useState<number>(EMPRESA_PRINCIPAL);
    // Empresa da última carga pedida: é dela que as leituras partem.
    const empresaPedidaRef = useRef<number>(EMPRESA_PRINCIPAL);
    const [empresas, setEmpresasState] = useState<Empresa[]>([{ numero: EMPRESA_PRINCIPAL, nome: '' }]);
    const empresasRef = useRef<Empresa[]>([{ numero: EMPRESA_PRINCIPAL, nome: '' }]);
    // Falso enquanto não se sabe se o banco tem a tabela das empresas: aí não se oferece criar outra.
    const [empresasDisponiveis, setEmpresasDisponiveis] = useState(false);
    const empresasDisponiveisRef = useRef(false);
    const [criandoEmpresa, setCriandoEmpresa] = useState(false);
    const criandoEmpresaRef = useRef(false);
    const repositorio = useMemo(() => repositorioDa(empresaCarregada), [repositorioDa, empresaCarregada]);
    // Sem servidor só existe o plano próprio no navegador; o plano de um cliente sempre vem do banco.
    const usarBanco = modoCliente || !isOfflineMode;
    const [planData, setPlanData] = useState<PlanData>(initialPlanData);
    const [goals2026, setGoals2026] = useState<Goals2026>(initialGoals);
    const [scenarios2026, setScenarios2026] = useState<Scenarios2026>(initialScenarios);
    const [tracking2026, setTracking2026] = useState<Tracking2026>({});
    const [pricingItems, setPricingItems] = useState<PricingItem[]>([]);
    const [taxes, setTaxes] = useState<TaxesData>(initialTaxes);
    const [baseScenario, setBaseScenarioState] = useState<ScenarioName>('Conservador');
    // Trocar o cenário base é escolha do aluno: fica salvo no plano.
    const setBaseScenario = (cenario: ScenarioName) => {
        setBaseScenarioState(cenario);
        setPlanData(prev => prev.cenarioBase === cenario ? prev : { ...prev, cenarioBase: cenario });
    };
    // O acesso do admin não é conferido no plano de um cliente: quem abre já passou pela Administração.
    const [subscriptionStatus, setSubscriptionStatus] = useState<SubscriptionStatus>(modoCliente ? 'active' : 'loading');
    const [atualizadoEmNoBanco, setAtualizadoEmNoBanco] = useState<Date | null>(null);
    const [souAdmin, setSouAdmin] = useState(false);
    const [motivoDoErroAoSalvar, setMotivoDoErroAoSalvar] = useState('');
    const [statusAcesso, setStatusAcesso] = useState<StatusAcesso | null>(null);
    const [saveStatus, setSaveStatus] = useState<SaveStatus>('idle');
    const [lastSaved, setLastSaved] = useState<Date | null>(null);
    const [estadoDaCarga, setEstadoDaCargaState] = useState<EstadoDaCarga>('carregando');
    // Espelhos em ref: saveToFirebase, checkSubscription e o beforeunload precisam do valor atual, não o da closure.
    const estadoDaCargaRef = useRef<EstadoDaCarga>('carregando');
    const saveStatusRef = useRef<SaveStatus>('idle');
    const subscriptionStatusRef = useRef<SubscriptionStatus>(modoCliente ? 'active' : 'loading');
    // Marca o commit em que o plano lido entra no estado; os efeitos abaixo o ignoram.
    const acabouDeCarregar = useRef(false);
    // Ano cujos dados estão na tela: entra no estado no mesmo commit dos dados, e é para ele que a gravação vai.
    const [anoCarregado, setAnoCarregado] = useState<number | null>(null);
    // Ano da última carga pedida (null enquanto a lista de anos não foi lida).
    const [anoPedido, setAnoPedido] = useState<number | null>(null);
    const anoPedidoRef = useRef<number | null>(null);
    const [anosSalvosState, setAnosSalvosState] = useState<number[]>([]);
    const anosSalvos = useRef<number[]>([]);
    // Número da carga mais recente: uma carga que termina depois de outra mais nova é descartada.
    const cargaAtual = useRef(0);
    // Escrita no banco ainda sem resposta: trocar de ano espera por ela antes de gravar de novo.
    const gravacaoEmAndamento = useRef<Promise<void> | null>(null);
    const [criandoAno, setCriandoAno] = useState(false);
    // Ref além do estado: duas chamadas no mesmo tique ainda não veem o estado novo.
    const criandoAnoRef = useRef(false);
    // Número do pedido mais recente da análise estratégica: resposta de pedido anterior é descartada.
    const analiseEstrategicaAtual = useRef(0);

    const definirAnosSalvos = (anos: number[]) => {
        const lista = [...new Set(anos)].sort((a, b) => a - b);
        anosSalvos.current = lista;
        setAnosSalvosState(lista);
    };

    const setEstadoDaCarga = (estado: EstadoDaCarga) => {
        estadoDaCargaRef.current = estado;
        setEstadoDaCargaState(estado);
    };

    useEffect(() => { saveStatusRef.current = saveStatus; }, [saveStatus]);
    useEffect(() => { subscriptionStatusRef.current = subscriptionStatus; }, [subscriptionStatus]);

    const saveToFirebase = useCallback(async (manual: boolean = false) => {
        if (!user.uid) return Promise.resolve();
        if (estadoDaCargaRef.current !== 'carregado' || anoCarregado === null) {
            // Gravar antes de ler o plano trocaria o plano real pelo estado vazio da tela.
            const motivo = 'O plano ainda não foi carregado';
            setMotivoDoErroAoSalvar(motivo);
            setSaveStatus('error');
            return Promise.reject(new Error(motivo));
        }
        setSaveStatus('saving');
        try {
            // O caminho vem do ano dos dados desta renderização, nunca do ano escolhido no seletor.
            if (usarBanco) {
                const escrita = repositorio.salvar(anoCarregado, { planData, goals2026, scenarios2026, tracking2026, taxes, pricingItems });
                gravacaoEmAndamento.current = escrita.then(() => {}, () => {});
                const gravadoEm = await escrita;
                if (gravadoEm) setAtualizadoEmNoBanco(gravadoEm);
            } else {
                localStorage.setItem(chaveLocalDaEmpresa(user.uid, empresaCarregada, anoCarregado), JSON.stringify({ planData, goals2026, scenarios2026, tracking2026, taxes, pricingItems }));
            }
            if (!anosSalvos.current.includes(anoCarregado)) definirAnosSalvos([...anosSalvos.current, anoCarregado]);
            setSaveStatus('saved');
            setMotivoDoErroAoSalvar('');
            setLastSaved(new Date());
            if (!manual) {
                setTimeout(() => setSaveStatus('idle'), 3000);
            }
            return Promise.resolve();
        } catch (error) {
            console.error("Error saving data:", error);
            setMotivoDoErroAoSalvar(traduzirErroDeGravacao(error));
            setSaveStatus('error');
            return Promise.reject(error);
        }
    }, [planData, goals2026, scenarios2026, tracking2026, taxes, pricingItems, user.uid, anoCarregado, empresaCarregada, repositorio, usarBanco]);
    // A gravação antes de sair usa os dados da última renderização, não os da closure de quem chamou.
    const gravarRef = useRef(saveToFirebase);
    gravarRef.current = saveToFirebase;

    const carregarPlano = async (ano: number): Promise<void> => {
        if (!user.uid) return;
        const carga = ++cargaAtual.current;
        // A empresa é a pedida agora; se outra for pedida no meio, esta carga é descartada mais abaixo.
        const empresa = empresaPedidaRef.current;
        anoPedidoRef.current = ano;
        setAnoPedido(ano);
        setEstadoDaCarga('carregando');
        // O navegador só guarda a chave de quem acabou de entrar (no plano de um cliente, a do admin fica como está).
        if (!modoCliente) esquecerIaDoNavegador();
        try {
            let data: any = null;
            let atualizadoEm: Date | null = null;
            if (usarBanco) {
                const lidoDoBanco = await repositorioDa(empresa).carregar(ano);
                data = lidoDoBanco?.dados ?? null;
                atualizadoEm = lidoDoBanco?.atualizadoEm ?? null;
            } else {
                const stored = localStorage.getItem(chaveLocalDaEmpresa(user.uid, empresa, ano));
                if (stored) data = JSON.parse(stored);
            }
            // Uma carga mais nova (troca de ano) já foi pedida: este resultado é de outro ano.
            if (carga !== cargaAtual.current) return;
            setAtualizadoEmNoBanco(atualizadoEm);
            const lido = data ?? {};
            const p = lido.planData ?? {};
            // Recalcula na própria carga, também sem plano salvo: o commit da carga não é gravado, então abrir não salva.
            // O cenário base vem do plano lido (antes voltava a Conservador a cada abertura).
            const cenarioBaseLido = cenarioBaseValido(p.cenarioBase);
            const recalculado = recalcularPlanoLido(lido, cenarioBaseLido, ano);
            const { strategicScore, peopleAnalytics } = recalculado;
            const loadedFactors = p.marketAnalysis?.blueOcean?.factors;
            const validFactors = (loadedFactors && loadedFactors.length > 0) ? loadedFactors : defaultBlueOceanFactors;
            // Monta dos valores iniciais, nunca do `prev`: carregar outro ano a partir do `prev` mostraria e gravaria o ano anterior.
            setPlanData({
                ...initialPlanData,
                ...p,
                marketAnalysis: {
                    ...initialPlanData.marketAnalysis,
                    ...p.marketAnalysis,
                    blueOcean: {
                        ...initialPlanData.marketAnalysis.blueOcean,
                        ...p.marketAnalysis?.blueOcean,
                        factors: validFactors
                    }
                },
                analysis: { ...(p.analysis ?? initialPlanData.analysis), strategicScore, peopleAnalytics },
                // OKR, resultado e ação sem id (gravados crus pela IA antiga) ganham id: sem ele, editar um mexeria nos outros.
                okrsAndKpis: { ...initialPlanData.okrsAndKpis, ...p.okrsAndKpis, okrs: okrsSeguros(p.okrsAndKpis?.okrs, uuidv4) },
                actionPlan: acoesSeguras(p.actionPlan, uuidv4),
                // Revisão salva malformada (dado antigo ou importado) abre como "sem revisão", nunca crua.
                orcamentoRevisado: revisaoSegura(p.orcamentoRevisado),
                // Calendário salvo malformado abre limpo; plano sem calendário continua sem (undefined).
                calendario: calendarioComEconomia(p.calendario),
                // Foto da economia estragada (texto, objeto, NaN) abre como "não buscado".
                economia: fotoDaEconomiaSegura(p.economia),
                // Decisão de fechar a meta fora do formato (texto, número, objeto errado) abre como "nunca decidiu".
                fechamentoDaMeta: fechamentoSeguro(p.fechamentoDaMeta),
                // Bloco completado na própria carga: se um efeito o completasse depois, abrir o plano gravaria.
                investment2026: recalculado.investment2026,
                financialPlan2026: recalculado.financialPlan2026
            });
            setScenarios2026({ ...initialScenarios, ...lido.scenarios2026, ...recalculado.recalculados });
            setBaseScenarioState(cenarioBaseLido);
            // Só depois da leitura: a chave gravada é a do plano de quem entrou, nunca a de um cliente.
            if (!modoCliente) espelharIaDoPlano(p.companyProfile);
            setGoals2026({ ...initialGoals, ...lido.goals2026 });
            setTracking2026({ ...lido.tracking2026 });
            // Resposta sim/não gravada com outro tipo sai na leitura: o plano não a copia nem a regrava.
            setTaxes({ ...initialTaxes, ...taxesLidos(lido.taxes) });
            setPricingItems(lido.pricingItems ?? []);
            setAnoCarregado(ano);
            setEmpresaCarregada(empresa);
            // No mesmo tique dos setters acima: o commit que traz o plano lido é o mesmo que entra em 'carregado'.
            acabouDeCarregar.current = true;
            setEstadoDaCarga('carregado');
        } catch (error) {
            console.error("Error loading data:", error);
            if (carga === cargaAtual.current) setEstadoDaCarga('falhou');
        }
    };

    // Cria `ano` copiando o cadastro de `anoOrigem`; se o ano já existe, nada é sobrescrito. Lança se não gravar.
    const criarAnoAPartirDe = async (ano: number, anoOrigem: number): Promise<void> => {
        const iniciais: DadosDoPlano = {
            planData: initialPlanData, goals2026: initialGoals, scenarios2026: initialScenarios,
            tracking2026: {}, taxes: initialTaxes, pricingItems: [],
        };
        const empresa = empresaPedidaRef.current;
        if (!isOfflineMode) {
            if (empresa === EMPRESA_PRINCIPAL) await criarPlanoSeNaoExistir(supabase, user.uid, ano, anoOrigem, iniciais);
            else await criarPlanoDaEmpresaSeNaoExistir(supabase, user.uid, empresa, ano, anoOrigem, iniciais);
        } else if (!listarPlanosLocaisDaEmpresa(localStorage, user.uid, empresa).includes(ano)) {
            const origem = localStorage.getItem(chaveLocalDaEmpresa(user.uid, empresa, anoOrigem));
            const novo = montarPlanoDoAnoSeguinte(origem ? JSON.parse(origem) : {}, iniciais, ano - anoOrigem);
            localStorage.setItem(chaveLocalDaEmpresa(user.uid, empresa, ano), JSON.stringify(novo));
        }
    };

    // Lê os anos salvos e abre o do ano seguinte ao atual, criando-o a partir do último plano se faltar.
    // Conta sem plano abre o ano em branco, sem gravar nada.
    const abrirPlano = async (): Promise<void> => {
        if (!user.uid) return;
        const carga = ++cargaAtual.current;
        anoPedidoRef.current = null;
        setAnoPedido(null);
        setEstadoDaCarga('carregando');
        if (!modoCliente) esquecerIaDoNavegador();
        try {
            const lista = usarBanco
                ? await repositorioDa(empresaPedidaRef.current).anos()
                : listarPlanosLocaisDaEmpresa(localStorage, user.uid, empresaPedidaRef.current);
            if (carga !== cargaAtual.current) return;
            definirAnosSalvos(lista);
            if (modoCliente) {
                // O admin não cria ano no plano do cliente: abre o ano do plano atual se existir, senão o maior salvo.
                const atual = anoDoPlanoAtual(new Date());
                await carregarPlano(lista.includes(atual) || lista.length === 0 ? atual : Math.max(...lista));
                return;
            }
            const { abrir, copiarDe } = aberturaDoPlano(lista, new Date());
            if (copiarDe !== null) {
                try {
                    await criarAnoAPartirDe(abrir, copiarDe);
                    definirAnosSalvos([...anosSalvos.current, abrir]);
                } catch (error) {
                    // Sem gravar o ano novo, abre o último salvo; o botão de começar o ano continua oferecendo-o.
                    console.error('Error creating plan:', error);
                    if (carga === cargaAtual.current) await carregarPlano(Math.max(...lista));
                    return;
                }
                if (carga !== cargaAtual.current) return;
            }
            await carregarPlano(abrir);
        } catch (error) {
            console.error("Error listing plans:", error);
            if (carga === cargaAtual.current) setEstadoDaCarga('falhou');
        }
    };

    // Antes de trocar de ano, o que foi editado vai para o ano aberto; se não gravar, a troca não acontece.
    const gravarAntesDeSair = async (): Promise<boolean> => {
        const status = saveStatusRef.current;
        if (status !== 'unsaved' && status !== 'saving' && status !== 'error') return true;
        if (gravacaoEmAndamento.current) await gravacaoEmAndamento.current;
        try {
            await gravarRef.current(true);
            return true;
        } catch {
            return false;
        }
    };

    const trocarAno = async (ano: number): Promise<boolean> => {
        if (!(await gravarAntesDeSair())) return false;
        await carregarPlano(ano);
        return true;
    };

    const comecarProximoAno = async (): Promise<boolean> => {
        if (!user.uid || criandoAnoRef.current || modoCliente) return false;
        criandoAnoRef.current = true;
        setCriandoAno(true);
        // Uma troca de ano pedida durante a criação vence: ao terminar, o ano novo só entra na lista.
        const cargaNoInicio = cargaAtual.current;
        try {
            if (!(await gravarAntesDeSair())) return false;
            const ano = proximoAnoDoPlano(anosSalvos.current, new Date());
            if (ano === null) return false;
            try {
                await criarAnoAPartirDe(ano, Math.max(...anosSalvos.current));
            } catch (error) {
                console.error('Error creating plan:', error);
                setMotivoDoErroAoSalvar(traduzirErroDeGravacao(error));
                return false;
            }
            definirAnosSalvos([...anosSalvos.current, ano]);
            if (cargaAtual.current === cargaNoInicio) await carregarPlano(ano);
            return true;
        } finally {
            criandoAnoRef.current = false;
            setCriandoAno(false);
        }
    };

    // ---------- várias empresas no mesmo login ----------

    const definirEmpresas = (lista: Empresa[], disponivel: boolean) => {
        empresasRef.current = lista;
        setEmpresasState(lista);
        empresasDisponiveisRef.current = disponivel;
        setEmpresasDisponiveis(disponivel);
    };

    // Lê a lista de empresas do login. No plano de um cliente (admin) só existe a empresa 1.
    // Falha de leitura não derruba o plano: fica só a empresa 1 e não se oferece criar outra.
    const lerEmpresas = async (): Promise<Empresa[]> => {
        const soAPrincipal: Empresa[] = [{ numero: EMPRESA_PRINCIPAL, nome: '' }];
        if (modoCliente) { definirEmpresas(soAPrincipal, false); return soAPrincipal; }
        try {
            if (isOfflineMode) {
                const locais = listarEmpresasLocais(localStorage, user.uid);
                definirEmpresas(locais, true);
                return locais;
            }
            const { empresas: lidas, disponivel } = await listarEmpresas(supabase, user.uid);
            definirEmpresas(lidas, disponivel);
            return lidas;
        } catch (error) {
            console.error('Error listing companies:', error);
            // Uma lista já lida continua valendo: sem ela, quem está na empresa 2 perderia o seletor e o caminho de volta.
            if (empresasRef.current.length > 1) return empresasRef.current;
            definirEmpresas(soAPrincipal, false);
            return soAPrincipal;
        }
    };

    // A empresa aberta por último fica lembrada neste navegador, por login.
    const chaveDaEmpresaAberta = `plan:empresa:${user.uid}`;
    const lembrarEmpresa = (numero: number) => {
        try { localStorage.setItem(chaveDaEmpresaAberta, String(numero)); } catch { /* navegador sem armazenamento: só não lembra */ }
    };
    const empresaLembrada = (): number => {
        try { return empresaValida(localStorage.getItem(chaveDaEmpresaAberta)) ?? EMPRESA_PRINCIPAL; } catch { return EMPRESA_PRINCIPAL; }
    };

    // Antes de trocar de empresa, o que foi editado vai para a empresa aberta; se não gravar, a troca não acontece.
    const trocarEmpresa = async (numero: number): Promise<boolean> => {
        if (!user.uid || modoCliente || criandoEmpresaRef.current || criandoAnoRef.current) return false;
        if (empresaValida(numero) === null || !empresasRef.current.some(e => e.numero === numero)) return false;
        if (numero === empresaPedidaRef.current) return true;
        if (!(await gravarAntesDeSair())) return false;
        empresaPedidaRef.current = numero;
        lembrarEmpresa(numero);
        await abrirPlano();
        // O nome da empresa de onde se saiu pode ter mudado.
        void lerEmpresas();
        return true;
    };

    // Cria a próxima empresa do login, em branco, e a abre. Só as escolhas de IA do perfil aberto são copiadas.
    const criarEmpresa = async (): Promise<boolean> => {
        if (!user.uid || modoCliente || criandoEmpresaRef.current || criandoAnoRef.current) return false;
        if (estadoDaCargaRef.current !== 'carregado') return false;
        // Sem lugar no banco para a empresa nova, ou já no teto: nada a criar.
        if (!empresasDisponiveisRef.current || empresasRef.current.length >= MAXIMO_DE_EMPRESAS) return false;
        // Lidas agora, antes de qualquer espera: são as do plano que está na tela.
        const { geminiApiKey, claudeApiKey, provedorDeIA } = planData.companyProfile;
        criandoEmpresaRef.current = true;
        setCriandoEmpresa(true);
        try {
            if (!(await gravarAntesDeSair())) return false;
            const ano = anoDoPlanoAtual(new Date());
            const dados: DadosDoPlano = {
                planData: {
                    ...initialPlanData,
                    companyProfile: {
                        ...initialPlanData.companyProfile,
                        geminiApiKey: typeof geminiApiKey === 'string' ? geminiApiKey : '',
                        ...(typeof claudeApiKey === 'string' && claudeApiKey ? { claudeApiKey } : {}),
                        ...(provedorDeIA === 'claude' || provedorDeIA === 'gemini' ? { provedorDeIA } : {}),
                    },
                },
                goals2026: initialGoals, scenarios2026: initialScenarios, tracking2026: {}, taxes: initialTaxes, pricingItems: [],
            };
            let numero: number;
            try {
                if (!isOfflineMode) {
                    numero = await criarEmpresaNoBanco(supabase, user.uid, ano, dados);
                } else {
                    const proximo = proximoNumeroDeEmpresa(listarEmpresasLocais(localStorage, user.uid).map(e => e.numero));
                    if (proximo === null) throw new Error(LIMITE_DE_EMPRESAS_ATINGIDO);
                    localStorage.setItem(chaveLocalDaEmpresa(user.uid, proximo, ano), JSON.stringify(dados));
                    numero = proximo;
                }
            } catch (error) {
                console.error('Error creating company:', error);
                setMotivoDoErroAoSalvar(
                    error instanceof Error && [LIMITE_DE_EMPRESAS_ATINGIDO, EMPRESA_CRIADA_EM_OUTRA_ABA].includes(error.message) ? error.message : traduzirErroDeGravacao(error),
                );
                return false;
            }
            await lerEmpresas();
            empresaPedidaRef.current = numero;
            lembrarEmpresa(numero);
            await abrirPlano();
            return true;
        } finally {
            criandoEmpresaRef.current = false;
            setCriandoEmpresa(false);
        }
    };

    // Sem ano escolhido (a listagem falhou), refaz a listagem; senão recarrega o mesmo ano.
    const tentarCarregarDeNovo = (): Promise<void> =>
        anoPedidoRef.current === null ? abrirPlano() : carregarPlano(anoPedidoRef.current);

    useEffect(() => {
        if (!user.uid) return;
        let cancelado = false;
        empresaPedidaRef.current = EMPRESA_PRINCIPAL;
        const lembrada = modoCliente ? EMPRESA_PRINCIPAL : empresaLembrada();
        if (lembrada === EMPRESA_PRINCIPAL) {
            // O caminho de sempre: o plano abre já, e a lista de empresas chega por fora.
            abrirPlano();
            void lerEmpresas();
        } else {
            // Só abre a empresa lembrada se ela existe mesmo: senão abre a 1, sem criar nada.
            setEstadoDaCarga('carregando');
            void lerEmpresas().then(lista => {
                if (cancelado) return;
                empresaPedidaRef.current = lista.some(e => e.numero === lembrada) ? lembrada : EMPRESA_PRINCIPAL;
                return abrirPlano();
            });
        }
        checkSubscription();
        return () => { cancelado = true; };
    }, [user.uid, planoDeCliente?.uid]);

    // Fechar o plano de um cliente (voltar à Administração) desmonta o provider: o que estava pendente vai junto.
    // Só no modo cliente: no plano próprio, sair continua avisado pelo beforeunload, como antes.
    useEffect(() => {
        if (!modoCliente) return;
        return () => {
            const status = saveStatusRef.current;
            if (status === 'unsaved' || status === 'saving' || status === 'error') {
                gravarRef.current(true).catch(() => {});
            }
        };
    }, [modoCliente]);

    useEffect(() => {
        if (!user.uid || estadoDaCarga !== 'carregado') return;
        // O que acabou de ser lido não é edição; regravar arriscaria sobrescrever o banco com o estado de antes da carga.
        if (acabouDeCarregar.current) return;
        setSaveStatus('unsaved');
        const saveDataTimeout = setTimeout(() => {
            saveToFirebase().catch(() => {}); // o motivo já fica em saveStatus/motivoDoErroAoSalvar
        }, 3000);
        return () => {
            clearTimeout(saveDataTimeout);
        };
    }, [planData, goals2026, scenarios2026, tracking2026, taxes, pricingItems, user.uid, saveToFirebase, estadoDaCarga]);

    useEffect(() => {
        const handleBeforeUnload = (e: BeforeUnloadEvent) => {
            const status = saveStatusRef.current;
            if (status === 'unsaved' || status === 'saving' || status === 'error') {
                e.preventDefault();
                e.returnValue = '';
                return '';
            }
        };
        window.addEventListener('beforeunload', handleBeforeUnload);
        return () => window.removeEventListener('beforeunload', handleBeforeUnload);
    }, []);

    /**
     * Confere se esta pessoa pode usar o sistema.
     *
     * Antes isto era `setSubscriptionStatus('active')` fixo: qualquer um que se
     * cadastrasse entrava com acesso total. Agora quem chega entra na fila como
     * pendente e não alcança dado nenhum até um administrador liberar.
     *
     * Esta função é para a pessoa entender o que está acontecendo. Quem de fato
     * barra é o RLS do banco — o código do navegador não protege nada.
     */
    const aplicarStatusDeAcesso = async (novo: SubscriptionStatus) => {
        const anterior = subscriptionStatusRef.current;
        setSubscriptionStatus(novo);
        // Pendente → liberado: a primeira carga foi negada pela regra; sem isto o app abriria vazio.
        // Na primeira conferência (anterior 'loading') não recarrega: a falha ali é da carga em si e a tela oferece "Tentar de novo".
        if (novo === 'active' && anterior !== 'loading' && estadoDaCargaRef.current === 'falhou') {
            await tentarCarregarDeNovo();
        }
    };

    const checkSubscription = async () => {
        // No plano de um cliente o acesso já é 'active' desde o início; o do admin não entra aqui.
        if (modoCliente) return;
        if (isOfflineMode) {
            // sem banco não há fila; o modo local é para desenvolver
            setSouAdmin(true);
            setStatusAcesso('liberado');
            setSubscriptionStatus('active');
            return;
        }
        try {
            // Depois de "Já verifiquei", usuarioAtual vem da sessão renovada; o user do App pode estar defasado.
            const verificado = usuarioAtual ? usuarioAtual.emailVerified : user.emailVerified;
            const admin = await ehAdministrador(supabase);

            if (admin && !verificado) {
                // A regra só reconhece admin com e-mail verificado; sem isto o app abriria um painel que o banco recusa.
                setSouAdmin(false);
                setStatusAcesso(null);
                await aplicarStatusDeAcesso('verificar_email');
                return;
            }
            setSouAdmin(admin);

            if (admin) {
                setStatusAcesso('liberado');
                await aplicarStatusDeAcesso('active');
                return;
            }

            // Sem linha (o gatilho ainda não rodou ou falhou) é pendente, como no erro: nunca liberado.
            const acesso = await obterAcesso(supabase, user.uid);
            const status = acesso?.status ?? 'pendente';
            setStatusAcesso(status);
            await aplicarStatusDeAcesso(situacaoDoAcesso(status, acesso?.acessoAte));
        } catch (e) {
            // Não liberar por causa de erro: falha de rede não pode virar
            // porta aberta. Melhor a pessoa ver a tela de espera e tentar de novo.
            console.error('Falha ao conferir acesso', e);
            setStatusAcesso('pendente');
            setSubscriptionStatus('not_found');
        }
    };

    useEffect(() => {
        const { total: totalScore, components } = scoreEstrategico(planData.marketAnalysis, planData.productPortfolio);

        setPlanData(prev => {
            if (Math.abs(prev.analysis.strategicScore.total - totalScore) < 0.01) return prev;
            return {
                ...prev,
                analysis: { ...prev.analysis, strategicScore: { total: totalScore, components } }
            };
        });

    }, [
        JSON.stringify(planData.marketAnalysis.swot),
        JSON.stringify(planData.marketAnalysis.blueOcean.factors),
        planData.marketAnalysis.marketCompetition.taxaCrescimentoMercado,
        JSON.stringify(planData.productPortfolio.map(p => ({ id: p.id, revenue: p.revenue2025 }))),
        JSON.stringify(planData.marketAnalysis.bowmanClockProducts.map(p => ({ id: p.id, price: p.priceLevel, value: p.perceivedValue })))
    ]);

    // === CÁLCULO AUTOMÁTICO DO BÔNUS DE PRODUTIVIDADE ===
    // Baseado em: redução de turnover, ROI de treinamento e investimento em T&D
    useEffect(() => {
        const { productivityGainFactor: totalProductivityGain, projectedRevenue: projectedRevenueCalc } =
            bonusDeProdutividade(planData.people, planData.financialSheet.receitaBruta.values2025, goals2026.pessoas);

        setPlanData(prev => {
            const prevGain = prev.analysis.peopleAnalytics.productivityGainFactor;
            const prevRev = prev.analysis.peopleAnalytics.projectedRevenue;
            if (Math.abs(prevGain - totalProductivityGain) < 0.01 && Math.abs(prevRev - projectedRevenueCalc) < 1) return prev;
            return {
                ...prev,
                analysis: {
                    ...prev.analysis,
                    peopleAnalytics: {
                        productivityGainFactor: totalProductivityGain,
                        projectedRevenue: projectedRevenueCalc
                    }
                }
            };
        });
    }, [
        JSON.stringify(planData.people),
        JSON.stringify(planData.financialSheet.receitaBruta.values2025),
        goals2026.pessoas.metaTurnover,
        goals2026.pessoas.metaRoiTreinamento,
        goals2026.pessoas.metaHeadcount
    ]);

    // === AUTO-RECALCULATE CENÁRIOS quando dados base (financialSheet, strategicScore, produtividade) mudam ===
    useEffect(() => {
        // Verifica se há dados na financialSheet (receita bruta preenchida)
        const hasData = temReceitaNoAnoBase(planData.financialSheet);
        // O plano recém-lido já traz os cenários gravados (inclusive os manuais); recalcular aqui os sobrescreveria.
        if (estadoDaCargaRef.current !== 'carregado' || acabouDeCarregar.current) return;

        const strategicScore = planData.analysis.strategicScore.total || 0;

        let hasChanges = false;
        const newScenarios = { ...scenarios2026 };

        const gastosDoAno = gastosDasAcoes(planData.actionPlan);
        // Projeção que não é recalculada só acerta as linhas das ações (acao-*); plano sem gasto não muda nada.
        const sincronizarSo = (name: ScenarioName, scenario: Scenarios2026[ScenarioName]) => {
            const sincronizada = sincronizarGastosNaProjecao(scenario.projection, gastosDoAno);
            if (JSON.stringify(sincronizada) !== JSON.stringify(scenario.projection)) {
                newScenarios[name] = { ...scenario, projection: sincronizada };
                hasChanges = true;
            }
        };

        NOMES_DOS_CENARIOS.forEach(name => {
            const scenario = scenarios2026[name];
            // O que o cliente digitou no modo manual nunca é sobrescrito pelo recálculo automático.
            if (planData.scenariosInputMode?.[name] === 'manual') return sincronizarSo(name, scenario);
            // Sem receita no ano base só o modo meta (com meta definida) tem de onde projetar. A exceção é a
            // projeção que ainda traz receita (ficou da meta): recalculada, volta a zero. Projeção já zerada
            // ou vazia não é tocada, para plano antigo sem receita não regravar (salvo as linhas das ações).
            if (!hasData && !metaAtiva(planData.scenariosInputMode?.[name], goals2026.financeiras?.metaReceita)
                && totalDoAno(scenario.projection?.receitaBruta) === 0) return sincronizarSo(name, scenario);
            const growthPct = scenario.growthPercentage || 0;
            const newProjection = calculateScenarioProjection(planData.financialSheet, growthPct, strategicScore, name);

            // Compara a projeção inteira: inflação e impostos mudam linhas sem mudar a receita.
            if (JSON.stringify(newProjection) !== JSON.stringify(scenario.projection)) {
                newScenarios[name] = { ...scenario, projection: newProjection };
                hasChanges = true;
            }
        });

        if (hasChanges) {
            setScenarios2026(newScenarios);
        }
    }, [
        JSON.stringify(planData.financialSheet),
        planData.analysis.strategicScore.total,
        planData.analysis.peopleAnalytics.productivityGainFactor,
        goals2026.inflacaoPrevista,
        JSON.stringify(taxes),
        JSON.stringify(planData.scenariosInputMode),
        JSON.stringify(planData.hiringProjection),
        // Fora do modo meta, mudar a meta recalcula o mesmo número e a comparação abaixo não troca nada.
        JSON.stringify(goals2026.financeiras?.metaReceita),
        // Só o modo meta usa a verba; nos outros o recálculo dá o mesmo número e nada muda.
        verbaDeMarketingDosCanais(planData),
        // Ações levadas como gasto do ano: entram nos custos fixos dos modos % e meta.
        JSON.stringify(gastosDasAcoes(planData.actionPlan))
    ]);

    // === DRE/DFC/BP acompanham a projeção do cenário base e os impostos: o relatório nunca usa uma DRE velha ===
    useEffect(() => {
        // A carga já traz a DRE recalculada; o commit dela não é edição.
        if (estadoDaCargaRef.current !== 'carregado' || acabouDeCarregar.current) return;
        calculateFinancialPlan2026();
    }, [
        baseScenario,
        JSON.stringify(scenarios2026[baseScenario]?.projection),
        JSON.stringify(taxes),
        JSON.stringify(planData.investment),
        JSON.stringify(planData.investment2026),
        // O dezembro do ano base dá o capital de giro inicial, mesmo com o cenário base manual.
        JSON.stringify(planData.financialSheet)
    ]);

    // Declarado depois dos efeitos que olham acabouDeCarregar: só é limpo quando todos já viram o commit da carga.
    useEffect(() => { acabouDeCarregar.current = false; });

    const summary2025: Summary2025 = useMemo(() => {
        const { financialSheet, commercial, people, marketing } = planData;

        const getVal = (row: FinancialSheetRow, m: string) => Number(row.values2025?.[m]) || 0;
        const getCustomSum = (items: CustomLineItem[], m: string) => items.reduce((acc, item) => acc + (Number(item.values2025?.[m]) || 0), 0);
        const sumRawMonthlyData = (data: MonthlyData): number => Object.values(data || {}).reduce((acc: number, val: number | null) => acc + (val || 0), 0);

        const monthlyStats = MONTHS.map(m => {
            const rb = getVal(financialSheet.receitaBruta, m);
            const imp = getVal(financialSheet.impostosSobreFaturamento, m);
            const rl = rb - imp;

            const cmv = getVal(financialSheet.cmv, m);
            const com = getVal(financialSheet.comissoes, m);
            const fre = getVal(financialSheet.fretes, m);
            const varCustom = getCustomSum(financialSheet.customCustosVariaveis, m);
            const custosVariaveis = cmv + com + fre + varCustom;

            const lb = rl - custosVariaveis;

            const folha = getVal(financialSheet.folhaPagamento, m);
            const aluguel = getVal(financialSheet.aluguel, m);
            const ops = getVal(financialSheet.despesasOperacionais, m);
            const mkt = getVal(financialSheet.marketingFixo, m);
            const admin = getVal(financialSheet.administrativo, m);
            const fixCustom = getCustomSum(financialSheet.customCustosFixos, m);
            const custosFixos = folha + aluguel + ops + mkt + admin + fixCustom;

            const ebitda = lb - custosFixos;

            return {
                month: m,
                receitaBruta: rb,
                impostos: imp,
                receitaLiquida: rl,
                custosVariaveis,
                lucroBruto: lb,
                custosFixos,
                ebitda
            };
        });

        const sum = (key: keyof typeof monthlyStats[0]) => monthlyStats.reduce((acc, item) => acc + (item[key] as number), 0);

        const receitaBrutaTotal = sum('receitaBruta');
        const receitaTotal = sum('receitaLiquida');
        const custosVariaveisTotal = sum('custosVariaveis');
        const cmvTotal = sumRawMonthlyData(financialSheet.cmv.values2025); 
        const custosFixosTotal = sum('custosFixos');
        const margemBruta = sum('lucroBruto');
        const ebitda = sum('ebitda');

        const headcountValues = Object.values(people.headcount.totalColaboradores || {}).filter(v => v !== undefined && v !== null) as number[];
        const headcountFinal = headcountValues.length > 0 ? headcountValues[headcountValues.length - 1] : 0;
        const headcountMedio = headcountValues.length > 0 ? headcountValues.reduce((a, b) => a + b, 0) / headcountValues.length : 0;
        const totalDesligamentos = sumRawMonthlyData(people.headcount.desligamentosVoluntarios) + sumRawMonthlyData(people.headcount.desligamentosInvoluntarios);
        const turnoverPercent = headcountMedio > 0 ? (totalDesligamentos / headcountMedio) * 100 : 0;
        const totalFolhaAnual = sumRawMonthlyData(people.custos.folhaTotalAnual);
        const salarioMedioMensal = headcountMedio > 0 ? (totalFolhaAnual / headcountMedio) / 12 : 0;
        const custoColaboradorAno = headcountMedio > 0 ? totalFolhaAnual / headcountMedio : 0;
        const investTD = sumRawMonthlyData(people.treinamento.investimentoTD);
        const ganhoTD = sumRawMonthlyData(people.treinamento.ganhoTreinamento);
        const roiTreinamento = investTD > 0 ? ganhoTD / investTD : 0;
        const investMktTotal = sumRawMonthlyData(marketing.investimentos.investimentoTotal);
        const novosClientes = sumRawMonthlyData(commercial.clientes.novosClientes);
        const cac = novosClientes > 0 ? investMktTotal / novosClientes : 0;
        const totalClientesValues = Object.values(commercial.clientes.totalClientesAtivos || {}).filter(v => v != null) as number[];
        const mediaClientesAtivos = totalClientesValues.length > 0 ? totalClientesValues.reduce((a,b)=>a+b,0)/totalClientesValues.length : 0;
        const ticketMedio = mediaClientesAtivos > 0 ? (receitaBrutaTotal / 12) / mediaClientesAtivos : 0;
        // Só com a receita que veio do marketing informada; a receita inteira da empresa não é do marketing.
        const roiMarketing = roiDoMarketing(somaDaSerie(marketing.resultado?.receitaDoMarketing), investMktTotal);
        const margemContribuicaoPercent = receitaTotal > 0 ? (margemBruta / receitaTotal) : 0;

        /**
         * Ponto de equilíbrio MENSAL.
         *
         * A conta clássica (custo fixo ÷ margem de contribuição %) devolve o
         * faturamento do PERÍODO dos custos usados — aqui, o ano inteiro. O
         * dashboard chamava esse número de "receita mínima mensal" e o comparava
         * com a receita de um mês: um erro de fator 12, que acusava prejuízo em
         * empresa lucrativa. Agora o número já sai mensal, que é como consultor
         * fala e como o card sempre prometeu.
         */
        const custoFixoMensalMedio = custosFixosTotal / 12;
        const pontoEquilibrioContabil = margemContribuicaoPercent > 0 ? custoFixoMensalMedio / margemContribuicaoPercent : 0;

        /**
         * Conversão e retenção saíam fixadas em zero e apareciam assim no
         * relatório entregue ao cliente — dizendo que a empresa não converte
         * nenhum lead e não retém nenhum cliente. Os dados para calcular as
         * duas sempre estiveram na Coleta; ninguém tinha ligado os fios.
         *
         * Quando não há base para a conta, continua 0 — mas quem exibe precisa
         * mostrar "não medido", nunca "0%". Ver `temBaseConversao`/`temBaseRetencao`.
         */
        const leadsTotal = sumRawMonthlyData(commercial.funilComercial.leadsGerados);
        const vendasFechadasTotal = sumRawMonthlyData(commercial.funilComercial.vendasFechadas);
        const temBaseConversao = leadsTotal > 0 && vendasFechadasTotal > 0;
        const taxaConversaoLeadCliente = temBaseConversao ? (vendasFechadasTotal / leadsTotal) * 100 : 0;

        const clientesPerdidosTotal = sumRawMonthlyData(commercial.clientes.clientesPerdidos);
        const temBaseRetencao = mediaClientesAtivos > 0 && clientesPerdidosTotal > 0;
        // LTV pela vida real do cliente (retenção), não 3 anos fixos; sem base de retenção, null ("não medido").
        // Bases iguais: o ticket sai da receita BRUTA, então a margem também é sobre a bruta (contribuição ÷ bruta);
        // a margem sobre a líquida inflaria o LTV.
        const ltv = ltvPelaRetencao({
            ticketMensal: ticketMedio, margemContribuicaoPct: receitaBrutaTotal > 0 ? (margemBruta / receitaBrutaTotal) * 100 : 0,
            clientesPerdidosNoAno: clientesPerdidosTotal, mediaClientesAtivos,
        });
        const taxaRetencao = temBaseRetencao
            ? Math.max(0, (1 - clientesPerdidosTotal / mediaClientesAtivos) * 100)
            : 0;

        return {
            receitaTotal, receitaBrutaTotal, custosTotal: custosVariaveisTotal, custosVariaveisTotal, cmvTotal, custosFixosTotal, despesasTotal: custosFixosTotal,
            margemBruta, margemBrutaPercent: receitaTotal > 0 ? (margemBruta/receitaTotal)*100 : 0,
            ebitda, margemEbitda: receitaTotal > 0 ? (ebitda/receitaTotal)*100 : 0,
            // margemContribuicao era declarada no tipo e nunca devolvida: o relatório
            // entregue ao cliente mostrava "Margem de Contribuição R$ 0,00" numa
            // linha central do DRE, porque formatCurrency(undefined) devolve zero.
            margemContribuicao: margemBruta,
            margemContribuicaoPercent: margemContribuicaoPercent * 100,
            temBaseConversao, temBaseRetencao,
            novosClientesTotal: novosClientes, ticketMedio, taxaRetencao, taxaConversaoLeadCliente, classARevenuePercent: 0,
            headcountFinal, headcountMedio, turnoverPercent, salarioMedioMensal, custoColaboradorAno, roiTreinamento,
            divergenciaDaFolha: divergenciaDaFolha(totalFolhaAnual, sumRawMonthlyData(financialSheet.folhaPagamento.values2025)),
            faturamentoPorPessoa: porPessoa(receitaBrutaTotal, headcountMedio),
            resultadoPorPessoa: porPessoa(ebitda, headcountMedio),
            investimentoMarketingTotal: investMktTotal, cac, ltv, relacaoLtvCac: relacaoLtvCac(ltv, cac), roiMarketing,
            pontoEquilibrioContabil, pontoEquilibrioFinanceiro: 0, roas: 0,
            monthlySummary: monthlyStats.map(stat => ({
                month: stat.month,
                receita: stat.receitaLiquida, 
                custos: stat.custosVariaveis + stat.custosFixos, 
                custosVariaveis: stat.custosVariaveis, // NEW: Monthly Variable Costs
                custosFixos: stat.custosFixos,         // NEW: Monthly Fixed Costs
                ebitda: stat.ebitda
            }))
        };
    }, [planData.financialSheet, planData.commercial, planData.people, planData.marketing]);

    const financialIndicators = useMemo(() => {
        const { dre, bp, dfc } = planData.financialPlan2026;
        const { workingCapital } = planData.investment;
        const monthlyNCG: MonthlyData = {};
        let lastMonthCash = 0;
        MONTHS.forEach(m => {
            const ar = bp.contasAReceber?.[m] || 0;
            const inv = bp.estoques?.[m] || 0;
            const ap = bp.fornecedores?.[m] || 0;
            monthlyNCG[m] = (ar + inv) - ap;
            lastMonthCash = bp.caixa?.[m] || 0;
        });
        const negativeMonths = MONTHS.filter(m => (dfc.variacaoCaixa?.[m] || 0) < 0);
        const totalBurn = negativeMonths.reduce((sum, m) => sum + Math.abs(dfc.variacaoCaixa?.[m] || 0), 0);
        const cashBurnRate = negativeMonths.length > 0 ? totalBurn / negativeMonths.length : 0;
        const currentCashPosition = lastMonthCash;
        const runwayMonths = cashBurnRate > 0 ? currentCashPosition / cashBurnRate : 999;
        const totalRevenue = MONTHS.reduce((s, m) => s + (dre.receitaLiquida?.[m] || 0), 0);
        const totalEbitda = MONTHS.reduce((s, m) => s + (dre.ebitda?.[m] || 0), 0);
        const totalNetProfit = MONTHS.reduce((s, m) => s + (dre.lucroLiquido?.[m] || 0), 0);
        const endAssets = bp.totalAtivos?.['dez'] || 0;
        const endEquity = bp.patrimonioLiquido?.['dez'] || 0;
        const endCurrentAssets = bp.ativoCirculante?.['dez'] || 0;
        const endCurrentLiabilities = bp.passivoCirculante?.['dez'] || 0;
        const endInventory = bp.estoques?.['dez'] || 0;
        const endCash = bp.caixa?.['dez'] || 0;
        const endDebt = (bp.emprestimosCurtoPrazo?.['dez'] || 0) + (bp.emprestimosLongoPrazo?.['dez'] || 0);
        const netDebt = endDebt - endCash;
        const investedCapital = endEquity + endDebt - endCash;
        const { margemBrutaPercent, cac, ticketMedio } = summary2025;
        const cacPayback = paybackCacMeses(cac, ticketMedio, margemBrutaPercent);
        const receitaBrutaAnual = MONTHS.reduce((s, m) => s + (dre.receitaBruta?.[m] || 0), 0);
        return { 
            liquidity: { monthlyNCG, cashBurnRate, runwayMonths, cashBalanceProjection: bp.caixa || {}, cycleSummary: { pmr: num(workingCapital?.prazoMedioRecebimento), pme: num(workingCapital?.prazoMedioEstocagem), pmp: num(workingCapital?.prazoMedioPagamento), financialCycle: situacaoDoCiclo(workingCapital).dias, prazosFaltando: situacaoDoCiclo(workingCapital).faltam } },
            ratios: { liquidity: { currentRatio: endCurrentLiabilities > 0 ? endCurrentAssets / endCurrentLiabilities : 0, quickRatio: endCurrentLiabilities > 0 ? (endCurrentAssets - endInventory) / endCurrentLiabilities : 0, cashRatio: endCurrentLiabilities > 0 ? endCash / endCurrentLiabilities : 0 }, solvency: { debtToEbitda: totalEbitda > 0 ? netDebt / totalEbitda : 0, debtToEquity: endEquity > 0 ? endDebt / endEquity : 0 }, profitability: { roe: endEquity > 0 ? (totalNetProfit / endEquity) * 100 : 0, roic: investedCapital > 0 ? (nopat(taxes, receitaBrutaAnual, totalEbitda) / investedCapital) * 100 : 0, netMargin: totalRevenue > 0 ? (totalNetProfit / totalRevenue) * 100 : 0 }, efficiency: { cacPayback, assetTurnover: endAssets > 0 ? totalRevenue / endAssets : 0 } }
        };
    }, [planData.financialPlan2026, planData.investment, summary2025, taxes]);

    const calculateSensitivityAnalysis = (baseRevenue: number, baseVariableCost: number, baseFixedCost: number, range: number = 20): SensitivityMatrix => {
        const steps = [-range, -range/2, 0, range/2, range];
        const matrix: SensitivityMatrix = [];
        // A matriz recebe receita líquida; o Presumido cobra IRPJ/CSLL sobre a bruta, então ela é reconstruída.
        const fracaoLiquida = 1 - aliquotaDoAnoDoPlano(taxes, anoPlano, planData.financialSheet) / 100;
        steps.forEach(volumeChangePct => {
            const row: any[] = [];
            steps.forEach(priceChangePct => {
                const volMult = 1 + (volumeChangePct / 100);
                const priceMult = 1 + (priceChangePct / 100);
                const newRevenue = baseRevenue * volMult * priceMult;
                const newVariableCost = baseVariableCost * volMult;
                const newFixedCost = baseFixedCost;
                const newEbit = newRevenue - newVariableCost - newFixedCost;
                const receitaBruta = fracaoLiquida > 0 ? newRevenue / fracaoLiquida : newRevenue;
                const impostoDeRenda = irpjCsllAnual(taxes, receitaBruta, newEbit);
                const newNetProfit = newEbit - impostoDeRenda;
                const newMargin = newRevenue > 0 ? (newNetProfit / newRevenue) * 100 : 0;
                row.push({ priceChange: priceChangePct, volumeChange: volumeChangePct, revenue: newRevenue, ebit: newEbit, netProfit: newNetProfit, margin: newMargin });
            });
            matrix.push(row);
        });
        return matrix;
    };
    const addPricingItem = (item: PricingItem) => setPricingItems(prev => [...prev, item]);
    const updatePricingItem = (id: string, updates: Partial<PricingItem>) => setPricingItems(prev => prev.map(item => item.id === id ? { ...item, ...updates } : item));
    const removePricingItem = (id: string) => setPricingItems(prev => prev.filter(item => item.id !== id));

    const updateCompanyProfile = (field: keyof CompanyProfile, value: string) => {
        setPlanData(prev => ({ ...prev, companyProfile: { ...prev.companyProfile, [field]: value } }));
    };

    // As duas chaves custom guardam LISTA, não linha com values2025. Aceitar
    // `keyof FinancialSheetData` prometia um contrato que a função não cumpre:
    // chamar com 'customCustosFixos' quebraria em tempo de execução.
    type LinhaSimples = Exclude<keyof FinancialSheetData, 'customCustosFixos' | 'customCustosVariaveis'>;
    const updateSheetValue = (rowKey: LinhaSimples, month: Month, value: string) => {
        setPlanData(prev => {
            const antes = prev.financialSheet[rowKey].values2025;
            const depois = { ...antes, [month]: parseFloat(value) || 0 };
            return {
                ...prev,
                // Linha digitada à mão deixa de ser estimativa (as boas-vindas marcam depois de gravar).
                // Só quando o valor muda: o campo regrava ao perder o foco, e passar por ele não é preencher.
                estimativaInicial: mesmosValores(antes, depois) ? estimativaAtual(prev) : semOsCampos(prev, [rowKey]),
                financialSheet: { ...prev.financialSheet, [rowKey]: { ...prev.financialSheet[rowKey], values2025: depois } },
            };
        });
    };

    const updateSheetAllValues = (rowKey: keyof FinancialSheetData, newValues: MonthlyData) => {
        setPlanData(prev => ({
            ...prev,
            // "Distribuir" o mesmo total em partes iguais devolve os mesmos 12 meses: continua estimativa.
            estimativaInicial: mesmosValores((prev.financialSheet[rowKey] as FinancialSheetRow | undefined)?.values2025, newValues) ? estimativaAtual(prev) : semOsCampos(prev, [rowKey]),
            financialSheet: {
                ...prev.financialSheet,
                [rowKey]: {
                    ...prev.financialSheet[rowKey],
                    values2025: newValues
                }
            }
        }));
    };

    const updateCustomItem = (type: 'customCustosFixos' | 'customCustosVariaveis', id: string, field: 'name' | 'hint' | Month, value: string) => {
        setPlanData(prev => ({
            ...prev,
            financialSheet: {
                ...prev.financialSheet,
                [type]: prev.financialSheet[type].map(item => {
                    if (item.id !== id) return item;
                    if (field === 'name') return { ...item, name: value };
                    if (field === 'hint') return { ...item, hint: value };
                    return { ...item, values2025: { ...item.values2025, [field]: parseFloat(value) || 0 } };
                })
            }
        }));
    };

    const updateCustomItemAllValues = (type: 'customCustosFixos' | 'customCustosVariaveis', id: string, newValues: MonthlyData) => {
        setPlanData(prev => ({
            ...prev,
            financialSheet: {
                ...prev.financialSheet,
                [type]: prev.financialSheet[type].map(item => 
                    item.id === id ? { ...item, values2025: newValues } : item
                )
            }
        }));
    };

    const addCustomItem = (type: 'customCustosFixos' | 'customCustosVariaveis') => {
        setPlanData(prev => ({
            ...prev,
            financialSheet: {
                ...prev.financialSheet,
                [type]: [...prev.financialSheet[type], { id: uuidv4(), name: 'Novo Item', values2025: {} }]
            }
        }));
    };

    const removeCustomItem = (type: 'customCustosFixos' | 'customCustosVariaveis', id: string) => {
        setPlanData(prev => ({
            ...prev,
            financialSheet: {
                ...prev.financialSheet,
                [type]: prev.financialSheet[type].filter(item => item.id !== id)
            }
        }));
    };

    // A leitura e a prévia ficam em utils/importarPlanilha; aqui só entra o que a pessoa confirmou.
    const importarPlanilhaFinanceira = (reconhecidas: LinhaReconhecida[], extras: LinhaExtra[]) => {
        if (reconhecidas.length === 0 && extras.length === 0) return;
        setPlanData(prev => ({
            ...prev,
            financialSheet: aplicarNaFolha(prev.financialSheet, reconhecidas, extras, uuidv4),
            // A linha que veio da planilha deixou de ser estimativa das boas-vindas.
            estimativaInicial: semOsCampos(prev, reconhecidas.map(l => l.chave)),
        }));
    };

    const confirmarDadosReais = () => {
        setPlanData(prev => ({ ...prev, estimativaInicial: null }));
    };

    const updateCommercialData = (section: keyof CommercialData2025, metric: string, month: Month, value: string) => {
        setPlanData(prev => ({
            ...prev,
            commercial: {
                ...prev.commercial,
                [section]: {
                    ...prev.commercial[section],
                    [metric]: {
                        ...(prev.commercial[section] as any)[metric],
                        [month]: parseFloat(value) || 0
                    }
                }
            }
        }));
    };

    const updatePeopleData = (section: keyof PeopleData2025, metric: string, month: Month, value: string) => {
        setPlanData(prev => ({
            ...prev,
            people: {
                ...prev.people,
                [section]: {
                    ...prev.people[section],
                    [metric]: {
                        ...(prev.people[section] as any)[metric],
                        [month]: parseFloat(value) || 0
                    }
                }
            }
        }));
    };

    const updateMarketingData = (section: keyof MarketingData2025, metric: string, month: Month, value: string) => {
        setPlanData(prev => ({
            ...prev,
            marketing: {
                ...prev.marketing,
                [section]: {
                    ...prev.marketing[section],
                    [metric]: {
                        // Seção opcional (resultado) não existe em plano antigo.
                        ...(prev.marketing[section] as any)?.[metric],
                        // A série nova (resultado) só aceita número finito ≥ 0 até o teto; as antigas seguem como antes.
                        [month]: section === 'resultado' ? valorMensalValido(value) : parseFloat(value) || 0
                    }
                }
            }
        }));
    };

    const updateInvestmentData = (section: keyof InvestmentData2025, metric: string, value: string) => {
        setPlanData(prev => {
            // Prazo apagado é "não informado" (null); 0 digitado é resposta (à vista / sem estoque).
            const valor = section === 'workingCapital' && value.trim() === '' ? null : parseFloat(value) || 0;
            const secao = { ...prev.investment[section], [metric]: valor };
            // O ciclo gravado acompanha os prazos; quem mostra o ciclo recalcula na hora de qualquer jeito.
            if (section === 'workingCapital') {
                (secao as InvestmentData2025['workingCapital']).cicloFinanceiro = cicloFinanceiro(secao as InvestmentData2025['workingCapital']);
            }
            return { ...prev, investment: { ...prev.investment, [section]: secao } };
        });
    };

    const updateProductPortfolioItem = (id: string, field: keyof Omit<ProductPortfolioItem, 'id'>, value: string) => {
        setPlanData(prev => ({
            ...prev,
            productPortfolio: prev.productPortfolio.map(item => 
                item.id === id ? { ...item, [field]: field === 'name' ? value : parseFloat(value) || 0 } : item
            )
        }));
    };

    const addProductPortfolioItem = () => {
        setPlanData(prev => ({
            ...prev,
            productPortfolio: [...prev.productPortfolio, { id: uuidv4(), name: '', revenue2025: 0, cost2025: 0, quantitySold2025: 0 }]
        }));
    };

    const removeProductPortfolioItem = (id: string) => {
        setPlanData(prev => ({
            ...prev,
            productPortfolio: prev.productPortfolio.filter(item => item.id !== id)
        }));
    };

    const updateMarketCompetitionData = (field: keyof MarketCompetitionData, value: string) => {
        setPlanData(prev => ({
            ...prev,
            marketAnalysis: {
                ...prev.marketAnalysis,
                marketCompetition: {
                    ...prev.marketAnalysis.marketCompetition,
                    [field]: field === 'principalConcorrente' || field === 'seuDiferencial' ? value : parseFloat(value) || 0
                }
            }
        }));
    };

    const updateSWOTData = (field: keyof SWOTData, value: string) => {
        setPlanData(prev => ({
            ...prev,
            marketAnalysis: {
                ...prev.marketAnalysis,
                swot: { ...prev.marketAnalysis.swot, [field]: value }
            }
        }));
    };

    const updateSwotImpact = (field: keyof Pick<SWOTData, 'strengthsImpact' | 'weaknessesImpact' | 'opportunitiesImpact' | 'threatsImpact'>, value: number) => {
        setPlanData(prev => ({
            ...prev,
            marketAnalysis: {
                ...prev.marketAnalysis,
                swot: { ...prev.marketAnalysis.swot, [field]: value }
            }
        }));
    };

    const updateBlueOceanFactor = (id: string, field: keyof Omit<BlueOceanFactor, 'id'>, value: string) => {
        setPlanData(prev => ({
            ...prev,
            marketAnalysis: {
                ...prev.marketAnalysis,
                blueOcean: {
                    ...prev.marketAnalysis.blueOcean,
                    factors: prev.marketAnalysis.blueOcean.factors.map(f => f.id === id ? { ...f, [field]: field === 'name' ? value : parseFloat(value) || 0 } : f)
                }
            }
        }));
    };

    const addBlueOceanFactor = () => {
        setPlanData(prev => ({
            ...prev,
            marketAnalysis: {
                ...prev.marketAnalysis,
                blueOcean: {
                    ...prev.marketAnalysis.blueOcean,
                    factors: [...prev.marketAnalysis.blueOcean.factors, { id: uuidv4(), name: '', yourCompanyScore: 0, competitorScore: 0 }]
                }
            }
        }));
    };

    const removeBlueOceanFactor = (id: string) => {
        setPlanData(prev => ({
            ...prev,
            marketAnalysis: {
                ...prev.marketAnalysis,
                blueOcean: {
                    ...prev.marketAnalysis.blueOcean,
                    factors: prev.marketAnalysis.blueOcean.factors.filter(f => f.id !== id)
                }
            }
        }));
    };

    const updateBlueOceanFourActions = (field: keyof BlueOceanFourActions, value: string) => {
        setPlanData(prev => ({
            ...prev,
            marketAnalysis: {
                ...prev.marketAnalysis,
                blueOcean: {
                    ...prev.marketAnalysis.blueOcean,
                    fourActions: { ...prev.marketAnalysis.blueOcean.fourActions, [field]: value }
                }
            }
        }));
    };

    const updateBowmanClockProduct = (id: string, field: keyof Omit<BowmanClockProduct, 'id'>, value: string) => {
        setPlanData(prev => ({
            ...prev,
            marketAnalysis: {
                ...prev.marketAnalysis,
                bowmanClockProducts: prev.marketAnalysis.bowmanClockProducts.map(p => p.id === id ? { ...p, [field]: field === 'name' ? value : parseFloat(value) || 0 } : p)
            }
        }));
    };

    const addBowmanClockProduct = () => {
        setPlanData(prev => ({
            ...prev,
            marketAnalysis: {
                ...prev.marketAnalysis,
                bowmanClockProducts: [...prev.marketAnalysis.bowmanClockProducts, { id: uuidv4(), name: '', priceLevel: 3, perceivedValue: 3 }]
            }
        }));
    };

    const removeBowmanClockProduct = (id: string) => {
        setPlanData(prev => ({
            ...prev,
            marketAnalysis: {
                ...prev.marketAnalysis,
                bowmanClockProducts: prev.marketAnalysis.bowmanClockProducts.filter(p => p.id !== id)
            }
        }));
    };

    // Antes de a carga terminar, o ano mostrado é o pedido; antes da lista, o do primeiro plano.
    const anosAbertos = anosDoPlano(anoCarregado ?? anoPedido ?? anoDoPlanoAtual(new Date()));
    const { anoPlano, anoBase } = anosAbertos;

    // Só pergunta: a resposta volta para a tela de Metas, que mostra campo a campo e grava só o que o aluno aceitar.
    // (Antes ela substituía as categorias inteiras e apagava ROI do treinamento e absenteísmo.)
    const generateGoalSuggestions = async (): Promise<unknown> => api.getGoalSuggestions(planData, summary2025, anosAbertos);

    const updateGoal = (category: keyof Omit<Goals2026, 'inflacaoPrevista' | 'objetivosEstrategicos'>, metric: string, value: string, month?: Month) => {
        setGoals2026(prev => {
            // Plano salvo com a categoria nula (dado antigo): vale como vazia, em vez de derrubar a tela.
            const atual = (prev[category] ?? {}) as any;
            if (month) {
                const currentData = atual[metric] as MonthlyData;
                return {
                    ...prev,
                    [category]: {
                        ...atual,
                        [metric]: { ...currentData, [month]: parseFloat(value) || 0 }
                    }
                };
            } else {
                return {
                    ...prev,
                    [category]: {
                        ...prev[category],
                        [metric]: parseFloat(value) || 0
                    }
                };
            }
        });
    };

    const updateObjective = (metric: keyof StrategicObjectives, value: string) => {
        setGoals2026(prev => ({
            ...prev,
            objetivosEstrategicos: { ...prev.objetivosEstrategicos, [metric]: value }
        }));
    };

    const updateInflation = (value: string) => {
        setGoals2026(prev => ({ ...prev, inflacaoPrevista: parseFloat(value) || 0 }));
    };

    // Sem `cenario`, sempre pelo percentual (conta de antes); com ele, pelo modo do cenário.
    const calculateScenarioProjection = (baseSheet: FinancialSheetData, growthPct: number, strategicScore: number, cenario?: ScenarioName): ScenarioProjectionData => {
        // Fórmula completa: Crescimento Base + Fator Estratégico + Bônus de Produtividade
        const productivityBonus = planData.analysis.peopleAnalytics.productivityGainFactor || 0;
        const modo = cenario ? planData.scenariosInputMode?.[cenario] : undefined;
        return projecaoDoCenario(modo, baseSheet, growthPct + strategicScore + productivityBonus, goals2026.inflacaoPrevista ?? 0, taxes, anoPlano, custoContratacoesMensal(planData.hiringProjection), goals2026.financeiras?.metaReceita, verbaDeMarketingDosCanais(planData), gastosDasAcoes(planData.actionPlan));
    };

    const recalculateScenario = (scenario: ScenarioName) => {
        const growthPct = scenarios2026[scenario].growthPercentage || 0;
        const strategicScore = planData.analysis.strategicScore.total || 0;
        const newProjection = calculateScenarioProjection(planData.financialSheet, growthPct, strategicScore, scenario);
        
        setScenarios2026(prev => ({
            ...prev,
            [scenario]: {
                ...prev[scenario],
                projection: newProjection
            }
        }));
    };

    const recalculateAllScenarios = () => {
        const scenarioNames: ScenarioName[] = ['Otimista', 'Conservador', 'Disruptivo'];
        const strategicScore = planData.analysis.strategicScore.total || 0;
        const newScenarios = { ...scenarios2026 };
        scenarioNames.forEach(name => {
            const growthPct = scenarios2026[name].growthPercentage || 0;
            const newProjection = calculateScenarioProjection(planData.financialSheet, growthPct, strategicScore, name);
            newScenarios[name] = { ...newScenarios[name], projection: newProjection };
        });
        setScenarios2026(newScenarios);
    };

    const updateScenarioGrowthPercentage = (scenario: ScenarioName, value: string) => {
        const val = parseFloat(value) || 0;
        setScenarios2026(prev => ({
            ...prev,
            [scenario]: { ...prev[scenario], growthPercentage: val }
        }));
        
        // Auto-recalculate if in percentage mode
        if (planData.scenariosInputMode[scenario] === 'percentage') {
            const strategicScore = planData.analysis.strategicScore.total || 0;
            const newProjection = calculateScenarioProjection(planData.financialSheet, val, strategicScore);
             setScenarios2026(prev => ({
                ...prev,
                [scenario]: {
                    ...prev[scenario],
                    growthPercentage: val,
                    projection: newProjection
                }
            }));
        }
    };

    const applyTaxesTo2025 = () => {
        const { receitaBruta } = planData.financialSheet;
        // Só os impostos sobre a receita: IRPJ/CSLL do Presumido e do Real entram na DRE, sobre o lucro.
        const rate = aliquotaDeducao(taxes) / 100;

        const newImpostos: MonthlyData = {};
        MONTHS.forEach(m => {
            const rb = receitaBruta.values2025[m] || 0;
            newImpostos[m] = rb * rate;
        });

        updateSheetAllValues('impostosSobreFaturamento', newImpostos);
    };

    const updateScenarioInputMode = (scenario: ScenarioName, mode: ScenarioInputMode) => {
        setPlanData(prev => ({
            ...prev,
            scenariosInputMode: { ...prev.scenariosInputMode, [scenario]: mode }
        }));
    };

    const updateReajusteMedio = (valor: string) => {
        setPlanData(prev => ({ ...prev, orcamentoPelaMeta: { ...prev.orcamentoPelaMeta, reajusteMedioPct: numeroOuNulo(valor) } }));
    };

    // Fechar a meta: a proposta é refeita no clique, do plano de agora, pela mesma conta que a tela mostra;
    // sem proposta (a ponte não fecharia com ela), nada é gravado.
    // A decisão vai junto, com o retrato da ponte depois do clique (validado como na carga).
    const aplicarFechamentoDaMeta = (opcao: 'meta' | 'canais'): boolean => {
        const plano = { planData, goals2026 };
        const ponte = ponteDaMeta(entradaDaPonte(plano));
        const em = new Date().toISOString();
        if (opcao === 'meta') {
            const proposta = propostaDaMeta(plano);
            if (!proposta) return false;
            const decisao = fechamentoSeguro({
                decisao: casoDaMeta(ponte) === 'passa' ? 'subir-meta' : 'baixar-meta', em,
                retrato: { meta: proposta.total, entregue: ponte.entregue },
            });
            setGoals2026(prev => comMeta({ goals2026: prev }, proposta.meses).goals2026 as Goals2026);
            setPlanData(prev => ({ ...prev, fechamentoDaMeta: decisao }));
            return true;
        }
        const proposta = propostaDosCanais(plano);
        if (!proposta) return false;
        const depois = ponteDaMeta(entradaDaPonte(comCanais(plano, proposta)));
        const decisao = fechamentoSeguro({ decisao: 'baixar-canais', em, retrato: { meta: depois.meta, entregue: depois.entregue } });
        setPlanData(prev => ({ ...comCanais({ planData: prev }, proposta).planData as PlanData, fechamentoDaMeta: decisao }));
        return true;
    };

    // "Deixar como está": só com motivo e só quando a meta não fecha; o retrato é o de agora.
    const manterAMeta = (motivo: string): boolean => {
        const ponte = ponteDaMeta(entradaDaPonte({ planData, goals2026 }));
        const caso = casoDaMeta(ponte);
        if (caso !== 'passa' && caso !== 'falta') return false;
        // A carga aceita decisão sem motivo (motivo estragado sai); a gravação de "manter" exige motivo.
        const limpo = typeof motivo === 'string' && motivo.length <= 2000 ? motivoLimpo(motivo) : '';
        if (limpo === '') return false;
        const decisao = fechamentoSeguro({
            decisao: 'manter', motivo: limpo, em: new Date().toISOString(),
            retrato: { meta: ponte.meta, entregue: ponte.entregue },
        });
        if (!decisao) return false;
        setPlanData(prev => ({ ...prev, fechamentoDaMeta: decisao }));
        return true;
    };

    const updateOrcamentoRevisado = (mes: Month, campo: 'receita' | 'custos' | 'despesas', valor: string) => {
        setPlanData(prev => {
            const novo = revisarMes(prev.orcamentoRevisado, mes, campo, valor);
            // O campo grava ao perder o foco: sem mudança real, o plano fica o mesmo e nada é salvo.
            return mesmaRevisao(novo, prev.orcamentoRevisado) ? prev : { ...prev, orcamentoRevisado: novo };
        });
    };

    // Pesquisa do negócio: só o item clicado entra (guardarItem limpa, não repete e para em 30).
    const guardarPesquisaDoNegocio = (item: ItemDaPesquisa) => {
        setPlanData(prev => ({
            ...prev,
            analysis: { ...prev.analysis, pesquisaDoNegocio: guardarItem(prev.analysis?.pesquisaDoNegocio, item, new Date().toISOString()) },
        }));
    };
    const removerPesquisaDoNegocio = (item: Pick<ItemDaPesquisa, 'fonte' | 'titulo'>) => {
        setPlanData(prev => ({
            ...prev,
            analysis: { ...prev.analysis, pesquisaDoNegocio: removerItem(prev.analysis?.pesquisaDoNegocio, item) },
        }));
    };

    // Canvas: só os blocos que o aluno mudou (ou aceitou), cortados em 600; sem mudança real o plano fica o mesmo.
    // Não entra em scoreEstrategico: a nota e os cenários não mudam com ele.
    const updateCanvas = (mudancas: Partial<CanvasDoNegocio>) => {
        setPlanData(prev => {
            const novo = canvasComMudancas(prev.marketAnalysis?.canvas, mudancas);
            return novo === prev.marketAnalysis?.canvas ? prev : { ...prev, marketAnalysis: { ...prev.marketAnalysis, canvas: novo } };
        });
    };

    // Caminhos de crescimento: só o texto do caminho clicado (guardarCaminho limpa, não repete e para em 6).
    const guardarCaminhoDeCrescimento = (caminho: Omit<CaminhoDeCrescimentoGuardado, 'guardadoEm'>) => {
        setPlanData(prev => {
            const atual = prev.analysis?.caminhosDeCrescimento;
            const nova = guardarCaminho(atual, caminho, new Date().toISOString());
            return nova === atual || (atual === undefined && nova.length === 0) ? prev : { ...prev, analysis: { ...prev.analysis, caminhosDeCrescimento: nova } };
        });
    };
    const removerCaminhoDeCrescimento = (caminho: Pick<CaminhoDeCrescimentoGuardado, 'nome' | 'tipo'>) => {
        setPlanData(prev => {
            const atual = prev.analysis?.caminhosDeCrescimento;
            if (!atual?.length) return prev;
            const nova = removerCaminho(atual, caminho);
            return nova.length === atual.length ? prev : { ...prev, analysis: { ...prev.analysis, caminhosDeCrescimento: nova } };
        });
    };

    // Valuation: só o campo digitado (vazio vira null); mesmo valor não regrava. Não entra na nota nem nos cenários.
    const updateValuation = (campo: keyof ValuationDoPlano, valor: string) => {
        setPlanData(prev => {
            const atual = prev.analysis?.valuation;
            const novo = valuationComMudanca(atual, campo, valor);
            return novo === atual ? prev : { ...prev, analysis: { ...prev.analysis, valuation: novo } };
        });
    };

    // Grava só o que o aluno mexeu no calendário; sem mudança real, nada é salvo. A economia nunca é escrita
    // daqui (fica no navegador): a de um plano antigo é preservada como estava.
    const updateCalendario = (mudanca: Partial<Omit<CalendarioDoPlano, 'economia'>>) => {
        const { economia: _ignorada, ...doAluno } = mudanca as Partial<CalendarioDoPlano>;
        setPlanData(prev => {
            const novo = calendarioComEconomia({ ...calendarioComEconomia(prev.calendario), ...doAluno, economia: prev.calendario?.economia });
            return JSON.stringify(novo) === JSON.stringify(prev.calendario) ? prev : { ...prev, calendario: novo };
        });
    };

    // Foto da economia: gravada só no clique em "Atualizar" (abrir a tela e a busca automática não gravam).
    // Validada antes de entrar; foto inválida não apaga a que já está no plano.
    const guardarFotoDaEconomia = (foto: FotoDaEconomia) => {
        const segura = fotoDaEconomiaSegura(foto);
        if (!segura) return;
        setPlanData(prev => (JSON.stringify(segura) === JSON.stringify(prev.economia) ? prev : { ...prev, economia: segura }));
    };

    const updateScenarioManualValue = (scenario: ScenarioName, metricKey: keyof Omit<ScenarioData, 'growthPercentage'>, month: Month, value: string) => {
        // Implementation for manual value update if needed
    };

    const updateScenarioProjectionValue = (scenario: ScenarioName, rowKey: keyof ScenarioProjectionData, month: Month, value: string) => {
        setScenarios2026(prev => ({
            ...prev,
            [scenario]: {
                ...prev[scenario],
                projection: {
                    ...prev[scenario].projection,
                    [rowKey]: { ...prev[scenario].projection[rowKey], [month]: parseFloat(value) || 0 }
                }
            }
        }));
    };

    const updateScenarioProjectionAllValues = (scenario: ScenarioName, rowKey: keyof ScenarioProjectionData, newValues: MonthlyData) => {
        setScenarios2026(prev => ({
            ...prev,
            [scenario]: {
                ...prev[scenario],
                projection: {
                    ...prev[scenario].projection,
                    [rowKey]: newValues
                }
            }
        }));
    };

    const updateScenarioCustomItem = (scenario: ScenarioName, type: 'customCustosFixos' | 'customCustosVariaveis', id: string, field: 'name' | Month, value: string) => {
        setScenarios2026(prev => ({
            ...prev,
            [scenario]: {
                ...prev[scenario],
                projection: {
                    ...prev[scenario].projection,
                    [type]: prev[scenario].projection[type].map(item => {
                        if (item.id !== id) return item;
                        if (field === 'name') return { ...item, name: value };
                        return { ...item, values: { ...item.values, [field]: parseFloat(value) || 0 } };
                    })
                }
            }
        }));
    };

    const updateScenarioCustomItemAllValues = (scenario: ScenarioName, type: 'customCustosFixos' | 'customCustosVariaveis', id: string, newValues: MonthlyData) => {
        setScenarios2026(prev => ({
            ...prev,
            [scenario]: {
                ...prev[scenario],
                projection: {
                    ...prev[scenario].projection,
                    [type]: prev[scenario].projection[type].map(item => 
                        item.id === id ? { ...item, values: newValues } : item
                    )
                }
            }
        }));
    };

    const addScenarioCustomItem = (scenario: ScenarioName, type: 'customCustosFixos' | 'customCustosVariaveis') => {
        setScenarios2026(prev => ({
            ...prev,
            [scenario]: {
                ...prev[scenario],
                projection: {
                    ...prev[scenario].projection,
                    [type]: [...prev[scenario].projection[type], { id: uuidv4(), name: 'Novo Item (Cenário)', values: {} }]
                }
            }
        }));
    };

    const removeScenarioCustomItem = (scenario: ScenarioName, type: 'customCustosFixos' | 'customCustosVariaveis', id: string) => {
        setScenarios2026(prev => ({
            ...prev,
            [scenario]: {
                ...prev[scenario],
                projection: {
                    ...prev[scenario].projection,
                    [type]: prev[scenario].projection[type].filter(item => item.id !== id)
                }
            }
        }));
    };

    const updateDecisionTrigger = (scenario: ScenarioName, value: string) => {
        setPlanData(prev => ({
            ...prev,
            scenarioRelatedData: { ...prev.scenarioRelatedData, [scenario]: { ...prev.scenarioRelatedData[scenario], decisionTriggers: value } }
        }));
    };

    const updateStrategicAction = (scenario: ScenarioName, value: string) => {
        setPlanData(prev => ({
            ...prev,
            scenarioRelatedData: { ...prev.scenarioRelatedData, [scenario]: { ...prev.scenarioRelatedData[scenario], strategicActions: value } }
        }));
    };

    const generateDecisionTriggers = async (scenario: ScenarioName) => {
        const carga = cargaAtual.current; const result = await api.getDecisionTriggers(planData, summary2025, scenario, anosAbertos); if (carga !== cargaAtual.current) return;
        updateDecisionTrigger(scenario, result);
    };

    const getStrategicScoreAnalysis = async (scenarioName: ScenarioName) => {
        const carga = cargaAtual.current; const result = await api.getStrategicScoreImpactAnalysis(planData.analysis.strategicScore, anosAbertos, {
            nome: scenarioName, modo: planData.scenariosInputMode?.[scenarioName],
            // A mesma condição da projeção: modo meta com meta vazia projeta pelo %, e aí a nota muda a receita.
            metaAtiva: metaAtiva(planData.scenariosInputMode?.[scenarioName], goals2026?.financeiras?.metaReceita),
            crescimentoBasePct: scenarios2026[scenarioName]?.growthPercentage ?? null,
        }); if (carga !== cargaAtual.current) return;
        setPlanData(prev => ({
            ...prev,
            scenarioRelatedData: {
                ...prev.scenarioRelatedData,
                [scenarioName]: { ...prev.scenarioRelatedData[scenarioName], scenarioAnalysis: result }
            }
        }));
    };

    const calculateFinancialPlan2026 = () => {
        const plano = calcularPlanoFinanceiro2026(scenarios2026[baseScenario].projection, taxes, planData.investment, planData.investment2026, planData.financialSheet);
        // Liquidez e Indicadores chamam ao montar: sem mudança real, não mexe no estado nem dispara gravação.
        setPlanData(prev => JSON.stringify(prev.financialPlan2026) === JSON.stringify(plano)
            ? prev
            : { ...prev, financialPlan2026: plano });
    };

    const updateTracking2026 = (month: Month, field: string, value: string) => {
        // Vazio grava null (zero sozinho não é lançamento); texto, chave desconhecida ou mês inválido não gravam.
        const lancamento = MONTHS.includes(month) ? valorDoLancamento(field, value) : null;
        if (!lancamento) return;
        setTracking2026(prev => ({
            ...prev,
            [month]: {
                ...prev[month],
                [field]: lancamento.valor
            }
        }));
    };

    const updateTaxes = (field: keyof TaxesData, value: string) => {
        setTaxes(prev => ({
            ...prev,
            // As respostas sim/não (o IR está na alíquota do Presumido? não paga ISS nem ICMS?) chegam como 'sim' ou
            // 'nao' e gravam booleano.
            [field]: field === 'regimeTributario' || field === 'anexoSimples' ? value
                : field === 'aliquotaIncluiIrpjCsll' || field === 'semIssNemIcms' ? value !== 'nao'
                : (parseFloat(value) || 0)
        }));
    };
    
    const updateImpostoPorProduto = (linhas: ImpostoPorProduto[]) => {
        setTaxes(prev => ({ ...prev, porProduto: impostoPorProdutoLido(linhas) ?? [] }));
    };

    /**
     * Aplica ao PLAN o que veio do diagnóstico (DPE-GI).
     *
     * Junta pedaço por pedaço em vez de espalhar um objeto inteiro por cima.
     * A diferença importa: `{...prev, ...patch}` num bloco aninhado apagaria
     * tudo o que o patch não trouxesse — o Blue Ocean e o Bowman sumiriam
     * junto com `marketAnalysis`, e o trabalho de quem preencheu iria embora
     * sem aviso. Aqui só é escrito o que o diagnóstico realmente trouxe.
     *
     * Listas (portfólio, ações, KPIs) são a exceção: essas substituem, porque
     * misturar duas origens numa lista gera duplicata. A tela avisa antes.
     */
    const aplicarImportacaoDpe = (patch: PatchPlano, metas: Partial<Goals2026>) => {
        setPlanData(prev => {
            const novo: PlanData = { ...prev };

            if (patch.companyProfile) {
                novo.companyProfile = { ...prev.companyProfile, ...patch.companyProfile };
            }
            if (patch.financialSheet) {
                novo.financialSheet = { ...prev.financialSheet, ...patch.financialSheet };
                // Só o que o diagnóstico traz como dado do cliente. CMV e custos fixos ele mesmo anota como estimados.
                const dadosDoCliente = ['receitaBruta', 'impostosSobreFaturamento'].filter(chave => chave in patch.financialSheet!);
                novo.estimativaInicial = semOsCampos(prev, dadosDoCliente);
            }
            if (patch.commercial) {
                novo.commercial = { ...prev.commercial, ...patch.commercial };
            }
            if (patch.people) {
                novo.people = { ...prev.people, ...patch.people };
            }
            if (patch.marketing) {
                novo.marketing = { ...prev.marketing, ...patch.marketing };
            }
            if (patch.investment) {
                novo.investment = {
                    ...prev.investment,
                    ...patch.investment,
                    workingCapital: { ...prev.investment.workingCapital, ...(patch.investment.workingCapital || {}) },
                    financing: { ...prev.investment.financing, ...(patch.investment.financing || {}) },
                };
            }
            if (patch.productPortfolio) novo.productPortfolio = patch.productPortfolio;
            // As ações ligadas a um resultado-chave e as criadas depois da última importação ficam.
            if (patch.actionPlan) novo.actionPlan = mesclarAcoesDoDiagnostico(prev.actionPlan, patch.actionPlan);

            if (patch.marketCompetition || patch.swot) {
                novo.marketAnalysis = {
                    ...prev.marketAnalysis,
                    marketCompetition: patch.marketCompetition
                        ? { ...prev.marketAnalysis.marketCompetition, ...patch.marketCompetition }
                        : prev.marketAnalysis.marketCompetition,
                    // o texto vem do diagnóstico; as notas de impacto continuam
                    // as que o consultor já tinha dado
                    swot: patch.swot
                        ? { ...prev.marketAnalysis.swot, ...patch.swot }
                        : prev.marketAnalysis.swot,
                };
            }

            if (patch.kpis) {
                novo.okrsAndKpis = { ...prev.okrsAndKpis, kpis: patch.kpis };
            }

            if (patch.driverBasedPlanning || patch.salesFunnel) {
                novo.commercialPlanning = {
                    ...prev.commercialPlanning,
                    driverBasedPlanning: patch.driverBasedPlanning
                        ? { ...prev.commercialPlanning.driverBasedPlanning, ...patch.driverBasedPlanning }
                        : prev.commercialPlanning.driverBasedPlanning,
                    salesFunnel: patch.salesFunnel
                        ? { ...prev.commercialPlanning.salesFunnel, ...patch.salesFunnel }
                        : prev.commercialPlanning.salesFunnel,
                };
            }

            // MFV, dependência do dono e causas-raiz não têm campo próprio no
            // PLAN. Até terem, ficam como texto de diagnóstico — melhor do que
            // se perderem na passagem.
            if (patch.diagnosticoOperacional) {
                novo.analysis = {
                    ...prev.analysis,
                    diagnosisReportAnalysis: patch.diagnosticoOperacional,
                };
            }

            return novo;
        });

        if (Object.keys(metas).length) {
            setGoals2026(prev => ({
                ...prev,
                ...metas,
                financeiras: { ...prev.financeiras, ...(metas.financeiras || {}) },
                comerciais: { ...prev.comerciais, ...(metas.comerciais || {}) },
                pessoas: { ...prev.pessoas, ...(metas.pessoas || {}) },
                objetivosEstrategicos: { ...prev.objetivosEstrategicos, ...(metas.objetivosEstrategicos || {}) },
            }));
        }
    };

    /**
     * Grava o levantamento (.xlsx) que a pessoa conferiu na prévia. As três atualizações saem do mesmo clique
     * (o React junta numa renderização) e usam as mesmas funções da prévia: o que a tela mostrou é o que grava.
     * Em branco não apaga e listas somam pelo nome; ver utils/levantamento/paraOPlano.ts.
     */
    const aplicarLevantamento = (resultado: ResultadoDoLevantamento, bruto: Levantamento) => {
        const importadoEm = new Date().toISOString();
        setPlanData(prev => ({
            ...juntarNoPlano(prev, resultado),
            levantamento: {
                versao: bruto.versao,
                anoBase: bruto.anoBase,
                importadoEm,
                // o guardado também junta: um arquivo só com a aba 5 não apaga as outras (de outro ano, recomeça)
                abas: juntarAbasGuardadas(prev.levantamento?.anoBase === bruto.anoBase ? prev.levantamento.abas : undefined, bruto.abas),
            },
        }));
        setGoals2026(prev => juntarMetas(prev, resultado));
        setTaxes(prev => juntarImpostos(prev, resultado));
    };

    // ... (value object definition) ...
    const anosDisponiveis = [...new Set([...anosSalvosState, anoPlano])].sort((a, b) => a - b);

    // Na lista, a empresa aberta mostra o nome que está na tela agora (o da lista é o gravado).
    const empresasNaTela = empresas.map(e => e.numero === empresaCarregada ? { ...e, nome: planData.companyProfile?.name ?? e.nome } : e);

    const value: PlanContextType = {
        anoPlano, anoBase, anosDisponiveis,
        empresas: empresasNaTela, empresaAberta: empresaCarregada, trocarEmpresa, criarEmpresa, criandoEmpresa,
        // O admin não cria empresa no plano de um cliente; sem a tabela no banco não há onde guardar.
        podeCriarEmpresa: !modoCliente && empresasDisponiveis && empresas.length < MAXIMO_DE_EMPRESAS,
        trocarAno, comecarProximoAno, criandoAno,
        // O admin não começa ano novo no plano de um cliente.
        proximoAnoDisponivel: modoCliente ? null : proximoAnoDoPlano(anosSalvosState, new Date()),
        planoDeCliente: planoDeCliente ?? null, atualizadoEmNoBanco,
        souAdmin, statusAcesso, motivoDoErroAoSalvar,
        estadoDaCarga, tentarCarregarDeNovo,
        aplicarImportacaoDpe, aplicarLevantamento, confirmarDadosReais,
        planData, goals2026, scenarios2026, tracking2026, taxes, baseScenario, summary2025, subscriptionStatus,
        progressStatus: {} as any, 
        saveStatus, saveDataNow: () => saveToFirebase(true), lastSaved,
        pricingItems, addPricingItem, updatePricingItem, removePricingItem,
        updateCompanyProfile, updateSheetValue, updateSheetAllValues, updateCustomItem, updateCustomItemAllValues, addCustomItem, removeCustomItem, importarPlanilhaFinanceira,
        updateCommercialData, updatePeopleData, updateMarketingData, updateInvestmentData, updateProductPortfolioItem, addProductPortfolioItem, removeProductPortfolioItem,
        updateMarketCompetitionData, updateSWOTData, updateSwotImpact, updateBlueOceanFactor, addBlueOceanFactor, removeBlueOceanFactor, updateBlueOceanFourActions, updateBowmanClockProduct, addBowmanClockProduct, removeBowmanClockProduct,
        // A IA acrescenta (nunca substitui): OKRs e KPIs sugeridos vão para o fim, sempre com ids novos, para não
        // colidir com os das metas nem desligar as ações que apontam para os OKRs que já existem.
        generateOkrKpiSuggestions: async () => {
            const carga = cargaAtual.current; const s = await api.getOkrKpiSuggestions(planData, goals2026, summary2025, anosAbertos); if (carga !== cargaAtual.current) return;
            const sugeridos = okrsSeguros(s?.okrs, uuidv4).map(o => ({...o, id: uuidv4(), keyResults: o.keyResults.map(k => ({...k, id: uuidv4()}))}));
            const kpisSugeridos = (dept: keyof OkrsAndKpis['kpis']) => (Array.isArray(s?.kpis?.[dept]) ? s.kpis[dept] : [])
                .filter(k => typeof k === 'object' && k !== null).map(k => ({...k, id: uuidv4()}));
            setPlanData(p => ({...p, okrsAndKpis: {
                ...p.okrsAndKpis,
                okrs: [...p.okrsAndKpis.okrs, ...sugeridos],
                kpis: {
                    financeiro: [...(p.okrsAndKpis.kpis?.financeiro ?? []), ...kpisSugeridos('financeiro')],
                    comercial: [...(p.okrsAndKpis.kpis?.comercial ?? []), ...kpisSugeridos('comercial')],
                    pessoas: [...(p.okrsAndKpis.kpis?.pessoas ?? []), ...kpisSugeridos('pessoas')],
                    operacoes: [...(p.okrsAndKpis.kpis?.operacoes ?? []), ...kpisSugeridos('operacoes')],
                },
            }}));
        },
        // Com o filtro de setor ligado, o objetivo novo já nasce naquele setor (valor que não é setor, como o evento do clique, é ignorado).
        addOkr: (setor) => setPlanData(p => ({...p, okrsAndKpis: {...p.okrsAndKpis, okrs: [...p.okrsAndKpis.okrs, { id: uuidv4(), objective: '', keyResults: [], ...(ehSetorDoOkr(setor) ? { setor } : {}) }]}})),
        updateOkr: (id, val) => setPlanData(p => ({...p, okrsAndKpis: {...p.okrsAndKpis, okrs: p.okrsAndKpis.okrs.map(o => o.id === id ? {...o, objective: val} : o)}})),
        removeOkr: (id) => setPlanData(p => ({...p, okrsAndKpis: {...p.okrsAndKpis, okrs: p.okrsAndKpis.okrs.filter(o => o.id !== id)}})),
        addKeyResult: (okrId) => setPlanData(p => ({...p, okrsAndKpis: {...p.okrsAndKpis, okrs: p.okrsAndKpis.okrs.map(o => o.id === okrId ? {...o, keyResults: [...o.keyResults, { id: uuidv4(), name: '', startValue: 0, targetValue: 0, currentValue: 0, unit: 'number' }]} : o)}})),
        // Campo apagado chega como '' ao desfocar: grava vazio (null), nunca NaN, para o "Atual" voltar ao automático.
        updateKeyResult: (okrId, krId, field, val) => setPlanData(p => ({...p, okrsAndKpis: {...p.okrsAndKpis, okrs: p.okrsAndKpis.okrs.map(o => o.id === okrId ? {...o, keyResults: o.keyResults.map(k => k.id === krId ? {...k, [field]: field === 'name' || field === 'unit' ? val : (Number.isFinite(parseFloat(val)) ? parseFloat(val) : null)} : k)} : o)}})),
        removeKeyResult: (okrId, krId) => setPlanData(p => ({...p, okrsAndKpis: {...p.okrsAndKpis, okrs: p.okrsAndKpis.okrs.map(o => o.id === okrId ? {...o, keyResults: o.keyResults.filter(k => k.id !== krId)} : o)}})),
        // Só por clique: acrescenta os OKRs das metas (sem meta, nada muda e nada grava).
        // Também acrescenta os KPIs das metas, já ligados; KPI existente nunca é tocado.
        mesclarOkrsDasMetas: () => setPlanData(p => {
            const novos = okrsDasMetasDoPlano({ planData: p, goals2026 }, anoPlano, summary2025?.turnoverPercent, scenarios2026?.[baseScenario]?.projection);
            const kpis = kpisDasMetas({
                receitaDoAno: totalDoAno(goals2026?.financeiras?.metaReceita), margemEbitda: goals2026?.financeiras?.metaMargemEbitda,
                ticketMedio: goals2026?.comerciais?.metaTicketMedio, taxaConversao: goals2026?.comerciais?.metaTaxaConversao,
                turnover: goals2026?.pessoas?.metaTurnover, headcount: goals2026?.pessoas?.metaHeadcount,
            }, p.okrsAndKpis?.kpis, uuidv4);
            if (novos.length === 0 && !kpis) return p;
            return {...p, okrsAndKpis: {...p.okrsAndKpis,
                ...(novos.length > 0 ? { okrs: mesclarOkrs(p.okrsAndKpis.okrs, novos) } : {}),
                ...(kpis ? { kpis } : {})}};
        }),
        // Só por clique: troca o alvo dos resultados cuja meta mudou (sem ids, todos os desatualizados).
        atualizarResultadosDaMeta: (krIds) => setPlanData(p => {
            const novos = okrsDasMetasDoPlano({ planData: p, goals2026 }, anoPlano, summary2025?.turnoverPercent, scenarios2026?.[baseScenario]?.projection);
            const okrs = atualizarResultadosDaMeta(p.okrsAndKpis.okrs, novos, krIds);
            return okrs === p.okrsAndKpis.okrs ? p : {...p, okrsAndKpis: {...p.okrsAndKpis, okrs}};
        }),
        // "Virar OKR" de um objetivo em texto das Metas: com o setor escolhido e os resultados-chave que o aluno
        // aceitou (validados de novo); sem nenhum aceito, um resultado em branco para preencher. Não duplica o título.
        criarOkrDoObjetivo: (titulo, setor, resultados) => {
            const limpo = typeof titulo === 'string' ? titulo.trim().slice(0, 500) : '';
            if (!limpo || jaEhOkr(planData.okrsAndKpis.okrs, limpo)) return false;
            const aceitos = validarResultadosSugeridos({ resultados: Array.isArray(resultados) ? resultados : [] });
            const keyResults: KeyResult[] = aceitos.length > 0
                ? aceitos.map(r => ({ id: uuidv4(), name: r.nome, startValue: r.valorAtual, currentValue: null, targetValue: r.meta, unit: r.unidade }))
                : [{ id: uuidv4(), name: '', startValue: 0, targetValue: 0, currentValue: 0, unit: 'number' }];
            const okr: OKR = { id: uuidv4(), objective: limpo, keyResults, ...(ehSetorDoOkr(setor) ? { setor } : {}) };
            setPlanData(p => jaEhOkr(p.okrsAndKpis.okrs, limpo) ? p
                : {...p, okrsAndKpis: {...p.okrsAndKpis, okrs: [...p.okrsAndKpis.okrs, okr]}});
            return true;
        },
        // Responsável é texto livre: sem espaço à esquerda e no máximo 200 caracteres (a tela apara o resto ao sair do campo).
        updateOkrDetalhe: (okrId, campo, val) => setPlanData(p => !okrId ? p : ({...p, okrsAndKpis: {...p.okrsAndKpis, okrs: p.okrsAndKpis.okrs.map(o => o?.id !== okrId ? o
            : campo === 'setor' ? {...o, setor: ehSetorDoOkr(val) ? val : undefined}
            : {...o, responsavel: String(val ?? '').replace(/^\s+/, '').slice(0, 200)})}})),
        addKpi: (dept) => setPlanData(p => ({...p, okrsAndKpis: {...p.okrsAndKpis, kpis: {...p.okrsAndKpis.kpis, [dept]: [...p.okrsAndKpis.kpis[dept], { id: uuidv4(), name: '', value2025: 0, target2026: 0, unit: 'number' }]}}})),
        updateKpi: (dept, id, field, val) => setPlanData(p => ({...p, okrsAndKpis: {...p.okrsAndKpis, kpis: {...p.okrsAndKpis.kpis, [dept]: p.okrsAndKpis.kpis[dept].map(k => {
            if (k.id !== id) return k;
            if (field === 'name' || field === 'unit') return {...k, [field]: val};
            // Ligar a um número do sistema traz a unidade dele; valor fora da lista desliga (o real digitado fica guardado).
            if (field === 'indicador') {
                const ind = INDICADORES_DO_KPI.find(i => i.id === val);
                if (!ind) { const { indicador: _i, ...solto } = k; return solto; }
                return {...k, indicador: ind.id, unit: ind.unidade};
            }
            // Campo apagado chega como '' ao desfocar: grava vazio (null), nunca NaN.
            return {...k, [field]: Number.isFinite(parseFloat(val)) ? parseFloat(val) : null};
        })}}})),
        removeKpi: (dept, id) => setPlanData(p => ({...p, okrsAndKpis: {...p.okrsAndKpis, kpis: {...p.okrsAndKpis.kpis, [dept]: p.okrsAndKpis.kpis[dept].filter(k => k.id !== id)}}})),
        updateCommercialPlanning: (sec, field, val) => setPlanData(p => ({...p, commercialPlanning: {...p.commercialPlanning, [sec]: {...p.commercialPlanning[sec], [field]: parseFloat(val)}}})),
        addDemandChannel: () => setPlanData(p => ({...p, commercialPlanning: {...p.commercialPlanning, demandPlanning: {...p.commercialPlanning.demandPlanning, channels: [...p.commercialPlanning.demandPlanning.channels, { id: uuidv4(), name: '', budget: 0, leads: 0, expectedRevenue: 0 }]}}})),
        removeDemandChannel: (id) => setPlanData(p => ({...p, commercialPlanning: {...p.commercialPlanning, demandPlanning: {...p.commercialPlanning.demandPlanning, channels: p.commercialPlanning.demandPlanning.channels.filter(c => c.id !== id)}}})),
        updateDemandChannel: (id, field, val) => setPlanData(p => ({...p, commercialPlanning: {...p.commercialPlanning, demandPlanning: {...p.commercialPlanning.demandPlanning, channels: p.commercialPlanning.demandPlanning.channels.map(c => c.id === id ? {...c, [field]: field === 'name' ? val : parseFloat(val)} : c)}}})),
        generateChannelAnalysis: async () => { const carga = cargaAtual.current; const result = await api.getChannelMixAnalysis(planData.companyProfile, planData.commercialPlanning.demandPlanning.channels); if (carga !== cargaAtual.current) return; setPlanData(p => ({...p, commercialPlanning: {...p.commercialPlanning, demandPlanning: {...p.commercialPlanning.demandPlanning, analysis: result}}})); },
        updateDriverBasedPlanning: (metric, month, value) => { setPlanData(p => ({ ...p, commercialPlanning: { ...p.commercialPlanning, driverBasedPlanning: { ...p.commercialPlanning.driverBasedPlanning, [metric]: { ...p.commercialPlanning.driverBasedPlanning[metric], [month]: value === '' ? null : parseFloat(value) } } } })); },
        // mesEntrada é um mês (texto); parseFloat o transformaria em NaN.
        updateHiringProjectionItem: (id, field, value) => setPlanData(p => ({...p, hiringProjection: p.hiringProjection.map(i => i.id === id ? {...i, [field]: field === 'department' ? value : field === 'mesEntrada' ? (value === '' ? null : value) : (value === '' ? null : parseFloat(value))} : i)})),
        addHiringProjectionItem: () => setPlanData(p => ({...p, hiringProjection: [...p.hiringProjection, { id: uuidv4(), department: '', currentHeadcount: 0, newHires: 0, avgAnnualCost: 0, mesEntrada: 'jan' }]})),
        removeHiringProjectionItem: (id) => setPlanData(p => ({...p, hiringProjection: p.hiringProjection.filter(i => i.id !== id)})),
        updateJurosDividaAtual: (value) => setPlanData(p => ({...p, investment2026: {...p.investment2026, jurosDividaAtualPct: numeroOuNulo(value)}})),
        updateRetiradaMensal: (value) => setPlanData(p => ({...p, investment2026: {...p.investment2026, retiradaMensal: numeroOuNulo(value)}})),
        // Saldo negativo não existe: vira vazio, e vazio volta à estimativa pelos prazos.
        updateSaldoInicialDoGiro: (campo, value) => setPlanData(p => {
            const n = numeroOuNulo(value);
            return {...p, investment2026: {...p.investment2026, [campo]: n !== null && n >= 0 ? n : null}};
        }),
        // Mês fora da lista é ignorado; valor vazio ou negativo apaga o mês (volta a "não distribuído").
        updateSaldoInicialPorMes: (campo, mes, value) => setPlanData(p => {
            if (!MONTHS.includes(mes)) return p;
            const n = numeroOuNulo(value);
            const antes = p.investment2026?.[campo];
            const porMes: MonthlyData = { ...(antes && typeof antes === 'object' ? antes : {}) };
            if (n !== null && n >= 0) porMes[mes] = n; else delete porMes[mes];
            return {...p, investment2026: {...p.investment2026, [campo]: porMes}};
        }),
        updateImpostosNoMesSeguinte: (ligado) => setPlanData(p => ({...p, investment2026: {...p.investment2026, impostosNoMesSeguinte: ligado === true}})),
        addItemInvestimento2026: (lista) => setPlanData(p => ({...p, investment2026: {...p.investment2026, [lista]: [...p.investment2026[lista], novoItemInvestimento2026(lista)]}})),
        updateItemInvestimento2026: (lista, id, campo, value) => setPlanData(p => ({...p, investment2026: {...p.investment2026, [lista]: (p.investment2026[lista] as { id: string }[]).map(i => i.id === id ? {...i, [campo]: campo === 'descricao' ? value : campo === 'mes' ? (value === '' ? null : value) : numeroOuNulo(value)} : i)}})),
        removeItemInvestimento2026: (lista, id) => setPlanData(p => ({...p, investment2026: {...p.investment2026, [lista]: (p.investment2026[lista] as { id: string }[]).filter(i => i.id !== id)}})),
        generateFunnelSuggestions: async () => { const carga = cargaAtual.current; const result = await api.getFunnelSuggestions(planData.commercialPlanning.salesFunnel, undefined, anosAbertos); if (carga !== cargaAtual.current) return; setPlanData(p => ({...p, commercialPlanning: {...p.commercialPlanning, funnelSuggestions: result}})); },
        generateMarketingFunnelAnalysis: async (f25, f26) => { const carga = cargaAtual.current; const result = await api.generateMarketingFunnelAnalysis(f25, f26, anosAbertos); if (carga !== cargaAtual.current) return; setPlanData(p => ({...p, analysis: {...p.analysis, marketingFunnelAnalysis: result}})); },
        addActionPlanItem: () => setPlanData(p => ({...p, actionPlan: [...p.actionPlan, { id: uuidv4(), what: '', why: '', who: '', when: '', where: '', how: '', howMuch: 0, status: 'Não Iniciado', category: 'Estratégico' as const, priority: 'Média' as const, expectedResult: '' }]})),
        removeActionPlanItem: (id) => setPlanData(p => ({...p, actionPlan: p.actionPlan.filter(i => i.id !== id)})),
        updateActionPlanItem: (id, field, val) => setPlanData(p => ({...p, actionPlan: p.actionPlan.map(i => i.id === id ? {...i, [field]: field === 'howMuch' ? parseFloat(val) : val} : i)})),
        adicionarAcaoDoOkr: (okrId, keyResultId) => {
            // Sem os dois ids a ação não teria a que se ligar (e undefined === undefined casaria com qualquer um).
            if (!okrId || !keyResultId) return '';
            const id = uuidv4();
            const texto = (v: unknown) => (typeof v === 'string' ? v.slice(0, 200) : '');
            setPlanData(p => {
                const okr = p.okrsAndKpis.okrs.find(o => o?.id === okrId);
                const kr = Array.isArray(okr?.keyResults) ? okr.keyResults.find(k => k?.id === keyResultId) : undefined;
                const acao: ActionPlanItem = {
                    id, what: '', why: texto(kr?.name), who: texto(okr?.responsavel), when: '', where: '', how: '', howMuch: 0,
                    status: 'Não Iniciado', category: categoriaDoSetor(okr?.setor), priority: 'Média', expectedResult: '',
                    okrId, keyResultId,
                };
                return {...p, actionPlan: [...p.actionPlan, acao]};
            });
            return id;
        },
        // Liga a ação a um resultado-chave que existe (okrId e krId), ou desliga com null; nenhum número muda.
        ligarAcaoAoResultado: (acaoId, okrId, keyResultId) => setPlanData(p => {
            const acao = acaoId ? p.actionPlan.find(a => a?.id === acaoId) : undefined;
            if (!acao) return p;
            if (okrId === null || keyResultId === null) {
                const { okrId: _o, keyResultId: _k, ...solta } = acao;
                return {...p, actionPlan: p.actionPlan.map(a => a?.id === acaoId ? solta as ActionPlanItem : a)};
            }
            const okr = p.okrsAndKpis.okrs.find(o => o?.id === okrId);
            const existe = Array.isArray(okr?.keyResults) && okr.keyResults.some(k => k?.id === keyResultId);
            if (!existe) return p;
            return {...p, actionPlan: p.actionPlan.map(a => a?.id === acaoId ? {...a, okrId, keyResultId} : a)};
        }),
        // A ação entra pela lista de investimentos que o plano financeiro já calcula; a ligação pelo id impede
        // duplicar (levar de novo só atualiza nome e valor) e, se o item foi apagado lá, cria outro.
        // Mesmo teto das contas do orçamento (custoDaAcao): valor absurdo não entra no plano financeiro.
        levarAcaoParaInvestimentos: (acaoId) => setPlanData(p => levarComoBem(p, acaoId)),
        // O gasto não cria item em lugar nenhum: a projeção lê as ações (gastosDasAcoes) a cada recálculo.
        levarAcaoComoGasto: (acaoId) => setPlanData(p => {
            const acao = acaoId ? p.actionPlan.find(a => a?.id === acaoId) : undefined;
            if (!acao || acao.tipoDoCusto !== 'gasto' || custoDaAcao(acao) === null) return p;
            return {...p, actionPlan: p.actionPlan.map(a => a?.id === acaoId ? {...a, levadaComoGasto: true} : a)};
        }),
        escolherTipoDoCusto: (acaoId, tipo) => setPlanData(p => trocarTipoDoCusto(p, acaoId, tipo)),
        tirarAcaoDoOrcamento: (acaoId) => setPlanData(p => tirarDoOrcamento(p, acaoId)),
        generateGoalSuggestions, updateGoal, updateObjective, updateInflation,
        updateScenarioGrowthPercentage, updateScenarioInputMode, updateReajusteMedio, aplicarFechamentoDaMeta, manterAMeta, updateOrcamentoRevisado, guardarPesquisaDoNegocio, removerPesquisaDoNegocio, updateCanvas, guardarCaminhoDeCrescimento, removerCaminhoDeCrescimento, updateValuation, updateCalendario, guardarFotoDaEconomia, updateScenarioManualValue, updateScenarioProjectionValue, updateScenarioProjectionAllValues,
        updateScenarioCustomItem, updateScenarioCustomItemAllValues, addScenarioCustomItem, removeScenarioCustomItem,
        applyWhatIfSimulation: (t, v) => {}, 
        updateDecisionTrigger, updateStrategicAction, generateDecisionTriggers, getStrategicScoreAnalysis,
        calculateFinancialPlan2026, setBaseScenario, updateTracking2026, updateTaxes, updateImpostoPorProduto,
        generateBenchmarkAnalysis: async () => { const carga = cargaAtual.current; const result = await api.getBenchmarkAnalysis(planData.companyProfile, summary2025, anosAbertos); if (carga !== cargaAtual.current) return; setPlanData(p => ({...p, analysis: {...p.analysis, benchmarkAnalysis: result}})); },
        // As ações da IA voltam como propostas: só adicionarAcoesSugeridas, no clique do aluno, grava (decisão de 06/12/2026).
        generateStrategicSummaryAndActions: async () => {
            const pedido = ++analiseEstrategicaAtual.current;
            const carga = cargaAtual.current;
            const result = await api.generateComprehensiveStrategicAnalysis(planData, summary2025, goals2026, anosAbertos);
            // Pedido mais novo, ou outro ano carregado no meio do caminho: nada desta resposta é gravado nem proposto.
            if (pedido !== analiseEstrategicaAtual.current || carga !== cargaAtual.current) return [];
            setPlanData(p => ({...p, analysis: {...p.analysis, strategicSummary: result.analysisText}}));
            return validarAcoesSugeridas(result.actionPlanItems);
        },
        adicionarAcoesSugeridas: (acoes) => {
            const validas = validarAcoesSugeridas(acoes);
            if (!validas.length) return;
            setPlanData(p => ({...p, actionPlan: [...p.actionPlan, ...validas.map(a => acaoDoPlano(a, uuidv4()))]}));
        },
        adicionarAcaoSugeridaAoResultado: (acao, okrId, keyResultId) => {
            const [valida] = validarAcoesSugeridas([acao]);
            // O resultado pode ter sido apagado depois da proposta: sem ele, nada entra (a tela some com a proposta).
            const existe = (okrs: unknown) => typeof okrId === 'string' && typeof keyResultId === 'string' && Array.isArray(okrs)
                && okrs.some(o => o?.id === okrId && Array.isArray(o.keyResults) && o.keyResults.some((k: KeyResult | null) => k?.id === keyResultId));
            if (!valida || !existe(planData.okrsAndKpis?.okrs)) return false;
            setPlanData(p => !existe(p.okrsAndKpis?.okrs) ? p
                : {...p, actionPlan: [...p.actionPlan, { ...acaoDoPlano(valida, uuidv4()), okrId, keyResultId }]});
            return true;
        },
        generateMonthlyAnalysis: async (m) => { const projecaoBase = scenarios2026[baseScenario]?.projection; const resumo = resumoDoCenario(projecaoBase); const projected = { receita: resumo.receita[m], custos: resumo.custos[m], despesas: resumo.despesas[m] };
            // O realizado pela mesma leitura das telas: mês lançado linha por linha manda os totais, não zeros.
            const real = realizadoDoMes(tracking2026[m], idsValidos(projecaoBase?.customCustosVariaveis), idsValidos(projecaoBase?.customCustosFixos)) ?? { receita: 0, custos: 0, despesas: 0 };
            const pMC = (projected.receita||0) - (projected.custos||0);
            const pPE = pMC > 0 ? (projected.despesas||0) / (pMC / (projected.receita||1)) : 0;
            const aMC = real.receita - real.custos;
            const aPE = aMC > 0 ? real.despesas / (aMC / (real.receita||1)) : 0;
            const carga = cargaAtual.current; const result = await api.getMonthlyVarianceAnalysis(m, {receita: projected.receita, custosVariaveis: projected.custos, despesasFixas: projected.despesas, margemContribuicao: pMC, pontoEquilibrio: pPE}, {receita: real.receita, custosVariaveis: real.custos, despesasFixas: real.despesas, margemContribuicao: aMC, pontoEquilibrio: aPE}); if (carga !== cargaAtual.current) return;
            updateTracking2026(m, 'analysisText', result);
        },
        generateDiagnosisReport: async () => { const carga = cargaAtual.current; const result = await api.generateDiagnosisReportAnalysis(planData, summary2025, anosAbertos); if (carga !== cargaAtual.current) return; setPlanData(p => ({...p, analysis: {...p.analysis, diagnosisReportAnalysis: result}})); },
        generatePlanReport: async () => { const carga = cargaAtual.current; const result = await api.generatePlanReportAnalysis(planData, goals2026, scenarios2026, baseScenario, anosAbertos); if (carga !== cargaAtual.current) return; setPlanData(p => ({...p, analysis: {...p.analysis, planReportAnalysis: result}})); },
        resetAllData: async () => {
            setPlanData(initialPlanData);
            setGoals2026(initialGoals);
            setScenarios2026(initialScenarios);
            // O plano zerado não tem cenarioBase: o padrão volta a valer.
            setBaseScenarioState('Conservador');
            setTracking2026({});
            setPricingItems([]);
            setTaxes({
                regimeTributario: 'Simples Nacional', anexoSimples: '', aliquotaEfetiva: 0, simplesNacional: 0,
                iss: 0, icms: 0, pis: 0, cofins: 0, irpj: 0, csll: 0, inssPatronal: 0, fgts: 0, ratTerceiros: 0,
                totalEncargosFolha: 0, totalImpostos2024: 0, totalImpostos2025: 0, cbsEfetiva: null
            });
            if (!modoCliente) esquecerIaDoNavegador();
            try {
                // Apaga só o ano aberto: os outros anos do cliente ficam intactos.
                if (usarBanco && anoCarregado !== null) {
                    const gravadoEm = await repositorio.salvar(anoCarregado, {
                        planData: initialPlanData,
                        goals2026: initialGoals,
                        scenarios2026: initialScenarios,
                        tracking2026: {},
                        taxes: {
                            regimeTributario: 'Simples Nacional', anexoSimples: '', aliquotaEfetiva: 0, simplesNacional: 0,
                            iss: 0, icms: 0, pis: 0, cofins: 0, irpj: 0, csll: 0, inssPatronal: 0, fgts: 0, ratTerceiros: 0,
                            totalEncargosFolha: 0, totalImpostos2024: 0, totalImpostos2025: 0, cbsEfetiva: null
                        },
                        pricingItems: []
                    });
                    if (gravadoEm) setAtualizadoEmNoBanco(gravadoEm);
                }
            } catch (error) {
                console.error('Erro ao limpar os dados no banco:', error);
            }
        },
        checkSubscription,
        financialIndicators,
        calculateSensitivityAnalysis,
        recalculateScenario,
        recalculateAllScenarios,
        applyTaxesTo2025
    };

    return (
        <PlanContext.Provider value={value}>
            {children}
        </PlanContext.Provider>
    );
};
