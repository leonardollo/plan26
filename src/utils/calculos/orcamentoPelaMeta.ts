import {
    MONTHS, CustomLineItem, CustomProjectionLineItem, FinancialSheetData, Goals2026, MonthlyData, PlanData,
    ScenarioInputMode, ScenarioProjectionData, TaxesData, View,
} from '../../types';
import { projetarCenario } from './cenario';
import { aliquotaDoAnoDoPlano, num } from './impostos';

const mesesComZero = (): MonthlyData => MONTHS.reduce((acc, m) => ({ ...acc, [m]: 0 }), {} as MonthlyData);

// Limites contra número digitado ou importado absurdo: nenhuma conta deste módulo pode sair NaN ou Infinity.
export const LIMITE_MENSAL = 1e12;
const PCT_MIN = -100;
const PCT_MAX = 1000;
const limitar = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));
/** Valor em reais de um mês, dentro de ±1e12. */
const valorSeguro = (v: unknown) => limitar(num(v), -LIMITE_MENSAL, LIMITE_MENSAL);
/** Meta de um mês: negativa vale 0, acima do limite vale o limite. */
const metaDoMes = (v: unknown) => limitar(num(v), 0, LIMITE_MENSAL);
const pctSeguro = (v: number) => limitar(v, PCT_MIN, PCT_MAX);
const finito = (v: number) => (Number.isFinite(v) ? v : 0);
const listaSegura = <T,>(v: T[] | undefined | null): T[] => (Array.isArray(v) ? v : []);

export const totalDoAno = (valores: MonthlyData | undefined): number =>
    MONTHS.reduce((s, m) => s + num(valores?.[m]), 0);

const totalSeguro = (valores: MonthlyData | undefined): number =>
    MONTHS.reduce((s, m) => s + valorSeguro(valores?.[m]), 0);

/** A meta de receita mês a mês, com cada mês dentro dos limites. */
export const metaSegura = (metaReceita: MonthlyData | undefined): MonthlyData =>
    MONTHS.reduce((acc, m) => ({ ...acc, [m]: metaDoMes(metaReceita?.[m]) }), {} as MonthlyData);

const totalDaMeta = (metaReceita: MonthlyData | undefined) => totalDoAno(metaSegura(metaReceita));

// Modo meta só manda quando há meta: meta vazia cai no percentual, nunca em receita zero silenciosa.
export const metaAtiva = (modo: ScenarioInputMode | undefined, metaReceita: MonthlyData | undefined): boolean =>
    modo === 'meta' && totalDaMeta(metaReceita) > 0;

/**
 * Crescimento que o cenário de fato projeta. Com meta ativa, é o da meta sobre o ano base (null sem ano base);
 * fora dela, exatamente o número que cada tela já calculava.
 */
export function crescimentoEfetivoPct(
    modo: ScenarioInputMode | undefined, metaReceita: MonthlyData | undefined, receitaBaseAnual: number, crescimentoAtualPct: number,
): number | null {
    if (!metaAtiva(modo, metaReceita)) return crescimentoAtualPct;
    const base = num(receitaBaseAnual);
    if (base <= 0) return null;
    const c = (totalDaMeta(metaReceita) / base - 1) * 100;
    return Number.isFinite(c) ? c : null;
}

/** Reparte a meta do ano pelos meses no desenho do ano base. */
export function distribuirMeta(metaAnual: number, receitaBase: MonthlyData | undefined): MonthlyData {
    const meta = limitar(num(metaAnual), 0, LIMITE_MENSAL * 12);
    if (meta <= 0) return mesesComZero();
    const iguais = () => MONTHS.reduce((acc, m) => ({ ...acc, [m]: meta / 12 }), {} as MonthlyData);
    const comReceita = MONTHS.filter(m => valorSeguro(receitaBase?.[m]) > 0);
    if (comReceita.length === 0) return iguais();
    // Mês sem receita no ano base (empresa que abriu no meio do ano) recebe a média dos meses com receita.
    const media = comReceita.reduce((s, m) => s + valorSeguro(receitaBase?.[m]), 0) / comReceita.length;
    const desenho = MONTHS.reduce((acc, m) => {
        const v = valorSeguro(receitaBase?.[m]);
        return { ...acc, [m]: v > 0 ? v : media };
    }, {} as MonthlyData);
    const totalDesenho = totalDoAno(desenho);
    if (!(totalDesenho > 0) || !Number.isFinite(totalDesenho)) return iguais();
    return MONTHS.reduce((acc, m) => ({ ...acc, [m]: finito(meta * num(desenho[m]) / totalDesenho) }), {} as MonthlyData);
}

/**
 * Soma anual das verbas dos canais de demanda (Comercial e RH). O campo "Orçamento (R$)" do canal é anual: a
 * mesma linha tem os leads e a receita do ano, e a tela divide os três por 12 para o mês.
 * Só verba positiva e finita conta; lista que não é lista vale 0.
 */
export function verbaDeMarketingDosCanais(planData: Partial<PlanData> | null | undefined): number {
    return somaDosCanais(planData, 'budget');
}

/** Soma de um campo dos canais de demanda: só valor positivo e finito conta; lista que não é lista vale 0. */
function somaDosCanais(planData: Partial<PlanData> | null | undefined, campo: 'budget' | 'leads' | 'expectedRevenue'): number {
    const canais = listaSegura(planData?.commercialPlanning?.demandPlanning?.channels as unknown[] | undefined);
    const soma = canais.reduce<number>((s, canal) => {
        const v = typeof canal === 'object' && canal !== null ? (canal as Record<string, unknown>)[campo] : null;
        return typeof v === 'number' && Number.isFinite(v) && v > 0 ? s + v : s;
    }, 0);
    return limitar(soma, 0, LIMITE_MENSAL * 12);
}

/** Soma anual da receita esperada dos canais (Comercial e RH). */
export const receitaEsperadaDosCanais = (planData: Partial<PlanData> | null | undefined): number =>
    somaDosCanais(planData, 'expectedRevenue');

/**
 * Projeção em que a receita é a meta. Custos fixos como em projetarCenario (crescimento 0), salvo o marketing:
 * com verba dos canais, ele é a verba ÷ 12, no lugar do ano base + inflação (somar os dois contaria duas vezes).
 */
export function projetarPelaMeta(
    base: FinancialSheetData,
    metaReceita: MonthlyData,
    inflacaoPct: number,
    taxes: Partial<TaxesData>,
    anoPlano: number,
    custoContratacoes?: MonthlyData,
    verbaDeMarketingAnual?: number,
    gastosDoAno?: CustomProjectionLineItem[],
): ScenarioProjectionData {
    // Fixos e folha pela regra de sempre: só a receita e o que anda com ela mudam neste modo.
    // Listas personalizadas que não são lista (dado antigo ou importado) contam como vazias.
    const baseSegura: FinancialSheetData = {
        ...base,
        customCustosFixos: listaSegura(base.customCustosFixos),
        customCustosVariaveis: listaSegura(base.customCustosVariaveis),
    };
    const fixos = projetarCenario(baseSegura, 0, inflacaoPct, taxes, anoPlano, custoContratacoes, gastosDoAno);
    const receitaBruta = metaSegura(metaReceita);
    const aliquota = aliquotaDoAnoDoPlano(taxes, anoPlano, base) / 100;
    const impostosSobreFaturamento = MONTHS.reduce(
        (acc, m) => ({ ...acc, [m]: finito(num(receitaBruta[m]) * aliquota) }), {} as MonthlyData,
    );

    // Custo variável = meta × (peso da linha sobre a receita do ano base). Sem receita base, não há peso: 0.
    const receitaAnualBase = totalSeguro(base.receitaBruta?.values2025);
    const proporcional = (dados: MonthlyData | undefined): MonthlyData => {
        const peso = receitaAnualBase > 0 ? finito(totalSeguro(dados) / receitaAnualBase) : 0;
        return MONTHS.reduce((acc, m) => ({ ...acc, [m]: finito(num(receitaBruta[m]) * peso) }), {} as MonthlyData);
    };
    const proporcionalItens = (itens: CustomLineItem[] | undefined): CustomProjectionLineItem[] =>
        listaSegura(itens).map(item => ({ id: item.id, name: item.name, values: proporcional(item.values2025) }));

    const verba = typeof verbaDeMarketingAnual === 'number' && Number.isFinite(verbaDeMarketingAnual) && verbaDeMarketingAnual > 0
        ? limitar(verbaDeMarketingAnual, 0, LIMITE_MENSAL * 12)
        : 0;
    const marketingFixo = verba > 0
        ? MONTHS.reduce((acc, m) => ({ ...acc, [m]: verba / 12 }), {} as MonthlyData)
        : fixos.marketingFixo;

    return {
        ...fixos,
        marketingFixo,
        receitaBruta,
        impostosSobreFaturamento,
        cmv: proporcional(base.cmv?.values2025),
        comissoes: proporcional(base.comissoes?.values2025),
        fretes: proporcional(base.fretes?.values2025),
        customCustosVariaveis: proporcionalItens(baseSegura.customCustosVariaveis),
    };
}

export type IdDaAlavanca = 'mercado' | 'preco' | 'clientesNovos' | 'clientesPerdidos' | 'produtividade';
export interface LinhaDaPonte { id: IdDaAlavanca; rotulo: string; valor: number; temDado: boolean; explicacao: string; view: View }
export interface EntradaDaPonte {
    receitaBase: number;
    meta: number;
    crescimentoMercadoPct: number | null;
    reajusteMedioPct: number | null;
    /** Receita esperada dos canais; sem ela, a soma anual de leads × conversão × ticket dos Drivers. */
    receitaDeClientesNovos: number | null;
    /** De onde veio a receita de clientes novos (ausente quando não há dado). */
    origemClientesNovos?: 'canais' | 'drivers';
    clientesPerdidosNoAno: number | null;
    mediaDeClientesAtivos: number | null;
    ganhoDeProdutividadePct: number | null;
}
export interface Ponte { receitaBase: number; linhas: LinhaDaPonte[]; entregue: number; meta: number; faltaExplicar: number; semHistorico: boolean }

const temNumero = (v: number | null | undefined): v is number => v !== null && v !== undefined && Number.isFinite(v);
const pct = (v: number) => v.toLocaleString('pt-BR', { maximumFractionDigits: 1 });

export function ponteDaMeta(e: EntradaDaPonte): Ponte {
    const receitaBase = limitar(num(e.receitaBase), -LIMITE_MENSAL * 12, LIMITE_MENSAL * 12);
    const meta = limitar(num(e.meta), 0, LIMITE_MENSAL * 12);
    const semHistorico = receitaBase <= 0;
    const linha = (id: IdDaAlavanca, rotulo: string, view: View, valor: number | null, explicacao: string): LinhaDaPonte =>
        // O sistema não chuta: sem dado (ou sem ano base para aplicar o dado), a linha vale 0 e pede preenchimento.
        // `+ 0` desfaz o −0 (receita × 0% negativo), que a tela mostraria como "−R$ 0,00".
        semHistorico || valor === null || !Number.isFinite(valor)
            ? { id, rotulo, view, valor: 0, temDado: false, explicacao: '' }
            : { id, rotulo, view, valor: valor + 0, temDado: true, explicacao };
    const pctOuNulo = (v: number | null) => (temNumero(v) ? pctSeguro(v) : null);
    const mercado = pctOuNulo(e.crescimentoMercadoPct);
    const reajuste = pctOuNulo(e.reajusteMedioPct);
    const produtividade = pctOuNulo(e.ganhoDeProdutividadePct);

    // Sem cliente perdido não há o que tirar: a linha fica sem dado, como no resumo do ano base.
    const perdidosOk = temNumero(e.clientesPerdidosNoAno) && e.clientesPerdidosNoAno > 0
        && temNumero(e.mediaDeClientesAtivos) && e.mediaDeClientesAtivos > 0;
    const perdidos = perdidosOk
        ? Math.max(-receitaBase, -receitaBase * (e.clientesPerdidosNoAno as number) / (e.mediaDeClientesAtivos as number))
        : null;
    const retencao = perdidosOk ? 100 - (e.clientesPerdidosNoAno as number) / (e.mediaDeClientesAtivos as number) * 100 : 0;

    const linhas: LinhaDaPonte[] = [
        linha('mercado', 'Mercado', 'strategic-analysis',
            mercado !== null ? receitaBase * mercado / 100 : null,
            `mercado ${num(mercado) < 0 ? 'encolhe' : 'cresce'} ${pct(Math.abs(num(mercado)))}% ao ano`),
        linha('preco', 'Preço', 'scenario-planning',
            reajuste !== null ? receitaBase * reajuste / 100 : null,
            `reajuste médio de ${pct(num(reajuste))}%`),
        linha('clientesNovos', 'Clientes novos', 'commercial-planning',
            temNumero(e.receitaDeClientesNovos) ? limitar(e.receitaDeClientesNovos, -LIMITE_MENSAL * 12, LIMITE_MENSAL * 12) : null,
            e.origemClientesNovos === 'canais' ? 'receita esperada dos canais de Comercial e RH' : 'leads × conversão × ticket da aba Mês a mês (Comercial e RH)'),
        linha('clientesPerdidos', 'Clientes perdidos', 'data-collection', perdidos,
            `retenção de ${pct(Math.max(0, retencao))}%`),
        linha('produtividade', 'Produtividade', 'commercial-planning',
            produtividade !== null ? receitaBase * produtividade / 100 : null,
            `ganho da equipe de ${pct(num(produtividade))}%`),
    ];
    const entregue = receitaBase + linhas.reduce((s, l) => s + l.valor, 0);
    return { receitaBase, linhas, entregue, meta, faltaExplicar: meta - entregue, semHistorico };
}

/** O que a ponte precisa do plano salvo; a tela e a trilha leem pelo mesmo caminho. */
export interface PlanoParaPonte { planData?: Partial<PlanData> | null; goals2026?: Partial<Goals2026> | null }

export function entradaDaPonte(plano: PlanoParaPonte): EntradaDaPonte {
    const p = plano.planData;
    const drivers = p?.commercialPlanning?.driverBasedPlanning;
    // Mesma conta da tela Comercial (Drivers): a taxa de conversão é guardada em %.
    const receitaDosDrivers = finito(MONTHS.reduce((s, m) =>
        s + num(drivers?.leadsQualificados?.[m]) * num(drivers?.taxaConversao?.[m]) / 100 * num(drivers?.ticketMedio?.[m]), 0));
    const clientes = p?.commercial?.clientes;
    const perdidos = finito(MONTHS.reduce((s, m) => s + num(clientes?.clientesPerdidos?.[m]), 0));
    // Mesma média do resumo do ano base (summary2025): todo mês lançado conta, zero incluído.
    const ativos = MONTHS.map(m => clientes?.totalClientesAtivos?.[m]).filter(v => v != null).map(num);
    const media = ativos.length > 0 ? finito(ativos.reduce((s, v) => s + v, 0) / ativos.length) : 0;
    // Mercado e produtividade nascem 0 de fábrica: zero não prova que alguém preencheu.
    const naoZero = (v: unknown) => (temNumero(v as number) && v !== 0 ? v as number : null);
    const reajuste = p?.orcamentoPelaMeta?.reajusteMedioPct;
    // Uma fonte só para clientes novos, a mesma do "planejado" da descida: a receita esperada dos canais.
    // Os Drivers só valem quando não há canal com receita esperada.
    const receitaDosCanais = receitaEsperadaDosCanais(p);
    const origem = receitaDosCanais > 0 ? 'canais' as const : receitaDosDrivers !== 0 ? 'drivers' as const : null;
    return {
        receitaBase: totalSeguro(p?.financialSheet?.receitaBruta?.values2025),
        meta: totalDaMeta(plano.goals2026?.financeiras?.metaReceita),
        crescimentoMercadoPct: naoZero(p?.marketAnalysis?.marketCompetition?.taxaCrescimentoMercado),
        reajusteMedioPct: temNumero(reajuste) ? reajuste : null,
        receitaDeClientesNovos: origem === 'canais' ? receitaDosCanais : origem === 'drivers' ? receitaDosDrivers : null,
        ...(origem ? { origemClientesNovos: origem } : {}),
        clientesPerdidosNoAno: perdidos > 0 ? perdidos : null,
        mediaDeClientesAtivos: media > 0 ? media : null,
        ganhoDeProdutividadePct: naoZero(p?.analysis?.peopleAnalytics?.productivityGainFactor),
    };
}

export interface EntradaDaDescida {
    /** Receita anual da meta. */
    meta: number;
    /** Receita base − clientes perdidos + preço + mercado + produtividade: a ponte sem clientes novos. Nunca < 0. */
    receitaDaBaseAtual: number;
    /** Ticket por venda. */
    ticketMedio: number | null;
    /** Produto das três taxas do funil, em %. */
    conversaoLeadEmVendaPct: number | null;
    leadsPlanejados: number;
    verbaPlanejada: number;
    /** Soma da receita esperada dos canais. */
    receitaNovaPlanejada: number;
    /** activitiesPerRep × workingDays: prospecções + atendimentos de um vendedor no ano. */
    atividadesPorVendedorAoAno: number | null;
    /** Quanto dos leads vira SQL, em % (Lead > MQL × MQL > SQL); cada SQL é um atendimento. Ausente: vendedores ficam sem número. */
    sqlPorLeadPct?: number | null;
    /** currentHeadcount + newHires do departamento "comercial". */
    vendedoresPlanejados: number;
}
export type IdDaDescida = 'receitaNova' | 'vendas' | 'leads' | 'verba' | 'vendedores';
export interface LinhaDaDescida {
    id: IdDaDescida; rotulo: string; necessario: number | null; planejado: number | null; falta: number | null;
    unidade: 'dinheiro' | 'numero'; view: View; oQuePreencher: string;
}

const positivoOuNulo = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : null);
// Contagem de vendas, leads e vendedores: fração vira a unidade seguinte. A folga absorve o erro de ponto
// flutuante (216.000 ÷ 900 não pode virar 241).
// `+ 0` desfaz o −0 de Math.ceil(−1e-9).
const contagem = (v: number) => Math.ceil(v - 1e-9) + 0;

/** A descida da meta: o que cada área precisa entregar, contra o que está planejado em Comercial e RH. */
export function descidaDaMeta(e: EntradaDaDescida): LinhaDaDescida[] {
    const meta = limitar(num(e.meta), 0, LIMITE_MENSAL * 12);
    const base = limitar(num(e.receitaDaBaseAtual), 0, LIMITE_MENSAL * 12);
    const ticket = positivoOuNulo(e.ticketMedio);
    const conversao = positivoOuNulo(e.conversaoLeadEmVendaPct);
    const leadsPlanejados = Math.max(0, finito(num(e.leadsPlanejados)));
    const verbaPlanejada = Math.max(0, finito(num(e.verbaPlanejada)));
    const atividades = positivoOuNulo(e.atividadesPorVendedorAoAno);
    // Taxa ausente não é zero: a conta só com os leads pediria vendedores de menos. Zero informado vale zero.
    const sqlPorLead = typeof e.sqlPorLeadPct === 'number' && Number.isFinite(e.sqlPorLeadPct) && e.sqlPorLeadPct >= 0 ? e.sqlPorLeadPct / 100 : null;

    const receitaNova = Math.max(0, meta - base);
    // A base já entrega a meta: nada a descer, e nenhuma linha pede dado para chegar a zero.
    const nada = receitaNova === 0;
    const vendas = nada ? 0 : ticket !== null ? finito(receitaNova / ticket) : null;
    const leads = nada ? 0 : vendas !== null && conversao !== null ? finito(vendas / (conversao / 100)) : null;
    // Sem leads ou sem verba nos canais não se sabe o custo por lead: a verba fica sem número.
    const custoPorLead = leadsPlanejados > 0 && verbaPlanejada > 0 ? verbaPlanejada / leadsPlanejados : null;
    const verba = nada ? 0 : leads !== null && custoPorLead !== null ? finito(leads * custoPorLead) : null;
    // Como no Funil: cada lead é uma prospecção e cada SQL é um atendimento do vendedor.
    const vendedores = nada ? 0 : leads !== null && atividades !== null && sqlPorLead !== null ? finito(leads * (1 + sqlPorLead) / atividades) : null;

    const preencherTicket = 'a receita esperada e os leads dos canais, e as taxas do funil (Comercial e RH)';
    const preencherFunil = 'as taxas de conversão do funil (Comercial e RH)';
    // O que pedir é o primeiro dado que falta na cadeia da linha.
    const pedido = (...faltas: [boolean, string][]) => faltas.find(([falta]) => falta)?.[1] ?? '';

    const linha = (id: IdDaDescida, rotulo: string, unidade: LinhaDaDescida['unidade'], necessario: number | null,
        planejadoBruto: number | null, oQuePreencher: string): LinhaDaDescida => {
        // A falta sai dos números como a tela mostra: contagem inteira; dinheiro com meio centavo de folga.
        const planejado = planejadoBruto === null ? null : unidade === 'numero' ? Math.round(planejadoBruto) : planejadoBruto;
        const diferenca = necessario === null ? null : necessario - num(planejado);
        const falta = diferenca === null ? null : diferenca >= (unidade === 'numero' ? 1 : 0.005) ? diferenca : 0;
        return { id, rotulo, unidade, necessario, planejado, view: 'commercial-planning', oQuePreencher, falta };
    };

    return [
        linha('receitaNova', 'Receita de clientes novos', 'dinheiro', receitaNova,
            Math.max(0, finito(num(e.receitaNovaPlanejada))), 'a receita esperada dos canais (Comercial e RH)'),
        linha('vendas', 'Vendas no ano', 'numero', vendas === null ? null : contagem(vendas),
            conversao !== null ? finito(leadsPlanejados * conversao / 100) : null,
            pedido([vendas === null, preencherTicket])),
        linha('leads', 'Leads no ano', 'numero', leads === null ? null : contagem(leads), leadsPlanejados,
            pedido([vendas === null, preencherTicket], [leads === null, preencherFunil])),
        linha('verba', 'Verba de marketing', 'dinheiro', verba, verbaPlanejada,
            pedido([vendas === null, preencherTicket], [leads === null, preencherFunil],
                [verba === null, 'a verba e os leads dos canais (Comercial e RH)'])),
        linha('vendedores', 'Vendedores', 'numero', vendedores === null ? null : contagem(vendedores),
            Math.max(0, finito(num(e.vendedoresPlanejados))),
            pedido([vendas === null, preencherTicket], [leads === null, preencherFunil],
                [atividades === null, 'as atividades por dia e os dias úteis do funil (Comercial e RH)'],
                [vendedores === null, 'a conversão do funil (leads → atendimentos), em Comercial e RH'])),
    ];
}

export function entradaDaDescida(plano: PlanoParaPonte): EntradaDaDescida {
    const p = plano.planData;
    const comercial = p?.commercialPlanning;
    const ponte = ponteDaMeta(entradaDaPonte(plano));
    // A base atual é a ponte sem os clientes novos: eles são justamente o que a descida mede.
    const semClientesNovos = ponte.linhas.filter(l => l.id !== 'clientesNovos').reduce((s, l) => s + l.valor, 0);

    const funil = comercial?.salesFunnel;
    const taxas = [funil?.conversionRateLeadToMql, funil?.conversionRateMqlToSql, funil?.conversionRateSqlToSale].map(positivoOuNulo);
    const conversao = taxas.every(t => t !== null) ? finito(taxas.reduce((acc, t) => acc * (t as number) / 100, 1) * 100) : null;
    const porVendedorDia = positivoOuNulo(funil?.activitiesPerRep);
    const sqlPorLeadPct = taxas[0] !== null && taxas[1] !== null ? finito((taxas[0] as number) * (taxas[1] as number) / 100) : null;
    const dias = positivoOuNulo(funil?.workingDays);

    const leadsPlanejados = somaDosCanais(p, 'leads');
    const receitaNovaPlanejada = receitaEsperadaDosCanais(p);
    // Ticket por venda como o "Ticket Médio Implícito" do funil em Comercial e RH: receita esperada dos canais ÷
    // vendas planejadas; sem vendas planejadas, o ticket digitado no funil. Os Drivers não servem: lá o ticket é
    // por cliente ao mês (e o pré-preenchimento grava o do resumo do ano base, receita ÷ 12 ÷ clientes ativos).
    const vendasPlanejadas = conversao !== null ? leadsPlanejados * conversao / 100 : 0;
    const ticketDoFunil = vendasPlanejadas > 0 && receitaNovaPlanejada > 0
        ? finito(receitaNovaPlanejada / vendasPlanejadas)
        : positivoOuNulo(funil?.avgTicket);

    // Mesmo critério de Comercial e RH para achar o time de vendas.
    const comercialRh = listaSegura(p?.hiringProjection)
        .find(d => typeof d?.department === 'string' && d.department.toLowerCase() === 'comercial');

    return {
        meta: ponte.meta,
        receitaDaBaseAtual: Math.max(0, finito(ponte.receitaBase + semClientesNovos)),
        ticketMedio: positivoOuNulo(ticketDoFunil),
        conversaoLeadEmVendaPct: conversao !== null && conversao > 0 ? conversao : null,
        leadsPlanejados,
        verbaPlanejada: verbaDeMarketingDosCanais(p),
        receitaNovaPlanejada,
        atividadesPorVendedorAoAno: porVendedorDia !== null && dias !== null ? porVendedorDia * dias : null,
        sqlPorLeadPct,
        vendedoresPlanejados: Math.max(0, finito(num(comercialRh?.currentHeadcount)) + finito(num(comercialRh?.newHires))),
    };
}

// Abaixo de 0,5% da meta, a diferença é arredondamento de quem planeja, não um buraco no plano.
export const metaEstaExplicada = (ponte: Ponte): boolean =>
    ponte.meta > 0 && Math.abs(ponte.faltaExplicar) < ponte.meta * 0.005;

export interface Fechamento { lucro: number; margemPct: number | null; metaLucro: number | null; falta: number | null; fecha: boolean | null }

export function fechamentoDaMeta(lucroProjetado: number, receitaProjetada: number, metaLucro: number | null): Fechamento {
    const lucro = num(lucroProjetado);
    const receita = num(receitaProjetada);
    const margemPct = receita > 0 ? lucro / receita * 100 : null;
    if (!temNumero(metaLucro) || metaLucro <= 0) return { lucro, margemPct, metaLucro: null, falta: null, fecha: null };
    return { lucro, margemPct, metaLucro, falta: Math.max(0, metaLucro - lucro), fecha: lucro >= metaLucro };
}
