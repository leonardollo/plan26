/**
 * As chaves da planilha de levantamento que o importador consome.
 *
 * São as mesmas que `scripts/levantamento/gerar_modelo.py` escreve na coluna Z de cada linha. Todo uso de
 * chave no importador passa por aqui, e um teste confere cada uma contra a planilha vazia de
 * `public/modelos/`: se o gerador mudar um nome, o teste quebra antes do aluno.
 */

// ano-real:início
// O arquivo publicado é o do formato v1 (anoBase=2026); o nome não muda com o ano do plano aberto.
export const CAMINHO_DO_MODELO = '/modelos/PLAN-levantamento-2026.xlsx';
// ano-real:fim
export const TAMANHO_MAXIMO_DO_ARQUIVO = 5 * 1024 * 1024;

export const MARCA = 'PLAN-LEVANTAMENTO';
export const VERSAO_ACEITA = 'v1';

export const ABA = {
  empresa: '1-empresa',
  financeiro: '2-financeiro',
  produtos: '3-produtos-e-clientes',
  comercial: '4-comercial',
  pessoas: '5-pessoas',
  marketing: '6-marketing',
  caixa: '7-caixa-e-dividas',
  mercado: '8-mercado',
} as const;

/** A aba de metas leva o ano do plano no nome ("9. Metas <ano do plano>"). */
export const abaDeMetas = (anoBase: number) => `9-metas-${anoBase + 1}`;

export const NOMES_DAS_ABAS: Record<string, string> = {
  [ABA.empresa]: '1. Empresa',
  [ABA.financeiro]: '2. Financeiro',
  [ABA.produtos]: '3. Produtos e clientes',
  [ABA.comercial]: '4. Comercial',
  [ABA.pessoas]: '5. Pessoas',
  [ABA.marketing]: '6. Marketing',
  [ABA.caixa]: '7. Caixa e dívidas',
  [ABA.mercado]: '8. Mercado',
};
export const nomeDaAba = (slug: string) =>
  NOMES_DAS_ABAS[slug] ?? (slug.startsWith('9-metas-') ? `9. Metas ${slug.slice(8)}` : slug);

export const abasDeDados = (anoBase: number): string[] => [...Object.values(ABA), abaDeMetas(anoBase)];

/* ---------- 1. Empresa ---------- */
export const EMPRESA = {
  nome: 'campo/nome-da-empresa',
  cnpj: 'campo/cnpj',
  ramo: 'campo/ramo-de-atividade',
  regime: 'campo/regime-tributario',
  anexo: 'campo/anexo-do-simples',
  aliquota: 'campo/aliquota-media-sobre-a-venda-em-ano-base',
  impostosAnoAnterior: 'campo/total-de-impostos-pagos-em-ano-anterior-r',
  // "Sobre a empresa" do perfil (só entram onde o perfil está vazio)
  tipoDeNegocio: 'campo/tipo-de-negocio',
  cidade: 'campo/cidade-e-estado',
  vendePara: 'campo/vende-para',
  comoOClienteCompra: 'campo/como-o-cliente-compra',
  capacidade: 'campo/capacidade-maxima-por-mes',
  mesesFortes: 'campo/meses-mais-fortes-do-ano',
  mesesFracos: 'campo/meses-mais-fracos-do-ano',
} as const;

/* ---------- 2. Financeiro: cada seção soma, mês a mês, numa linha do sistema ---------- */
export const SECOES_DO_FINANCEIRO = [
  { secao: 'mes/receita-bruta/', linha: 'receitaBruta', rotulo: 'Receita bruta' },
  { secao: 'mes/impostos-sobre-a-venda/', linha: 'impostosSobreFaturamento', rotulo: 'Impostos sobre a venda' },
  { secao: 'mes/custo-do-que-foi-vendido/', linha: 'cmv', rotulo: 'CMV' },
  { secao: 'mes/comissoes-e-taxas/', linha: 'comissoes', rotulo: 'Comissões' },
  { secao: 'mes/fretes/', linha: 'fretes', rotulo: 'Fretes' },
  { secao: 'mes/folha-de-pagamento/', linha: 'folhaPagamento', rotulo: 'Folha de pagamento' },
  { secao: 'mes/aluguel/', linha: 'aluguel', rotulo: 'Aluguel' },
  { secao: 'mes/despesas-operacionais/', linha: 'despesasOperacionais', rotulo: 'Despesas operacionais' },
  { secao: 'mes/marketing/', linha: 'marketingFixo', rotulo: 'Marketing' },
  { secao: 'mes/administrativo/', linha: 'administrativo', rotulo: 'Administrativo' },
] as const;
export const SECAO_OUTROS_FIXOS = 'mes/outros-custos-fixos/';
export const SECAO_FORA_DA_OPERACAO = 'mes/fora-da-operacao/';

/* ---------- 3. Produtos e clientes ---------- */
export const PRODUTOS = 'lista/produtos';

/* ---------- 4. Comercial ---------- */
export const COMERCIAL = {
  clientes: {
    totalClientesAtivos: 'mes/clientes/no-total-clientes-ativos',
    novosClientes: 'mes/clientes/no-clientes-novos',
    clientesPerdidos: 'mes/clientes/no-clientes-perdidos',
  },
  funilComercial: {
    leadsGerados: 'mes/funil-comercial/no-leads-gerados',
    leadsQualificados: 'mes/funil-comercial/no-leads-qualificados',
    propostasEnviadas: 'mes/funil-comercial/no-propostas-enviadas',
    vendasFechadas: 'mes/funil-comercial/no-vendas-fechadas',
  },
  pipeline: {
    pipelineAtual: 'mes/pipeline/pipeline-atual-r',
    ticketMedioPipeline: 'mes/pipeline/ticket-medio-pipeline-r',
    cicloVendas: 'mes/pipeline/ciclo-de-vendas-dias',
  },
} as const;
export const CANAIS = 'lista/canais';
export const TEMPO_DE_RAMPA = 'campo/tempo-para-um-vendedor-novo-render-meses';

/* ---------- 5. Pessoas ---------- */
export const PESSOAS = {
  headcount: {
    totalColaboradores: 'mes/equipe/no-total-colaboradores',
    contratacoes: 'mes/equipe/no-contratacoes',
    desligamentosVoluntarios: 'mes/equipe/no-desligamentos-voluntarios',
    desligamentosInvoluntarios: 'mes/equipe/no-desligamentos-involuntarios',
  },
  custos: { folhaTotalAnual: 'mes/custos/folha-total-r' },
  treinamento: {
    investimentoTD: 'mes/treinamento/investimento-t-d-r',
    horasTreinamento: 'mes/treinamento/horas-de-treinamento',
    ganhoTreinamento: 'mes/treinamento/ganho-resultado-do-t-d-r',
  },
  clima: { taxaAbsenteismo: 'mes/clima/taxa-absenteismo', eNPS: 'mes/clima/enps' },
} as const;
export const SETORES = 'lista/setores';

/* ---------- 6. Marketing ---------- */
export const MARKETING = {
  investimentos: {
    investimentoTotal: 'mes/investimentos/investimento-total-r',
    midiaPaga: 'mes/investimentos/midia-paga-r',
    conteudo: 'mes/investimentos/conteudo-r',
  },
  performance: {
    impressoes: 'mes/anuncios-na-internet/impressoes',
    cliques: 'mes/anuncios-na-internet/cliques',
    conversoes: 'mes/anuncios-na-internet/conversoes-leads',
  },
} as const;

/* ---------- 7. Caixa e dívidas ---------- */
export const CAIXA = {
  saldo: 'campo/dinheiro-em-caixa-e-bancos-r',
  prazoRecebimento: 'campo/prazo-medio-de-recebimento-dias',
  prazoEstoque: 'campo/prazo-medio-de-estoque-dias',
  prazoPagamento: 'campo/prazo-medio-de-pagamento-dias',
} as const;
export const EMPRESTIMOS = 'lista/emprestimos';
export const INVESTIMENTOS_PLANEJADOS = 'lista/investimentos-planejados';

/* ---------- 8. Mercado ---------- */
export const MERCADO = {
  tamanho: 'campo/tamanho-do-mercado-na-sua-area-r-por-ano',
  crescimento: 'campo/o-mercado-deve-crescer-ou-cair-em-ano-plano',
  fatia: 'campo/sua-fatia-do-mercado-hoje',
  concorrentes: 'campo/no-de-concorrentes-diretos',
  diferencial: 'campo/seu-principal-diferencial',
} as const;
export const CONCORRENTES = 'lista/concorrentes';
export const SWOT = 'lista/swot';

/* ---------- 9. Metas ---------- */
export const METAS = {
  receita: 'campo/quanto-quer-faturar-em-ano-plano-r',
  lucro: 'campo/quanto-quer-que-sobre-em-ano-plano-r',
  ticket: 'campo/ticket-medio-desejado-r',
  reajuste: 'campo/reajuste-medio-de-preco-previsto-para-ano-plano',
  inflacao: 'campo/inflacao-que-voce-espera-para-ano-plano',
  rotatividade: 'campo/rotatividade-maxima-aceitavel-da-equipe',
  treinamento: 'campo/quanto-pretende-investir-em-treinamento-r',
} as const;
export const OBJETIVOS = 'lista/objetivos';
export const CONTRATACOES = 'lista/contratacoes';

/** O gerador não deu nome à grade "Investimentos feitos no ano base": a chave dela saiu como `lista/none`. */
export const INVESTIMENTOS_FEITOS = 'lista/none';
export const RISCOS = 'lista/riscos';

/** Todas as listas de cada aba, para contar "N de M preenchidos" mesmo quando a lista veio vazia. */
export const listasDaAba = (anoBase: number): Record<string, string[]> => ({
  [ABA.produtos]: [PRODUTOS],
  [ABA.comercial]: [CANAIS],
  [ABA.pessoas]: [SETORES],
  [ABA.caixa]: [EMPRESTIMOS, INVESTIMENTOS_FEITOS, INVESTIMENTOS_PLANEJADOS],
  [ABA.mercado]: [CONCORRENTES, SWOT],
  [abaDeMetas(anoBase)]: [OBJETIVOS, CONTRATACOES, RISCOS],
});

const folhas = (o: object): string[] =>
  Object.values(o).flatMap((v) => (typeof v === 'string' ? [v] : folhas(v)));

/** Toda chave exata que o importador lê, por aba. Os prefixos de seção estão em `PREFIXOS_CONSUMIDOS`. */
export const chavesConsumidas = (anoBase: number): { aba: string; chave: string }[] => [
  ...folhas(EMPRESA).map((chave) => ({ aba: ABA.empresa, chave })),
  ...[PRODUTOS].map((chave) => ({ aba: ABA.produtos, chave })),
  ...[...folhas(COMERCIAL), CANAIS, TEMPO_DE_RAMPA].map((chave) => ({ aba: ABA.comercial, chave })),
  ...[...folhas(PESSOAS), SETORES].map((chave) => ({ aba: ABA.pessoas, chave })),
  ...folhas(MARKETING).map((chave) => ({ aba: ABA.marketing, chave })),
  ...[...folhas(CAIXA), EMPRESTIMOS, INVESTIMENTOS_PLANEJADOS].map((chave) => ({ aba: ABA.caixa, chave })),
  ...[...folhas(MERCADO), CONCORRENTES, SWOT].map((chave) => ({ aba: ABA.mercado, chave })),
  ...[...folhas(METAS), OBJETIVOS, CONTRATACOES].map((chave) => ({ aba: abaDeMetas(anoBase), chave })),
  ...Object.entries(listasDaAba(anoBase)).flatMap(([aba, listas]) => listas.map((chave) => ({ aba, chave }))),
];

export const PREFIXOS_CONSUMIDOS: { aba: string; prefixo: string }[] = [
  ...SECOES_DO_FINANCEIRO.map((s) => ({ aba: ABA.financeiro, prefixo: s.secao })),
  { aba: ABA.financeiro, prefixo: SECAO_OUTROS_FIXOS },
];
