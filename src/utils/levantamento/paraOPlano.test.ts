import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { PlanData, MonthlyData } from '../../types';
import { planoVazio, metasVazias, impostosVazios } from './planoVazio.test.apoio';
import { MONTHS } from '../../types';
import type { Levantamento, LinhaLida } from './interpretar';
import { interpretar } from './interpretar';
import { lerXlsx } from './lerXlsx';
import { levantamentoParaOPlano, juntarNoPlano, juntarMetas, juntarImpostos, juntarAbasGuardadas } from './paraOPlano';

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


const converter = (l: Levantamento, plano = planoVazio(), metas = metasVazias(), impostos = impostosVazios()) =>
  levantamentoParaOPlano(l, plano, metas, impostos);
/** Aplica do jeito que o hook aplica: plano, metas e impostos. */
const aplicar = (l: Levantamento, plano = planoVazio(), metas = metasVazias(), impostos = impostosVazios()) => {
  const r = converter(l, plano, metas, impostos);
  return { r, plano: juntarNoPlano(plano, r), metas: juntarMetas(metas, r), impostos: juntarImpostos(impostos, r) };
};

describe('aba 1: sobre a empresa preenche o perfil só onde está vazio', () => {
  const sobre = lev({
    '1-empresa': {
      campos: {
        'campo/tipo-de-negocio': { A: 'Tipo de negócio', B: 'Comércio' },
        'campo/cidade-e-estado': { A: 'Cidade e estado', B: 'Canela/RS' },
        'campo/vende-para': { A: 'Vende para', B: 'Consumidor final' },
        'campo/como-o-cliente-compra': { A: 'Como o cliente compra', B: 'Venda avulsa' },
        'campo/capacidade-maxima-por-mes': { A: 'Capacidade máxima por mês', B: '400 atendimentos' },
        'campo/meses-mais-fortes-do-ano': { A: 'Meses mais fortes do ano', B: 'Julho e dezembro' },
        'campo/meses-mais-fracos-do-ano': { A: 'Meses mais fracos do ano', B: 'Março' },
      },
    },
  });

  it('perfil vazio: os seis campos entram e aparecem na prévia como novos', () => {
    const { r, plano } = aplicar(sobre);
    expect(plano.companyProfile).toMatchObject({
      tipoDeNegocio: 'Comércio', cidade: 'Canela/RS', paraQuemVende: 'Consumidor final', comoOClienteCompra: 'Venda avulsa',
      capacidade: '400 atendimentos', sazonalidade: 'Meses mais fortes: Julho e dezembro. Meses mais fracos: Março.',
    });
    const cidade = r.previa.find((i) => i.destino === 'Configurações › Cidade');
    expect(cidade).toMatchObject({ situacao: 'novo', depois: 'Canela/RS' });
    expect(r.previa.find((i) => i.destino === 'Configurações › Sazonalidade')).toBeTruthy();
    // o que foi para o perfil não fica também como "guardado"
    expect(r.previa.filter((i) => i.situacao === 'guardado').map((i) => i.observacao ?? '').join(' ')).not.toMatch(/Cidade e estado/);
  });

  it('campo já preenchido no perfil fica como estava; os vazios entram', () => {
    const antes = planoVazio();
    antes.companyProfile.cidade = 'Gramado';
    const { r, plano } = aplicar(sobre, antes);
    expect(plano.companyProfile.cidade).toBe('Gramado');
    expect(plano.companyProfile.tipoDeNegocio).toBe('Comércio');
    expect(r.previa.find((i) => i.destino === 'Configurações › Cidade')).toBeUndefined();
  });

  it('cidade escrita em Configurações depois da prévia não é sobrescrita ao juntar', () => {
    const r = converter(sobre);
    const depois = planoVazio();
    depois.companyProfile.cidade = 'Gramado';
    expect(juntarNoPlano(depois, r).companyProfile.cidade).toBe('Gramado');
    expect(juntarNoPlano(depois, r).companyProfile.tipoDeNegocio).toBe('Comércio');
  });

  it('só os meses fracos: a sazonalidade diz só isso', () => {
    const { plano } = aplicar(lev({ '1-empresa': { campos: { 'campo/meses-mais-fracos-do-ano': { B: 'Março' } } } }));
    expect(plano.companyProfile.sazonalidade).toBe('Meses mais fracos: Março.');
  });

  it('planilha sem esses campos: o perfil não ganha nada', () => {
    const { plano } = aplicar(lev({ '1-empresa': { campos: { 'campo/nome-da-empresa': { B: 'X' } } } }));
    expect(plano.companyProfile).not.toHaveProperty('cidade');
    expect(plano.companyProfile).not.toHaveProperty('sazonalidade');
  });
});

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
    // estimativa já confirmada (null): doze meses iguais seriam lidos como a estimativa das boas-vindas
    const antes = { ...planoVazio(), estimativaInicial: null } as PlanData;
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
    // o gerador põe números sintéticos (13.776) na coluna de juros ao mês: fora da faixa de percentual, não entram
    expect(r.problemas).toHaveLength(6);
    expect(r.problemas.every((p) => /Empréstimos › .*coluna D: .* está fora do que cabe aqui/.test(p.mensagem))).toBe(true);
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
    // os canais da aba 4 ficam só guardados
    expect(plano.commercialPlanning.demandPlanning.channels).toHaveLength(0);
  });

  it('arquivo vazio: nenhum destino, resumo do ano ausente', () => {
    const r = converter(lev({}));
    expect(r.previa).toEqual([]);
    expect(r.resumoDoAno).toBeNull();
    expect(r.resumoPorAba.every((a) => a.preenchidos === 0)).toBe(true);
  });
});

describe('revisão de segurança: faixas de cada número', () => {
  it('percentual fora de -100 a 1000, prazo fora de 0 a 3650 dias e contagem quebrada ou negativa: avisa e não grava', () => {
    const { r, impostos, plano, metas } = aplicar(lev({
      '1-empresa': { campos: { 'campo/aliquota-media-sobre-a-venda-em-ano-base': { B: 5000 } } },
      '7-caixa-e-dividas': { campos: { 'campo/prazo-medio-de-recebimento-dias': { B: 4000 }, 'campo/prazo-medio-de-pagamento-dias': { B: 30 } } },
      '8-mercado': { campos: { 'campo/o-mercado-deve-crescer-ou-cair-em-ano-plano': { B: -150 }, 'campo/no-de-concorrentes-diretos': { B: 2.5 } } },
      [METAS_ABA]: { campos: { 'campo/inflacao-que-voce-espera-para-ano-plano': { B: 4.5 } } },
    }));
    expect(impostos.aliquotaEfetiva).toBeNull();
    expect(plano.investment.workingCapital.prazoMedioRecebimento).toBeNull();
    expect(plano.investment.workingCapital.prazoMedioPagamento).toBe(30);
    expect(plano.marketAnalysis.marketCompetition.taxaCrescimentoMercado).not.toBe(-150);
    expect(plano.marketAnalysis.marketCompetition.numConcorrentesDiretos).not.toBe(2.5);
    expect(metas.inflacaoPrevista).toBe(4.5);
    expect(r.problemas).toHaveLength(4);
    expect(r.problemas.every((p) => p.gravidade === 'aviso' && /Esse valor não entra/.test(p.mensagem))).toBe(true);
  });

  it('contratações: quantidade negativa ou quebrada não entra', () => {
    const antes = planoVazio();
    antes.hiringProjection = [{ id: 'h1', department: 'Comercial', currentHeadcount: 1, newHires: 2, avgAnnualCost: 30000, mesEntrada: 'mar' }];
    const { plano, r } = aplicar(lev({ [METAS_ABA]: { listas: { 'lista/contratacoes': [{ A: 'Vendedor', B: 'Comercial', C: 1.5 }] } } }), antes);
    expect(plano.hiringProjection[0].newHires).toBe(2);
    expect(r.problemas).toHaveLength(1);
  });

  it('soma de seção acima do limite mensal: o mês não entra', () => {
    const { plano, r } = aplicar(lev({ '2-financeiro': { campos: {
      'mes/receita-bruta/produto-ou-servico-1': { B: 9e11, C: 10 },
      'mes/receita-bruta/produto-ou-servico-2': { B: 9e11 },
    } } }));
    expect(plano.financialSheet.receitaBruta.values2025).toEqual({ fev: 10 });
    expect(r.problemas).toHaveLength(1);
  });

  it('CNPJ numérico só inteiro de até 14 dígitos; nome e ramo cortados em 120 caracteres', () => {
    const longo = 'N'.repeat(300);
    const { plano, r } = aplicar(lev({ '1-empresa': { campos: {
      'campo/nome-da-empresa': { B: longo }, 'campo/ramo-de-atividade': { B: longo }, 'campo/cnpj': { B: 1234.5 },
    } } }));
    expect(plano.companyProfile.name).toHaveLength(120);
    expect(plano.companyProfile.industry).toHaveLength(120);
    expect(plano.companyProfile.cnpj).toBe(planoVazio().companyProfile.cnpj);
    expect(r.problemas).toHaveLength(1);
    const grande = aplicar(lev({ '1-empresa': { campos: { 'campo/cnpj': { B: 1e15 } } } }));
    expect(grande.plano.companyProfile.cnpj).toBe(planoVazio().companyProfile.cnpj);
    const certo = aplicar(lev({ '1-empresa': { campos: { 'campo/cnpj': { B: 99999999999999 } } } }));
    expect(certo.plano.companyProfile.cnpj).toBe('99999999999999');
  });
});

describe('revisão: o que a primeira versão errava', () => {
  it('SWOT: "Marca forte (regional)" e item com quebra de linha, importados duas vezes, ficam uma vez', () => {
    const l = lev({ '8-mercado': { listas: { 'lista/swot': [{ A: 'Marca forte (regional)' }, { A: 'Atendimento\nrápido' }] } } });
    const um = aplicar(l).plano;
    expect(um.marketAnalysis.swot.strengths).toBe('• Marca forte (regional)\n• Atendimento rápido');
    const dois = juntarNoPlano(um, converter(l, um));
    expect(dois.marketAnalysis.swot.strengths).toBe(um.marketAnalysis.swot.strengths);
  });

  it('linha que ainda é estimativa das boas-vindas: os meses em branco não herdam o estimado e a marca sai', () => {
    const antes = { ...planoVazio(), estimativaInicial: { campos: ['receitaBruta', 'cmv'] } } as PlanData;
    antes.financialSheet.receitaBruta.values2025 = Object.fromEntries(MONTHS.map((m) => [m, 1000]));
    antes.financialSheet.cmv.values2025 = Object.fromEntries(MONTHS.map((m) => [m, 600]));
    antes.financialSheet.aluguel.values2025 = Object.fromEntries(MONTHS.map((m) => [m, 300]));
    const { r, plano } = aplicar(
      lev({ '2-financeiro': { campos: {
        'mes/receita-bruta/produto-ou-servico-1': meses([1, 2, 3, 4, 5, 6]),
        'mes/aluguel/aluguel': meses([500, 500, 500, 500, 500, 500]),
      } } }),
      antes
    );
    expect(plano.financialSheet.receitaBruta.values2025).toEqual({ jan: 1, fev: 2, mar: 3, abr: 4, mai: 5, jun: 6 });
    expect(plano.estimativaInicial).toEqual({ campos: ['cmv'] });
    // aluguel não era estimativa: os meses em branco continuam como estavam
    expect(plano.financialSheet.aluguel.values2025).toEqual({ ...Object.fromEntries(MONTHS.map((m) => [m, 300])), jan: 500, fev: 500, mar: 500, abr: 500, mai: 500, jun: 500 });
    expect(r.previa.find((i) => /Receita bruta/.test(i.destino))!.observacao).toMatch(/6 de 12 meses; os outros ficam vazios/);
    expect(r.previa.find((i) => /Aluguel/.test(i.destino))!.observacao).toMatch(/6 de 12 meses; os outros 6 continuam como estavam/);
  });

  it('canais da aba 4 ficam só guardados: a ponte e a verba de marketing não mudam', async () => {
    const { entradaDaPonte, verbaDeMarketingDosCanais } = await import('../calculos/orcamentoPelaMeta');
    const antes = planoVazio();
    const { r, plano, metas } = aplicar(
      lev({ '4-comercial': { listas: { 'lista/canais': [{ A: 'Instagram', B: 1000, C: 50, D: 10, E: 30000 }] } } }),
      antes
    );
    expect(plano.commercialPlanning).toEqual(antes.commercialPlanning);
    expect(entradaDaPonte({ planData: plano, goals2026: metas })).toEqual(entradaDaPonte({ planData: antes, goals2026: metasVazias() }));
    expect(verbaDeMarketingDosCanais(plano)).toBe(verbaDeMarketingDosCanais(antes));
    const item = r.previa.find((i) => i.aba === '4-comercial' && i.situacao === 'guardado')!;
    expect(item.observacao).toMatch(`histórico de ${ANO}; servirá de referência no planejamento comercial`);
  });

  it('contratação com quantidade em branco ou texto não zera: Comercial continua com 2', () => {
    const antes = planoVazio();
    antes.hiringProjection = [{ id: 'h1', department: 'Comercial', currentHeadcount: 1, newHires: 2, avgAnnualCost: 30000, mesEntrada: 'mar' }];
    for (const qtd of [undefined, 'alguns']) {
      const linha: Cols = { A: 'Vendedor', B: 'Comercial', D: 'abril' };
      if (qtd !== undefined) linha.C = qtd;
      const { plano } = aplicar(lev({ [METAS_ABA]: { listas: { 'lista/contratacoes': [linha] } } }), antes);
      expect(plano.hiringProjection[0].newHires).toBe(2);
    }
  });

  it('Lucro Presumido: a alíquota fica guardada, não vai para o orçamento, e a prévia explica', () => {
    const { impostos, r } = aplicar(lev({ '1-empresa': { campos: {
      'campo/regime-tributario': { B: 'Lucro Presumido' },
      'campo/aliquota-media-sobre-a-venda-em-ano-base': { B: 11.33 },
    } } }));
    expect(impostos.regimeTributario).toBe('Lucro Presumido');
    expect(impostos.aliquotaEfetiva).toBe(impostosVazios().aliquotaEfetiva);
    expect(r.previa.some((i) => i.observacao?.includes('No Lucro Presumido a alíquota não é aplicada sozinha: informe-a na tela de Impostos, onde o IRPJ e a CSLL são tratados.'))).toBe(true);
    // Simples segue gravando
    const simples = aplicar(lev({ '1-empresa': { campos: { 'campo/regime-tributario': { B: 'Simples Nacional' }, 'campo/aliquota-media-sobre-a-venda-em-ano-base': { B: 6 } } } }));
    expect(simples.impostos.aliquotaEfetiva).toBe(6);
  });

  it('outro custo fixo renomeado ("Outro custo fixo 1" → "Seguro") continua um item só, pela chave da linha', () => {
    const chave = 'mes/outros-custos-fixos/outro-custo-fixo-1';
    const um = aplicar(lev({ '2-financeiro': { campos: { [chave]: { A: 'Outro custo fixo 1', ...doze(500) } } } })).plano;
    const l2 = lev({ '2-financeiro': { campos: { [chave]: { A: 'Seguro', ...doze(500) } } } });
    const dois = juntarNoPlano(um, converter(l2, um));
    expect(dois.financialSheet.customCustosFixos).toHaveLength(1);
    expect(dois.financialSheet.customCustosFixos[0]).toMatchObject({ name: 'Seguro', values2025: Object.fromEntries(MONTHS.map((m) => [m, 500])) });
  });

  it('duas linhas de outro custo fixo com o mesmo nome no mesmo arquivo somam mês a mês', () => {
    const { plano } = aplicar(lev({ '2-financeiro': { campos: {
      'mes/outros-custos-fixos/outro-custo-fixo-1': { A: 'Seguro', B: 100 },
      'mes/outros-custos-fixos/outro-custo-fixo-2': { A: 'seguro', B: 50, C: 10 },
    } } }));
    expect(plano.financialSheet.customCustosFixos).toEqual([expect.objectContaining({ name: 'Seguro', values2025: { jan: 150, fev: 10 } })]);
  });

  it('o guardado junta por aba, chave e coluna: abas 1, 2 e 7 e depois só a 5 → as quatro continuam', () => {
    const primeiro = lev({
      '1-empresa': { campos: { 'campo/nome-da-empresa': { A: 'Nome', B: 'Clínica' } } },
      '2-financeiro': { campos: { 'mes/aluguel/aluguel': { A: 'Aluguel', B: 100, C: 100 } } },
      '7-caixa-e-dividas': { listas: { 'lista/emprestimos': [{ A: 'Banco A', B: 1000 }] } },
    }).abas;
    const segundo = lev({
      '2-financeiro': { campos: { 'mes/aluguel/aluguel': { A: 'Aluguel', C: 200 } } },
      '5-pessoas': { listas: { 'lista/setores': [{ A: 'Produção', B: 4 }] } },
      '7-caixa-e-dividas': { listas: { 'lista/emprestimos': [{ A: 'banco a', D: 2 }, { A: 'Banco B', B: 5 }] } },
    }).abas;
    const junto = juntarAbasGuardadas(primeiro, segundo);
    expect(junto['1-empresa'].campos['campo/nome-da-empresa'].colunas.B).toBe('Clínica');
    expect(junto['2-financeiro'].campos['mes/aluguel/aluguel'].colunas).toEqual({ A: 'Aluguel', B: 100, C: 200 });
    expect(junto['5-pessoas'].listas['lista/setores']).toHaveLength(1);
    expect(junto['7-caixa-e-dividas'].listas['lista/emprestimos'].map((l) => l.colunas)).toEqual([{ A: 'banco a', B: 1000, D: 2 }, { A: 'Banco B', B: 5 }]);
    // o mesmo arquivo de novo não muda nada
    expect(juntarAbasGuardadas(junto, segundo)).toEqual(junto);
  });

  it('valor novo 0 aparece na prévia: "vai ficar 0" e "R$ 0,00"', () => {
    const antes = planoVazio();
    antes.investment.workingCapital.prazoMedioEstocagem = 30;
    antes.investment.financing.saldoCaixaFinal2025 = 5000;
    const { r } = aplicar(lev({ '7-caixa-e-dividas': { campos: {
      'campo/prazo-medio-de-estoque-dias': { B: 0 },
      'campo/dinheiro-em-caixa-e-bancos-r': { B: 0 },
    } } }), antes);
    const estoque = r.previa.find((i) => /estoque/.test(i.destino))!;
    expect(estoque).toMatchObject({ situacao: 'substitui', depois: '0' });
    const caixa = r.previa.find((i) => /Saldo de caixa/.test(i.destino))!;
    expect(caixa.depois).toMatch(/R\$\s0,00/);
  });
});
