
export type Month = 'jan' | 'fev' | 'mar' | 'abr' | 'mai' | 'jun' | 'jul' | 'ago' | 'set' | 'out' | 'nov' | 'dez';
export const MONTHS: Month[] = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
export const MONTH_LABELS: { [key in Month]: string } = {
    jan: 'Janeiro', fev: 'Fevereiro', mar: 'Março', abr: 'Abril', mai: 'Maio', jun: 'Junho',
    jul: 'Julho', ago: 'Agosto', set: 'Setembro', out: 'Outubro', nov: 'Novembro', dez: 'Dezembro'
};

export type DecisaoDaMeta = 'subir-meta' | 'baixar-meta' | 'baixar-canais' | 'manter';
/** A decisão e o retrato da ponte quando ela foi tomada: vale enquanto meta e soma continuarem as mesmas. */
export interface FechamentoDaMetaGravado {
    decisao: DecisaoDaMeta;
    /** Texto da pessoa, sem HTML, até 300 caracteres. Obrigatório em 'manter'. */
    motivo?: string;
    /** Data ISO do clique. */
    em: string;
    retrato: { meta: number; entregue: number };
}

export type View = 'dashboard' | 'settings' | 'administracao' | 'importar-levantamento' | 'import-dpe' | 'data-collection' | 'strategic-analysis' | 'goal-setting' | 'okrs-kpis' | 'commercial-planning' | 'fechar-a-meta' | 'marketing-funnel' | 'action-plan' | 'scenario-planning' | 'financial-planning' | 'plan-summary' | 'monthly-tracking' | 'forecast' | 'calendario-economia' | 'ritmo-diario' | 'dre-comparison' | 'taxes' | 'pricing-calculator' | 'report-generator' | 'liquidity-dashboard' | 'financial-ratios' | 'sensitivity-analysis' | 'help-guide';

// 'verificar_email': admin cujo e-mail ainda não foi verificado; a regra do banco não o reconhece como admin.
export type SubscriptionStatus = 'loading' | 'active' | 'inactive' | 'expired' | 'not_found' | 'verificar_email';
export type SaveStatus = 'idle' | 'saving' | 'saved' | 'error' | 'unsaved';
// Só 'carregado' libera gravação: uma carga que falhou nunca pode sobrescrever o plano.
export type EstadoDaCarga = 'carregando' | 'carregado' | 'falhou';

export interface MonthlyData {
  [key: string]: number | null;
}

export interface User {
  uid: string;
  email: string | null;
  name: string | null;
  emailVerified: boolean;
}

export interface CompanyProfile {
    name: string;
    cnpj: string;
    industry: string;
    geminiApiKey: string;
    // Opcionais: plano antigo não tem e abre no Gemini, como sempre.
    claudeApiKey?: string;
    provedorDeIA?: 'gemini' | 'claude';
    // "Sobre a empresa": texto livre curto, opcional; plano antigo não tem e os prompts saem como antes.
    // Dias e horas de funcionamento não moram aqui: estão no Calendário.
    tipoDeNegocio?: string;
    cidade?: string;
    paraQuemVende?: string;
    comoOClienteCompra?: string;
    capacidade?: string;
    sazonalidade?: string;
}

export interface FinancialSheetRow {
    values2025: MonthlyData;
}

export interface CustomLineItem extends FinancialSheetRow {
    id: string;
    name: string;
    hint?: string;
    /** Chave da linha na planilha de levantamento ("mes/outros-custos-fixos/..."): reimportar com outro nome não duplica */
    chaveLevantamento?: string;
}

export interface FinancialSheetData {
    receitaBruta: FinancialSheetRow;
    impostosSobreFaturamento: FinancialSheetRow;
    folhaPagamento: FinancialSheetRow;
    aluguel: FinancialSheetRow;
    despesasOperacionais: FinancialSheetRow;
    marketingFixo: FinancialSheetRow;
    administrativo: FinancialSheetRow;
    customCustosFixos: CustomLineItem[];
    cmv: FinancialSheetRow;
    comissoes: FinancialSheetRow;
    fretes: FinancialSheetRow;
    customCustosVariaveis: CustomLineItem[];
}

export interface CommercialData2025 {
    clientes: {
        totalClientesAtivos: MonthlyData;
        novosClientes: MonthlyData;
        clientesPerdidos: MonthlyData;
    };
    funilComercial: {
        leadsGerados: MonthlyData;
        leadsQualificados: MonthlyData;
        propostasEnviadas: MonthlyData;
        vendasFechadas: MonthlyData;
    };
    pipeline: {
        pipelineAtual: MonthlyData;
        ticketMedioPipeline: MonthlyData;
        cicloVendas: MonthlyData;
    };
}

export interface PeopleData2025 {
    headcount: {
        totalColaboradores: MonthlyData;
        contratacoes: MonthlyData;
        desligamentosVoluntarios: MonthlyData;
        desligamentosInvoluntarios: MonthlyData;
    };
    custos: {
        folhaTotalAnual: MonthlyData;
    };
    treinamento: {
        investimentoTD: MonthlyData;
        horasTreinamento: MonthlyData;
        ganhoTreinamento: MonthlyData; 
    };
    clima: {
        taxaAbsenteismo: MonthlyData;
        eNPS: MonthlyData;
    };
}

export interface MarketingData2025 {
    investimentos: {
        investimentoTotal: MonthlyData;
        midiaPaga: MonthlyData;
        conteudo: MonthlyData;
    };
    performance: {
        impressoes: MonthlyData;
        cliques: MonthlyData;
        conversoes: MonthlyData;
    };
    /** Opcional (planos antigos não têm): a receita que a pessoa sabe que veio do marketing, mês a mês. */
    resultado?: {
        receitaDoMarketing?: MonthlyData;
    };
}

export interface InvestmentData2025 {
    capex: {
        maquinasEquipamentos: number | null;
        software: number | null;
        pesquisaDesenvolvimento: number | null;
        totalCapex: number | null;
    };
    workingCapital: { 
        prazoMedioRecebimento: number | null;
        prazoMedioEstocagem: number | null; 
        prazoMedioPagamento: number | null; 
        cicloFinanceiro: number | null; 
    };
    financing: {
        financiamentoCurtoPrazo: number | null;
        financiamentoLongoPrazo: number | null;
        aporteCapital: number | null;
        saldoCaixaFinal2025: number | null; // NEW FIELD
    };
}

export interface ProductPortfolioItem {
    id: string;
    name: string;
    revenue2025: number | null;
    cost2025: number | null;
    quantitySold2025: number | null;
}

export interface MarketCompetitionData {
    tamanhoMercado: number | null;
    taxaCrescimentoMercado: number | null;
    suaParticipacao: number | null; 
    numConcorrentesDiretos: number | null;
    principalConcorrente: string;
    seuDiferencial: string;
}

export interface SWOTData {
    strengths: string;
    strengthsImpact: number;
    weaknesses: string;
    weaknessesImpact: number;
    opportunities: string;
    opportunitiesImpact: number;
    threats: string;
    threatsImpact: number;
}

export interface BlueOceanFactor {
    id: string;
    name: string;
    yourCompanyScore: number | null;
    competitorScore: number | null;
}

export interface BlueOceanFourActions {
    eliminate: string;
    reduce: string;
    raise: string;
    create: string;
}

export interface BlueOceanData {
    factors: BlueOceanFactor[];
    fourActions: BlueOceanFourActions;
}

/** Os nove blocos do canvas do modelo de negócio, cada um texto de até 600 caracteres. Todos opcionais. */
export interface CanvasDoNegocio {
    segmentosDeClientes?: string;
    propostaDeValor?: string;
    canais?: string;
    relacionamento?: string;
    fontesDeReceita?: string;
    recursosPrincipais?: string;
    atividadesPrincipais?: string;
    parceirosPrincipais?: string;
    estruturaDeCustos?: string;
}

export interface BowmanClockProduct {
    id: string;
    name: string;
    priceLevel: number | null; 
    perceivedValue: number | null; 
}

export type ActionPlanStatus = 'Não Iniciado' | 'Em Andamento' | 'Concluído' | 'Atrasado';
export type ActionPlanCategory = 'Comercial' | 'Financeiro' | 'Pessoas' | 'Operacional' | 'Marketing' | 'Estratégico';
export type ActionPlanPriority = 'Alta' | 'Média' | 'Baixa';

export interface ActionPlanItem {
    id: string;
    what: string; 
    why: string; 
    who: string; 
    when: string; 
    where: string; 
    how: string; 
    howMuch: number | null; 
    status: ActionPlanStatus;
    category: ActionPlanCategory;
    priority: ActionPlanPriority;
    expectedResult: string;
    /** OKR e resultado-chave de onde a ação nasceu (podem ter sido apagados depois). */
    okrId?: string;
    keyResultId?: string;
    /** Item de `investment2026.investimentos` criado a partir desta ação. */
    investimentoId?: string;
    /** O custo da ação é compra de um bem (Investimentos) ou gasto do ano (custos fixos). Vazio vale 'bem'. */
    tipoDoCusto?: 'bem' | 'gasto';
    /** Gasto levado ao orçamento: entra nos custos fixos da projeção, no mês do gasto. */
    levadaComoGasto?: boolean;
    /** Mês do custo: do gasto, ou da compra do bem ao levar para Investimentos. Vazio vale janeiro. */
    mesDoGasto?: Month;
    /** Ação importada do diagnóstico: identidade do registro original (o quê, quem, quando), para reconciliar a próxima importação. */
    origemDoDiagnostico?: string;
}

/** Ação proposta pela IA na análise estratégica: só os campos 5W2H, até o aluno aceitar (utils/acoesSugeridas.ts). */
export type AcaoSugerida = Pick<ActionPlanItem,
    'what' | 'why' | 'who' | 'when' | 'where' | 'how' | 'howMuch' | 'category' | 'priority' | 'expectedResult'>;

export interface KeyResult {
    id: string;
    name: string;
    startValue: number | null;
    currentValue: number | null; 
    targetValue: number | null;
    unit: 'number' | 'currency' | 'percentage';
    /** Id estável do número de origem (ex. 'receita', 'leads'): presente só no resultado nascido das metas. */
    origemDaMeta?: string;
    /** Número da meta/descida quando o resultado foi montado ou atualizado. Ausente em planos antigos. */
    valorDeOrigem?: number;
}

export type SetorDoOkr = 'comercial' | 'marketing' | 'pessoas' | 'financeiro' | 'operacao';

export interface OKR {
    id: string;
    objective: string;
    keyResults: KeyResult[];
    setor?: SetorDoOkr;
    responsavel?: string;
    origem?: 'metas';
}

/** Número do sistema a que o KPI pode ser ligado (utils/calculos/indicadoresDosKpis.ts). */
export type IndicadorDoKpi = 'receita' | 'margemEbitda' | 'ticketMedio' | 'taxaConversao' | 'turnover' | 'faturamentoPorPessoa' | 'cac';

export interface KPI {
    id: string;
    name: string;
    value2025: number | null; 
    target2026: number | null;
    unit: 'number' | 'currency' | 'percentage';
    /** Ligado a um número do sistema: o real do ano base e o realizado vêm dele. Ausente em plano antigo. */
    indicador?: IndicadorDoKpi;
}

export interface OkrsAndKpis {
    okrs: OKR[];
    kpis: {
        financeiro: KPI[];
        comercial: KPI[];
        pessoas: KPI[];
        operacoes: KPI[];
    }
}

export interface DemandChannel {
    id: string;
    name: string;
    budget: number | null;
    leads: number | null;
    expectedRevenue: number | null;
}

export interface DemandPlanning {
    channels: DemandChannel[];
    analysis: string;
}

export interface SalesFunnelData {
    workingDays: number | null;
    conversionRateLeadToMql: number | null;
    conversionRateMqlToSql: number | null;
    conversionRateSqlToSale: number | null;
    activitiesPerRep: number | null;
    avgTicket: number | null;
    rampUpTime: number | null; 
}

export interface HiringProjectionItem {
    id: string;
    department: string;
    currentHeadcount: number | null;
    newHires: number | null;
    avgAnnualCost: number | null;
    // Ausente em planos antigos: vale janeiro.
    mesEntrada?: Month | null;
}

export interface Investimento2026 { id: string; descricao: string; valor: number | null; mes: Month | null; vidaUtilAnos: number | null }
export interface Emprestimo2026 { id: string; descricao: string; valor: number | null; mes: Month | null; jurosMensalPct: number | null; parcelas: number | null }
export interface Aporte2026 { id: string; descricao: string; valor: number | null; mes: Month | null }
export interface InvestmentData2026 {
    investimentos: Investimento2026[];
    emprestimos: Emprestimo2026[];
    aportes: Aporte2026[];
    jurosDividaAtualPct: number | null; // juros médios a.m. da dívida que já existe em 31/12/25
    /** Retirada de lucros dos sócios, o mesmo valor todo mês. Ausente (plano antigo) vale 0. */
    retiradaMensal?: number | null;
    /** Saldo real a receber de clientes em 31/12 do ano base. Ausente ou vazio: vale a estimativa pelos prazos. */
    contasAReceberInicial?: number | null;
    /** Saldo real a pagar a fornecedores em 31/12 do ano base. Ausente ou vazio: vale a estimativa pelos prazos. */
    contasAPagarInicial?: number | null;
    /** Quanto do saldo a receber de 31/12 entra em cada mês. Ausente ou vazio: tudo em janeiro. */
    contasAReceberInicialPorMes?: MonthlyData;
    /** Quanto do saldo a pagar de 31/12 sai em cada mês. Ausente ou vazio: tudo em janeiro. */
    contasAPagarInicialPorMes?: MonthlyData;
    /** Imposto da venda pago no mês seguinte e IRPJ/CSLL no mês depois do trimestre. Ausente: tudo no mesmo mês. */
    impostosNoMesSeguinte?: boolean;
}

export type ListaInvestimento2026 = 'investimentos' | 'emprestimos' | 'aportes';

export interface DriverBasedPlanningData {
    leadsQualificados: MonthlyData;
    taxaConversao: MonthlyData;
    clientesRecorrentes: MonthlyData;
    ticketMedio: MonthlyData;
    /** Receita de quem já é cliente, por mês. Ausente (plano antigo): vale clientes recorrentes × ticket. */
    receitaDaBase?: MonthlyData;
}

export interface CommercialPlanning2026 {
    demandPlanning: DemandPlanning;
    salesFunnel: SalesFunnelData;
    funnelSuggestions: string;
    driverBasedPlanning: DriverBasedPlanningData;
}

export interface FinancialPlanSheetRow {
    [key: string]: number | null;
}

export interface DRE2026 {
    [key: string]: FinancialPlanSheetRow;
    receitaBruta: FinancialPlanSheetRow;
    impostosVendas: FinancialPlanSheetRow;
    receitaLiquida: FinancialPlanSheetRow;
    custosVariaveis: FinancialPlanSheetRow;
    outrosCustosVariaveis: FinancialPlanSheetRow; // New aggregated field
    lucroBruto: FinancialPlanSheetRow;
    despesasFolha: FinancialPlanSheetRow;
    despesasMarketing: FinancialPlanSheetRow;
    despesasOperacionais: FinancialPlanSheetRow;
    outrasDespesasFixas: FinancialPlanSheetRow; // New aggregated field
    ebitda: FinancialPlanSheetRow;
    depreciacao: FinancialPlanSheetRow;
    ebit: FinancialPlanSheetRow;
    despesasFinanceiras: FinancialPlanSheetRow;
    lucroAntesImpostos: FinancialPlanSheetRow;
    irpjCsll: FinancialPlanSheetRow;
    lucroLiquido: FinancialPlanSheetRow;
}

// Método indireto. Cada linha guarda o efeito no caixa (saída negativa), como o `fci`:
// a soma das linhas de cima dá o subtotal. Planos gravados antes delas não trazem as linhas novas.
export interface DFC2026 {
    [key: string]: FinancialPlanSheetRow;
    lucroLiquido: FinancialPlanSheetRow;
    depreciacao: FinancialPlanSheetRow;
    variacaoContasAReceber: FinancialPlanSheetRow;
    variacaoEstoques: FinancialPlanSheetRow;
    variacaoFornecedores: FinancialPlanSheetRow;
    fco: FinancialPlanSheetRow;
    entradasDeEmprestimos: FinancialPlanSheetRow;
    aportes: FinancialPlanSheetRow;
    amortizacaoDeDividas: FinancialPlanSheetRow;
    retiradaDeLucros: FinancialPlanSheetRow;
    fci: FinancialPlanSheetRow;
    fcf: FinancialPlanSheetRow;
    variacaoCaixa: FinancialPlanSheetRow;
    saldoInicialCaixa: FinancialPlanSheetRow;
    saldoFinalCaixa: FinancialPlanSheetRow;
}

export interface BP2026 {
    [key: string]: FinancialPlanSheetRow;
    caixa: FinancialPlanSheetRow;
    contasAReceber: FinancialPlanSheetRow;
    estoques: FinancialPlanSheetRow;
    ativoCirculante: FinancialPlanSheetRow;
    ativoNaoCirculante: FinancialPlanSheetRow;
    totalAtivos: FinancialPlanSheetRow;
    fornecedores: FinancialPlanSheetRow;
    emprestimosCurtoPrazo: FinancialPlanSheetRow;
    passivoCirculante: FinancialPlanSheetRow;
    emprestimosLongoPrazo: FinancialPlanSheetRow;
    passivoNaoCirculante: FinancialPlanSheetRow;
    capitalSocial: FinancialPlanSheetRow;
    lucrosAcumulados: FinancialPlanSheetRow;
    patrimonioLiquido: FinancialPlanSheetRow;
    totalPassivoPL: FinancialPlanSheetRow;
    /** Total de ativos − total do passivo e patrimônio. Tem de dar 0. */
    conferencia: FinancialPlanSheetRow;
}

export interface FinancialPlan2026 {
    dre: DRE2026;
    dfc: DFC2026;
    bp: BP2026;
}

export interface ScenarioRelatedData {
    decisionTriggers: string;
    strategicActions: string;
    scenarioAnalysis: string;
}

export type ScenarioName = 'Otimista' | 'Conservador' | 'Disruptivo';
// 'meta': a receita do cenário é a meta de receita (Metas e Objetivos), quando ela está definida.
export type ScenarioInputMode = 'percentage' | 'manual' | 'meta';

// Nomes históricos: *2026 é o ano do plano aberto e *2025 é o ano base (anoPlano − 1), seja qual for o ano.
export interface PlanData {
    companyProfile: CompanyProfile;
    /** Linhas da Coleta que as boas-vindas preencheram por conta própria e ainda não foram trocadas pelo dado real. */
    estimativaInicial?: import('./utils/estimativaInicial').EstimativaInicial | null;
    financialSheet: FinancialSheetData;
    commercial: CommercialData2025;
    people: PeopleData2025;
    marketing: MarketingData2025;
    investment: InvestmentData2025;
    investment2026: InvestmentData2026;
    productPortfolio: ProductPortfolioItem[];
    marketAnalysis: {
        marketCompetition: MarketCompetitionData;
        swot: SWOTData;
        blueOcean: BlueOceanData;
        bowmanClockProducts: BowmanClockProduct[];
        /** Canvas do modelo de negócio (utils/canvasDoNegocio.ts). Ausente: nunca preenchido. Não entra na nota. */
        canvas?: CanvasDoNegocio;
    };
    okrsAndKpis: OkrsAndKpis;
    commercialPlanning: CommercialPlanning2026;
    hiringProjection: HiringProjectionItem[];
    actionPlan: ActionPlanItem[];
    financialPlan2026: FinancialPlan2026;
    scenarioRelatedData: {
        'Otimista': ScenarioRelatedData;
        'Conservador': ScenarioRelatedData;
        'Disruptivo': ScenarioRelatedData;
    };
    scenariosInputMode: {
        [key in ScenarioName]: ScenarioInputMode;
    };
    /** Cenário que alimenta plano financeiro, acompanhamento e relatórios. Ausente em planos antigos: Conservador. */
    cenarioBase?: ScenarioName;
    orcamentoPelaMeta?: { reajusteMedioPct: number | null };
    /** Como a pessoa decidiu fechar a meta (tela Fechar a meta). Ausente: nunca decidiu. Não segue na virada de ano. */
    fechamentoDaMeta?: FechamentoDaMetaGravado;
    /** Revisão do resto do ano feita no Forecast; o orçamento original fica intacto. Ausente: sem revisão. */
    orcamentoRevisado?: OrcamentoRevisado;
    /** Tudo o que veio da planilha de levantamento, inclusive o que ainda não tem tela. Ausente: nunca importou. */
    levantamento?: LevantamentoGuardado;
    /** Dias e horas de funcionamento, datas do aluno e a última consulta da economia. Ausente: padrão (5 dias, 8 h). */
    calendario?: CalendarioDoPlano;
    /** Foto dos números do Banco Central gravada no clique em "Atualizar"; é a que a IA lê. Ausente: não buscado. */
    economia?: FotoDaEconomia;
    analysis: {
        benchmarkAnalysis: string;
        strategicSummary: string;
        diagnosisReportAnalysis: string | null;
        planReportAnalysis: string | null;
        marketingFunnelAnalysis: string;
        strategicScore: {
            total: number;
            components: { name: string; score: number; weight: number; }[];
        };
        peopleAnalytics: {
            productivityGainFactor: number;
            projectedRevenue: number;
        };
        /** Itens da "Pesquisa sobre o seu negócio" que o aluno guardou, um por clique. Ausente: nada guardado. */
        pesquisaDoNegocio?: ItemDaPesquisaGuardado[];
        /** Caminhos de crescimento sugeridos pela IA que o aluno guardou (só o texto, até 6). Ausente: nenhum. */
        caminhosDeCrescimento?: CaminhoDeCrescimentoGuardado[];
        /** Valuation simples por múltiplo digitado (utils/calculos/valuation.ts). Ausente: nunca preenchido. */
        valuation?: ValuationDoPlano;
    };
}

export interface ValuationDoPlano { multiplo?: number | null; dividaLiquida?: number | null }

export type TipoDeCaminho = 'vender mais para quem já compra' | 'novos clientes no mercado atual' | 'novo produto ou serviço' | 'novo mercado';
/** Texto de um caminho de crescimento guardado (utils/caminhosDeCrescimento.ts); as ações vão para o Plano de Ação. */
export interface CaminhoDeCrescimentoGuardado {
    nome: string;
    tipo: TipoDeCaminho;
    porQue: string;
    oQuePrecisa: string;
    risco: string;
    /** ISO 8601 */
    guardadoEm: string;
}

export interface LevantamentoGuardado {
    versao: string;
    anoBase: number;
    /** ISO 8601 */
    importadoEm: string;
    abas: import('./utils/levantamento/interpretar').Levantamento['abas'];
}

/** Feriado da cidade ou data importante do setor, marcada pelo aluno. */
export interface DataMarcada { id: string; /** AAAA-MM-DD */ data: string; nome: string; tipo: 'feriado' | 'data' }
export interface Indicador { valor: number; /** AAAA-MM-DD */ data: string }
/** Última consulta aos indicadores do Banco Central, guardada para quando a rede falhar. */
export interface EconomiaGuardada {
    /** AAAA-MM-DD */
    consultadoEm: string;
    selic?: Indicador; ipca12m?: Indicador; dolar?: Indicador;
    focus?: { ano: number; ipca?: Indicador; selic?: Indicador; pib?: Indicador; cambio?: Indicador };
    /** Indicadores que não vieram na última consulta ('selic', 'focus.ipca'...): tentados de novo na próxima. */
    faltaram?: string[];
}
/**
 * Foto da economia guardada no plano (Banco Central: Selic, IPCA, dólar e a pesquisa Focus). Número que não veio: null.
 * `focus.ano` é o ano a que a previsão se refere; previsão de outro ano não vale para o plano aberto.
 */
export interface FotoDaEconomia {
    /** ISO 8601, a hora do clique em "Atualizar". */
    buscadoEm: string;
    selicHoje: number | null;
    ipca12m: number | null;
    dolar: number | null;
    focus: { ano: number | null; ipca: number | null; selic: number | null; pib: number | null; cambio: number | null };
}
export interface CalendarioDoPlano {
    /** 1..7, padrão 5 (segunda a sexta) */
    diasPorSemana: number;
    /** 1..24, padrão 8 */
    horasPorDia: number;
    /** Carnaval e Corpus Christi contam como folga. */
    contarPontosFacultativos: boolean;
    datas: DataMarcada[];
    /** Só de planos antigos: a economia hoje fica no navegador. Lida e preservada, nunca escrita. */
    economia?: EconomiaGuardada;
}

export interface FinancialGoals {
    metaReceita: MonthlyData;
    metaMargemEbitda: number | null;
    metaLucroLiquido: number | null;
}

export interface CommercialGoals {
    metaNumClientes: MonthlyData;
    metaTicketMedio: number | null;
    metaTaxaConversao: number | null;
}

export interface PeopleGoals {
    metaHeadcount: number | null;
    metaTurnover: number | null;
    metaInvestimentoTD: number | null;
    metaRoiTreinamento: number | null;
    metaAbsenteismo: number | null;
}

export interface StrategicObjectives {
    objective1: string;
    objective2: string;
    objective3: string;
}

export interface Goals2026 {
    inflacaoPrevista: number | null;
    financeiras: FinancialGoals;
    comerciais: CommercialGoals;
    pessoas: PeopleGoals;
    objetivosEstrategicos: StrategicObjectives;
}

export interface CustomProjectionLineItem {
    id: string;
    name: string;
    values: MonthlyData;
}

export interface ScenarioProjectionData {
    receitaBruta: MonthlyData;
    impostosSobreFaturamento: MonthlyData;
    folhaPagamento: MonthlyData;
    aluguel: MonthlyData;
    despesasOperacionais: MonthlyData;
    marketingFixo: MonthlyData;
    administrativo: MonthlyData;
    customCustosFixos: CustomProjectionLineItem[];
    cmv: MonthlyData;
    comissoes: MonthlyData;
    fretes: MonthlyData;
    customCustosVariaveis: CustomProjectionLineItem[];
}

export interface ScenarioData {
    growthPercentage: number | null;
    projection: ScenarioProjectionData;
}

export interface Scenarios2026 {
    'Otimista': ScenarioData;
    'Conservador': ScenarioData;
    'Disruptivo': ScenarioData;
}

export interface MonthlyTrackingData {
    receitaRealizada: number | null;
    custosRealizados: number | null;
    despesasRealizadas: number | null;
    analysisText: string | null;
    [key: string]: number | string | null; 
}

/** Item da pesquisa na web sobre o negócio: texto de terceiro, sempre com a fonte (URL http/https). */
export type GrupoDaPesquisa = 'mercado' | 'concorrentes' | 'ferramentas';
export interface ItemDaPesquisa { grupo: GrupoDaPesquisa; titulo: string; resumo: string; fonte: string; nomeDaFonte: string }
export interface ItemDaPesquisaGuardado extends ItemDaPesquisa { guardadoEm: string }

/** Valores revisados por mês: receita bruta, custos (variáveis + impostos) e despesas fixas. */
export interface OrcamentoRevisado { receita?: MonthlyData; custos?: MonthlyData; despesas?: MonthlyData }

export interface Tracking2026 {
    [key: string]: MonthlyTrackingData;
}

export interface ImageEditResult {
  original: string;
  edited: string;
}

/** Uma linha do imposto por produto ou serviço: quanto ela vende, quanto dessa venda paga imposto e qual imposto. */
export interface ImpostoPorProduto {
    id: string;
    nome: string;
    /** Receita do ano desta linha, em R$. */
    receita: number | null;
    /** Parte da receita da linha que paga imposto, em %. Vazio vale 100. */
    parteTributada: number | null;
    /** Anexo do Simples desta linha ('I' a 'V'); '' quando não se aplica. */
    anexo: string;
    /** Imposto (%) desta linha. Preenchido, vale mais que o anexo. */
    aliquota: number | null;
}

export interface TaxesData {
    regimeTributario: string;
    anexoSimples: string;
    aliquotaEfetiva: number | null;
    simplesNacional: number | null;
    iss: number | null;
    icms: number | null;
    pis: number | null;
    cofins: number | null;
    irpj: number | null;
    csll: number | null;
    inssPatronal: number | null;
    fgts: number | null;
    ratTerceiros: number | null;
    totalEncargosFolha: number | null;
    totalImpostos2024: number | null;
    totalImpostos2025: number | null;
    cbsEfetiva: number | null;
    /** Lucro Presumido com alíquota efetiva: ela já inclui IRPJ e CSLL? Ausente (plano antigo) vale sim. */
    aliquotaIncluiIrpjCsll?: boolean;
    /** A empresa disse que não paga ISS nem ICMS. ISS e ICMS em 0 não bastam: é o padrão de todo plano novo. */
    semIssNemIcms?: boolean;
    /** Imposto que muda de um produto ou serviço para outro. Só alimenta a conta da média; o plano usa a alíquota única. */
    porProduto?: ImpostoPorProduto[];
}

export interface Summary2025 {
    receitaTotal: number;
    receitaBrutaTotal: number;
    custosTotal: number;
    custosVariaveisTotal: number;
    cmvTotal: number;
    custosFixosTotal: number; 
    margemContribuicao: number;
    margemContribuicaoPercent: number;
    margemBruta: number;
    margemBrutaPercent: number;
    despesasTotal: number;
    ebitda: number;
    margemEbitda: number;
    novosClientesTotal: number;
    ticketMedio: number;
    taxaRetencao: number;
    taxaConversaoLeadCliente: number;
    classARevenuePercent: number;
    headcountFinal: number;
    headcountMedio: number;
    turnoverPercent: number;
    salarioMedioMensal: number;
    custoColaboradorAno: number;
    /** Folha anual em Pessoas e a do financeiro quando diferem mais de 5%; null quando batem ou falta um dos dois. */
    divergenciaDaFolha: { pessoas: number; financeiro: number } | null;
    /** Receita bruta do ano base ÷ nº médio de colaboradores (o mesmo do custo por colaborador). null sem equipe. */
    faturamentoPorPessoa: number | null;
    /** Resultado da operação (EBITDA) do ano base ÷ o mesmo nº de colaboradores. null sem equipe. */
    resultadoPorPessoa: number | null;
    roiTreinamento: number;
    investimentoMarketingTotal: number;
    cac: number;
    /** Pela retenção (ticket × margem × vida em meses). null sem base de retenção: mostrar "não medido". */
    ltv: number | null;
    /** null quando o LTV não é medido ou não há CAC: mostrar "não medido" e não disparar alerta. */
    relacaoLtvCac: number | null;
    /** Com a receita do marketing informada na Coleta; sem ela, null ("não medido"). */
    roiMarketing: number | null;
    /** Receita MENSAL mínima para não dar prejuízo. */
    pontoEquilibrioContabil: number;
    /** Falso quando não há leads/vendas para calcular conversão — não exibir 0%. */
    temBaseConversao: boolean;
    /** Falso quando não há clientes perdidos para calcular retenção — não exibir 0%. */
    temBaseRetencao: boolean;
    pontoEquilibrioFinanceiro: number;
    roas: number;
    monthlySummary: {
        month: string;
        receita: number;
        custos: number;
        custosVariaveis: number; // Added
        custosFixos: number;     // Added
        ebitda: number;
    }[];
}

// --- PRICING MODULE TYPES (ROBUST & BEHAVIORAL) ---
export interface PricingFunnelRates {
    // For Negotiated Sales
    leadToConversation: number; // %
    conversationToMeeting: number; // %
    meetingToProposal: number; // %
    proposalToSale: number; // %
    
    // For Direct Sales
    trafficToCart: number; // % (Traffic -> Interested)
    cartToSale: number; // % (Interested -> Client)
}

export interface DetailedCostBreakdown {
    // Products
    purchasePrice: number; // Preço de Compra/Produção
    inboundFreight: number; // Frete Entrada
    packaging: number; // Embalagem
    otherDirectCosts: number; // Outros

    // Services
    hourlyRate: number; // Custo Hora Técnico
    hoursSpent: number; // Horas Gastas
    softwareCosts: number; // Softwares/Licenças
    travelCosts: number; // Deslocamento
    thirdPartyService: number; // New: Terceirizados
    materials: number; // New: Materiais de Consumo
}

export interface PricingItem {
    id: string;
    name: string;
    type: 'product' | 'service';
    salesModel: 'direct' | 'consultative'; // Novo: Define se é balcão/ecommerce ou negociação
    estimatedMonthlyVolume: number; // Novo: Previsão de Vendas (Unidades) para cálculo de Mix
    
    // Inputs Financial Detailed
    detailedCosts: DetailedCostBreakdown;
    directCost: number; // Calculated Total from details
    
    markupTarget: number; // Margem de lucro desejada (%)
    
    // Calculated Factors (Stored for reference/overrides)
    taxRate: number; // From Taxes module
    variableCostRate: number; // Comissions + Card fees + Others
    fixedCostRate: number; // Rateio de custos fixos
    
    // Inputs Behavioral / Operational
    behavioralScore: number; // 1-10 (Discipline, Focus)
    funnelRates: PricingFunnelRates; // Specific funnel for this product/service
    workingDays: number;
    
    // Outputs
    suggestedPrice: number;
    finalPrice: number; // User decided
    contributionMargin: number; // R$
    contributionMarginPercent: number; // %
    netProfit: number; // R$
    netProfitPercent: number; // %
    
    // Break-even Outputs (Item Specific)
    breakEvenUnits: number;
    breakEvenRevenue: number;
}

// --- CFO MODULE TYPES ---

export type PrazoDoCiclo = 'recebimento' | 'estocagem' | 'pagamento';

export interface LiquidityMetrics {
    monthlyNCG: MonthlyData; 
    cashBurnRate: number; 
    runwayMonths: number; 
    cashBalanceProjection: MonthlyData;
    cycleSummary: {
        pmr: number;
        pme: number;
        pmp: number;
        /** null = nenhum prazo informado ("não informado", não 0 dias). */
        financialCycle: number | null;
        /** Prazos não informados (com pelo menos um informado): na conta valem 0. */
        prazosFaltando: PrazoDoCiclo[];
    };
}

export interface FinancialKPIs {
    liquidity: {
        currentRatio: number; 
        quickRatio: number; 
        cashRatio: number; 
    };
    solvency: {
        debtToEbitda: number; 
        debtToEquity: number; 
    };
    profitability: {
        roe: number; 
        roic: number; 
        netMargin: number;
    };
    efficiency: {
        cacPayback: number; 
        assetTurnover: number; 
    }
}

export interface SensitivityScenario {
    priceChange: number;
    volumeChange: number;
    revenue: number;
    ebit: number;
    netProfit: number;
    margin: number;
}

export type SensitivityMatrix = SensitivityScenario[][];

/** O cliente cujo plano o admin abriu pela Administração. */
export interface PlanoDeCliente {
    uid: string;
    email: string;
    nome: string | null;
}

export interface PlanContextType {
    /** Com o plano de um cliente aberto pelo admin; null no plano próprio. */
    planoDeCliente: PlanoDeCliente | null;
    /** Quando o banco gravou o plano aberto pela última vez; null quando a origem não informa (plano próprio). */
    atualizadoEmNoBanco: Date | null;
    /** Ano do plano aberto (os campos *2026 guardam este ano). */
    anoPlano: number;
    /** anoPlano − 1: o ano dos números de partida (campos *2025). */
    anoBase: number;
    /** Anos com plano salvo, mais o aberto, em ordem crescente. */
    anosDisponiveis: number[];
    /** Grava o ano aberto e abre `ano`; `false` quando a gravação falha e a troca não acontece. */
    trocarAno: (ano: number) => Promise<boolean>;
    /** Ano que "Começar plano {N}" criaria agora, ou null quando não há. */
    proximoAnoDisponivel: number | null;
    /** Cria o ano seguinte copiando o cadastro do último e o abre. */
    comecarProximoAno: () => Promise<boolean>;
    /** Verdadeiro enquanto o ano seguinte está sendo criado. */
    criandoAno: boolean;
    /** As empresas deste login, em ordem; a 1 sempre vem. A aberta traz o nome que está na tela. */
    empresas: { numero: number; nome: string }[];
    /** Número da empresa cujo plano está na tela. */
    empresaAberta: number;
    /** Grava a empresa aberta e abre `numero`; `false` quando a gravação falha ou a empresa não existe. */
    trocarEmpresa: (numero: number) => Promise<boolean>;
    /** Cria a próxima empresa do login, em branco (só as escolhas de IA são copiadas), e a abre. */
    criarEmpresa: () => Promise<boolean>;
    /** Verdadeiro enquanto a empresa nova está sendo criada. */
    criandoEmpresa: boolean;
    /** Falso no plano de um cliente, no teto de empresas, ou se o banco ainda não guarda empresas. */
    podeCriarEmpresa: boolean;
    /** Por que a última gravação falhou, em português. Vazio quando deu certo. */
    motivoDoErroAoSalvar: string;
    /** Se o plano já foi lido do banco. Fora de 'carregado', nada é gravado. */
    estadoDaCarga: EstadoDaCarga;
    /** Lê o plano do banco outra vez (tela "Não consegui abrir seu plano"). */
    tentarCarregarDeNovo: () => Promise<void>;
    /** Verdadeiro quando o e-mail (confirmado) está na tabela `admins` do banco. */
    souAdmin: boolean;
    /** Onde esta pessoa está na fila de liberação. */
    statusAcesso: import('./services/acesso').StatusAcesso | null;
    /** A pessoa conferiu: os números da Coleta são os da empresa. */
    confirmarDadosReais: () => void;
    /** Traz para o PLAN o que o cliente respondeu no diagnóstico (DPE-GI). */
    aplicarImportacaoDpe: (patch: import('./services/dpeImport').PatchPlano, metas: Partial<Goals2026>) => void;
    /** Grava o levantamento (.xlsx) já conferido na prévia: plano, metas e impostos de uma vez. */
    aplicarLevantamento: (
        resultado: import('./utils/levantamento/paraOPlano').ResultadoDoLevantamento,
        bruto: import('./utils/levantamento/interpretar').Levantamento,
    ) => void;
    planData: PlanData;
    goals2026: Goals2026;
    scenarios2026: Scenarios2026;
    tracking2026: Tracking2026;
    taxes: TaxesData,
    baseScenario: ScenarioName;
    summary2025: Summary2025,
    progressStatus: { [key in View]: { status: 'completed' | 'inprogress' | 'notstarted', percentage: number } };
    subscriptionStatus: SubscriptionStatus;
    
    // Pricing
    pricingItems: PricingItem[];
    addPricingItem: (item: PricingItem) => void;
    updatePricingItem: (id: string, item: Partial<PricingItem>) => void;
    removePricingItem: (id: string) => void;

    // Save System
    saveStatus: SaveStatus;
    saveDataNow: () => Promise<void>;
    lastSaved: Date | null;

    // CFO Indicators
    financialIndicators: {
        liquidity: LiquidityMetrics;
        ratios: FinancialKPIs;
    };
    calculateSensitivityAnalysis: (baseRevenue: number, baseVariableCost: number, baseFixedCost: number, range: number) => SensitivityMatrix;

    recalculateAllScenarios: () => void;
    recalculateScenario: (scenario: ScenarioName) => void;
    applyTaxesTo2025: () => void;
    updateCompanyProfile: (field: keyof CompanyProfile, value: string) => void;
    updateSheetValue: (rowKey: keyof FinancialSheetData, month: Month, value: string) => void;
    updateSheetAllValues: (rowKey: keyof FinancialSheetData, newValues: MonthlyData) => void;
    updateCustomItem: (type: 'customCustosFixos' | 'customCustosVariaveis', id: string, field: 'name' | 'hint' | Month, value: string) => void;
    updateCustomItemAllValues: (type: 'customCustosFixos' | 'customCustosVariaveis', id: string, newValues: MonthlyData) => void;
    addCustomItem: (type: 'customCustosFixos' | 'customCustosVariaveis') => void;
    removeCustomItem: (type: 'customCustosFixos' | 'customCustosVariaveis', id: string) => void;
    importarPlanilhaFinanceira: (
        reconhecidas: import('./utils/importarPlanilha').LinhaReconhecida[],
        extras: import('./utils/importarPlanilha').LinhaExtra[],
    ) => void;
    updateCommercialData: (section: keyof CommercialData2025, metric: string, month: Month, value: string) => void;
    updatePeopleData: (section: keyof PeopleData2025, metric: string, month: Month, value: string) => void;
    updateMarketingData: (section: keyof MarketingData2025, metric: string, month: Month, value: string) => void;
    updateInvestmentData: (section: keyof InvestmentData2025, metric: string, value: string) => void;
    updateProductPortfolioItem: (id: string, field: keyof Omit<ProductPortfolioItem, 'id'>, value: string) => void;
    addProductPortfolioItem: () => void;
    removeProductPortfolioItem: (id: string) => void;
    updateMarketCompetitionData: (field: keyof MarketCompetitionData, value: string) => void;
    updateSWOTData: (field: keyof SWOTData, value: string) => void;
    updateSwotImpact: (field: keyof Pick<SWOTData, 'strengthsImpact' | 'weaknessesImpact' | 'opportunitiesImpact' | 'threatsImpact'>, value: number) => void;
    updateBlueOceanFactor: (id: string, field: keyof Omit<BlueOceanFactor, 'id'>, value: string) => void;
    addBlueOceanFactor: () => void;
    removeBlueOceanFactor: (id: string) => void;
    updateBlueOceanFourActions: (field: keyof BlueOceanFourActions, value: string) => void;
    updateBowmanClockProduct: (id: string, field: keyof Omit<BowmanClockProduct, 'id'>, value: string) => void;
    addBowmanClockProduct: () => void;
    removeBowmanClockProduct: (id: string) => void;
    generateOkrKpiSuggestions: () => Promise<void>;
    addOkr: (setor?: SetorDoOkr) => void;
    updateOkr: (okrId: string, value: string) => void;
    removeOkr: (okrId: string) => void;
    addKeyResult: (okrId: string) => void;
    updateKeyResult: (okrId: string, krId: string, field: keyof Omit<KeyResult, 'id'>, value: string) => void;
    removeKeyResult: (okrId: string, krId: string) => void;
    /** Acrescenta (ou atualiza o alvo d)os OKRs por setor nascidos das metas; nunca remove. */
    mesclarOkrsDasMetas: () => void;
    /** Troca o alvo dos resultados cuja meta mudou: os ids pedidos, ou todos sem ids. */
    atualizarResultadosDaMeta: (krIds?: string[]) => void;
    /**
     * Cria um objetivo com o título, o setor e os resultados-chave aceitos (sem nenhum, um em branco);
     * false se vazio ou se já existe.
     */
    criarOkrDoObjetivo: (titulo: string, setor?: SetorDoOkr, resultados?: import('./utils/resultadosSugeridos').ResultadoChaveSugerido[]) => boolean;
    updateOkrDetalhe: (okrId: string, campo: 'setor' | 'responsavel', value: string) => void;
    addKpi: (department: keyof OkrsAndKpis['kpis']) => void;
    /** Número vazio grava null (nunca NaN); indicador fora da lista desliga; ligar troca a unidade para a do indicador. */
    updateKpi: (department: keyof OkrsAndKpis['kpis'], kpiId: string, field: keyof Omit<KPI, 'id'>, value: string) => void;
    removeKpi: (department: keyof OkrsAndKpis['kpis'], kpiId: string) => void;
    updateCommercialPlanning: (section: 'salesFunnel', field: keyof SalesFunnelData, value: string) => void;
    addDemandChannel: () => void;
    removeDemandChannel: (id: string) => void;
    updateDemandChannel: (id: string, field: keyof Omit<DemandChannel, 'id'>, value: string) => void;
    generateChannelAnalysis: () => Promise<void>;
    updateDriverBasedPlanning: (metric: keyof DriverBasedPlanningData, month: Month, value: string) => void;
    updateHiringProjectionItem: (id: string, field: keyof Omit<HiringProjectionItem, 'id'>, value: string) => void;
    addHiringProjectionItem: () => void;
    removeHiringProjectionItem: (id: string) => void;
    updateJurosDividaAtual: (value: string) => void;
    /** Retirada de lucros dos sócios por mês; vazio grava null (vale 0 na conta). */
    updateRetiradaMensal: (value: string) => void;
    updateSaldoInicialDoGiro: (campo: 'contasAReceberInicial' | 'contasAPagarInicial', value: string) => void;
    updateImpostosNoMesSeguinte: (ligado: boolean) => void;
    updateSaldoInicialPorMes: (campo: 'contasAReceberInicialPorMes' | 'contasAPagarInicialPorMes', mes: Month, value: string) => void;
    addItemInvestimento2026: (lista: ListaInvestimento2026) => void;
    updateItemInvestimento2026: (lista: ListaInvestimento2026, id: string, campo: string, value: string) => void;
    removeItemInvestimento2026: (lista: ListaInvestimento2026, id: string) => void;
    generateFunnelSuggestions: () => Promise<void>;
    generateMarketingFunnelAnalysis: (funnel2025: any, funnel2026: any) => Promise<void>;
    addActionPlanItem: () => void;
    removeActionPlanItem: (id: string) => void;
    updateActionPlanItem: (id: string, field: keyof Omit<ActionPlanItem, 'id'>, value: string) => void;
    /** Cria a ação ligada ao resultado-chave e devolve o id dela. */
    adicionarAcaoDoOkr: (okrId: string, keyResultId: string) => string;
    /** Liga a ação a um resultado-chave existente; com null, desliga. */
    ligarAcaoAoResultado: (acaoId: string, okrId: string | null, keyResultId: string | null) => void;
    /** Põe o custo da ação nos investimentos do ano (ou atualiza o item que ela já criou). */
    levarAcaoParaInvestimentos: (acaoId: string) => void;
    /** Põe o custo da ação nos custos fixos do ano, no mês do gasto. */
    levarAcaoComoGasto: (acaoId: string) => void;
    /** Troca bem/gasto; se a ação já foi levada, move o lançamento (nunca fica nos dois). */
    escolherTipoDoCusto: (acaoId: string, tipo: 'bem' | 'gasto') => void;
    /** Desfaz o levar: apaga o item de Investimentos que a ação criou e tira o gasto da projeção. */
    tirarAcaoDoOrcamento: (acaoId: string) => void;
    /** Pede metas à IA e devolve a resposta crua, sem gravar (a tela faz as propostas campo a campo). */
    generateGoalSuggestions: () => Promise<unknown>;
    updateGoal: (category: keyof Omit<Goals2026, 'inflacaoPrevista' | 'objetivosEstrategicos'>, metric: string, value: string, month?: Month) => void;
    updateObjective: (metric: keyof StrategicObjectives, value: string) => void;
    updateInflation: (value: string) => void;
    updateScenarioGrowthPercentage: (scenario: ScenarioName, value: string) => void;
    updateScenarioInputMode: (scenario: ScenarioName, mode: ScenarioInputMode) => void;
    updateReajusteMedio: (valor: string) => void;
    /** Fechar a meta: grava a meta igual à soma da ponte ('meta') ou baixa os canais na mesma proporção ('canais'). Sem proposta, não grava e devolve false. */
    aplicarFechamentoDaMeta: (opcao: 'meta' | 'canais') => boolean;
    /** "Deixar como está": grava a decisão com o motivo (limpo de HTML, até 300). Sem motivo ou com a meta já explicada, não grava. */
    manterAMeta: (motivo: string) => boolean;
    updateOrcamentoRevisado: (mes: Month, campo: 'receita' | 'custos' | 'despesas', valor: string) => void;
    guardarPesquisaDoNegocio: (item: ItemDaPesquisa) => void;
    removerPesquisaDoNegocio: (item: Pick<ItemDaPesquisa, 'fonte' | 'titulo'>) => void;
    /** Grava no canvas só os blocos mudados (cada um cortado em 600 caracteres); sem mudança real, nada é salvo. */
    updateCanvas: (mudancas: Partial<CanvasDoNegocio>) => void;
    /** Guarda o texto de um caminho de crescimento (sem as ações); repetido ou com 6 guardados, nada muda. */
    guardarCaminhoDeCrescimento: (caminho: Omit<CaminhoDeCrescimentoGuardado, 'guardadoEm'>) => void;
    removerCaminhoDeCrescimento: (caminho: Pick<CaminhoDeCrescimentoGuardado, 'nome' | 'tipo'>) => void;
    /** Grava o múltiplo ou a dívida líquida digitados (vazio vira null); sem mudança real, nada é salvo. */
    updateValuation: (campo: keyof ValuationDoPlano, valor: string) => void;
    /** Grava dias e horas de funcionamento, datas do aluno ou a economia buscada; o resto do calendário fica. */
    updateCalendario: (mudanca: Partial<Omit<CalendarioDoPlano, 'economia'>>) => void;
    /** Grava no plano a foto da economia (só no clique em "Atualizar"); foto inválida é ignorada. */
    guardarFotoDaEconomia: (foto: FotoDaEconomia) => void;
    updateScenarioManualValue: (scenario: ScenarioName, metricKey: keyof Omit<ScenarioData, 'growthPercentage'>, month: Month, value: string) => void;
    updateScenarioProjectionValue: (scenario: ScenarioName, rowKey: keyof ScenarioProjectionData, month: Month, value: string) => void;
    updateScenarioProjectionAllValues: (scenario: ScenarioName, rowKey: keyof ScenarioProjectionData, newValues: MonthlyData) => void;
    updateScenarioCustomItem: (scenario: ScenarioName, type: 'customCustosFixos' | 'customCustosVariaveis', id: string, field: 'name' | Month, value: string) => void;
    updateScenarioCustomItemAllValues: (scenario: ScenarioName, type: 'customCustosFixos' | 'customCustosVariaveis', id: string, newValues: MonthlyData) => void;
    addScenarioCustomItem: (scenario: ScenarioName, type: 'customCustosFixos' | 'customCustosVariaveis') => void;
    removeScenarioCustomItem: (scenario: ScenarioName, type: 'customCustosFixos' | 'customCustosVariaveis', id: string) => void;
    applyWhatIfSimulation: (type: 'ticket' | 'hires' | 'marketing', value: number) => void;
    updateDecisionTrigger: (scenario: ScenarioName, value: string) => void;
    updateStrategicAction: (scenario: ScenarioName, value: string) => void;
    generateDecisionTriggers: (scenario: ScenarioName) => Promise<void>;
    getStrategicScoreAnalysis: (scenarioName: ScenarioName) => Promise<void>;
    calculateFinancialPlan2026: () => void;
    setBaseScenario: (scenario: ScenarioName) => void;
    updateTracking2026: (month: Month, field: keyof Tracking2026['jan'] | string, value: string) => void;
    updateTaxes: (field: keyof TaxesData, value: string) => void;
    /** Grava a lista do imposto por produto ou serviço inteira. */
    updateImpostoPorProduto: (linhas: ImpostoPorProduto[]) => void;
    generateBenchmarkAnalysis: () => Promise<void>;
    /** Grava o texto da análise e devolve as ações propostas pela IA, sem gravá-las (resposta antiga: lista vazia). */
    generateStrategicSummaryAndActions: () => Promise<AcaoSugerida[]>;
    /** Grava no plano de ação só as propostas que o aluno escolheu, validadas de novo. */
    adicionarAcoesSugeridas: (acoes: AcaoSugerida[]) => void;
    /** Grava uma proposta (validada de novo) ligada ao resultado-chave; false se o resultado não existe mais. */
    adicionarAcaoSugeridaAoResultado: (acao: AcaoSugerida, okrId: string, keyResultId: string) => boolean;
    generateMonthlyAnalysis: (month: Month) => Promise<void>;
    generateDiagnosisReport: () => Promise<void>;
    generatePlanReport: () => Promise<void>;
    checkSubscription: () => Promise<void>;
    resetAllData: () => Promise<void>;
}
