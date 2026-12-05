// Plano, metas e impostos vazios (com todos os blocos) para os testes do levantamento.
import type { Goals2026, PlanData, TaxesData, MonthlyData } from '../../types';

const vazia = () => ({ values2025: {} as MonthlyData });
export function planoVazio(): PlanData {
  return {
    companyProfile: { name: '', cnpj: '', industry: '', geminiApiKey: '' },
    financialSheet: {
      receitaBruta: vazia(), impostosSobreFaturamento: vazia(), folhaPagamento: vazia(), aluguel: vazia(),
      despesasOperacionais: vazia(), marketingFixo: vazia(), administrativo: vazia(), customCustosFixos: [],
      cmv: vazia(), comissoes: vazia(), fretes: vazia(), customCustosVariaveis: [],
    },
    commercial: {
      clientes: { totalClientesAtivos: {}, novosClientes: {}, clientesPerdidos: {} },
      funilComercial: { leadsGerados: {}, leadsQualificados: {}, propostasEnviadas: {}, vendasFechadas: {} },
      pipeline: { pipelineAtual: {}, ticketMedioPipeline: {}, cicloVendas: {} },
    },
    people: {
      headcount: { totalColaboradores: {}, contratacoes: {}, desligamentosVoluntarios: {}, desligamentosInvoluntarios: {} },
      custos: { folhaTotalAnual: {} },
      treinamento: { investimentoTD: {}, horasTreinamento: {}, ganhoTreinamento: {} },
      clima: { taxaAbsenteismo: {}, eNPS: {} },
    },
    marketing: { investimentos: { investimentoTotal: {}, midiaPaga: {}, conteudo: {} }, performance: { impressoes: {}, cliques: {}, conversoes: {} } },
    investment: {
      capex: { maquinasEquipamentos: 0, software: 0, pesquisaDesenvolvimento: 0, totalCapex: 0 },
      workingCapital: { prazoMedioRecebimento: null, prazoMedioEstocagem: null, prazoMedioPagamento: null, cicloFinanceiro: null },
      financing: { financiamentoCurtoPrazo: null, financiamentoLongoPrazo: null, aporteCapital: null, saldoCaixaFinal2025: null },
    },
    investment2026: { investimentos: [], emprestimos: [], aportes: [], jurosDividaAtualPct: null },
    productPortfolio: [],
    marketAnalysis: {
      marketCompetition: { tamanhoMercado: null, taxaCrescimentoMercado: null, suaParticipacao: null, numConcorrentesDiretos: null, principalConcorrente: '', seuDiferencial: '' },
      swot: { strengths: '', strengthsImpact: 3, weaknesses: '', weaknessesImpact: 0, opportunities: '', opportunitiesImpact: 0, threats: '', threatsImpact: 0 },
      blueOcean: { factors: [{ id: 'f1', name: 'Preço', yourCompanyScore: 5, competitorScore: 3 }], fourActions: { eliminate: '', reduce: '', raise: '', create: '' } },
      bowmanClockProducts: [],
    },
    okrsAndKpis: { okrs: [], kpis: { financeiro: [], comercial: [], pessoas: [], operacoes: [] } },
    commercialPlanning: {
      demandPlanning: { channels: [], analysis: '' },
      salesFunnel: { workingDays: 252, conversionRateLeadToMql: 0, conversionRateMqlToSql: 0, conversionRateSqlToSale: 0, activitiesPerRep: 0, avgTicket: 0, rampUpTime: 0 },
      funnelSuggestions: '',
      driverBasedPlanning: { leadsQualificados: {}, taxaConversao: {}, clientesRecorrentes: {}, ticketMedio: {} },
    },
    hiringProjection: [],
    actionPlan: [],
  } as unknown as PlanData;
}
export const metasVazias = (): Goals2026 => ({
  inflacaoPrevista: null,
  financeiras: { metaReceita: {}, metaMargemEbitda: null, metaLucroLiquido: null },
  comerciais: { metaNumClientes: {}, metaTicketMedio: null, metaTaxaConversao: null },
  pessoas: { metaHeadcount: null, metaTurnover: null, metaInvestimentoTD: null, metaRoiTreinamento: null, metaAbsenteismo: null },
  objetivosEstrategicos: { objective1: '', objective2: '', objective3: '' },
});
export const impostosVazios = () => ({ regimeTributario: 'Simples Nacional', anexoSimples: '', aliquotaEfetiva: null, totalImpostos2024: 0 } as unknown as TaxesData);
