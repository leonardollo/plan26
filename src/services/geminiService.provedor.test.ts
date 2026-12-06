import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { generateContent, pedirTextoAoClaude, pedirJsonAoClaude } = vi.hoisted(() => ({
  generateContent: vi.fn(),
  pedirTextoAoClaude: vi.fn(),
  pedirJsonAoClaude: vi.fn(),
}));

vi.mock('@google/genai', () => ({
  GoogleGenAI: vi.fn(function GoogleGenAI(this: any) {
    this.models = { generateContent };
  }),
  Type: { OBJECT: 'OBJECT', STRING: 'STRING', NUMBER: 'NUMBER', ARRAY: 'ARRAY', INTEGER: 'INTEGER', BOOLEAN: 'BOOLEAN' },
  Modality: { TEXT: 'TEXT', IMAGE: 'IMAGE', AUDIO: 'AUDIO' },
}));

// O esquema convertido é o de verdade; só a chamada à rede é falsa.
vi.mock('./ia/claude', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./ia/claude')>()),
  pedirTextoAoClaude,
  pedirJsonAoClaude,
}));

import * as servico from './geminiService';

const ANOS = { anoPlano: 2027, anoBase: 2026 };
const resumo = {
  receitaTotal: 0, margemEbitda: 0, novosClientesTotal: 0, ticketMedio: 0, headcountFinal: 0, turnoverPercent: 0,
  pontoEquilibrioContabil: 0, cac: 0, ltv: 0, relacaoLtvCac: 0, cmvTotal: 0, custosVariaveisTotal: 0, custosFixosTotal: 0,
} as any;
const perfil = { name: 'Empresa X', cnpj: '', industry: 'Varejo', geminiApiKey: 'kG-segredo', claudeApiKey: 'sk-ant-segredo', provedorDeIA: 'claude' };
const planData = {
  companyProfile: perfil,
  marketAnalysis: {
    swot: { strengths: '', weaknesses: '', opportunities: '', threats: '' },
    marketCompetition: { suaParticipacao: 0, taxaCrescimentoMercado: 0 },
  },
  commercialPlanning: { demandPlanning: { channels: [] } },
  hiringProjection: [],
  analysis: { strategicScore: { total: 0 } },
  actionPlan: [],
  okrsAndKpis: { okrs: [] },
} as any;
const metas = {
  financeiras: { metaReceita: {}, metaMargemEbitda: 0 }, comerciais: { metaNumClientes: {} }, pessoas: { metaHeadcount: 0 },
  objetivosEstrategicos: { objective1: '', objective2: '' },
} as any;
const cenario = { projection: { receitaBruta: {} }, growthPercentage: 0, receitaProjetada: {} };
const cenarios = { Otimista: cenario, Conservador: cenario, Disruptivo: cenario } as any;
const textos = { Otimista: '', Conservador: '', Disruptivo: '' };
const funil = { impressoes: 0, cliques: 0, ctr: 0, conversoes: 0, cvr: 0, vendas: 0, leadToSale: 0, cac: 0, investimento: 0 };

// Cada função de texto exportada, com argumentos mínimos.
const funcoesDeTexto: [string, () => Promise<unknown>][] = [
  ['getFunnelSuggestions', () => servico.getFunnelSuggestions({ avgTicket: 0, conversionRateLeadToMql: 0, conversionRateMqlToSql: 0, conversionRateSqlToSale: 0, activitiesPerRep: 0 } as any, 0, ANOS)],
  ['getChannelMixAnalysis', () => servico.getChannelMixAnalysis(perfil as any, [])],
  ['getDecisionTriggers', () => servico.getDecisionTriggers(planData, resumo, undefined, ANOS)],
  ['getScenarioAnalysis', () => servico.getScenarioAnalysis(cenarios, textos, textos, ANOS)],
  ['getStrategicScoreImpactAnalysis', () => servico.getStrategicScoreImpactAnalysis({ total: 0, components: [] } as any, ANOS)],
  ['getBenchmarkAnalysis', () => servico.getBenchmarkAnalysis(perfil as any, resumo, ANOS)],
  ['getMonthlyVarianceAnalysis', () => servico.getMonthlyVarianceAnalysis('jan', {}, {})],
  ['generateDiagnosisReportAnalysis', () => servico.generateDiagnosisReportAnalysis(planData, resumo, ANOS)],
  ['generatePlanReportAnalysis', () => servico.generatePlanReportAnalysis({ ...planData, swot: undefined }, metas, cenarios, 'Conservador', ANOS)],
  ['generateMarketingFunnelAnalysis', () => servico.generateMarketingFunnelAnalysis(funil, funil, ANOS)],
];

const brasilApiOk = () => vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, json: async () => ({ razao_social: 'X', cnae_fiscal_descricao: 'Comércio' }) })));
const brasilApiFora = () => vi.stubGlobal('fetch', vi.fn(async () => ({ ok: false, status: 500 })));

beforeEach(() => {
  vi.clearAllMocks();
  // Sem respostas "Once" sobrando de um teste para o outro.
  pedirJsonAoClaude.mockReset();
  localStorage.clear();
  localStorage.setItem('google_gemini_api_key', 'kG');
  generateContent.mockResolvedValue({ text: 'do gemini' });
  pedirTextoAoClaude.mockResolvedValue('do claude');
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(() => vi.unstubAllGlobals());

describe('sem escolha de IA: tudo como antes, no Gemini', () => {
  it.each(funcoesDeTexto)('%s chama o Gemini e não o Claude', async (_nome, chamar) => {
    expect(await chamar()).toBe('do gemini');
    expect(generateContent).toHaveBeenCalledTimes(1);
    expect(generateContent.mock.calls[0][0].model).toBe('gemini-2.5-flash');
    expect(pedirTextoAoClaude).not.toHaveBeenCalled();
  });

  it('a pesquisa de mercado continua com o Google Search do Gemini', async () => {
    brasilApiOk();
    await servico.getMarketResearchFromCnpj('00000000000191', ANOS);
    expect(generateContent.mock.calls[0][0].config).toEqual({ tools: [{ googleSearch: {} }] });
    expect(pedirTextoAoClaude).not.toHaveBeenCalled();
  });

  it('as estruturadas continuam pedindo JSON ao Gemini', async () => {
    generateContent.mockResolvedValue({ text: '{"margin": 10, "analysis": "a"}' });
    expect(await servico.getBenchmarkProfitMargin('Varejo')).toEqual({ margin: 10, analysis: 'a' });
    expect(generateContent.mock.calls[0][0].config.responseMimeType).toBe('application/json');
    expect(pedirJsonAoClaude).not.toHaveBeenCalled();
  });
});

describe('indicador não medido no prompt', () => {
  it('LTV e LTV/CAC null chegam à IA como "não medido", nunca R$ 0 nem 0', async () => {
    await servico.getBenchmarkAnalysis(perfil as any, { ...resumo, ltv: null, relacaoLtvCac: null }, ANOS);
    const prompt = JSON.stringify(generateContent.mock.calls[0][0].contents);
    expect(prompt).toContain('Lifetime Value (LTV): não medido');
    expect(prompt).toContain('Relação LTV/CAC: não medido');
  });

  it('medidos: os números', async () => {
    await servico.getBenchmarkAnalysis(perfil as any, { ...resumo, ltv: 360000, relacaoLtvCac: 30 }, ANOS);
    const prompt = JSON.stringify(generateContent.mock.calls[0][0].contents);
    expect(prompt).toContain('Relação LTV/CAC: 30');
    expect(prompt).not.toContain('não medido');
  });
});

describe('com o Claude escolhido', () => {
  beforeEach(() => localStorage.setItem('plan:ia:provedor', 'claude'));

  it.each(funcoesDeTexto)('%s chama o Claude e não o Gemini', async (_nome, chamar) => {
    expect(await chamar()).toBe('do claude');
    expect(pedirTextoAoClaude).toHaveBeenCalledTimes(1);
    expect(pedirTextoAoClaude.mock.calls[0][1]?.pesquisarNaWeb).toBeFalsy();
    expect(generateContent).not.toHaveBeenCalled();
  });

  it('as três de pesquisa pedem pesquisa na web', async () => {
    brasilApiOk();
    const mercado = await servico.getMarketResearchFromCnpj('00000000000191', ANOS);
    expect(mercado.marketAnalysis).toBe('do claude');
    await servico.getTaxRecommendation('00000000000191', 'Simples Nacional', 6, 1000000, ANOS);
    brasilApiFora();
    expect(await servico.getIndustryFromCnpj('00000000000191')).toBe('do claude');

    expect(pedirTextoAoClaude).toHaveBeenCalledTimes(3);
    for (const chamada of pedirTextoAoClaude.mock.calls) expect(chamada[1]).toEqual({ pesquisarNaWeb: true });
    expect(generateContent).not.toHaveBeenCalled();
  });

  it('as estruturadas mandam o esquema em JSON Schema e devolvem o mesmo formato', async () => {
    pedirJsonAoClaude.mockResolvedValueOnce({ margin: 12, analysis: 'ok' });
    expect(await servico.getBenchmarkProfitMargin('Varejo')).toEqual({ margin: 12, analysis: 'ok' });
    expect(pedirJsonAoClaude.mock.calls[0][1]).toEqual({
      type: 'object',
      properties: { margin: { type: 'number' }, analysis: { type: 'string' } },
      required: ['margin', 'analysis'],
      additionalProperties: false,
    });

    pedirJsonAoClaude.mockResolvedValueOnce({ recommendation: 'divisor', analysis: 'ok' });
    expect(await servico.getPricingModelRecommendation('Varejo', 'Simples', 'variado')).toEqual({ recommendation: 'divisor', analysis: 'ok' });

    const metasSugeridas = { financeiras: {}, comerciais: {}, pessoas: {} };
    pedirJsonAoClaude.mockResolvedValueOnce(metasSugeridas);
    expect(await servico.getGoalSuggestions(planData, resumo, ANOS)).toEqual(metasSugeridas);

    const okrs = { okrs: [], kpis: { financeiro: [], comercial: [], pessoas: [], operacoes: [] } };
    pedirJsonAoClaude.mockResolvedValueOnce(okrs);
    expect(await servico.getOkrKpiSuggestions(planData, metas, resumo, ANOS)).toEqual(okrs);

    const analise = { analysisText: 'ok', actionPlanItems: [] };
    pedirJsonAoClaude.mockResolvedValueOnce(analise);
    expect(await servico.generateComprehensiveStrategicAnalysis(planData, resumo, metas, ANOS)).toEqual(analise);

    expect(pedirJsonAoClaude).toHaveBeenCalledTimes(5);
    expect(generateContent).not.toHaveBeenCalled();
  });

  it('JSON inválido do Claude cai no mesmo tratamento de erro da tela', async () => {
    pedirJsonAoClaude.mockRejectedValue(new Error('A IA retornou uma resposta vazia ou inválida.'));
    await expect(servico.getBenchmarkProfitMargin('Varejo'))
      .rejects.toThrow('Falha ao buscar benchmark de margem de lucro com a IA: A IA retornou uma resposta vazia ou inválida.');
  });

  it('a análise completa não manda nenhuma das chaves no prompt', async () => {
    pedirJsonAoClaude.mockResolvedValue({ analysisText: 'ok', actionPlanItems: [] });
    await servico.generateComprehensiveStrategicAnalysis(planData, resumo, metas, ANOS);
    const prompt = String(pedirJsonAoClaude.mock.calls[0][0]);
    expect(prompt).toContain('Empresa X');
    expect(prompt).not.toContain('sk-ant-segredo');
    expect(prompt).not.toContain('kG-segredo');
  });

  it('editar imagem sem chave do Gemini dá o erro combinado', async () => {
    localStorage.removeItem('google_gemini_api_key');
    await expect(servico.editImageWithText('b64', 'image/png', 'p'))
      .rejects.toThrow('A edição de imagem usa o Gemini. Cole também uma chave do Gemini em Configurações.');
    expect(generateContent).not.toHaveBeenCalled();
  });

  it('editar imagem com chave do Gemini continua no Gemini', async () => {
    generateContent.mockResolvedValue({ candidates: [{ content: { parts: [{ inlineData: { data: 'img' } }] } }] });
    expect(await servico.editImageWithText('b64', 'image/png', 'p')).toBe('img');
    expect(pedirTextoAoClaude).not.toHaveBeenCalled();
  });
});
