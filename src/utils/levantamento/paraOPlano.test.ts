import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Goals2026, PlanData, TaxesData, MonthlyData } from '../../types';
import { MONTHS } from '../../types';
import type { Levantamento, LinhaLida } from './interpretar';
import { interpretar } from './interpretar';
import { lerXlsx } from './lerXlsx';
import { levantamentoParaOPlano, juntarNoPlano, juntarMetas, juntarImpostos } from './paraOPlano';

const ANO = 2026; // ano base do formato v1, só nos testes
const METAS_ABA = `9-metas-${ANO + 1}`;
const COLS = 'BCDEFGHIJKLM'.split('');
const meses = (valores: (number | null)[]) =>
  Object.fromEntries(valores.flatMap((v, i) => (v === null ? [] : [[COLS[i], v]])));
const doze = (v: number) => meses(Array(12).fill(v));
const soma = (m: MonthlyData | undefined) => MONTHS.reduce((s, k) => s + (m?.[k] ?? 0), 0);

type Cols = Record<string, string | number>;
function lev(abas: Record<string, { campos?: Record<string, Cols>; listas?: Record<string, Cols[]> }>): Levantamento {
  const linha = (chave: string, colunas: Cols): LinhaLida => ({
    chave,
    nome: colunas.A === undefined ? null : String(colunas.A),
    colunas,
  });
  const todas = ['1-empresa', '2-financeiro', '3-produtos-e-clientes', '4-comercial', '5-pessoas', '6-marketing', '7-caixa-e-dividas', '8-mercado', METAS_ABA];
  return {
    versao: 'PLAN-LEVANTAMENTO v1',
    anoBase: ANO,
    abas: Object.fromEntries(
      todas.map((slug) => {
        const a = abas[slug] ?? {};
        return [
          slug,
          {
            campos: Object.fromEntries(Object.entries(a.campos ?? {}).map(([k, c]) => [k, linha(k, c)])),
            listas: Object.fromEntries(Object.entries(a.listas ?? {}).map(([k, ls]) => [k, ls.map((c) => linha(k, c))])),
          },
        ];
      })
    ),
  };
}

const vazia = () => ({ values2025: {} as MonthlyData });
function planoVazio(): PlanData {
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
const metasVazias = (): Goals2026 => ({
  inflacaoPrevista: null,
  financeiras: { metaReceita: {}, metaMargemEbitda: null, metaLucroLiquido: null },
  comerciais: { metaNumClientes: {}, metaTicketMedio: null, metaTaxaConversao: null },
  pessoas: { metaHeadcount: null, metaTurnover: null, metaInvestimentoTD: null, metaRoiTreinamento: null, metaAbsenteismo: null },
  objetivosEstrategicos: { objective1: '', objective2: '', objective3: '' },
});
const impostosVazios = () => ({ regimeTributario: 'Simples Nacional', anexoSimples: '', aliquotaEfetiva: null, totalImpostos2024: 0 } as unknown as TaxesData);

const converter = (l: Levantamento, plano = planoVazio(), metas = metasVazias(), impostos = impostosVazios()) =>
  levantamentoParaOPlano(l, plano, metas, impostos);
/** Aplica do jeito que o hook aplica: plano, metas e impostos. */
const aplicar = (l: Levantamento, plano = planoVazio(), metas = metasVazias(), impostos = impostosVazios()) => {
  const r = converter(l, plano, metas, impostos);
  return { r, plano: juntarNoPlano(plano, r), metas: juntarMetas(metas, r), impostos: juntarImpostos(impostos, r) };
};

describe('aba 2: cada seção soma mês a mês numa linha do sistema', () => {
  it('Produto 1 jan = 50.000 e Produto 2 jan = 500 → receita de janeiro 50.500; folha com 6 linhas de 100 → 600', () => {
    const folha = ['salarios', 'pro-labore-dos-socios', 'encargos-inss-fgts', 'beneficios', '13o-ferias-e-rescisoes', 'prestadores-fixos-pj'];
    const { r, plano } = aplicar(
      lev({
        '2-financeiro': {
          campos: {
            'mes/receita-bruta/produto-ou-servico-1': { A: 'Consultas', B: 50000 },
            'mes/receita-bruta/produto-ou-servico-2': { A: 'Exames', B: 500 },
            ...Object.fromEntries(folha.map((k) => [`mes/folha-de-pagamento/${k}`, { B: 100 }])),
          },
        },
      })
    );
    expect(r.problemas).toEqual([]);
    expect(plano.financialSheet.receitaBruta.values2025).toEqual({ jan: 50500 });
    expect(plano.financialSheet.folhaPagamento.values2025).toEqual({ jan: 600 });
  });

  it('só jan–jun preenchidos: receita com 6 meses; jul–dez ausentes, não zero', () => {
    const { plano } = aplicar(lev({ '2-financeiro': { campos: { 'mes/receita-bruta/produto-ou-servico-1': meses([1, 2, 3, 4, 5, 6]) } } }));
    expect(plano.financialSheet.receitaBruta.values2025).toEqual({ jan: 1, fev: 2, mar: 3, abr: 4, mai: 5, jun: 6 });
  });

  it('seção vazia no arquivo: o aluguel do plano fica intocado e nada aparece na prévia', () => {
    const antes = planoVazio();
    antes.financialSheet.aluguel.values2025 = { jan: 3000 };
    const { r, plano } = aplicar(lev({ '2-financeiro': { campos: { 'mes/aluguel/aluguel': { A: 'Aluguel' } } } }), antes);
    expect(plano.financialSheet.aluguel.values2025).toEqual({ jan: 3000 });
    expect(r.previa.filter((i) => /aluguel/i.test(i.destino))).toEqual([]);
  });

  it('aluguel 3.000 no plano e 3.500 no arquivo: "tinha 3.000, vai ficar 3.500"', () => {
    const antes = planoVazio();
    antes.financialSheet.aluguel.values2025 = { jan: 3000 };
    const { r, plano } = aplicar(lev({ '2-financeiro': { campos: { 'mes/aluguel/aluguel': { B: 3500 } } } }), antes);
    expect(plano.financialSheet.aluguel.values2025).toEqual({ jan: 3500 });
    const item = r.previa.find((i) => /aluguel/i.test(i.destino))!;
    expect(item.situacao).toBe('substitui');
    expect(item.antes).toMatch(/3\.000,00/);
    expect(item.depois).toMatch(/3\.500,00/);
  });

  it('mês em branco não apaga: plano com jan–dez e arquivo só com março troca só março', () => {
    const antes = planoVazio();
    antes.financialSheet.receitaBruta.values2025 = Object.fromEntries(MONTHS.map((m) => [m, 1000]));
    const { plano } = aplicar(lev({ '2-financeiro': { campos: { 'mes/receita-bruta/produto-ou-servico-1': meses([null, null, 7000]) } } }), antes);
    expect(plano.financialSheet.receitaBruta.values2025).toEqual({ ...Object.fromEntries(MONTHS.map((m) => [m, 1000])), mar: 7000 });
  });

  it('outros custos fixos viram linhas com o nome digitado; reimportar não duplica', () => {
    const l = lev({ '2-financeiro': { campos: { 'mes/outros-custos-fixos/outro-custo-fixo-1': { A: 'Software de gestão', B: 200 } } } });
    const uma = aplicar(l).plano;
    expect(uma.financialSheet.customCustosFixos).toEqual([expect.objectContaining({ name: 'Software de gestão', values2025: { jan: 200 } })]);
    const duas = juntarNoPlano(uma, converter(l, uma));
    expect(duas.financialSheet.customCustosFixos).toEqual(uma.financialSheet.customCustosFixos);
  });

  it('"Fora da operação" não entra no orçamento: fica guardado', () => {
    const { r, plano } = aplicar(lev({ '2-financeiro': { campos: { 'mes/fora-da-operacao/retirada-de-lucros-dos-socios': { A: 'Retirada de lucros dos sócios', B: 9000 } } } }));
    expect(soma(plano.financialSheet.despesasOperacionais.values2025)).toBe(0);
    expect(r.previa).toEqual([expect.objectContaining({ situacao: 'guardado', observacao: expect.stringContaining('Retirada de lucros dos sócios') })]);
  });

  it('linhas que vieram do arquivo deixam de ser estimativa', () => {
    const antes = { ...planoVazio(), estimativaInicial: { campos: ['receitaBruta', 'cmv'] } } as PlanData;
    const { plano } = aplicar(lev({ '2-financeiro': { campos: { 'mes/receita-bruta/produto-ou-servico-1': { B: 10 } } } }), antes);
    expect(plano.estimativaInicial).toEqual({ campos: ['cmv'] });
  });
});

describe('listas somam, sem duplicar', () => {
  it('"Consulta" no portfólio e "consulta" no arquivo: atualizado, não duplicado', () => {
    const antes = planoVazio();
    antes.productPortfolio = [{ id: 'p1', name: 'Consulta', revenue2025: 100, cost2025: 40, quantitySold2025: 10 }];
    const { plano } = aplicar(lev({ '3-produtos-e-clientes': { listas: { 'lista/produtos': [{ A: 'consulta', B: 200 }, { A: 'Exame', B: 50, C: 10, D: 5 }] } } }), antes);
    expect(plano.productPortfolio).toEqual([
      { id: 'p1', name: 'Consulta', revenue2025: 200, cost2025: 40, quantitySold2025: 10 },
      expect.objectContaining({ name: 'Exame', revenue2025: 50, cost2025: 10, quantitySold2025: 5 }),
    ]);
  });

  it('acento e maiúscula não importam: "Atenção" e "atencao" são o mesmo item', () => {
    const antes = planoVazio();
    antes.productPortfolio = [{ id: 'p1', name: 'Atenção', revenue2025: 1, cost2025: null, quantitySold2025: null }];
    const { plano } = aplicar(lev({ '3-produtos-e-clientes': { listas: { 'lista/produtos': [{ A: 'atencao', B: 9 }] } } }), antes);
    expect(plano.productPortfolio).toHaveLength(1);
  });

  it('SWOT: cada coluna entra como um item ao lado do que existe; repetido não duplica', () => {
    const antes = planoVazio();
    antes.marketAnalysis.swot.strengths = '• Equipe experiente (DPE)\n• Marca forte';
    const l = lev({ '8-mercado': { listas: { 'lista/swot': [{ A: 'marca forte', B: 'Pouco caixa', C: 'Cidade crescendo' }, { A: 'Atendimento rápido', D: 'Concorrente novo' }] } } });
    const { plano } = aplicar(l, antes);
    expect(plano.marketAnalysis.swot).toMatchObject({
      strengths: '• Equipe experiente (DPE)\n• Marca forte\n• Atendimento rápido',
      strengthsImpact: 3,
      weaknesses: '• Pouco caixa',
      opportunities: '• Cidade crescendo',
      threats: '• Concorrente novo',
    });
    expect(plano.marketAnalysis.blueOcean.factors).toHaveLength(1);
  });

  it('empréstimos em aberto viram dívida de curto e longo prazo e o juro médio da dívida atual', () => {
    const { plano } = aplicar(
      lev({ '7-caixa-e-dividas': { listas: { 'lista/emprestimos': [{ A: 'Banco A', B: 10000, D: 1, E: 10 }, { A: 'Banco B', B: 30000, D: 2, E: 36 }] } } })
    );
    expect(plano.investment.financing).toMatchObject({ financiamentoCurtoPrazo: 10000, financiamentoLongoPrazo: 30000 });
    expect(plano.investment2026.jurosDividaAtualPct).toBeCloseTo(1.75, 6); // (10 mil × 1% + 30 mil × 2%) ÷ 40 mil
    expect(plano.investment2026.emprestimos).toEqual([]); // dívida antiga não é empréstimo novo do ano do plano
  });

  it('investimentos planejados entram no ano do plano com o mês entendido', () => {
    const { plano } = aplicar(
      lev({ '7-caixa-e-dividas': { listas: { 'lista/investimentos-planejados': [{ A: 'Forno novo', B: 25000, C: 'Março', D: 10 }, { A: 'Site', B: 5000, C: 'quando der' }] } } })
    );
    expect(plano.investment2026.investimentos).toEqual([
      expect.objectContaining({ descricao: 'Forno novo', valor: 25000, mes: 'mar', vidaUtilAnos: 10 }),
      expect.objectContaining({ descricao: 'Site', valor: 5000, mes: null, vidaUtilAnos: null }),
    ]);
  });

  it('setores e contratações viram o plano de contratações por departamento', () => {
    const antes = planoVazio();
    antes.hiringProjection = [{ id: 'h1', department: 'Comercial', currentHeadcount: 1, newHires: 0, avgAnnualCost: 30000, mesEntrada: 'jan' }];
    const { plano } = aplicar(
      lev({
        '5-pessoas': { listas: { 'lista/setores': [{ A: 'comercial', B: 3, C: 9000 }, { A: 'Produção', B: 4 }] } },
        [METAS_ABA]: { listas: { 'lista/contratacoes': [{ A: 'Vendedor', B: 'Comercial', C: 2, D: 'abril', E: 3500 }, { A: 'Analista', B: 'Financeiro', C: 1, D: 'jun', E: 4000 }] } },
      }),
      antes
    );
    expect(plano.hiringProjection).toEqual([
      { id: 'h1', department: 'Comercial', currentHeadcount: 3, newHires: 2, avgAnnualCost: 36000, mesEntrada: 'abr' },
      expect.objectContaining({ department: 'Produção', currentHeadcount: 4, newHires: 0 }),
      expect.objectContaining({ department: 'Financeiro', currentHeadcount: 0, newHires: 1, avgAnnualCost: 48000, mesEntrada: 'jun' }),
    ]);
  });
});

describe('metas, impostos e o resto', () => {
  it('meta de 1.500.000 com a aba 2 preenchida: 12 meses somando 1.500.000 no desenho da receita do ano base', () => {
    const receita = [100, 100, 100, 100, 100, 100, 100, 100, 100, 100, 200, 300];
    const { metas } = aplicar(
      lev({
        '2-financeiro': { campos: { 'mes/receita-bruta/produto-ou-servico-1': meses(receita) } },
        [METAS_ABA]: { campos: { 'campo/quanto-quer-faturar-em-ano-plano-r': { B: 1500000 } } },
      })
    );
    expect(soma(metas.financeiras.metaReceita)).toBeCloseTo(1500000, 4);
    expect(metas.financeiras.metaReceita.dez! / metas.financeiras.metaReceita.jan!).toBeCloseTo(3, 6);
  });

  it('aba 1: perfil e impostos; MEI entra como Simples; CNPJ digitado como número mantém os zeros', () => {
    const { plano, impostos, r } = aplicar(
      lev({
        '1-empresa': {
          campos: {
            'campo/nome-da-empresa': { B: 'Clínica Sorriso' },
            'campo/cnpj': { B: 1234567000190 },
            'campo/regime-tributario': { B: 'MEI' },
            'campo/anexo-do-simples': { B: 'Não se aplica' },
            'campo/aliquota-media-sobre-a-venda-em-ano-base': { B: 6.5 },
            'campo/total-de-impostos-pagos-em-ano-anterior-r': { B: 42000 },
            'campo/horas-de-funcionamento-por-dia': { A: 'Horas de funcionamento por dia', B: 9 },
          },
        },
      })
    );
    expect(plano.companyProfile).toMatchObject({ name: 'Clínica Sorriso', cnpj: '01234567000190' });
    expect(impostos).toMatchObject({ regimeTributario: 'Simples Nacional', anexoSimples: '', aliquotaEfetiva: 6.5, totalImpostos2024: 42000 });
    expect(r.previa.find((i) => i.situacao === 'guardado')?.observacao).toMatch(/Horas de funcionamento por dia/);
  });

  it('texto em campo de número vira problema e não é gravado', () => {
    const { r, impostos } = aplicar(lev({ '1-empresa': { campos: { 'campo/aliquota-media-sobre-a-venda-em-ano-base': { A: 'Alíquota', B: 'uns 6%' } } } }));
    expect(impostos.aliquotaEfetiva).toBeNull();
    expect(r.problemas).toEqual([expect.objectContaining({ gravidade: 'aviso', aba: '1-empresa' })]);
  });

  it('aluno que preencheu só a aba 2: nada mais muda no plano, nas metas e nos impostos', () => {
    const antes = planoVazio();
    antes.companyProfile.name = 'Já tinha nome';
    const { r, plano, metas, impostos } = aplicar(lev({ '2-financeiro': { campos: { 'mes/receita-bruta/produto-ou-servico-1': { B: 10 } } } }), antes);
    expect(r.goals2026).toEqual({});
    expect(r.impostos).toEqual({});
    expect(metas).toEqual(metasVazias());
    expect(impostos).toEqual(impostosVazios());
    const { financialSheet: _a, estimativaInicial: _b, ...restoDepois } = plano;
    const { financialSheet: _c, estimativaInicial: _d, ...restoAntes } = antes;
    expect(restoDepois).toEqual(restoAntes);
  });

  it('reimportar o mesmo arquivo não muda nada da segunda vez', async () => {
    const b = readFileSync(join(__dirname, '__fixtures__', 'levantamento-preenchido.xlsx'));
    const { levantamento } = interpretar(await lerXlsx(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer), ANO);
    const um = aplicar(levantamento!);
    const r2 = converter(levantamento!, um.plano, um.metas, um.impostos);
    expect(juntarNoPlano(um.plano, r2)).toEqual(um.plano);
    expect(juntarMetas(um.metas, r2)).toEqual(um.metas);
    expect(juntarImpostos(um.impostos, r2)).toEqual(um.impostos);
    expect(r2.previa.filter((i) => i.situacao === 'novo' || i.situacao === 'substitui')).toEqual([]);
  });
});

describe('o arquivo de exemplo inteiro', () => {
  it('resumo do ano, preenchimento por aba e o que fica guardado', async () => {
    const b = readFileSync(join(__dirname, '__fixtures__', 'levantamento-preenchido.xlsx'));
    const { levantamento } = interpretar(await lerXlsx(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer), ANO);
    const esperado = JSON.parse(readFileSync(join(__dirname, '__fixtures__', 'levantamento-preenchido.esperado.json'), 'utf8'));
    const fin: Record<string, Record<string, number | string>> = esperado.abas['2-financeiro'];
    const somaSecoes = (...prefixos: string[]) =>
      Object.entries(fin)
        .filter(([k]) => prefixos.some((p) => k.startsWith(p)))
        .reduce((s, [, cols]) => s + COLS.reduce((t, c) => t + Number(cols[c] ?? 0), 0), 0);
    const receita = somaSecoes('mes/receita-bruta/');
    const impostos = somaSecoes('mes/impostos-sobre-a-venda/');
    const variaveis = somaSecoes('mes/custo-do-que-foi-vendido/', 'mes/comissoes-e-taxas/', 'mes/fretes/');
    const fixos = somaSecoes('mes/folha-de-pagamento/', 'mes/aluguel/', 'mes/despesas-operacionais/', 'mes/marketing/', 'mes/administrativo/', 'mes/outros-custos-fixos/');

    const r = converter(levantamento!);
    expect(r.problemas).toEqual([]);
    expect(r.resumoDoAno!.receita).toBeCloseTo(receita, 2);
    expect(r.resumoDoAno!.impostos).toBeCloseTo(impostos, 2);
    expect(r.resumoDoAno!.custosVariaveis).toBeCloseTo(variaveis, 2);
    expect(r.resumoDoAno!.custosFixos).toBeCloseTo(fixos, 2);
    expect(r.resumoDoAno!.resultado).toBeCloseTo(receita - impostos - variaveis - fixos, 2);
    expect(r.resumoPorAba).toHaveLength(9);
    r.resumoPorAba.forEach((a) => expect(a.preenchidos).toBe(a.total));
    expect(r.previa.filter((i) => i.situacao === 'guardado').length).toBeGreaterThanOrEqual(5);
    expect(r.previa.every((i) => i.situacao !== 'igual')).toBe(true);
    const { plano } = aplicar(levantamento!);
    expect(plano.financialSheet.receitaBruta.values2025.jan).toBeCloseTo(3093 + 3108 + 3123 + 3138 + 3153 + 3168, 2);
    expect(plano.productPortfolio).toHaveLength(15);
    expect(plano.commercialPlanning.demandPlanning.channels).toHaveLength(8);
  });

  it('arquivo vazio: nenhum destino, resumo do ano ausente', () => {
    const r = converter(lev({}));
    expect(r.previa).toEqual([]);
    expect(r.resumoDoAno).toBeNull();
    expect(r.resumoPorAba.every((a) => a.preenchidos === 0)).toBe(true);
  });
});
