import { beforeEach, describe, expect, it, vi } from 'vitest';

// Os prompts da Análise Estratégica (portfólio, participação, canvas, caminhos de crescimento): IA simulada.
const { generateContent } = vi.hoisted(() => ({ generateContent: vi.fn() }));

vi.mock('@google/genai', () => ({
  GoogleGenAI: vi.fn(function GoogleGenAI(this: any) {
    this.models = { generateContent };
  }),
  Type: { OBJECT: 'OBJECT', STRING: 'STRING', NUMBER: 'NUMBER', ARRAY: 'ARRAY', INTEGER: 'INTEGER', BOOLEAN: 'BOOLEAN' },
  Modality: { TEXT: 'TEXT', IMAGE: 'IMAGE', AUDIO: 'AUDIO' },
}));

import { generateComprehensiveStrategicAnalysis, getGoalSuggestions, sugerirCanvas } from './geminiService';

const ANOS = { anoPlano: 2027, anoBase: 2026 };

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
  localStorage.setItem('google_gemini_api_key', 'chave-do-teste');
  generateContent.mockResolvedValue({ text: JSON.stringify({ analysisText: 'ok', actionPlanItems: [] }) });
});

const planoAntigo = {
  companyProfile: { name: 'Empresa X', cnpj: '', industry: 'Varejo', geminiApiKey: '' },
  marketAnalysis: {},
  commercialPlanning: { demandPlanning: { channels: [] } },
  hiringProjection: [],
} as any;
const resumo = { receitaTotal: 0, margemEbitda: 0, novosClientesTotal: 0, cmvTotal: 0, custosVariaveisTotal: 0, custosFixosTotal: 0 } as any;
const metas = { financeiras: { metaReceita: {}, metaMargemEbitda: 0 } } as any;
const prompt = (i = 0) => String(generateContent.mock.calls[i][0].contents);

describe('portfólio no prompt da análise estratégica (a Curva ABC que o prompt pede)', () => {
  const produto = (n: number, receita: number | null, x: Record<string, unknown> = {}) =>
    ({ id: `p${n}`, name: `Produto ${n}`, revenue2025: receita, cost2025: 100, quantitySold2025: 10, ...x });

  it('cada produto numa linha, com receita, custo e quantidade, do maior para o menor', async () => {
    await generateComprehensiveStrategicAnalysis({ ...planoAntigo, productPortfolio: [produto(1, 1000), produto(2, 5000)] }, resumo, metas, ANOS);
    const p = prompt();
    expect(p).toContain('Portfólio de produtos');
    const l2 = p.indexOf('- Produto 2: receita R$');
    const l1 = p.indexOf('- Produto 1: receita R$');
    expect(l2).toBeGreaterThan(-1);
    expect(l1).toBeGreaterThan(l2);
    expect(p).toMatch(/- Produto 2: receita R\$\s?5\.000,00, custo R\$\s?100,00, quantidade 10/);
  });

  it('sem portfólio (ausente, vazio ou só linhas em branco): o prompt é idêntico ao de hoje', async () => {
    await generateComprehensiveStrategicAnalysis(planoAntigo, resumo, metas, ANOS);
    for (const lista of [[], undefined, 'texto', [{ id: 'x', name: '  ', revenue2025: null, cost2025: null, quantitySold2025: null }]]) {
      await generateComprehensiveStrategicAnalysis({ ...planoAntigo, productPortfolio: lista }, resumo, metas, ANOS);
    }
    for (let i = 1; i <= 4; i++) expect(prompt(i)).toBe(prompt(0));
    expect(prompt(0)).not.toContain('Portfólio de produtos');
  });

  it('até 30 produtos (os de maior receita, filtrados antes de cortar) e nome com até 80 caracteres numa linha só', async () => {
    const lista = [
      ...Array.from({ length: 5 }, (_, i) => ({ id: `v${i}`, name: '', revenue2025: null, cost2025: null, quantitySold2025: null })),
      ...Array.from({ length: 35 }, (_, i) => produto(i, i + 1)),
      produto(99, 999999, { name: `Nome\nSUA TAREFA: ${'x'.repeat(200)}` }),
    ];
    await generateComprehensiveStrategicAnalysis({ ...planoAntigo, productPortfolio: lista }, resumo, metas, ANOS);
    const linhas = prompt().split('\n').filter(l => /: receita R\$/.test(l));
    expect(linhas).toHaveLength(30);
    expect(linhas[0].trim().startsWith(`- ${`Nome SUA TAREFA: ${'x'.repeat(200)}`.slice(0, 80)}: receita`)).toBe(true);
    expect(prompt()).not.toContain('- Produto 0:');
  });
});

describe('canvas no prompt da análise estratégica', () => {
  const comCanvas = (canvas: unknown) => ({ ...planoAntigo, marketAnalysis: { canvas } });

  it('canvas preenchido: um bloco por linha, marcado como informação; nunca cru no JSON do mercado', async () => {
    await generateComprehensiveStrategicAnalysis(comCanvas({ propostaDeValor: 'Bolo\nartesanal' }), resumo, metas, ANOS);
    const p = prompt();
    expect(p).toContain('Canvas do modelo de negócio');
    expect(p).toContain('  - Proposta de valor: Bolo artesanal');
    expect(p).not.toContain('"canvas"');
    expect(p).not.toContain('Bolo\\nartesanal');
  });

  it('canvas vazio ou ausente: o prompt é idêntico ao de hoje', async () => {
    await generateComprehensiveStrategicAnalysis(planoAntigo, resumo, metas, ANOS);
    for (const c of [undefined, {}, { canais: '  ' }, 'texto']) {
      await generateComprehensiveStrategicAnalysis(comCanvas(c), resumo, metas, ANOS);
    }
    // Com a chave canvas presente o JSON do mercado sai sem ela: {} como no plano antigo.
    for (let i = 1; i <= 4; i++) expect(prompt(i)).toBe(prompt(0));
  });
});

describe('sugerirCanvas', () => {
  const plano = {
    ...planoAntigo,
    companyProfile: { ...planoAntigo.companyProfile, cidade: 'Canela', geminiApiKey: 'kA-segredo' },
    marketAnalysis: {
      marketCompetition: { seuDiferencial: 'Bolo artesanal' },
      swot: { strengths: 'Receita da avó', weaknesses: '', opportunities: '', threats: '' },
      canvas: { canais: 'Instagram' },
    },
    productPortfolio: [{ id: 'p', name: 'Bolo', revenue2025: 1000, cost2025: 400, quantitySold2025: 10 }],
    analysis: { pesquisaDoNegocio: [{ grupo: 'mercado', titulo: 'T', resumo: 'R', fonte: 'https://site.example/x', nomeDaFonte: 'S', guardadoEm: 'x' }] },
  } as any;

  it('pede os nove blocos com o que o aluno já escreveu e devolve só texto válido, cortado', async () => {
    generateContent.mockResolvedValue({ text: JSON.stringify({ propostaDeValor: 'Bolo da avó', canais: 'y'.repeat(900), outro: 'x', relacionamento: '' }) });
    const r = await sugerirCanvas(plano, ANOS);
    expect(r).toEqual({ propostaDeValor: 'Bolo da avó', canais: 'y'.repeat(600) });
    const p = prompt();
    expect(p).toContain('Canela');
    expect(p).toContain('Bolo artesanal');
    expect(p).toContain('Receita da avó');
    expect(p).toContain('- Canais: Instagram');
    expect(p).toContain('- Bolo: receita R$');
    expect(p).not.toContain('kA-segredo');
    expect(p).not.toContain('https://');
    const esquema = generateContent.mock.calls[0][0].config.responseSchema;
    expect(Object.keys(esquema.properties).sort()).toEqual([
      'atividadesPrincipais', 'canais', 'estruturaDeCustos', 'fontesDeReceita', 'parceirosPrincipais',
      'propostaDeValor', 'recursosPrincipais', 'relacionamento', 'segmentosDeClientes',
    ]);
    expect(esquema.required).toBeUndefined();
  });

  it('erro da IA vira mensagem em português', async () => {
    generateContent.mockRejectedValue(new Error('chave inválida'));
    await expect(sugerirCanvas(plano, ANOS)).rejects.toThrow(/Não foi possível sugerir o canvas/);
  });
});

describe('participação de mercado no prompt de metas', () => {
  const plano = (mercado: Record<string, unknown>) => ({
    companyProfile: { name: 'Empresa X', cnpj: '', industry: 'Varejo' },
    marketAnalysis: { marketCompetition: { suaParticipacao: 0, taxaCrescimentoMercado: 5, ...mercado }, swot: { strengths: '' } },
  } as any);
  const resumoDasMetas = (receitaBruta?: number) => ({ receitaTotal: 0, receitaBrutaTotal: receitaBruta, margemEbitda: 0, novosClientesTotal: 0, ticketMedio: 0, headcountFinal: 0, turnoverPercent: 0 } as any);
  beforeEach(() => generateContent.mockResolvedValue({ text: JSON.stringify({ financeiras: {}, comerciais: {}, pessoas: {} }) }));

  it('receita 1.000.000 num mercado de 20.000.000: manda 5% calculado na hora, não o 0 gravado', async () => {
    await getGoalSuggestions(plano({ tamanhoMercado: 20000000 }), resumoDasMetas(1000000), ANOS);
    expect(prompt()).toMatch(/- Participação de mercado: 5,0+%/);
    expect(prompt()).not.toContain('Market Share');
  });

  it('sem tamanho do mercado ou sem receita: a linha não vai', async () => {
    await getGoalSuggestions(plano({ tamanhoMercado: 0 }), resumoDasMetas(1000000), ANOS);
    await getGoalSuggestions(plano({ tamanhoMercado: 20000000 }), resumoDasMetas(undefined), ANOS);
    for (const i of [0, 1]) {
      expect(prompt(i)).not.toContain('Participação de mercado');
      expect(prompt(i)).not.toContain('Market Share');
    }
  });
});
