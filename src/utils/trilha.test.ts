import { describe, expect, it } from 'vitest';
import { etapasDoAno, progressoDoPlano } from './trilha';
import { montarPlanoDoAnoSeguinte } from '../services/planos';
import type { IdDaEtapa, PlanoParaTrilha } from './trilha';

const ANO = 2026;
const doze = (v: number) => Object.fromEntries(['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'].map(m => [m, v]));
const linha = (v: number) => ({ values2025: v ? doze(v) : {} });
const folha = (o: Record<string, any> = {}) => ({
    receitaBruta: linha(0), impostosSobreFaturamento: linha(0), folhaPagamento: linha(0), aluguel: linha(0),
    despesasOperacionais: linha(0), marketingFixo: linha(0), administrativo: linha(0), customCustosFixos: [],
    cmv: linha(0), comissoes: linha(0), fretes: linha(0), customCustosVariaveis: [], ...o,
});
const swotVazia = { strengths: '', weaknesses: '', opportunities: '', threats: '' };
const objetivos = { objective1: '', objective2: '', objective3: '' };

/** Plano como o PLAN cria (valores de fábrica de initialPlanData e companhia). */
const recemCriado = (): PlanoParaTrilha => ({
    planData: {
        companyProfile: { name: '', cnpj: '', industry: '', geminiApiKey: '' },
        financialSheet: folha(),
        // Valores de fábrica copiados de initialPlanData (usePlanData.tsx não exporta): só os campos que a trilha lê.
        marketAnalysis: {
            marketCompetition: { tamanhoMercado: 0, taxaCrescimentoMercado: 0, suaParticipacao: 0, numConcorrentesDiretos: 0, principalConcorrente: '', seuDiferencial: '' },
            swot: { ...swotVazia },
            blueOcean: { factors: [{ id: 'price', name: 'Preço', yourCompanyScore: 3, competitorScore: 3 }], fourActions: { eliminate: '', reduce: '', raise: '', create: '' } },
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
        scenariosInputMode: { Otimista: 'percentage', Conservador: 'percentage', Disruptivo: 'percentage' },
        scenarioRelatedData: {
            Otimista: { decisionTriggers: '', strategicActions: '', scenarioAnalysis: '' },
            Conservador: { decisionTriggers: '', strategicActions: '', scenarioAnalysis: '' },
            Disruptivo: { decisionTriggers: '', strategicActions: '', scenarioAnalysis: '' },
        },
    } as any,
    goals2026: {
        financeiras: { metaReceita: {}, metaMargemEbitda: 0, metaLucroLiquido: 0 },
        comerciais: { metaNumClientes: {}, metaTicketMedio: 0, metaTaxaConversao: 0 },
        pessoas: { metaHeadcount: 0, metaTurnover: 0, metaInvestimentoTD: 0, metaRoiTreinamento: 0, metaAbsenteismo: 0 },
        objetivosEstrategicos: { ...objetivos },
    } as any,
    scenarios2026: { Conservador: { growthPercentage: 10 }, Otimista: { growthPercentage: 20 }, Disruptivo: { growthPercentage: -5 } } as any,
    taxes: { regimeTributario: 'Simples Nacional', anexoSimples: '', aliquotaEfetiva: 0, simplesNacional: 0, iss: 0, icms: 0, pis: 0, cofins: 0, irpj: 0, csll: 0, inssPatronal: 0, fgts: 0, ratTerceiros: 0, totalEncargosFolha: 0, totalImpostos2024: 0, totalImpostos2025: 0, cbsEfetiva: null } as any,
});

/** Mescla campo a campo (um nível dentro de planData). */
const com = (base: PlanoParaTrilha, parte: { planData?: any; goals2026?: any; scenarios2026?: any; taxes?: any }): PlanoParaTrilha => ({
    planData: { ...base.planData, ...parte.planData },
    goals2026: parte.goals2026 ? { ...base.goals2026, ...parte.goals2026 } : base.goals2026,
    scenarios2026: parte.scenarios2026 ? { ...base.scenarios2026, ...parte.scenarios2026 } : base.scenarios2026,
    taxes: parte.taxes ? { ...base.taxes, ...parte.taxes } : base.taxes,
});

const estado = (plano: PlanoParaTrilha, id: IdDaEtapa) => progressoDoPlano(plano, ANO).etapas.find(e => e.id === id)!.estado;

// Números reais completos: receita, um custo e nenhuma estimativa.
const numerosReais = { financialSheet: folha({ receitaBruta: linha(1000), cmv: linha(300) }), estimativaInicial: null };

describe('etapasDoAno', () => {
    it('são nove, na ordem da spec, com a tela e o nome no menu', () => {
        const etapas = etapasDoAno(2026);
        expect(etapas.map(e => [e.id, e.view])).toEqual([
            ['empresa', 'settings'], ['numeros', 'data-collection'], ['impostos', 'taxes'], ['analise', 'strategic-analysis'],
            ['metas', 'goal-setting'], ['okrs', 'okrs-kpis'], ['comercial', 'commercial-planning'], ['fechar', 'fechar-a-meta'],
            ['orcamento', 'scenario-planning'],
        ]);
        expect(etapas.map(e => e.noMenu)).toEqual([
            'Configurações', 'Coleta de Dados 2026', 'Impostos', 'Análise Estratégica', 'Metas e Objetivos', 'OKRs e KPIs', 'Comercial e RH', 'Fechar a meta', 'Orçamento e Cenários',
        ]);
    });
    it('nenhum rótulo sai com marcador cru', () => {
        expect(etapasDoAno(2031).some(e => e.rotulo.includes('{') || e.noMenu.includes('{'))).toBe(false);
    });
});

describe('progressoDoPlano — plano vazio, antigo ou recém-criado', () => {
    it('objeto vazio e planData nulo: tudo em branco, sem erro', () => {
        for (const plano of [{}, { planData: null, goals2026: null, scenarios2026: null, taxes: null }] as PlanoParaTrilha[]) {
            const p = progressoDoPlano(plano, ANO);
            expect(p.feitas).toBe(0);
            expect(p.total).toBe(9);
            expect(p.proxima?.id).toBe('empresa');
            expect(p.etapas.every(e => e.estado === 'em-branco')).toBe(true);
        }
    });

    it('plano antigo sem swot, sem okrsAndKpis e sem commercialPlanning não quebra', () => {
        const plano: PlanoParaTrilha = { planData: { companyProfile: { name: 'X', industry: 'Y' }, marketAnalysis: {} } as any };
        const p = progressoDoPlano(plano, ANO);
        expect(p.etapas.find(e => e.id === 'empresa')!.estado).toBe('feita');
        expect(p.etapas.find(e => e.id === 'analise')!.estado).toBe('em-branco');
        expect(p.etapas.find(e => e.id === 'okrs')!.estado).toBe('em-branco');
    });

    it('plano recém-criado (valores de fábrica): todas em branco', () => {
        const p = progressoDoPlano(recemCriado(), ANO);
        expect(p.etapas.map(e => [e.id, e.estado])).toEqual(etapasDoAno(ANO).map(e => [e.id, 'em-branco']));
        expect(p.feitas).toBe(0);
    });

    it('rótulo da etapa dos números usa o ano base', () => {
        expect(progressoDoPlano({}, 2031).etapas[1].rotulo).toBe('Números de 2031');
    });
});

describe('progressoDoPlano — logo após as boas-vindas', () => {
    it('só a etapa 1 feita; números começada; orçamento não feita', () => {
        const base = recemCriado();
        const plano = com(base, {
            planData: {
                companyProfile: { name: 'Padaria Boa', cnpj: '', industry: 'Alimentação', geminiApiKey: '' },
                financialSheet: folha({ receitaBruta: linha(10000), cmv: linha(7200), despesasOperacionais: linha(4800) }),
                estimativaInicial: { campos: ['receitaBruta', 'despesasOperacionais', 'cmv'] },
            },
            scenarios2026: { Conservador: { growthPercentage: 8 }, Otimista: { growthPercentage: 15 }, Disruptivo: { growthPercentage: -5 } },
        });
        const p = progressoDoPlano(plano, ANO);
        expect(p.feitas).toBe(1);
        expect(estado(plano, 'empresa')).toBe('feita');
        expect(estado(plano, 'numeros')).toBe('comecada');
        expect(estado(plano, 'orcamento')).not.toBe('feita');
        expect(p.etapas.filter(e => !['empresa', 'numeros', 'orcamento'].includes(e.id)).every(e => e.estado === 'em-branco')).toBe(true);
        expect(p.proxima?.id).toBe('numeros');
        expect(p.proxima?.oQueFalta).toBe('trocar a estimativa pelos números reais, ou confirmar no aviso amarelo que já são os seus');
    });

    it('plano de antes do registro: o desenho de total ÷ 12 também vale como estimativa', () => {
        const plano = com(recemCriado(), { planData: { financialSheet: folha({ receitaBruta: linha(10000), cmv: linha(7200), despesasOperacionais: linha(4800) }) } });
        expect(estado(plano, 'numeros')).toBe('comecada');
    });
});

describe('etapa 1 — dados da empresa', () => {
    const perfil = (name: string, industry: string) => com(recemCriado(), { planData: { companyProfile: { name, cnpj: '', industry, geminiApiKey: '' } } });
    it('em branco / começada / feita', () => {
        expect(estado(perfil('', ''), 'empresa')).toBe('em-branco');
        expect(estado(perfil('Padaria', ''), 'empresa')).toBe('comecada');
        expect(estado(perfil('', 'Varejo'), 'empresa')).toBe('comecada');
        expect(estado(perfil('Padaria', 'Varejo'), 'empresa')).toBe('feita');
    });
    it('só espaços não conta', () => {
        expect(estado(perfil('   ', '  '), 'empresa')).toBe('em-branco');
        expect(estado(perfil('Padaria', '   '), 'empresa')).toBe('comecada');
    });
});

describe('etapa 2 — números do ano base', () => {
    it('em branco; começada só com a receita; feita com receita e custo sem estimativa', () => {
        expect(estado(recemCriado(), 'numeros')).toBe('em-branco');
        expect(estado(com(recemCriado(), { planData: { financialSheet: folha({ receitaBruta: linha(1000) }), estimativaInicial: null } }), 'numeros')).toBe('comecada');
        expect(estado(com(recemCriado(), { planData: numerosReais }), 'numeros')).toBe('feita');
    });
    it('custo personalizado também conta como custo', () => {
        const f = folha({ receitaBruta: linha(1000), customCustosFixos: [{ id: 'a', name: 'Seguro', values2025: doze(50) }] });
        expect(estado(com(recemCriado(), { planData: { financialSheet: f, estimativaInicial: null } }), 'numeros')).toBe('feita');
    });
    it('só custo, sem receita: começada', () => {
        expect(estado(com(recemCriado(), { planData: { financialSheet: folha({ cmv: linha(300) }), estimativaInicial: null } }), 'numeros')).toBe('comecada');
    });
    it('feita com receita e custo, mas ainda com linha estimada: começada', () => {
        expect(estado(com(recemCriado(), { planData: { ...numerosReais, estimativaInicial: { campos: ['cmv'] } } }), 'numeros')).toBe('comecada');
    });
    it('imposto sobre faturamento sozinho não vale como custo', () => {
        const f = folha({ receitaBruta: linha(1000), impostosSobreFaturamento: linha(100) });
        expect(estado(com(recemCriado(), { planData: { financialSheet: f, estimativaInicial: null } }), 'numeros')).toBe('comecada');
    });
});

describe('etapa 3 — impostos', () => {
    it('em branco (só o regime de fábrica) e feita com alguma alíquota; sem meio-termo', () => {
        expect(estado(recemCriado(), 'impostos')).toBe('em-branco');
        expect(estado(com(recemCriado(), { taxes: { aliquotaEfetiva: 6 } }), 'impostos')).toBe('feita');
        expect(estado(com(recemCriado(), { taxes: { iss: 5 } }), 'impostos')).toBe('feita');
        expect(estado(com(recemCriado(), { taxes: { regimeTributario: 'Lucro Presumido' } }), 'impostos')).toBe('em-branco');
    });
});

describe('etapa 4 — análise estratégica', () => {
    const swot = (o: Record<string, string>) => com(recemCriado(), { planData: { marketAnalysis: { swot: { ...swotVazia, ...o } } } });
    it('em branco / começada com 1 a 3 / feita com os quatro', () => {
        expect(estado(recemCriado(), 'analise')).toBe('em-branco');
        expect(estado(swot({ strengths: 'Equipe' }), 'analise')).toBe('comecada');
        expect(estado(swot({ strengths: 'a', weaknesses: 'b', opportunities: 'c' }), 'analise')).toBe('comecada');
        expect(estado(swot({ strengths: 'a', weaknesses: 'b', opportunities: 'c', threats: 'd' }), 'analise')).toBe('feita');
    });
    it('texto só com espaços não conta', () => {
        expect(estado(swot({ strengths: 'a', weaknesses: 'b', opportunities: 'c', threats: '   ' }), 'analise')).toBe('comecada');
        expect(estado(swot({ strengths: '  ', weaknesses: '\n' }), 'analise')).toBe('em-branco');
    });
});

describe('etapa 5 — metas e objetivos', () => {
    it('em branco / começada / feita', () => {
        expect(estado(recemCriado(), 'metas')).toBe('em-branco');
        expect(estado(com(recemCriado(), { goals2026: { financeiras: { metaReceita: {}, metaMargemEbitda: 15, metaLucroLiquido: 0 } } }), 'metas')).toBe('comecada');
        expect(estado(com(recemCriado(), { goals2026: { financeiras: { metaReceita: {}, metaMargemEbitda: 0, metaLucroLiquido: 5 } } }), 'metas')).toBe('comecada');
        expect(estado(com(recemCriado(), { goals2026: { objetivosEstrategicos: { objective1: 'Crescer', objective2: '', objective3: '' } } }), 'metas')).toBe('comecada');
        expect(estado(com(recemCriado(), { goals2026: { financeiras: { metaReceita: doze(1000), metaMargemEbitda: 0, metaLucroLiquido: 0 } } }), 'metas')).toBe('feita');
    });
    it('objetivo só com espaços não conta', () => {
        expect(estado(com(recemCriado(), { goals2026: { objetivosEstrategicos: { objective1: '  ', objective2: '', objective3: '' } } }), 'metas')).toBe('em-branco');
    });
});

describe('etapa 6 — OKRs e KPIs', () => {
    const okrs = (lista: any[], kpis: any[] = []) => com(recemCriado(), { planData: { okrsAndKpis: { okrs: lista, kpis: { financeiro: kpis, comercial: [], pessoas: [], operacoes: [] } } } });
    it('em branco / começada / feita', () => {
        expect(estado(recemCriado(), 'okrs')).toBe('em-branco');
        expect(estado(okrs([{ id: '1', objective: 'Vender mais', keyResults: [] }]), 'okrs')).toBe('comecada');
        expect(estado(okrs([], [{ id: 'k', name: 'Ticket médio', value2025: null, target2026: null, unit: 'currency' }]), 'okrs')).toBe('comecada');
        expect(estado(okrs([{ id: '1', objective: 'Vender mais', keyResults: [{ id: 'a', name: 'Fechar 50 contratos' }] }]), 'okrs')).toBe('feita');
    });
    it('resultado-chave sem nome ou objetivo em branco não faz a etapa', () => {
        expect(estado(okrs([{ id: '1', objective: 'Vender mais', keyResults: [{ id: 'a', name: '  ' }] }]), 'okrs')).toBe('comecada');
        expect(estado(okrs([{ id: '1', objective: ' ', keyResults: [{ id: 'a', name: 'Algo' }] }]), 'okrs')).toBe('em-branco');
    });
});

describe('etapa 7 — comercial e RH', () => {
    const comercial = (channels: any[], hiring: any[] = []) =>
        com(recemCriado(), { planData: { commercialPlanning: { demandPlanning: { channels, analysis: '' } }, hiringProjection: hiring } });
    it('em branco / começada / feita', () => {
        expect(estado(recemCriado(), 'comercial')).toBe('em-branco');
        expect(estado(comercial([{ id: 'c', name: 'Instagram', budget: null, leads: null, expectedRevenue: null }]), 'comercial')).toBe('comecada');
        expect(estado(comercial([], [{ id: 'h', department: 'Vendas', currentHeadcount: 2, newHires: 0, avgAnnualCost: null }]), 'comercial')).toBe('comecada');
        expect(estado(comercial([{ id: 'c', name: 'Instagram', budget: 500, leads: null, expectedRevenue: null }]), 'comercial')).toBe('feita');
        expect(estado(comercial([], [{ id: 'h', department: 'Vendas', currentHeadcount: 2, newHires: 1, avgAnnualCost: null }]), 'comercial')).toBe('feita');
    });
});

describe('etapa 8 — orçamento e cenários', () => {
    const texto = (cenario: string, campo: string, valor: string) => ({
        scenarioRelatedData: { Otimista: { decisionTriggers: '', strategicActions: '', scenarioAnalysis: '' }, Conservador: { decisionTriggers: '', strategicActions: '', scenarioAnalysis: '' }, Disruptivo: { decisionTriggers: '', strategicActions: '', scenarioAnalysis: '' }, [cenario]: { decisionTriggers: '', strategicActions: '', scenarioAnalysis: '', [campo]: valor } },
    });
    it('etapa 2 feita e crescimento de fábrica (10): em branco', () => {
        expect(estado(com(recemCriado(), { planData: numerosReais }), 'orcamento')).toBe('em-branco');
    });
    it('crescimento apagado (0) com a etapa 2 feita também não faz a etapa', () => {
        expect(estado(com(recemCriado(), { planData: numerosReais, scenarios2026: { Conservador: { growthPercentage: 0 } } }), 'orcamento')).toBe('em-branco');
    });
    it('receita lançada (a projeção é calculada sozinha): em branco', () => {
        const plano = com(recemCriado(), { planData: numerosReais, scenarios2026: { Conservador: { growthPercentage: 12, projection: { receitaBruta: doze(1200) } } } });
        expect(estado(plano, 'orcamento')).toBe('em-branco');
    });
    it('texto nos gatilhos com a etapa 2 feita: feita', () => {
        expect(estado(com(recemCriado(), { planData: { ...numerosReais, ...texto('Otimista', 'decisionTriggers', 'Se a receita subir 10%') } }), 'orcamento')).toBe('feita');
    });
    it('texto nas ações de qualquer cenário vale', () => {
        expect(estado(com(recemCriado(), { planData: { ...numerosReais, ...texto('Disruptivo', 'strategicActions', 'Cortar custo fixo') } }), 'orcamento')).toBe('feita');
    });
    it('cenário em modo manual com a etapa 2 feita: feita', () => {
        const plano = com(recemCriado(), { planData: { ...numerosReais, scenariosInputMode: { Otimista: 'percentage', Conservador: 'manual', Disruptivo: 'percentage' } } });
        expect(estado(plano, 'orcamento')).toBe('feita');
    });
    it('sinal sem a etapa 2 feita: só começada, e diz para terminar os números', () => {
        const plano = com(recemCriado(), { planData: { financialSheet: folha({ receitaBruta: linha(1000) }), estimativaInicial: { campos: ['receitaBruta'] }, ...texto('Otimista', 'decisionTriggers', 'x') } });
        expect(estado(plano, 'orcamento')).toBe('comecada');
        expect(progressoDoPlano(plano, ANO).etapas.find(e => e.id === 'orcamento')!.oQueFalta).toBe('terminar os números de 2026 antes de fechar o orçamento');
    });
    it('texto só com espaços não conta como sinal', () => {
        expect(estado(com(recemCriado(), { planData: { ...numerosReais, ...texto('Otimista', 'decisionTriggers', '   ') } }), 'orcamento')).toBe('em-branco');
    });
    it('etapa 2 feita e sem sinal: diz o que revisar', () => {
        expect(progressoDoPlano(com(recemCriado(), { planData: numerosReais }), ANO).etapas.find(e => e.id === 'orcamento')!.oQueFalta)
            .toBe('revisar o crescimento e escrever os gatilhos e as ações de um cenário');
    });
});

describe('etapa 7 — funil e drivers (inclui o que vem do diagnóstico)', () => {
    const cp = (parte: Record<string, any>) => com(recemCriado(), { planData: { commercialPlanning: { ...(recemCriado().planData as any).commercialPlanning, ...parte } } });
    const funil = (o: Record<string, any>) => ({ salesFunnel: { ...(recemCriado().planData as any).commercialPlanning.salesFunnel, ...o } });
    it('dias úteis de fábrica (252) não contam', () => expect(estado(cp(funil({})), 'comercial')).toBe('em-branco'));
    it('dias úteis diferentes de 252 contam', () => expect(estado(cp(funil({ workingDays: 220 })), 'comercial')).toBe('feita'));
    it('taxa de conversão do funil conta', () => expect(estado(cp(funil({ conversionRateSqlToSale: 20 })), 'comercial')).toBe('feita'));
    it('ticket médio do funil conta', () => expect(estado(cp(funil({ avgTicket: 500 })), 'comercial')).toBe('feita'));
    it('driver com algum mês > 0 conta', () => {
        expect(estado(cp({ driverBasedPlanning: { leadsQualificados: { jan: 50 }, taxaConversao: {}, clientesRecorrentes: {}, ticketMedio: {} } }), 'comercial')).toBe('feita');
    });
});

describe('etapa 5 — metas comerciais e de pessoas (inclui o que vem do diagnóstico)', () => {
    const metasCom = (o: Record<string, any>) => com(recemCriado(), { goals2026: { comerciais: { metaNumClientes: {}, metaTicketMedio: 0, metaTaxaConversao: 0, ...o } } });
    const metasPes = (o: Record<string, any>) => com(recemCriado(), { goals2026: { pessoas: { metaHeadcount: 0, metaTurnover: 0, metaInvestimentoTD: 0, metaRoiTreinamento: 0, metaAbsenteismo: 0, ...o } } });
    it('meta de clientes em algum mês: começada', () => expect(estado(metasCom({ metaNumClientes: { mar: 40 } }), 'metas')).toBe('comecada'));
    it('ticket médio: começada', () => expect(estado(metasCom({ metaTicketMedio: 300 }), 'metas')).toBe('comecada'));
    it('conversão: começada', () => expect(estado(metasCom({ metaTaxaConversao: 15 }), 'metas')).toBe('comecada'));
    it('meta de pessoas: começada', () => expect(estado(metasPes({ metaHeadcount: 12 }), 'metas')).toBe('comecada'));
});

describe('etapa 4 — Oceano Azul, Bowman e mercado (inclui o que vem do diagnóstico)', () => {
    const mercado = (parte: Record<string, any>) => com(recemCriado(), { planData: { marketAnalysis: { ...(recemCriado().planData as any).marketAnalysis, ...parte } } });
    const fab = () => (recemCriado().planData as any).marketAnalysis;
    it('uma das quatro ações do Oceano Azul: começada', () => {
        expect(estado(mercado({ blueOcean: { ...fab().blueOcean, fourActions: { eliminate: '', reduce: '', raise: '', create: 'Entrega no mesmo dia' } } }), 'analise')).toBe('comecada');
    });
    it('produto no Bowman: começada', () => {
        expect(estado(mercado({ bowmanClockProducts: [{ id: 'p', name: 'Pão', priceLevel: 3, perceivedValue: 4 }] }), 'analise')).toBe('comecada');
    });
    it('dado de mercado numérico ou de concorrente: começada', () => {
        expect(estado(mercado({ marketCompetition: { ...fab().marketCompetition, tamanhoMercado: 5000000 } }), 'analise')).toBe('comecada');
        expect(estado(mercado({ marketCompetition: { ...fab().marketCompetition, principalConcorrente: 'Padaria Sol' } }), 'analise')).toBe('comecada');
    });
    it('as notas 3 do Oceano Azul (de fábrica) e notas mudadas não contam', () => {
        expect(estado(mercado({ blueOcean: { ...fab().blueOcean, factors: [{ id: 'price', name: 'Preço', yourCompanyScore: 5, competitorScore: 1 }] } }), 'analise')).toBe('em-branco');
    });
});

describe('plano do ano seguinte (montarPlanoDoAnoSeguinte)', () => {
    // Registro de como a trilha se comporta hoje; é decisão do dono do produto se cadastro copiado deve valer como feito.
    it('empresa, análise e impostos nascem feitas por serem cadastro copiado; o resto em branco', () => {
        const iniciais = { ...recemCriado(), tracking2026: {}, pricingItems: [] } as any;
        const origem = {
            ...recemCriado(),
            planData: {
                ...recemCriado().planData,
                companyProfile: { name: 'Padaria', cnpj: '', industry: 'Alimentação', geminiApiKey: '' },
                marketAnalysis: { ...(recemCriado().planData as any).marketAnalysis, swot: { strengths: 'a', weaknesses: 'b', opportunities: 'c', threats: 'd' } },
                productPortfolio: [],
            },
            taxes: { ...recemCriado().taxes, aliquotaEfetiva: 6 },
        } as any;
        const novo = montarPlanoDoAnoSeguinte(origem, iniciais, 1);
        const p = progressoDoPlano(novo as any, 2027);
        expect(p.etapas.filter(e => e.estado === 'feita').map(e => e.id)).toEqual(['empresa', 'impostos', 'analise']);
        expect(p.etapas.filter(e => e.estado !== 'feita').every(e => e.estado === 'em-branco')).toBe(true);
    });
});

describe('progressoDoPlano — próximo passo e conclusão', () => {
    const completo = () => com(recemCriado(), {
        planData: {
            ...numerosReais,
            companyProfile: { name: 'P', cnpj: '', industry: 'V', geminiApiKey: '' },
            marketAnalysis: { swot: { strengths: 'a', weaknesses: 'b', opportunities: 'c', threats: 'd' } },
            okrsAndKpis: { okrs: [{ id: '1', objective: 'O', keyResults: [{ id: 'a', name: 'KR' }] }], kpis: { financeiro: [], comercial: [], pessoas: [], operacoes: [] } },
            commercialPlanning: { ...(recemCriado().planData as any).commercialPlanning, demandPlanning: { channels: [{ id: 'c', name: 'X', budget: 10, leads: null, expectedRevenue: null }], analysis: '' } },
            scenarioRelatedData: { Otimista: { decisionTriggers: 'Se vender 10% mais', strategicActions: '', scenarioAnalysis: '' }, Conservador: { decisionTriggers: '', strategicActions: '', scenarioAnalysis: '' }, Disruptivo: { decisionTriggers: '', strategicActions: '', scenarioAnalysis: '' } },
        },
        goals2026: { financeiras: { metaReceita: doze(1000), metaMargemEbitda: 0, metaLucroLiquido: 0 } },
        taxes: { aliquotaEfetiva: 6 },
    });

    it('nove feitas (a meta de 12 mil é a própria receita base: explicada): proxima é nula e oQueFalta vazio', () => {
        const p = progressoDoPlano(completo(), ANO);
        expect(p.feitas).toBe(9);
        expect(p.proxima).toBeNull();
        expect(p.etapas.every(e => e.estado === 'feita' && e.oQueFalta === '')).toBe(true);
    });

    it('a próxima é a primeira não feita na ordem, mesmo com etapas de depois feitas', () => {
        const base = completo();
        const plano = com(base, { taxes: { aliquotaEfetiva: 0 } });
        const p = progressoDoPlano(plano, ANO);
        expect(p.feitas).toBe(8);
        expect(p.proxima?.id).toBe('impostos');
        expect(p.proxima?.view).toBe('taxes');
    });
});

describe('etapa 8 — orçamento pela meta', () => {
    // Receita base 12.000 (1.000 × 12). Mercado 4% → 480; o resto sem dado: entregue 12.480.
    const modoMeta = { Otimista: 'percentage', Conservador: 'meta', Disruptivo: 'percentage' };
    const comMeta = (metaMensal: number, extra: Record<string, any> = {}) => com(recemCriado(), {
        planData: {
            ...numerosReais, scenariosInputMode: modoMeta,
            marketAnalysis: { ...(recemCriado().planData as any).marketAnalysis, marketCompetition: { taxaCrescimentoMercado: 4 } },
            ...extra,
        },
        goals2026: { financeiras: { metaReceita: doze(metaMensal), metaMargemEbitda: 0, metaLucroLiquido: 0 } },
    });
    const etapa = (plano: PlanoParaTrilha) => progressoDoPlano(plano, ANO).etapas.find(e => e.id === 'orcamento')!;

    it('meta toda explicada (falta < 0,5% da meta): feita', () => {
        expect(etapa(comMeta(1040)).estado).toBe('feita');   // meta 12.480: falta 0
        expect(etapa(comMeta(1044)).estado).toBe('feita');   // meta 12.528: falta 48 (0,38%)
    });

    it('falta maior: começada, e diz o que falta', () => {
        const e = etapa(comMeta(1100));                       // meta 13.200: falta 720
        expect(e.estado).toBe('comecada');
        expect(e.oQueFalta).toBe('explicar de onde vem o que falta para a meta');
    });

    it('sobra (as áreas entregam mais que a meta): feita', () => {
        expect(etapa(comMeta(900)).estado).toBe('feita');
    });

    it('modo meta sem meta de receita: começada, pede a meta', () => {
        const e = etapa(comMeta(0));
        expect(e.estado).toBe('comecada');
        expect(e.oQueFalta).toBe('definir a meta de receita para o orçamento partir dela');
    });

    it('modo meta sem os números feitos: só começada, e pede os números', () => {
        const plano = comMeta(1040, { estimativaInicial: { campos: ['receitaBruta'] } });
        expect(etapa(plano).estado).toBe('comecada');
        expect(etapa(plano).oQueFalta).toBe('terminar os números de 2026 antes de fechar o orçamento');
    });

    it('meta explicada sem modo meta não faz a etapa', () => {
        const plano = comMeta(1040, { scenariosInputMode: { Otimista: 'percentage', Conservador: 'percentage', Disruptivo: 'percentage' } });
        expect(etapa(plano).estado).toBe('em-branco');
    });

    it('gatilho escrito continua fazendo a etapa, mesmo com falta no modo meta', () => {
        const plano = comMeta(1100, { scenarioRelatedData: { ...(recemCriado().planData as any).scenarioRelatedData, Otimista: { decisionTriggers: 'x', strategicActions: '', scenarioAnalysis: '' } } });
        expect(etapa(plano).estado).toBe('feita');
    });
});

describe('progressoDoPlano — fechar a meta', () => {
    // Base 20 mi no ano base, meta 26 mi, canais com a receita dada; sem as outras alavancas.
    const plano = (canais: number, meta = 26_000_000, base = 20_000_000) => com(recemCriado(), {
        planData: {
            financialSheet: folha({ receitaBruta: linha(base / 12), cmv: linha(1000) }), estimativaInicial: null,
            commercialPlanning: { demandPlanning: { channels: canais > 0 ? [{ id: 'c', name: 'Site', budget: 0, leads: 1, expectedRevenue: canais }] : [] } },
        },
        goals2026: { financeiras: { metaReceita: meta > 0 ? doze(meta / 12) : {} } },
    });
    const etapa = (p: PlanoParaTrilha) => progressoDoPlano(p, ANO).etapas.find(e => e.id === 'fechar')!;

    it('soma igual à meta (dentro de 0,5%): feita', () => {
        expect(etapa(plano(6_000_000)).estado).toBe('feita');
        expect(etapa(plano(6_050_000)).estado).toBe('feita');
    });

    it('passa ou falta: começada, pedindo a decisão', () => {
        for (const canais of [15_000_000, 0]) {
            expect(etapa(plano(canais)).estado).toBe('comecada');
            expect(etapa(plano(canais)).oQueFalta).toBe('decidir como a soma das áreas fecha com a meta');
        }
    });

    it('sem meta ou sem ano base: em branco, com o que falta', () => {
        expect(etapa(plano(0, 0)).estado).toBe('em-branco');
        expect(etapa(plano(0, 0)).oQueFalta).toBe('definir a meta de receita do ano');
        expect(etapa(plano(0, 26_000_000, 0)).oQueFalta).toBe('lançar a receita de 2026 para comparar com a meta');
    });

    it('decisão gravada que ainda bate com a ponte: feita; números mudaram ou decisão estragada: volta a pedir', () => {
        const decisao = { decisao: 'manter', motivo: 'meta do conselho', em: '2026-12-06T10:00:00.000Z', retrato: { meta: 26_000_000, entregue: 35_000_000 } };
        const comDecisao = (canais: number, f: unknown) => com(plano(canais), { planData: { fechamentoDaMeta: f } });
        expect(etapa(comDecisao(15_000_000, decisao)).estado).toBe('feita');
        expect(etapa(comDecisao(12_000_000, decisao)).estado).toBe('comecada');
        // Motivo estragado sai na leitura; a decisão continua valendo (revisão de 06/12).
        expect(etapa(comDecisao(15_000_000, { ...decisao, motivo: 3 })).estado).toBe('feita');
        expect(etapa(comDecisao(15_000_000, { ...decisao, em: 'ontem' })).estado).toBe('comecada');
        expect(etapa(comDecisao(15_000_000, 'manter')).estado).toBe('comecada');
    });

    it('quem já tinha a meta explicada não perde etapa feita: a nova também conta como feita', () => {
        const p = progressoDoPlano(plano(6_000_000), ANO);
        const semANova = p.etapas.filter(e => e.id !== 'fechar' && e.estado === 'feita').length;
        expect(p.feitas).toBe(semANova + 1);
    });
});
