import { MONTHS } from '../types';
import type { Goals2026, MonthlyData, PlanData, Scenarios2026, TaxesData, View } from '../types';
import { camposEstimados } from './estimativaInicial';
import { entradaDaPonte, metaEstaExplicada, ponteDaMeta } from './calculos/orcamentoPelaMeta';
import { decisaoValida, fechamentoSeguro } from './calculos/fecharAMeta';

/**
 * A trilha lê o plano como ele é salvo e diz o que a pessoa já fez. Não grava nada: "feita" quer
 * dizer que há dado da pessoa (digitado ou importado), nunca que ela abriu a tela nem que o
 * sistema preencheu sozinho. Plano antigo com campo faltando conta como em branco, sem erro.
 */
export type EstadoDaEtapa = 'em-branco' | 'comecada' | 'feita';
export type IdDaEtapa = 'empresa' | 'numeros' | 'impostos' | 'analise' | 'metas' | 'okrs' | 'comercial' | 'fechar' | 'orcamento';

/** `noMenu` é o nome do item no menu lateral, que nem sempre é o rótulo da etapa. */
export interface Etapa { id: IdDaEtapa; rotulo: string; noMenu: string; descricao: string; view: View }

// Cada etapa na ordem do Guia de Uso.
export const etapasDoAno = (anoBase: number): Etapa[] => [
    { id: 'empresa', rotulo: 'Dados da empresa', noMenu: 'Configurações', descricao: 'Nome e ramo', view: 'settings' },
    { id: 'numeros', rotulo: `Números de ${anoBase}`, noMenu: `Coleta de Dados ${anoBase}`, descricao: 'Receita, custos e despesas', view: 'data-collection' },
    { id: 'impostos', rotulo: 'Impostos', noMenu: 'Impostos', descricao: 'Carga tributária', view: 'taxes' },
    { id: 'analise', rotulo: 'Análise estratégica', noMenu: 'Análise Estratégica', descricao: 'Forças, fraquezas, oportunidades e ameaças', view: 'strategic-analysis' },
    { id: 'metas', rotulo: 'Metas e objetivos', noMenu: 'Metas e Objetivos', descricao: 'Onde quer chegar', view: 'goal-setting' },
    { id: 'okrs', rotulo: 'OKRs e KPIs', noMenu: 'OKRs e KPIs', descricao: 'Desdobrar os objetivos', view: 'okrs-kpis' },
    { id: 'comercial', rotulo: 'Comercial e RH', noMenu: 'Comercial e RH', descricao: 'Canais e contratações', view: 'commercial-planning' },
    { id: 'fechar', rotulo: 'Fechar a meta', noMenu: 'Fechar a meta', descricao: 'A soma das áreas bater com a meta', view: 'fechar-a-meta' },
    { id: 'orcamento', rotulo: 'Orçamento e cenários', noMenu: 'Orçamento e Cenários', descricao: 'Projetar a receita', view: 'scenario-planning' },
];

export interface PlanoParaTrilha {
    planData?: Partial<PlanData> | null;
    goals2026?: Partial<Goals2026> | null;
    scenarios2026?: Partial<Scenarios2026> | null;
    taxes?: Partial<TaxesData> | null;
}

export interface EtapaAvaliada extends Etapa { estado: EstadoDaEtapa; oQueFalta: string }
export interface Progresso { feitas: number; total: number; proxima: EtapaAvaliada | null; etapas: EtapaAvaliada[] }

// Dias úteis de fábrica do funil (initialPlanData em usePlanData): igual a ele, a pessoa não mexeu.
const DIAS_UTEIS_DE_FABRICA = 252;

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
    if (estimado) return avaliacao('comecada', 'trocar a estimativa pelos números reais, ou confirmar no aviso amarelo que já são os seus');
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
    if (preenchidos === 4) return avaliacao('feita', '');
    // Oceano Azul, Bowman e mercado também vêm do diagnóstico; as notas dos fatores (nascem 3) não contam.
    const m = plano.planData?.marketAnalysis;
    const mercado = m?.marketCompetition;
    const outro = Object.values(m?.blueOcean?.fourActions ?? {}).some(temTexto) || (m?.bowmanClockProducts ?? []).length > 0
        || positivo(mercado?.tamanhoMercado) || positivo(mercado?.taxaCrescimentoMercado) || positivo(mercado?.suaParticipacao) || positivo(mercado?.numConcorrentesDiretos)
        || temTexto(mercado?.principalConcorrente) || temTexto(mercado?.seuDiferencial);
    return avaliacao(preenchidos > 0 || outro ? 'comecada' : 'em-branco', 'escrever ao menos um item em cada quadrante da análise');
}

function metas(plano: PlanoParaTrilha): Avaliacao {
    const fin = plano.goals2026?.financeiras;
    const objetivos = plano.goals2026?.objetivosEstrategicos;
    if (algumMes(fin?.metaReceita, v => v > 0)) return avaliacao('feita', '');
    const com = plano.goals2026?.comerciais;
    const pes = plano.goals2026?.pessoas;
    // Metas comerciais e de pessoas também vêm da importação do diagnóstico; nascem zeradas.
    const outra = positivo(fin?.metaMargemEbitda) || positivo(fin?.metaLucroLiquido) || Object.values(objetivos ?? {}).some(temTexto)
        || algumMes(com?.metaNumClientes, v => v > 0) || positivo(com?.metaTicketMedio) || positivo(com?.metaTaxaConversao)
        || Object.values(pes ?? {}).some(positivo);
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
    // Funil e drivers vêm da tela e da importação do diagnóstico; os dias úteis nascem em 252 e só valem se mudaram.
    const funil = plano.planData?.commercialPlanning?.salesFunnel;
    const drivers = Object.values(plano.planData?.commercialPlanning?.driverBasedPlanning ?? {});
    const diasUteis = funil?.workingDays;
    const funilMexido = (positivo(diasUteis) && diasUteis !== DIAS_UTEIS_DE_FABRICA)
        || [funil?.conversionRateLeadToMql, funil?.conversionRateMqlToSql, funil?.conversionRateSqlToSale, funil?.activitiesPerRep, funil?.avgTicket, funil?.rampUpTime].some(positivo);
    const driverMexido = drivers.some(d => algumMes(d as MonthlyData, v => v > 0));
    const feita = canais.some(c => positivo(c?.budget) || positivo(c?.leads) || positivo(c?.expectedRevenue)) || contratacoes.some(h => positivo(h?.newHires)) || funilMexido || driverMexido;
    return avaliacao(feita ? 'feita' : canais.length > 0 || contratacoes.length > 0 ? 'comecada' : 'em-branco', 'cadastrar os canais de venda ou as contratações previstas');
}

function orcamento(plano: PlanoParaTrilha, numerosFeita: boolean, anoBase: number): Avaliacao {
    // O crescimento nasce em 10 e a projeção é recalculada sozinha: nenhum dos dois prova que a pessoa mexeu.
    // O sinal é escolher a entrada manual de algum cenário ou escrever gatilhos/ações de algum deles.
    const nomes = ['Otimista', 'Conservador', 'Disruptivo'] as const;
    const manual = nomes.some(n => plano.planData?.scenariosInputMode?.[n] === 'manual');
    const escrito = nomes.some(n => temTexto(plano.planData?.scenarioRelatedData?.[n]?.decisionTriggers) || temTexto(plano.planData?.scenarioRelatedData?.[n]?.strategicActions));
    const sinal = manual || escrito;
    const modoMeta = nomes.some(n => plano.planData?.scenariosInputMode?.[n] === 'meta');
    if (!numerosFeita) return avaliacao(sinal || modoMeta ? 'comecada' : 'em-branco', `terminar os números de ${anoBase} antes de fechar o orçamento`);
    if (sinal) return avaliacao('feita', '');
    if (modoMeta) {
        // Partir da meta só fecha a etapa quando a ponte explica a meta inteira (mesma conta da tela).
        const ponte = ponteDaMeta(entradaDaPonte(plano));
        if (ponte.meta <= 0) return avaliacao('comecada', 'definir a meta de receita para o orçamento partir dela');
        // Sobra (as áreas entregam mais que a meta) também fecha: nada da meta ficou sem dono.
        const explicada = metaEstaExplicada(ponte) || ponte.faltaExplicar < 0;
        return avaliacao(explicada ? 'feita' : 'comecada', 'explicar de onde vem o que falta para a meta');
    }
    return avaliacao('em-branco', 'revisar o crescimento e escrever os gatilhos e as ações de um cenário');
}

function fechar(plano: PlanoParaTrilha, anoBase: number): Avaliacao {
    // Mesma conta e mesma tolerância do quadro "De onde vem a receita" (metaEstaExplicada). Sobra não fecha:
    // a pessoa decide se sobe a meta, baixa os canais ou deixa como está (com motivo).
    const ponte = ponteDaMeta(entradaDaPonte(plano));
    if (ponte.meta <= 0) return avaliacao('em-branco', 'definir a meta de receita do ano');
    if (ponte.semHistorico) return avaliacao('em-branco', `lançar a receita de ${anoBase} para comparar com a meta`);
    // Ou a pessoa decidiu (Fechar a meta) e meta e soma continuam as do momento da decisão.
    if (metaEstaExplicada(ponte) || decisaoValida(fechamentoSeguro(plano.planData?.fechamentoDaMeta), ponte)) return avaliacao('feita', '');
    return avaliacao('comecada', 'decidir como a soma das áreas fecha com a meta');
}

export function progressoDoPlano(plano: PlanoParaTrilha, anoBase: number): Progresso {
    const n = numeros(plano);
    const por: Record<IdDaEtapa, Avaliacao> = {
        empresa: empresa(plano), numeros: n, impostos: impostos(plano), analise: analise(plano), metas: metas(plano),
        okrs: okrs(plano), comercial: comercial(plano), fechar: fechar(plano, anoBase), orcamento: orcamento(plano, n.estado === 'feita', anoBase),
    };
    const etapas: EtapaAvaliada[] = etapasDoAno(anoBase).map(e => ({ ...e, ...por[e.id] }));
    return { feitas: etapas.filter(e => e.estado === 'feita').length, total: etapas.length, proxima: etapas.find(e => e.estado !== 'feita') ?? null, etapas };
}
