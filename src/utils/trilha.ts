import { MONTHS } from '../types';
import type { Goals2026, MonthlyData, PlanData, Scenarios2026, TaxesData, View } from '../types';
import { camposEstimados } from './estimativaInicial';

/**
 * A trilha lê o plano como ele é salvo e diz o que a pessoa já fez. Não grava nada: "feita" quer
 * dizer que há dado da pessoa (digitado ou importado), nunca que ela abriu a tela nem que o
 * sistema preencheu sozinho. Plano antigo com campo faltando conta como em branco, sem erro.
 */
export type EstadoDaEtapa = 'em-branco' | 'comecada' | 'feita';
export type IdDaEtapa = 'empresa' | 'numeros' | 'impostos' | 'analise' | 'metas' | 'okrs' | 'comercial' | 'orcamento';

export interface Etapa { id: IdDaEtapa; rotulo: string; descricao: string; view: View }

// Cada etapa na ordem do Guia de Uso. Os rótulos que dependem do ano usam {anoBase}.
const MODELO: { id: IdDaEtapa; rotulo: string; descricao: string; view: View }[] = [
    { id: 'empresa', rotulo: 'Dados da empresa', descricao: 'Nome e ramo', view: 'settings' },
    { id: 'numeros', rotulo: 'Números de {anoBase}', descricao: 'Receita, custos e despesas', view: 'data-collection' },
    { id: 'impostos', rotulo: 'Impostos', descricao: 'Carga tributária', view: 'taxes' },
    { id: 'analise', rotulo: 'Análise estratégica', descricao: 'Forças, fraquezas, oportunidades e ameaças', view: 'strategic-analysis' },
    { id: 'metas', rotulo: 'Metas e objetivos', descricao: 'Onde quer chegar', view: 'goal-setting' },
    { id: 'okrs', rotulo: 'OKRs e KPIs', descricao: 'Desdobrar os objetivos', view: 'okrs-kpis' },
    { id: 'comercial', rotulo: 'Comercial e RH', descricao: 'Canais e contratações', view: 'commercial-planning' },
    { id: 'orcamento', rotulo: 'Orçamento e cenários', descricao: 'Projetar a receita', view: 'scenario-planning' },
];

export const ETAPAS: Etapa[] = MODELO;

export interface PlanoParaTrilha {
    planData?: Partial<PlanData> | null;
    goals2026?: Partial<Goals2026> | null;
    scenarios2026?: Partial<Scenarios2026> | null;
    taxes?: Partial<TaxesData> | null;
}

export interface EtapaAvaliada extends Etapa { estado: EstadoDaEtapa; oQueFalta: string }
export interface Progresso { feitas: number; total: number; proxima: EtapaAvaliada | null; etapas: EtapaAvaliada[] }

// Crescimento de fábrica do cenário Conservador (initialScenarios em usePlanData): sem isso, um plano novo
// pareceria ter o orçamento começado.
const CRESCIMENTO_DE_FABRICA_CONSERVADOR = 10;

const temTexto = (t: unknown) => typeof t === 'string' && t.trim() !== '';
const positivo = (n: unknown) => typeof n === 'number' && n > 0;
const algumMes = (m: MonthlyData | undefined | null, regra: (v: number) => boolean) => MONTHS.some(mes => regra(m?.[mes] ?? 0));

type Avaliacao = { estado: EstadoDaEtapa; oQueFalta: string };
const avaliacao = (estado: EstadoDaEtapa, oQueFalta: string): Avaliacao => ({ estado, oQueFalta: estado === 'feita' ? '' : oQueFalta });

function empresa(plano: PlanoParaTrilha): Avaliacao {
    const perfil = plano.planData?.companyProfile;
    const nome = temTexto(perfil?.name);
    const ramo = temTexto(perfil?.industry);
    const falta = !nome && !ramo ? 'preencher o nome e o ramo da empresa' : !nome ? 'preencher o nome da empresa' : 'preencher o ramo da empresa';
    return avaliacao(nome && ramo ? 'feita' : nome || ramo ? 'comecada' : 'em-branco', falta);
}

function numeros(plano: PlanoParaTrilha): Avaliacao {
    const folha = plano.planData?.financialSheet;
    const receita = algumMes(folha?.receitaBruta?.values2025, v => v > 0);
    const linhasDeCusto = [
        folha?.folhaPagamento, folha?.aluguel, folha?.despesasOperacionais, folha?.marketingFixo, folha?.administrativo,
        folha?.cmv, folha?.comissoes, folha?.fretes,
        ...(folha?.customCustosFixos ?? []), ...(folha?.customCustosVariaveis ?? []),
    ];
    const custo = linhasDeCusto.some(l => algumMes(l?.values2025, v => v !== 0));
    const qualquerLinha = receita || custo || algumMes(folha?.impostosSobreFaturamento?.values2025, v => v !== 0);
    const estimado = camposEstimados({ estimativaInicial: plano.planData?.estimativaInicial, financialSheet: folha }).length > 0;
    if (receita && custo && !estimado) return avaliacao('feita', '');
    if (!qualquerLinha) return avaliacao('em-branco', 'lançar a receita, os custos e as despesas');
    if (estimado) return avaliacao('comecada', 'trocar a estimativa pelos números reais');
    return avaliacao('comecada', receita ? 'lançar os custos e despesas' : 'lançar a receita');
}

function impostos(plano: PlanoParaTrilha): Avaliacao {
    // Sem meio-termo: o regime já nasce escolhido de fábrica, então só valor digitado conta.
    const t = plano.taxes;
    const algum = !!t && Object.values(t).some(positivo);
    return avaliacao(algum ? 'feita' : 'em-branco', 'informar a carga de impostos da empresa');
}

function analise(plano: PlanoParaTrilha): Avaliacao {
    const swot = plano.planData?.marketAnalysis?.swot;
    const preenchidos = [swot?.strengths, swot?.weaknesses, swot?.opportunities, swot?.threats].filter(temTexto).length;
    return avaliacao(preenchidos === 4 ? 'feita' : preenchidos > 0 ? 'comecada' : 'em-branco', 'escrever ao menos um item em cada quadrante da análise');
}

function metas(plano: PlanoParaTrilha): Avaliacao {
    const fin = plano.goals2026?.financeiras;
    const objetivos = plano.goals2026?.objetivosEstrategicos;
    if (algumMes(fin?.metaReceita, v => v > 0)) return avaliacao('feita', '');
    const outra = positivo(fin?.metaMargemEbitda) || positivo(fin?.metaLucroLiquido) || Object.values(objetivos ?? {}).some(temTexto);
    return avaliacao(outra ? 'comecada' : 'em-branco', 'definir a meta de receita do ano');
}

function okrs(plano: PlanoParaTrilha): Avaliacao {
    const lista = plano.planData?.okrsAndKpis?.okrs ?? [];
    if (lista.some(o => temTexto(o?.objective) && (o?.keyResults ?? []).some(k => temTexto(k?.name)))) return avaliacao('feita', '');
    // KPIs e OKRs nascem vazios: qualquer um cadastrado é dado da pessoa.
    const kpis = Object.values(plano.planData?.okrsAndKpis?.kpis ?? {}).some(l => Array.isArray(l) && l.length > 0);
    const comecada = lista.some(o => temTexto(o?.objective)) || kpis;
    return avaliacao(comecada ? 'comecada' : 'em-branco', 'criar um objetivo com ao menos um resultado-chave');
}

function comercial(plano: PlanoParaTrilha): Avaliacao {
    // Canais e contratações nascem vazios de fábrica: qualquer linha é da pessoa.
    const canais = plano.planData?.commercialPlanning?.demandPlanning?.channels ?? [];
    const contratacoes = plano.planData?.hiringProjection ?? [];
    const feita = canais.some(c => positivo(c?.budget) || positivo(c?.leads) || positivo(c?.expectedRevenue)) || contratacoes.some(h => positivo(h?.newHires));
    return avaliacao(feita ? 'feita' : canais.length > 0 || contratacoes.length > 0 ? 'comecada' : 'em-branco', 'cadastrar os canais de venda ou as contratações previstas');
}

function orcamento(plano: PlanoParaTrilha, numerosFeita: boolean, anoBase: number): Avaliacao {
    const crescimento = plano.scenarios2026?.Conservador?.growthPercentage;
    const definido = typeof crescimento === 'number';
    // O crescimento já vem de fábrica e as boas-vindas gravam o dos três cenários: só vale como começo se mudou.
    const mexeu = definido && (crescimento !== CRESCIMENTO_DE_FABRICA_CONSERVADOR || algumMes(plano.scenarios2026?.Conservador?.projection?.receitaBruta, v => v > 0));
    if (!numerosFeita) return avaliacao(mexeu ? 'comecada' : 'em-branco', `terminar os números de ${anoBase} antes de fechar o orçamento`);
    return avaliacao(definido ? 'feita' : 'em-branco', 'definir o crescimento do cenário Conservador');
}

export function progressoDoPlano(plano: PlanoParaTrilha, anoBase: number): Progresso {
    const n = numeros(plano);
    const por: Record<IdDaEtapa, Avaliacao> = {
        empresa: empresa(plano), numeros: n, impostos: impostos(plano), analise: analise(plano), metas: metas(plano),
        okrs: okrs(plano), comercial: comercial(plano), orcamento: orcamento(plano, n.estado === 'feita', anoBase),
    };
    const etapas: EtapaAvaliada[] = ETAPAS.map(e => ({ ...e, rotulo: e.rotulo.replace('{anoBase}', String(anoBase)), ...por[e.id] }));
    return { feitas: etapas.filter(e => e.estado === 'feita').length, total: etapas.length, proxima: etapas.find(e => e.estado !== 'feita') ?? null, etapas };
}
