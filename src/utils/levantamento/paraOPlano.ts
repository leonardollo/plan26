/**
 * Do levantamento lido para o plano: função pura, como `importarDoDiagnostico`.
 *
 * Regras (do plano de 2026-12-03):
 * - em branco não apaga: mês ou campo vazio no arquivo nunca zera nem troca o que está no plano;
 * - preenchido substitui o campo (no caso das linhas mensais, mês a mês);
 * - listas somam: item com o mesmo nome (sem diferenciar maiúsculas e acentos) é atualizado, não duplicado.
 *
 * O resultado traz só o que o arquivo trouxe (`patch`, `goals2026`, `impostos`, `extras`). Quem junta isso
 * ao plano são `juntarNoPlano`, `juntarMetas` e `juntarImpostos`; a prévia usa as mesmas funções para dizer
 * "tinha X, vai ficar Y", então o que a tela mostra é exatamente o que o botão grava.
 */
import { v4 as uuidv4 } from 'uuid';
import {
  MONTHS,
  MONTH_LABELS,
  type Month,
  type MonthlyData,
  type PlanData,
  type Goals2026,
  type TaxesData,
  type CompanyProfile,
  type CommercialData2025,
  type PeopleData2025,
  type MarketingData2025,
  type InvestmentData2025,
  type MarketCompetitionData,
  type SalesFunnelData,
  type FinancialGoals,
  type CommercialGoals,
  type PeopleGoals,
  type StrategicObjectives,
  type FinancialSheetData,
  type FinancialSheetRow,
  type CustomLineItem,
} from '../../types';
import type { ItemRelatorio } from '../../services/dpeImport';
import type { Levantamento, LinhaLida, Problema } from './interpretar';
import { lerNumeroDaCelula, LIMITE_DE_TEXTO } from './interpretar';
import type { ValorDeCelula } from './lerXlsx';
import { distribuirMeta, LIMITE_MENSAL } from '../calculos/orcamentoPelaMeta';
import { semOsCampos, camposEstimados } from '../estimativaInicial';
import { formatCurrency, formatNumber } from '../formatters';
import * as K from './chaves';

/* ------------------------------------------------------------------ */
/* Tipos                                                               */
/* ------------------------------------------------------------------ */

export type Situacao = 'novo' | 'substitui' | 'igual' | 'guardado';
export interface ItemDaPrevia extends ItemRelatorio {
  antes?: string;
  depois?: string;
  situacao: Situacao;
  aba: string;
}

type LinhaFixa = (typeof K.SECOES_DO_FINANCEIRO)[number]['linha'];
type MesesDe<T> = { [G in keyof T]?: { [L in keyof T[G]]?: MonthlyData } };

/**
 * Como o `PatchPlano` do diagnóstico, mas parcial por dentro: só os meses e os campos que vieram no
 * arquivo. O do diagnóstico troca blocos mensais inteiros; aqui um mês em branco não pode apagar nada.
 */
export interface PatchDoLevantamento {
  companyProfile?: Partial<Pick<CompanyProfile, 'name' | 'cnpj' | 'industry' | CampoSobreAEmpresa>>;
  financialSheet?: Partial<Record<LinhaFixa, MonthlyData>>;
  /** `chave`: a da linha na planilha; o item do plano guarda essa chave para casar mesmo com o nome trocado */
  customCustosFixos?: { chave: string; name: string; values2025: MonthlyData }[];
  commercial?: MesesDe<CommercialData2025>;
  people?: MesesDe<PeopleData2025>;
  marketing?: MesesDe<MarketingData2025>;
  investment?: {
    workingCapital?: Partial<InvestmentData2025['workingCapital']>;
    financing?: Partial<InvestmentData2025['financing']>;
  };
  productPortfolio?: { name: string; revenue2025?: number; cost2025?: number; quantitySold2025?: number }[];
  marketCompetition?: Partial<MarketCompetitionData>;
  salesFunnel?: Partial<SalesFunnelData>;
}

export interface MetasDoLevantamento {
  inflacaoPrevista?: number;
  financeiras?: Partial<FinancialGoals>;
  comerciais?: Partial<CommercialGoals>;
  pessoas?: Partial<PeopleGoals>;
  objetivosEstrategicos?: Partial<StrategicObjectives>;
}

export interface ExtrasDoLevantamento {
  reajusteMedioPct?: number;
  /** "Equipe por setor, hoje" (aba 5): pessoas e custo anual por pessoa de cada departamento */
  setores: { department: string; currentHeadcount?: number; avgAnnualCost?: number }[];
  /** "Contratações previstas" (aba 9), somadas por departamento; sem quantidade lida, `newHires` fica de fora */
  contratacoes: { department: string; newHires?: number; avgAnnualCost?: number; mesEntrada?: Month }[];
  /** Dívida que já existe (aba 7): vira financiamento de curto e longo prazo e o juro médio atual */
  emprestimos: { curtoPrazo: number; longoPrazo: number; jurosMensalPct?: number } | null;
  investimentosPlanejados: { descricao: string; valor?: number; mes: Month | null; vidaUtilAnos?: number }[];
  swot: { strengths: string[]; weaknesses: string[]; opportunities: string[]; threats: string[] };
}

export interface ResumoDoAno {
  receita: number;
  impostos: number;
  custosVariaveis: number;
  custosFixos: number;
  resultado: number;
}

export interface ResultadoDoLevantamento {
  patch: PatchDoLevantamento;
  goals2026: MetasDoLevantamento;
  impostos: Partial<TaxesData>;
  extras: ExtrasDoLevantamento;
  previa: ItemDaPrevia[];
  resumoPorAba: { aba: string; preenchidos: number; total: number }[];
  /** Somado do arquivo (aba 2), para conferir com a aba "Conferência"; null se a aba 2 veio vazia */
  resumoDoAno: ResumoDoAno | null;
  problemas: Problema[];
}

/* ------------------------------------------------------------------ */
/* Ajudantes                                                           */
/* ------------------------------------------------------------------ */

type CampoSobreAEmpresa = 'tipoDeNegocio' | 'cidade' | 'paraQuemVende' | 'comoOClienteCompra' | 'capacidade' | 'sazonalidade';
/** "Sobre a empresa": rótulo na prévia; o texto vai até 300 caracteres, o mesmo corte do prompt. */
const SOBRE_A_EMPRESA: [CampoSobreAEmpresa, string][] = [
  ['tipoDeNegocio', 'Tipo de negócio'], ['cidade', 'Cidade'], ['paraQuemVende', 'Para quem vende'],
  ['comoOClienteCompra', 'Como o cliente compra'], ['capacidade', 'Capacidade'], ['sazonalidade', 'Sazonalidade'],
];
const LIMITE_SOBRE_A_EMPRESA = 300;

const COLUNAS_DOS_MESES = 'BCDEFGHIJKLM'.split('');
/** Nome e ramo da empresa aparecem em títulos e relatórios: 120 caracteres bastam. */
const LIMITE_DE_NOME = 120;

/** Nome para comparar itens de lista: sem acento, sem maiúscula, sem espaço sobrando. */
export const normalizarNome = (s: string) =>
  s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();

const humanizar = (chave: string) => {
  const s = chave.split('/').pop() ?? chave;
  return (s.charAt(0).toUpperCase() + s.slice(1)).replace(/-/g, ' ');
};

const texto = (v: ValorDeCelula | undefined): string | null => {
  if (v === undefined || v === null) return null;
  const t = (typeof v === 'number' ? String(v) : v).trim().slice(0, LIMITE_DE_TEXTO);
  return t || null;
};

const temMes = (m: MonthlyData | undefined) => !!m && Object.values(m).some((v) => v !== null && v !== undefined);
const totalDe = (m: MonthlyData | undefined) => MONTHS.reduce((s, k) => s + (m?.[k] ?? 0), 0);
const juntarMeses = (antes: MonthlyData | undefined, novo: MonthlyData | undefined): MonthlyData => ({ ...(antes ?? {}), ...(novo ?? {}) });

/**
 * Os meses de uma linha da aba 2 depois de importar. Linha que ainda é a estimativa das boas-vindas não é dado
 * da empresa: fica só com os meses do arquivo (os em branco não herdam o estimado). As outras juntam mês a mês.
 */
function mesesDaLinha(plano: PlanData, linha: LinhaFixa, novo: MonthlyData): MonthlyData {
  if (camposEstimados(plano).includes(linha as never)) return { ...novo };
  return juntarMeses((plano.financialSheet?.[linha] as FinancialSheetRow | undefined)?.values2025, novo);
}

const PREFIXO_DO_MES: Record<string, Month> = Object.fromEntries(MONTHS.map((m) => [m, m]));
/** "Março", "mar/27", "03/2027", 3 ou a data que o Excel guardou: o mês; o resto, null. */
export function lerMes(v: ValorDeCelula | undefined): Month | null {
  if (v === undefined || v === null) return null;
  if (typeof v === 'number') {
    if (Number.isInteger(v) && v >= 1 && v <= 12) return MONTHS[v - 1];
    // data do Excel (dias desde 1900): "mar/27" digitado vira data
    if (v > 20000 && v < 80000) return MONTHS[new Date(Math.round((v - 25569) * 86400000)).getUTCMonth()];
    return null;
  }
  const t = normalizarNome(v);
  const numero = /^(\d{1,2})(?:\s*[/.-]\s*\d{2,4})?$/.exec(t);
  if (numero) {
    const n = Number(numero[1]);
    return n >= 1 && n <= 12 ? MONTHS[n - 1] : null;
  }
  return PREFIXO_DO_MES[t.slice(0, 3)] ?? null;
}

/* ------------------------------------------------------------------ */
/* O tradutor                                                          */
/* ------------------------------------------------------------------ */

export function levantamentoParaOPlano(
  lev: Levantamento,
  plano: PlanData,
  metas: Goals2026,
  impostos: TaxesData
): ResultadoDoLevantamento {
  const problemas: Problema[] = [];
  const abaMetas = K.abaDeMetas(lev.anoBase);
  const vazio = { campos: {}, listas: {} } as Levantamento['abas'][string];
  const aba = (slug: string) => lev.abas[slug] ?? vazio;
  const campo = (slug: string, chave: string): LinhaLida | undefined => aba(slug).campos[chave];
  const lista = (slug: string, chave: string): LinhaLida[] => aba(slug).listas[chave] ?? [];

  const rotuloDe = (l: LinhaLida) => (l.nome && l.nome.trim() ? l.nome.trim().slice(0, 60) : humanizar(l.chave));
  /** número de um campo ou coluna de lista; texto que não é número vira aviso */
  const num = (slug: string, l: LinhaLida | undefined, col = 'B', aceitaNegativo = false, onde?: string): number | undefined => {
    if (!l) return undefined;
    const n = lerNumeroDaCelula(l.colunas[col], { aba: slug, onde: onde ?? rotuloDe(l), problemas, aceitaNegativo });
    return n === null ? undefined : n;
  };
  /**
   * Número com faixa: percentual de -100 a 1000, prazo de 0 a 3650 dias, contagem inteira ≥ 0. Fora dela é erro de
   * digitação (ou arquivo montado) e estragaria as contas do plano: avisa e não grava.
   */
  const FAIXAS = {
    pct: { min: -100, max: 1000, inteiro: false, texto: 'de -100% a 1000%' },
    dias: { min: 0, max: 3650, inteiro: false, texto: 'de 0 a 3650 dias' },
    contagem: { min: 0, max: Number.MAX_SAFE_INTEGER, inteiro: true, texto: 'um número inteiro, de 0 para cima' },
  } as const;
  const numNaFaixa = (slug: string, l: LinhaLida | undefined, faixa: keyof typeof FAIXAS, col = 'B', onde?: string): number | undefined => {
    const n = num(slug, l, col, true, onde);
    if (n === undefined) return undefined;
    const f = FAIXAS[faixa];
    if (n >= f.min && n <= f.max && (!f.inteiro || Number.isInteger(n))) return n;
    problemas.push({
      gravidade: 'aviso', tipo: 'numero', aba: slug, onde: onde ?? rotuloDe(l!),
      mensagem: `Aba ${K.nomeDaAba(slug)}, ${onde ?? rotuloDe(l!)}: ${formatNumber(n)} está fora do que cabe aqui (${f.texto}). Esse valor não entra.`,
    });
    return undefined;
  };
  const txt = (l: LinhaLida | undefined, col = 'B') => (l ? texto(l.colunas[col]) ?? undefined : undefined);
  const nomeDaLinhaDeLista = (titulo: string, l: LinhaLida, i: number) => `${titulo} › ${texto(l.colunas.A) ?? `linha ${i + 1}`}`;

  const patch: PatchDoLevantamento = {};
  const goals: MetasDoLevantamento = {};
  const taxas: Partial<TaxesData> = {};
  const extras: ExtrasDoLevantamento = {
    setores: [], contratacoes: [], emprestimos: null, investimentosPlanejados: [],
    swot: { strengths: [], weaknesses: [], opportunities: [], threats: [] },
  };
  const observacoes: Record<string, string> = {};

  /* ---------- 1. Empresa ---------- */
  const E = K.ABA.empresa;
  const perfil: PatchDoLevantamento['companyProfile'] = {};
  const nome = txt(campo(E, K.EMPRESA.nome));
  if (nome) perfil.name = nome.slice(0, LIMITE_DE_NOME);
  const cnpjBruto = campo(E, K.EMPRESA.cnpj)?.colunas.B;
  if (typeof cnpjBruto === 'number') {
    // CNPJ digitado como número perde o zero da frente; só serve inteiro de até 14 dígitos
    if (Number.isInteger(cnpjBruto) && cnpjBruto >= 0 && cnpjBruto <= 99_999_999_999_999) perfil.cnpj = String(cnpjBruto).padStart(14, '0');
    else {
      problemas.push({ gravidade: 'aviso', tipo: 'numero', aba: E, onde: 'CNPJ', mensagem: `Aba ${K.nomeDaAba(E)}, CNPJ: ${cnpjBruto} não é um CNPJ. Esse valor não entra.` });
    }
  } else if (texto(cnpjBruto)) perfil.cnpj = texto(cnpjBruto)!;
  const ramo = txt(campo(E, K.EMPRESA.ramo));
  if (ramo) perfil.industry = ramo.slice(0, LIMITE_DE_NOME);
  // "Sobre a empresa" só preenche o que o perfil ainda não tem: o que o aluno escreveu em Configurações fica.
  const fortes = txt(campo(E, K.EMPRESA.mesesFortes));
  const fracos = txt(campo(E, K.EMPRESA.mesesFracos));
  const sobre: Record<CampoSobreAEmpresa, string | undefined> = {
    tipoDeNegocio: txt(campo(E, K.EMPRESA.tipoDeNegocio)),
    cidade: txt(campo(E, K.EMPRESA.cidade)),
    paraQuemVende: txt(campo(E, K.EMPRESA.vendePara)),
    comoOClienteCompra: txt(campo(E, K.EMPRESA.comoOClienteCompra)),
    capacidade: txt(campo(E, K.EMPRESA.capacidade)),
    sazonalidade: [fortes && `Meses mais fortes: ${fortes}.`, fracos && `Meses mais fracos: ${fracos}.`].filter(Boolean).join(' ') || undefined,
  };
  for (const [k] of SOBRE_A_EMPRESA) {
    const atual = plano.companyProfile?.[k];
    if (sobre[k] && !(typeof atual === 'string' && atual.trim())) perfil[k] = sobre[k]!.slice(0, LIMITE_SOBRE_A_EMPRESA);
  }
  if (Object.keys(perfil).length) patch.companyProfile = perfil;

  const regime = txt(campo(E, K.EMPRESA.regime));
  if (regime) {
    if (regime === 'MEI') {
      // O PLAN não tem MEI: é Simples Nacional, com a alíquota que vier
      taxas.regimeTributario = 'Simples Nacional';
      observacoes.regime = 'MEI entra como Simples Nacional, que é o regime do MEI.';
    } else if (['Simples Nacional', 'Lucro Presumido', 'Lucro Real'].includes(regime)) {
      taxas.regimeTributario = regime;
    } else {
      problemas.push({ gravidade: 'aviso', aba: E, onde: 'Regime tributário', mensagem: `Aba ${K.nomeDaAba(E)}: o regime "${regime}" não é um dos que o PLAN conhece. Escolha o regime na tela de Impostos.` });
    }
  }
  const anexo = txt(campo(E, K.EMPRESA.anexo));
  if (anexo && anexo !== 'Não se aplica') taxas.anexoSimples = anexo;
  const aliquota = numNaFaixa(E, campo(E, K.EMPRESA.aliquota), 'pct');
  if (aliquota !== undefined) {
    // No Presumido a alíquota efetiva no lugar dos campos de PIS/COFINS/IRPJ/CSLL zeraria o IRPJ e a CSLL: fica guardada
    if ((taxas.regimeTributario ?? impostos.regimeTributario) === 'Lucro Presumido') observacoes.aliquotaPresumido = 'sim';
    else taxas.aliquotaEfetiva = aliquota;
  }
  const impostosAnoAnterior = num(E, campo(E, K.EMPRESA.impostosAnoAnterior));
  if (impostosAnoAnterior !== undefined) taxas.totalImpostos2024 = impostosAnoAnterior; // *2024 = ano antes do ano base

  /* ---------- 2. Financeiro ---------- */
  const F = K.ABA.financeiro;
  const camposFin = Object.values(aba(F).campos);
  const somasAvisadas = new Set<string>();
  const somaDaSecao = (prefixo: string): MonthlyData => {
    const m: MonthlyData = {};
    for (const l of camposFin.filter((c) => c.chave.startsWith(prefixo))) {
      COLUNAS_DOS_MESES.forEach((col, i) => {
        const v = l.colunas[col];
        if (typeof v === 'number') m[MONTHS[i]] = Math.round(((m[MONTHS[i]] ?? 0) + v) * 100) / 100;
      });
    }
    // cada linha passou pelo limite mensal; a soma de várias pode passar dele
    for (const mes of MONTHS) {
      if (Math.abs(m[mes] ?? 0) > LIMITE_MENSAL) {
        delete m[mes];
        if (!somasAvisadas.has(`${prefixo}|${mes}`)) {
          somasAvisadas.add(`${prefixo}|${mes}`);
          problemas.push({
            gravidade: 'aviso', tipo: 'numero', aba: F, onde: prefixo,
            mensagem: `Aba ${K.nomeDaAba(F)}, ${MONTH_LABELS[mes].toLowerCase()}: a soma da seção é grande demais para ser real. Esse mês não entra.`,
          });
        }
      }
    }
    return m;
  };
  const folha: Partial<Record<LinhaFixa, MonthlyData>> = {};
  for (const s of K.SECOES_DO_FINANCEIRO) {
    const m = somaDaSecao(s.secao);
    if (temMes(m)) folha[s.linha] = m;
  }
  if (Object.keys(folha).length) patch.financialSheet = folha;
  // duas linhas com o mesmo nome no mesmo arquivo são um custo só: somam mês a mês e ficam com a chave da primeira
  const outrosFixos: NonNullable<PatchDoLevantamento['customCustosFixos']> = [];
  for (const l of camposFin.filter((c) => c.chave.startsWith(K.SECAO_OUTROS_FIXOS))) {
    const values2025 = somaDaSecao(l.chave);
    if (!temMes(values2025)) continue;
    const name = rotuloDe(l);
    const igual = outrosFixos.find((o) => normalizarNome(o.name) === normalizarNome(name));
    if (!igual) {
      outrosFixos.push({ chave: l.chave, name, values2025 });
      continue;
    }
    for (const m of MONTHS) {
      if (typeof values2025[m] === 'number') igual.values2025[m] = Math.round(((igual.values2025[m] ?? 0) + values2025[m]!) * 100) / 100;
    }
  }
  if (outrosFixos.length) patch.customCustosFixos = outrosFixos;

  const resumoDoAno: ResumoDoAno | null = (() => {
    const t = (linha: LinhaFixa) => totalDe(folha[linha]);
    const receita = t('receitaBruta');
    const imp = t('impostosSobreFaturamento');
    const variaveis = t('cmv') + t('comissoes') + t('fretes');
    const fixos = t('folhaPagamento') + t('aluguel') + t('despesasOperacionais') + t('marketingFixo') + t('administrativo') +
      outrosFixos.reduce((s, o) => s + totalDe(o.values2025), 0);
    if (!Object.keys(folha).length && !outrosFixos.length) return null;
    const r2 = (n: number) => Math.round(n * 100) / 100;
    return { receita: r2(receita), impostos: r2(imp), custosVariaveis: r2(variaveis), custosFixos: r2(fixos), resultado: r2(receita - imp - variaveis - fixos) };
  })();

  /* ---------- linhas mensais das abas 4, 5 e 6 ---------- */
  const mensais = <T,>(slug: string, mapa: Record<string, Record<string, string>>): MesesDe<T> | undefined => {
    const saida: Record<string, Record<string, MonthlyData>> = {};
    for (const [grupo, linhas] of Object.entries(mapa)) {
      for (const [linha, chave] of Object.entries(linhas)) {
        const l = campo(slug, chave);
        if (!l) continue;
        const m: MonthlyData = {};
        COLUNAS_DOS_MESES.forEach((col, i) => {
          const v = l.colunas[col];
          if (typeof v === 'number') m[MONTHS[i]] = v;
        });
        if (temMes(m)) (saida[grupo] ??= {})[linha] = m;
      }
    }
    return Object.keys(saida).length ? (saida as MesesDe<T>) : undefined;
  };
  const C = K.ABA.comercial;
  const commercial = mensais<CommercialData2025>(C, K.COMERCIAL);
  if (commercial) patch.commercial = commercial;
  const people = mensais<PeopleData2025>(K.ABA.pessoas, K.PESSOAS);
  if (people) patch.people = people;
  const marketing = mensais<MarketingData2025>(K.ABA.marketing, K.MARKETING);
  if (marketing) patch.marketing = marketing;

  /* ---------- 3. Produtos ---------- */
  const P = K.ABA.produtos;
  const produtos = lista(P, K.PRODUTOS).flatMap((l, i) => {
    const name = txt(l, 'A');
    const onde = (col: string) => `${nomeDaLinhaDeLista('Produtos', l, i)}, coluna ${col}`;
    const item = { name: name ?? '', revenue2025: num(P, l, 'B', false, onde('B')), cost2025: num(P, l, 'C', false, onde('C')), quantitySold2025: num(P, l, 'D', false, onde('D')) };
    return name ? [item] : [];
  });
  if (produtos.length) patch.productPortfolio = produtos;

  /* ---------- 4. Comercial: rampa ---------- */
  // Os canais (gasto, leads e receita do ano base) ficam só guardados: nos canais de demanda eles viram verba e
  // receita do ANO DO PLANO e entram na ponte da meta, inflando a receita prevista.
  const rampa = num(C, campo(C, K.TEMPO_DE_RAMPA));
  if (rampa !== undefined) patch.salesFunnel = { rampUpTime: rampa };

  /* ---------- 5. Pessoas: setores ---------- */
  const PS = K.ABA.pessoas;
  extras.setores = lista(PS, K.SETORES).flatMap((l, i) => {
    const department = txt(l, 'A');
    if (!department) return [];
    const onde = (col: string) => `${nomeDaLinhaDeLista('Setores', l, i)}, coluna ${col}`;
    const pessoas = numNaFaixa(PS, l, 'contagem', 'B', onde('B'));
    const custoMes = num(PS, l, 'C', false, onde('C'));
    return [{
      department,
      currentHeadcount: pessoas,
      // o plano de contratações guarda custo ANUAL por pessoa; a planilha pede o custo do setor por mês
      avgAnnualCost: pessoas && custoMes ? Math.round((custoMes / pessoas) * 12 * 100) / 100 : undefined,
    }];
  });

  /* ---------- 7. Caixa e dívidas ---------- */
  const CX = K.ABA.caixa;
  const wc: Partial<InvestmentData2025['workingCapital']> = {};
  const pmr = numNaFaixa(CX, campo(CX, K.CAIXA.prazoRecebimento), 'dias');
  const pme = numNaFaixa(CX, campo(CX, K.CAIXA.prazoEstoque), 'dias');
  const pmp = numNaFaixa(CX, campo(CX, K.CAIXA.prazoPagamento), 'dias');
  if (pmr !== undefined) wc.prazoMedioRecebimento = pmr;
  if (pme !== undefined) wc.prazoMedioEstocagem = pme;
  if (pmp !== undefined) wc.prazoMedioPagamento = pmp;
  const financing: Partial<InvestmentData2025['financing']> = {};
  const saldo = num(CX, campo(CX, K.CAIXA.saldo), 'B', true);
  if (saldo !== undefined) financing.saldoCaixaFinal2025 = saldo;

  const dividas = lista(CX, K.EMPRESTIMOS).map((l, i) => {
    const onde = (col: string) => `${nomeDaLinhaDeLista('Empréstimos', l, i)}, coluna ${col}`;
    return { saldo: num(CX, l, 'B', false, onde('B')), juros: numNaFaixa(CX, l, 'pct', 'D', onde('D')), parcelas: numNaFaixa(CX, l, 'contagem', 'E', onde('E')) };
  });
  const comSaldo = dividas.filter((d) => d.saldo !== undefined);
  if (comSaldo.length) {
    // mesma regra do diagnóstico: até 12 parcelas restantes é curto prazo; sem o dado, longo
    const curtoPrazo = comSaldo.filter((d) => d.parcelas !== undefined && d.parcelas <= 12).reduce((s, d) => s + d.saldo!, 0);
    const longoPrazo = comSaldo.reduce((s, d) => s + d.saldo!, 0) - curtoPrazo;
    const comJuros = comSaldo.filter((d) => d.juros !== undefined && d.saldo! > 0);
    const base = comJuros.reduce((s, d) => s + d.saldo!, 0);
    extras.emprestimos = {
      curtoPrazo: Math.round(curtoPrazo * 100) / 100,
      longoPrazo: Math.round(longoPrazo * 100) / 100,
      jurosMensalPct: base > 0 ? comJuros.reduce((s, d) => s + d.saldo! * d.juros!, 0) / base : undefined,
    };
    financing.financiamentoCurtoPrazo = extras.emprestimos.curtoPrazo;
    financing.financiamentoLongoPrazo = extras.emprestimos.longoPrazo;
  }
  if (Object.keys(wc).length || Object.keys(financing).length) {
    patch.investment = {};
    if (Object.keys(wc).length) patch.investment.workingCapital = wc;
    if (Object.keys(financing).length) patch.investment.financing = financing;
  }

  extras.investimentosPlanejados = lista(CX, K.INVESTIMENTOS_PLANEJADOS).flatMap((l, i) => {
    const descricao = txt(l, 'A');
    if (!descricao) return [];
    const onde = (col: string) => `${nomeDaLinhaDeLista('Investimentos planejados', l, i)}, coluna ${col}`;
    return [{ descricao, valor: num(CX, l, 'B', false, onde('B')), mes: lerMes(l.colunas.C), vidaUtilAnos: num(CX, l, 'D', false, onde('D')) }];
  });

  /* ---------- 8. Mercado ---------- */
  const M = K.ABA.mercado;
  const mc: Partial<MarketCompetitionData> = {};
  const tamanho = num(M, campo(M, K.MERCADO.tamanho));
  if (tamanho !== undefined) mc.tamanhoMercado = tamanho;
  const crescimento = numNaFaixa(M, campo(M, K.MERCADO.crescimento), 'pct');
  if (crescimento !== undefined) mc.taxaCrescimentoMercado = crescimento;
  const fatia = numNaFaixa(M, campo(M, K.MERCADO.fatia), 'pct');
  if (fatia !== undefined && fatia < 0) {
    // participação negativa não existe; a faixa geral de percentual aceita negativo
    problemas.push({ gravidade: 'aviso', tipo: 'numero', aba: M, onde: 'Sua fatia do mercado', mensagem: `Aba ${K.nomeDaAba(M)}, Sua fatia do mercado: ${formatNumber(fatia)} é negativo. Esse valor não entra.` });
  } else if (fatia !== undefined) mc.suaParticipacao = fatia;
  const nConc = numNaFaixa(M, campo(M, K.MERCADO.concorrentes), 'contagem');
  if (nConc !== undefined) mc.numConcorrentesDiretos = nConc;
  const diferencial = txt(campo(M, K.MERCADO.diferencial));
  if (diferencial) mc.seuDiferencial = diferencial;
  const principal = lista(M, K.CONCORRENTES).map((l) => txt(l, 'A')).find(Boolean);
  if (principal) mc.principalConcorrente = principal;
  if (Object.keys(mc).length) patch.marketCompetition = mc;

  const QUADRANTES = [['A', 'strengths'], ['B', 'weaknesses'], ['C', 'opportunities'], ['D', 'threats']] as const;
  for (const l of lista(M, K.SWOT)) {
    for (const [col, q] of QUADRANTES) {
      const t = txt(l, col);
      if (t) extras.swot[q].push(t);
    }
  }

  /* ---------- 9. Metas ---------- */
  const MT = abaMetas;
  const metaReceita = num(MT, campo(MT, K.METAS.receita));
  const fin: Partial<FinancialGoals> = {};
  if (metaReceita !== undefined) {
    // o desenho do ano é o da receita do ano base como vai ficar depois desta importação
    fin.metaReceita = distribuirMeta(metaReceita, folha.receitaBruta ? mesesDaLinha(plano, 'receitaBruta', folha.receitaBruta) : plano.financialSheet?.receitaBruta?.values2025 ?? {});
  }
  const lucro = num(MT, campo(MT, K.METAS.lucro), 'B', true);
  if (lucro !== undefined) fin.metaLucroLiquido = lucro;
  if (Object.keys(fin).length) goals.financeiras = fin;
  const ticket = num(MT, campo(MT, K.METAS.ticket));
  if (ticket !== undefined) goals.comerciais = { metaTicketMedio: ticket };
  const inflacao = numNaFaixa(MT, campo(MT, K.METAS.inflacao), 'pct');
  if (inflacao !== undefined) goals.inflacaoPrevista = inflacao;
  const pes: Partial<PeopleGoals> = {};
  const rot = numNaFaixa(MT, campo(MT, K.METAS.rotatividade), 'pct');
  if (rot !== undefined) pes.metaTurnover = rot;
  const td = num(MT, campo(MT, K.METAS.treinamento));
  if (td !== undefined) pes.metaInvestimentoTD = td;
  if (Object.keys(pes).length) goals.pessoas = pes;
  const reajuste = numNaFaixa(MT, campo(MT, K.METAS.reajuste), 'pct');
  if (reajuste !== undefined) extras.reajusteMedioPct = reajuste;

  const obj: Partial<StrategicObjectives> = {};
  lista(MT, K.OBJETIVOS).forEach((l, i) => {
    const t = txt(l, 'B');
    const n = Number(/(\d)\s*$/.exec(l.nome ?? '')?.[1] ?? i + 1);
    if (t && n >= 1 && n <= 3) obj[`objective${n}` as keyof StrategicObjectives] = t;
  });
  if (Object.keys(obj).length) goals.objetivosEstrategicos = obj;

  const porDepto = new Map<string, { department: string; newHires: number | undefined; custo: number; peso: number; mes: Month | null }>();
  lista(MT, K.CONTRATACOES).forEach((l, i) => {
    const department = txt(l, 'B') ?? txt(l, 'A');
    if (!department) return;
    const onde = (col: string) => `${nomeDaLinhaDeLista('Contratações', l, i)}, coluna ${col}`;
    const qtd = numNaFaixa(MT, l, 'contagem', 'C', onde('C'));
    const custo = num(MT, l, 'E', false, onde('E'));
    const k = normalizarNome(department);
    const g = porDepto.get(k) ?? { department, newHires: undefined, custo: 0, peso: 0, mes: null };
    // quantidade em branco ou texto não é zero: não mexe no que o plano já tem
    if (qtd !== undefined) g.newHires = (g.newHires ?? 0) + qtd;
    if (custo !== undefined) {
      g.custo += custo * 12 * (qtd ?? 1);
      g.peso += qtd ?? 1;
    }
    const mes = lerMes(l.colunas.D);
    if (mes && (!g.mes || MONTHS.indexOf(mes) < MONTHS.indexOf(g.mes))) g.mes = mes;
    porDepto.set(k, g);
  });
  extras.contratacoes = [...porDepto.values()].map((g) => ({
    department: g.department,
    newHires: g.newHires,
    avgAnnualCost: g.peso > 0 ? Math.round((g.custo / g.peso) * 100) / 100 : undefined,
    mesEntrada: g.mes ?? undefined,
  }));

  const resultadoSemPrevia: ResultadoDoLevantamento = {
    patch, goals2026: goals, impostos: taxas, extras, previa: [], resumoPorAba: [], resumoDoAno, problemas,
  };
  resultadoSemPrevia.previa = montarPrevia(lev, resultadoSemPrevia, { plano, metas, impostos }, observacoes);
  resultadoSemPrevia.resumoPorAba = resumirAbas(lev);
  return resultadoSemPrevia;
}

/* ------------------------------------------------------------------ */
/* Juntar no plano (o hook usa estas mesmas funções)                    */
/* ------------------------------------------------------------------ */

function juntarListaPorNome<T>(atual: T[] | undefined, novos: { chave: string }[], nomeDe: (t: T) => string, atualizar: (t: T | undefined, i: number) => T): T[] {
  const saida = [...(atual ?? [])];
  novos.forEach((n, i) => {
    const idx = saida.findIndex((t) => normalizarNome(nomeDe(t) ?? '') === normalizarNome(n.chave));
    if (idx >= 0) saida[idx] = atualizar(saida[idx], i);
    else saida.push(atualizar(undefined, i));
  });
  return saida;
}

/** Sobrescreve só o que veio (undefined = não veio). */
function comOQueVeio<T extends object>(base: T, novo: Partial<Record<keyof T, unknown>>): T {
  const saida = { ...base } as Record<string, unknown>;
  for (const [k, v] of Object.entries(novo)) if (v !== undefined) saida[k] = v;
  return saida as T;
}

const juntarGrupos = <T extends object>(atual: T | undefined, patch: MesesDe<T> | undefined): T | undefined => {
  if (!patch) return atual;
  const saida = { ...(atual ?? {}) } as Record<string, Record<string, MonthlyData>>;
  for (const [g, linhas] of Object.entries(patch as Record<string, Record<string, MonthlyData>>)) {
    saida[g] = { ...(saida[g] ?? {}) };
    for (const [l, m] of Object.entries(linhas)) saida[g][l] = juntarMeses(saida[g][l], m);
  }
  return saida as unknown as T;
};

const ITEM_SWOT = /^[\s•*-]+/;
/** O texto do item como é gravado: sem marcador e numa linha só (a quebra de linha da célula viraria outro item). */
const textoDoItemSwot = (s: string) => s.replace(/\s*\n\s*/g, ' ').replace(ITEM_SWOT, '').trim();
/** Para comparar: o mesmo texto, sem o parêntese final ("Marca forte (DPE)" é "Marca forte"). */
const chaveDoItemSwot = (s: string) => normalizarNome(textoDoItemSwot(s).replace(/\s*\([^)]*\)\s*$/, ''));
function juntarSwot(atual: string | undefined, novos: string[]): string {
  const linhas = (atual ?? '').split('\n').filter((l) => l.trim());
  const vistos = new Set(linhas.map(chaveDoItemSwot));
  for (const n of novos) {
    const k = chaveDoItemSwot(n);
    if (!k || vistos.has(k)) continue;
    vistos.add(k);
    linhas.push(`• ${textoDoItemSwot(n)}`);
  }
  return linhas.join('\n');
}

export function juntarNoPlano(plano: PlanData, r: ResultadoDoLevantamento): PlanData {
  const { patch, extras } = r;
  const novo: PlanData = { ...plano };

  if (patch.companyProfile) {
    // Conferido de novo na hora de juntar: o aluno pode ter escrito em Configurações depois da prévia.
    const vindo = { ...patch.companyProfile };
    for (const [k] of SOBRE_A_EMPRESA) {
      const atual = plano.companyProfile?.[k];
      if (typeof atual === 'string' && atual.trim()) delete vindo[k];
    }
    novo.companyProfile = comOQueVeio(plano.companyProfile, vindo);
  }

  if (patch.financialSheet || patch.customCustosFixos) {
    const fs = { ...plano.financialSheet } as FinancialSheetData;
    for (const [linha, m] of Object.entries(patch.financialSheet ?? {}) as [LinhaFixa, MonthlyData][]) {
      fs[linha] = { ...(fs[linha] as FinancialSheetRow), values2025: mesesDaLinha(plano, linha, m) };
    }
    if (patch.customCustosFixos) {
      // casa primeiro pela chave da linha (o aluno pode ter trocado o nome), depois pelo nome
      const itens = [...(fs.customCustosFixos ?? [])];
      const chavesDoArquivo = new Set(patch.customCustosFixos.map((c) => c.chave));
      for (const c of patch.customCustosFixos) {
        let idx = itens.findIndex((t) => t.chaveLevantamento === c.chave);
        if (idx < 0) {
          idx = itens.findIndex((t) => !chavesDoArquivo.has(t.chaveLevantamento ?? '') && normalizarNome(t.name ?? '') === normalizarNome(c.name));
        }
        if (idx >= 0) itens[idx] = { ...itens[idx], name: c.name, chaveLevantamento: c.chave, values2025: juntarMeses(itens[idx].values2025, c.values2025) };
        else itens.push({ id: uuidv4(), name: c.name, chaveLevantamento: c.chave, values2025: { ...c.values2025 } });
      }
      fs.customCustosFixos = itens;
    }
    novo.financialSheet = fs;
    // dado da empresa: as linhas que vieram deixam de ser a estimativa das boas-vindas
    novo.estimativaInicial = semOsCampos(plano, Object.keys(patch.financialSheet ?? {}));
  }

  if (patch.commercial) novo.commercial = juntarGrupos(plano.commercial, patch.commercial)!;
  if (patch.people) novo.people = juntarGrupos(plano.people, patch.people)!;
  if (patch.marketing) novo.marketing = juntarGrupos(plano.marketing, patch.marketing)!;

  if (patch.investment) {
    const inv = plano.investment ?? ({} as InvestmentData2025);
    const workingCapital = comOQueVeio(inv.workingCapital ?? ({} as InvestmentData2025['workingCapital']), patch.investment.workingCapital ?? {});
    if (patch.investment.workingCapital) {
      const { prazoMedioRecebimento: a, prazoMedioEstocagem: b, prazoMedioPagamento: c } = workingCapital;
      if (typeof a === 'number' && typeof c === 'number') workingCapital.cicloFinanceiro = a + (typeof b === 'number' ? b : 0) - c;
    }
    novo.investment = { ...inv, workingCapital, financing: comOQueVeio(inv.financing ?? ({} as InvestmentData2025['financing']), patch.investment.financing ?? {}) };
  }

  if (patch.productPortfolio) {
    novo.productPortfolio = juntarListaPorNome(
      plano.productPortfolio,
      patch.productPortfolio.map((p) => ({ chave: p.name })),
      (t) => t.name,
      (t, i) => {
        const p = patch.productPortfolio![i];
        const base = t ?? { id: uuidv4(), name: p.name, revenue2025: null, cost2025: null, quantitySold2025: null };
        return comOQueVeio(base, { revenue2025: p.revenue2025, cost2025: p.cost2025, quantitySold2025: p.quantitySold2025 });
      }
    );
  }

  const swotNovo = Object.values(extras.swot).some((l) => l.length);
  if (patch.marketCompetition || swotNovo) {
    const ma = plano.marketAnalysis;
    novo.marketAnalysis = {
      ...ma,
      marketCompetition: patch.marketCompetition ? comOQueVeio(ma.marketCompetition, patch.marketCompetition) : ma.marketCompetition,
      swot: swotNovo
        ? {
            ...ma.swot,
            strengths: juntarSwot(ma.swot?.strengths, extras.swot.strengths),
            weaknesses: juntarSwot(ma.swot?.weaknesses, extras.swot.weaknesses),
            opportunities: juntarSwot(ma.swot?.opportunities, extras.swot.opportunities),
            threats: juntarSwot(ma.swot?.threats, extras.swot.threats),
          }
        : ma.swot,
    };
  }

  if (patch.salesFunnel) {
    const cp = plano.commercialPlanning;
    novo.commercialPlanning = { ...cp, salesFunnel: comOQueVeio(cp.salesFunnel, patch.salesFunnel) };
  }

  if (extras.setores.length || extras.contratacoes.length) {
    const vazio = (department: string) => ({ id: uuidv4(), department, currentHeadcount: 0, newHires: 0, avgAnnualCost: 0, mesEntrada: 'jan' as Month });
    let lista = juntarListaPorNome(plano.hiringProjection, extras.setores.map((s) => ({ chave: s.department })), (t) => t.department, (t, i) => {
      const s = extras.setores[i];
      return comOQueVeio(t ?? vazio(s.department), { currentHeadcount: s.currentHeadcount, avgAnnualCost: s.avgAnnualCost });
    });
    const comCustoDoSetor = new Set(extras.setores.filter((s) => s.avgAnnualCost !== undefined).map((s) => normalizarNome(s.department)));
    lista = juntarListaPorNome(lista, extras.contratacoes.map((c) => ({ chave: c.department })), (t) => t.department, (t, i) => {
      const c = extras.contratacoes[i];
      // o custo do setor hoje (aba 5) vale mais que o de quem ainda vai entrar; sem ele, usa o da contratação
      const custo = comCustoDoSetor.has(normalizarNome(c.department)) ? undefined : c.avgAnnualCost;
      return comOQueVeio(t ?? vazio(c.department), { newHires: c.newHires, avgAnnualCost: custo, mesEntrada: c.mesEntrada });
    });
    novo.hiringProjection = lista;
  }

  if (extras.investimentosPlanejados.length || extras.emprestimos?.jurosMensalPct !== undefined) {
    const b = plano.investment2026 ?? { investimentos: [], emprestimos: [], aportes: [], jurosDividaAtualPct: null };
    novo.investment2026 = {
      ...b,
      jurosDividaAtualPct: extras.emprestimos?.jurosMensalPct ?? b.jurosDividaAtualPct,
      investimentos: extras.investimentosPlanejados.length
        ? juntarListaPorNome(b.investimentos, extras.investimentosPlanejados.map((x) => ({ chave: x.descricao })), (t) => t.descricao, (t, i) => {
            const x = extras.investimentosPlanejados[i];
            return comOQueVeio(t ?? { id: uuidv4(), descricao: x.descricao, valor: null, mes: null, vidaUtilAnos: null }, {
              valor: x.valor, mes: x.mes ?? undefined, vidaUtilAnos: x.vidaUtilAnos,
            });
          })
        : b.investimentos,
    };
  }

  if (extras.reajusteMedioPct !== undefined) {
    novo.orcamentoPelaMeta = { ...(plano.orcamentoPelaMeta ?? { reajusteMedioPct: null }), reajusteMedioPct: extras.reajusteMedioPct };
  }
  return novo;
}

export function juntarMetas(metas: Goals2026, r: ResultadoDoLevantamento): Goals2026 {
  const g = r.goals2026;
  if (!Object.keys(g).length) return metas;
  return {
    ...metas,
    inflacaoPrevista: g.inflacaoPrevista ?? metas.inflacaoPrevista,
    financeiras: { ...metas.financeiras, ...(g.financeiras ?? {}) },
    comerciais: { ...metas.comerciais, ...(g.comerciais ?? {}) },
    pessoas: { ...metas.pessoas, ...(g.pessoas ?? {}) },
    objetivosEstrategicos: { ...metas.objetivosEstrategicos, ...(g.objetivosEstrategicos ?? {}) },
  };
}

export function juntarImpostos(impostos: TaxesData, r: ResultadoDoLevantamento): TaxesData {
  return Object.keys(r.impostos).length ? { ...impostos, ...r.impostos } : impostos;
}

type AbasGuardadas = Levantamento['abas'];

/**
 * Teto do levantamento guardado no plano. O preenchido de exemplo dá uns 40 KB; o plano inteiro só pode ter 1 MB
 * no banco, e o que passasse daqui seria arquivo montado ou colado de outro lugar.
 */
export const LIMITE_DO_GUARDADO = 200 * 1024;
export const tamanhoDoGuardado = (abas: AbasGuardadas) => new TextEncoder().encode(JSON.stringify(abas)).length;
const juntarLinha = (antes: LinhaLida, novo: LinhaLida): LinhaLida => ({
  chave: novo.chave,
  nome: novo.nome ?? antes.nome,
  colunas: { ...antes.colunas, ...novo.colunas },
});

/**
 * O levantamento guardado no plano, com o arquivo novo por cima, pelas mesmas regras do resto: por aba, chave e
 * coluna, só o que veio preenchido substitui; linhas de lista juntam pelo nome (coluna A), como as listas do plano.
 * Um segundo arquivo só com a aba 5 não apaga o que o primeiro guardou das outras.
 */
export function juntarAbasGuardadas(antigas: AbasGuardadas | undefined, novas: AbasGuardadas): AbasGuardadas {
  const saida: AbasGuardadas = Object.create(null);
  for (const [slug, a] of Object.entries(antigas ?? {})) saida[slug] = a;
  for (const [slug, n] of Object.entries(novas)) {
    const a = saida[slug] ?? { campos: {}, listas: {} };
    const campos: Record<string, LinhaLida> = { ...a.campos };
    for (const [chave, l] of Object.entries(n.campos)) campos[chave] = campos[chave] ? juntarLinha(campos[chave], l) : l;
    const listas: Record<string, LinhaLida[]> = { ...a.listas };
    for (const [chave, linhas] of Object.entries(n.listas)) {
      const juntas = [...(listas[chave] ?? [])];
      for (const l of linhas) {
        const nome = l.nome ? normalizarNome(l.nome) : '';
        const igual = JSON.stringify(l.colunas);
        const idx = juntas.findIndex((x) => (nome ? normalizarNome(x.nome ?? '') === nome : JSON.stringify(x.colunas) === igual));
        if (idx >= 0) juntas[idx] = juntarLinha(juntas[idx], l);
        else juntas.push(l);
      }
      listas[chave] = juntas;
    }
    saida[slug] = { campos, listas };
  }
  return { ...saida };
}

/* ------------------------------------------------------------------ */
/* Prévia                                                              */
/* ------------------------------------------------------------------ */

interface Estado { plano: PlanData; metas: Goals2026; impostos: TaxesData }
type Formato = 'reais' | 'numero' | 'pct' | 'texto' | 'mesesReais' | 'mesesNumero' | 'lista';
interface Destino { destino: string; aba: string; ler: (e: Estado) => unknown; formato: Formato; observacao?: string }

/** Ausência é só null/undefined e texto vazio: 0 é um valor ("vai ficar 0"). */
const ehVazio = (v: unknown): boolean => {
  if (v === undefined || v === null || v === '') return true;
  if (Array.isArray(v)) return v.length === 0;
  if (typeof v === 'object') return !temMes(v as MonthlyData);
  return false;
};

function mostrar(v: unknown, f: Formato): string {
  switch (f) {
    case 'reais': return formatCurrency(v as number);
    case 'numero': return formatNumber(v as number);
    case 'pct': return `${String(v).replace('.', ',')}%`;
    case 'texto': return String(v).length > 80 ? `${String(v).slice(0, 80)}…` : String(v);
    case 'mesesReais': return `${formatCurrency(totalDe(v as MonthlyData))} no ano`;
    case 'mesesNumero': {
      const m = v as MonthlyData;
      const cheios = MONTHS.filter((k) => typeof m?.[k] === 'number');
      return `média de ${formatNumber(cheios.length ? totalDe(m) / cheios.length : 0)} por mês`;
    }
    case 'lista': return `${(v as unknown[]).length} ${(v as unknown[]).length === 1 ? 'item' : 'itens'}`;
  }
}

const ROTULOS_MENSAIS: Record<string, string> = {
  totalClientesAtivos: 'Clientes ativos', novosClientes: 'Clientes novos', clientesPerdidos: 'Clientes perdidos',
  leadsGerados: 'Leads gerados', leadsQualificados: 'Leads qualificados', propostasEnviadas: 'Propostas enviadas', vendasFechadas: 'Vendas fechadas',
  pipelineAtual: 'Pipeline atual', ticketMedioPipeline: 'Ticket médio do pipeline', cicloVendas: 'Ciclo de vendas',
  totalColaboradores: 'Colaboradores', contratacoes: 'Contratações', desligamentosVoluntarios: 'Desligamentos voluntários', desligamentosInvoluntarios: 'Desligamentos involuntários',
  folhaTotalAnual: 'Folha total', investimentoTD: 'Investimento em treinamento', horasTreinamento: 'Horas de treinamento', ganhoTreinamento: 'Ganho do treinamento',
  taxaAbsenteismo: 'Absenteísmo', eNPS: 'eNPS', investimentoTotal: 'Investimento em marketing', midiaPaga: 'Mídia paga', conteudo: 'Conteúdo',
  impressoes: 'Impressões', cliques: 'Cliques', conversoes: 'Conversões',
};
const EM_REAIS = new Set(['pipelineAtual', 'ticketMedioPipeline', 'folhaTotalAnual', 'investimentoTD', 'ganhoTreinamento', 'investimentoTotal', 'midiaPaga', 'conteudo']);

function destinos(r: ResultadoDoLevantamento, anoBase: number, observacoes: Record<string, string>, antes: Estado): Destino[] {
  const { patch, goals2026: g, impostos: t, extras } = r;
  const estimadas: string[] = camposEstimados(antes.plano);
  const d: Destino[] = [];
  const E = K.ABA.empresa, F = K.ABA.financeiro, MT = K.abaDeMetas(anoBase);
  const add = (destino: string, aba: string, formato: Formato, ler: (e: Estado) => unknown, observacao?: string) => d.push({ destino, aba, formato, ler, observacao });

  const perfil: [keyof CompanyProfile, string][] = [['name', 'Nome da empresa'], ['cnpj', 'CNPJ'], ['industry', 'Ramo de atividade']];
  for (const [k, rot] of perfil) if (patch.companyProfile?.[k as 'name'] !== undefined) add(`Configurações › ${rot}`, E, 'texto', (e) => e.plano.companyProfile?.[k]);
  for (const [k, rot] of SOBRE_A_EMPRESA) if (patch.companyProfile?.[k] !== undefined) add(`Configurações › ${rot}`, E, 'texto', (e) => e.plano.companyProfile?.[k]);
  if (t.regimeTributario !== undefined) add('Impostos › Regime tributário', E, 'texto', (e) => e.impostos.regimeTributario, observacoes.regime);
  if (t.anexoSimples !== undefined) add('Impostos › Anexo do Simples', E, 'texto', (e) => e.impostos.anexoSimples);
  if (t.aliquotaEfetiva !== undefined) add('Impostos › Alíquota efetiva', E, 'pct', (e) => e.impostos.aliquotaEfetiva, 'É a alíquota que o orçamento usa sobre a receita.');
  if (t.totalImpostos2024 !== undefined) add(`Impostos › Total pago em ${anoBase - 1}`, E, 'reais', (e) => e.impostos.totalImpostos2024);

  for (const s of K.SECOES_DO_FINANCEIRO) {
    if (patch.financialSheet?.[s.linha]) {
      const meses = MONTHS.filter((m) => typeof patch.financialSheet![s.linha]![m] === 'number').length;
      const resto = meses === 12 ? '' : estimadas.includes(s.linha) ? '; os outros ficam vazios' : `; os outros ${12 - meses} continuam como estavam`;
      add(`Coleta de Dados › ${s.rotulo}`, F, 'mesesReais', (e) => (e.plano.financialSheet?.[s.linha] as FinancialSheetRow | undefined)?.values2025,
        `Soma das linhas da seção, mês a mês: ${meses} de 12 meses${resto}.` +
          (estimadas.includes(s.linha) ? ' A estimativa das boas-vindas sai desta linha.' : ''));
    }
  }
  if (patch.customCustosFixos) {
    add('Coleta de Dados › Outros custos fixos', F, 'lista', (e) => e.plano.financialSheet?.customCustosFixos ?? [],
      `Linhas com o nome digitado: ${patch.customCustosFixos.map((c) => c.name).join(', ')}.`);
  }

  const mensais = (slug: string, bloco: 'commercial' | 'people' | 'marketing', tela: string) => {
    for (const [grupo, linhas] of Object.entries(patch[bloco] ?? {})) {
      for (const linha of Object.keys(linhas as object)) {
        add(`${tela} › ${ROTULOS_MENSAIS[linha] ?? linha}`, slug, EM_REAIS.has(linha) ? 'mesesReais' : 'mesesNumero',
          (e) => ((e.plano[bloco] as unknown as Record<string, Record<string, MonthlyData>> | undefined)?.[grupo]?.[linha]));
      }
    }
  };
  mensais(K.ABA.comercial, 'commercial', 'Coleta › Comercial');
  mensais(K.ABA.pessoas, 'people', 'Coleta › Pessoas');
  mensais(K.ABA.marketing, 'marketing', 'Coleta › Marketing');

  if (patch.productPortfolio) add('Análise Estratégica › Portfólio', K.ABA.produtos, 'lista', (e) => e.plano.productPortfolio ?? [],
    'Nome, receita, custo e quantidade de cada produto. Produto com o mesmo nome é atualizado, não duplicado. A observação fica guardada.');
  if (patch.salesFunnel?.rampUpTime !== undefined) add('Comercial e RH › Tempo de ramp-up', K.ABA.comercial, 'numero', (e) => e.plano.commercialPlanning?.salesFunnel?.rampUpTime);
  if (extras.setores.length || extras.contratacoes.length) add('Comercial e RH › Contratações por departamento', extras.setores.length ? K.ABA.pessoas : MT, 'lista', (e) => e.plano.hiringProjection ?? [],
    'Pessoas de hoje e custo anual por pessoa vêm da aba 5; quantas entram e o mês vêm da aba 9. Cargo e motivo ficam guardados.');

  const CX = K.ABA.caixa;
  const wc = patch.investment?.workingCapital ?? {};
  const fi = patch.investment?.financing ?? {};
  if (wc.prazoMedioRecebimento !== undefined) add('Coleta › Investimentos › Prazo médio de recebimento', CX, 'numero', (e) => e.plano.investment?.workingCapital?.prazoMedioRecebimento);
  if (wc.prazoMedioEstocagem !== undefined) add('Coleta › Investimentos › Prazo médio de estoque', CX, 'numero', (e) => e.plano.investment?.workingCapital?.prazoMedioEstocagem);
  if (wc.prazoMedioPagamento !== undefined) add('Coleta › Investimentos › Prazo médio de pagamento', CX, 'numero', (e) => e.plano.investment?.workingCapital?.prazoMedioPagamento);
  if (fi.saldoCaixaFinal2025 !== undefined) add(`Coleta › Investimentos › Saldo de caixa no fim de ${anoBase}`, CX, 'reais', (e) => e.plano.investment?.financing?.saldoCaixaFinal2025);
  if (extras.emprestimos) {
    const obs = 'Soma dos saldos dos empréstimos em aberto: até 12 parcelas restantes é curto prazo; o resto, longo prazo. Cada contrato fica guardado.';
    add('Coleta › Investimentos › Financiamento de curto prazo', CX, 'reais', (e) => e.plano.investment?.financing?.financiamentoCurtoPrazo, obs);
    add('Coleta › Investimentos › Financiamento de longo prazo', CX, 'reais', (e) => e.plano.investment?.financing?.financiamentoLongoPrazo, obs);
    if (extras.emprestimos.jurosMensalPct !== undefined) add('Investimentos › Juros da dívida atual (% ao mês)', CX, 'pct', (e) => e.plano.investment2026?.jurosDividaAtualPct,
      'Média dos juros dos empréstimos, pesada pelo saldo de cada um.');
  }
  if (extras.investimentosPlanejados.length) {
    const semMes = extras.investimentosPlanejados.filter((x) => !x.mes).map((x) => x.descricao);
    add(`Investimentos › Investimentos de ${anoBase + 1}`, CX, 'lista', (e) => e.plano.investment2026?.investimentos ?? [],
      'Como pretende pagar, prioridade e o que destrava ficam guardados.' + (semMes.length ? ` Sem mês entendido (o sistema usa janeiro): ${semMes.join(', ')}.` : ''));
  }

  const M = K.ABA.mercado;
  const mc = patch.marketCompetition ?? {};
  const mercado: [keyof MarketCompetitionData, string, Formato][] = [
    ['tamanhoMercado', 'Tamanho do mercado', 'reais'], ['taxaCrescimentoMercado', 'Crescimento do mercado', 'pct'], ['suaParticipacao', 'Sua participação', 'pct'],
    ['numConcorrentesDiretos', 'Nº de concorrentes diretos', 'numero'], ['principalConcorrente', 'Principal concorrente', 'texto'], ['seuDiferencial', 'Seu diferencial', 'texto'],
  ];
  for (const [k, rot, f] of mercado) if (mc[k] !== undefined) add(`Análise Estratégica › ${rot}`, M, f, (e) => e.plano.marketAnalysis?.marketCompetition?.[k],
    k === 'principalConcorrente' ? 'O primeiro da lista de concorrentes. Os outros e os detalhes ficam guardados.' : undefined);
  const swot: [keyof ExtrasDoLevantamento['swot'], string][] = [['strengths', 'Forças'], ['weaknesses', 'Fraquezas'], ['opportunities', 'Oportunidades'], ['threats', 'Ameaças']];
  for (const [q, rot] of swot) if (extras.swot[q].length) add(`Análise Estratégica › SWOT › ${rot}`, M, 'texto', (e) => e.plano.marketAnalysis?.swot?.[q], 'Cada item entra ao lado do que já existe; repetido não duplica.');

  if (g.financeiras?.metaReceita) add(`Metas › Meta de receita de ${anoBase + 1}`, MT, 'mesesReais', (e) => e.metas.financeiras?.metaReceita, `Distribuída pelos meses no desenho da receita de ${anoBase}.`);
  if (g.financeiras?.metaLucroLiquido !== undefined) add('Metas › Lucro líquido', MT, 'reais', (e) => e.metas.financeiras?.metaLucroLiquido);
  if (g.comerciais?.metaTicketMedio !== undefined) add('Metas › Ticket médio', MT, 'reais', (e) => e.metas.comerciais?.metaTicketMedio);
  if (g.inflacaoPrevista !== undefined) add('Metas › Inflação prevista', MT, 'pct', (e) => e.metas.inflacaoPrevista);
  if (g.pessoas?.metaTurnover !== undefined) add('Metas › Rotatividade máxima', MT, 'pct', (e) => e.metas.pessoas?.metaTurnover);
  if (g.pessoas?.metaInvestimentoTD !== undefined) add('Metas › Investimento em treinamento', MT, 'reais', (e) => e.metas.pessoas?.metaInvestimentoTD);
  for (const n of [1, 2, 3] as const) {
    const k = `objective${n}` as keyof StrategicObjectives;
    if (g.objetivosEstrategicos?.[k] !== undefined) add(`Metas › Objetivo ${n}`, MT, 'texto', (e) => e.metas.objetivosEstrategicos?.[k]);
  }
  if (extras.reajusteMedioPct !== undefined) add('Orçamento › Reajuste médio de preço', MT, 'pct', (e) => e.plano.orcamentoPelaMeta?.reajusteMedioPct);
  return d;
}

/** Chaves que vão para algum lugar do plano; o resto que vier preenchido fica só guardado. */
function chavesUsadas(anoBase: number): Set<string> {
  const usadas = new Set(K.chavesConsumidas(anoBase).map((c) => `${c.aba}|${c.chave}`));
  // listadas em chaves.ts só para a contagem por aba; não vão para nenhum campo
  usadas.delete(`${K.ABA.caixa}|${K.INVESTIMENTOS_FEITOS}`);
  usadas.delete(`${K.abaDeMetas(anoBase)}|${K.RISCOS}`);
  return usadas;
}

const TITULOS_DAS_LISTAS: Record<string, string> = {
  [K.INVESTIMENTOS_FEITOS]: 'Investimentos feitos no ano',
  [K.RISCOS]: 'Riscos da meta',
};

const linhaPreenchida = (l: LinhaLida) =>
  l.chave.startsWith('mes/') ? COLUNAS_DOS_MESES.some((c) => l.colunas[c] !== undefined) : l.colunas.B !== undefined;

function montarPrevia(lev: Levantamento, r: ResultadoDoLevantamento, antes: Estado, observacoes: Record<string, string>): ItemDaPrevia[] {
  const depois: Estado = { plano: juntarNoPlano(antes.plano, r), metas: juntarMetas(antes.metas, r), impostos: juntarImpostos(antes.impostos, r) };
  const previa: ItemDaPrevia[] = destinos(r, lev.anoBase, observacoes, antes).map((d) => {
    const a = d.ler(antes);
    const b = d.ler(depois);
    const situacao: Situacao = JSON.stringify(a) === JSON.stringify(b) ? 'igual' : ehVazio(a) ? 'novo' : 'substitui';
    return {
      destino: d.destino,
      origem: `Aba ${K.nomeDaAba(d.aba)}`,
      confianca: 'dado',
      observacao: d.observacao,
      situacao,
      aba: d.aba,
      antes: situacao === 'substitui' ? mostrar(a, d.formato) : undefined,
      depois: ehVazio(b) && d.formato !== 'lista' ? undefined : mostrar(b, d.formato),
    };
  });

  const guardado = (aba: string, destino: string, observacao: string) =>
    previa.push({ destino, origem: `Aba ${K.nomeDaAba(aba)}`, confianca: 'dado', situacao: 'guardado', aba, observacao });
  if (observacoes.aliquotaPresumido) {
    guardado(K.ABA.empresa, 'Impostos › Alíquota média sobre a venda (só guardada)',
      'No Lucro Presumido a alíquota não é aplicada sozinha: informe-a na tela de Impostos, onde o IRPJ e a CSLL são tratados.');
  }
  const canais = lev.abas[K.ABA.comercial]?.listas[K.CANAIS] ?? [];
  if (canais.length) {
    guardado(K.ABA.comercial, 'Comercial e RH › Canais de venda (só guardados)',
      `${canais.length} ${canais.length === 1 ? 'canal' : 'canais'}: histórico de ${lev.anoBase}; servirá de referência no planejamento comercial.`);
  }

  // o que veio preenchido e não tem lugar no PLAN: guardado, uma linha por aba
  const usadas = chavesUsadas(lev.anoBase);
  usadas.add(`${K.ABA.comercial}|${K.CANAIS}`); // já tem a linha própria acima
  for (const slug of K.abasDeDados(lev.anoBase)) {
    const a = lev.abas[slug];
    if (!a) continue;
    const nomes: string[] = [];
    for (const l of Object.values(a.campos)) {
      if (usadas.has(`${slug}|${l.chave}`) || !linhaPreenchida(l)) continue;
      if (slug === K.ABA.financeiro && K.PREFIXOS_CONSUMIDOS.some((p) => l.chave.startsWith(p.prefixo))) continue;
      nomes.push(l.nome?.trim() || humanizar(l.chave));
    }
    for (const [chave, linhas] of Object.entries(a.listas)) {
      if (usadas.has(`${slug}|${chave}`) || !linhas.length) continue;
      nomes.push(`${TITULOS_DAS_LISTAS[chave] ?? humanizar(chave)} (${linhas.length} ${linhas.length === 1 ? 'linha' : 'linhas'})`);
    }
    if (nomes.length) {
      previa.push({
        destino: 'Guardado; ainda sem tela no PLAN',
        origem: `Aba ${K.nomeDaAba(slug)}`,
        confianca: 'dado',
        situacao: 'guardado',
        aba: slug,
        observacao: nomes.join(' · '),
      });
    }
  }
  return previa;
}

function resumirAbas(lev: Levantamento): ResultadoDoLevantamento['resumoPorAba'] {
  const listas = K.listasDaAba(lev.anoBase);
  return K.abasDeDados(lev.anoBase).map((slug) => {
    const a = lev.abas[slug] ?? { campos: {}, listas: {} };
    const campos = Object.values(a.campos);
    const ids = listas[slug] ?? [];
    return {
      aba: slug,
      total: campos.length + ids.length,
      preenchidos: campos.filter(linhaPreenchida).length + ids.filter((id) => (a.listas[id] ?? []).length > 0).length,
    };
  });
}
