import { describe, expect, it } from 'vitest';
import { ETAPAS, progressoDoPlano } from './trilha';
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
        marketAnalysis: { swot: { ...swotVazia } },
        okrsAndKpis: { okrs: [], kpis: { financeiro: [], comercial: [], pessoas: [], operacoes: [] } },
        commercialPlanning: { demandPlanning: { channels: [], analysis: '' } },
        hiringProjection: [],
    } as any,
    goals2026: { financeiras: { metaReceita: {}, metaMargemEbitda: 0, metaLucroLiquido: 0 }, objetivosEstrategicos: { ...objetivos } } as any,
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

describe('ETAPAS', () => {
    it('são oito, na ordem da spec, com a tela de cada uma', () => {
        expect(ETAPAS.map(e => [e.id, e.view])).toEqual([
            ['empresa', 'settings'], ['numeros', 'data-collection'], ['impostos', 'taxes'], ['analise', 'strategic-analysis'],
            ['metas', 'goal-setting'], ['okrs', 'okrs-kpis'], ['comercial', 'commercial-planning'], ['orcamento', 'scenario-planning'],
        ]);
    });
});

describe('progressoDoPlano — plano vazio, antigo ou recém-criado', () => {
    it('objeto vazio e planData nulo: tudo em branco, sem erro', () => {
        for (const plano of [{}, { planData: null, goals2026: null, scenarios2026: null, taxes: null }] as PlanoParaTrilha[]) {
            const p = progressoDoPlano(plano, ANO);
            expect(p.feitas).toBe(0);
            expect(p.total).toBe(8);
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
        expect(p.etapas.map(e => [e.id, e.estado])).toEqual(ETAPAS.map(e => [e.id, 'em-branco']));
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
        expect(p.proxima?.oQueFalta).toBe('trocar a estimativa pelos números reais');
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
    const cresc = (n: number | null) => ({ Conservador: { growthPercentage: n }, Otimista: { growthPercentage: 20 }, Disruptivo: { growthPercentage: -5 } });
    it('com a etapa 2 feita e crescimento definido: feita', () => {
        const plano = com(recemCriado(), { planData: numerosReais, scenarios2026: cresc(12) });
        expect(estado(plano, 'orcamento')).toBe('feita');
    });
    it('orçamento em cima de estimativa não conta: sem a etapa 2 feita, no máximo começada', () => {
        const plano = com(recemCriado(), { planData: { financialSheet: folha({ receitaBruta: linha(1000) }), estimativaInicial: { campos: ['receitaBruta'] } }, scenarios2026: cresc(12) });
        expect(estado(plano, 'orcamento')).toBe('comecada');
        expect(estado(plano, 'numeros')).toBe('comecada');
        expect(progressoDoPlano(plano, ANO).etapas.find(e => e.id === 'orcamento')!.oQueFalta).toBe('terminar os números de 2026 antes de fechar o orçamento');
    });
    it('crescimento indefinido: em branco, mesmo com a etapa 2 feita', () => {
        expect(estado(com(recemCriado(), { planData: numerosReais, scenarios2026: cresc(null) }), 'orcamento')).toBe('em-branco');
    });
});

describe('progressoDoPlano — próximo passo e conclusão', () => {
    const completo = () => com(recemCriado(), {
        planData: {
            ...numerosReais,
            companyProfile: { name: 'P', cnpj: '', industry: 'V', geminiApiKey: '' },
            marketAnalysis: { swot: { strengths: 'a', weaknesses: 'b', opportunities: 'c', threats: 'd' } },
            okrsAndKpis: { okrs: [{ id: '1', objective: 'O', keyResults: [{ id: 'a', name: 'KR' }] }], kpis: { financeiro: [], comercial: [], pessoas: [], operacoes: [] } },
            commercialPlanning: { demandPlanning: { channels: [{ id: 'c', name: 'X', budget: 10, leads: null, expectedRevenue: null }], analysis: '' } },
        },
        goals2026: { financeiras: { metaReceita: doze(1000), metaMargemEbitda: 0, metaLucroLiquido: 0 } },
        taxes: { aliquotaEfetiva: 6 },
    });

    it('oito feitas: proxima é nula e oQueFalta vazio', () => {
        const p = progressoDoPlano(completo(), ANO);
        expect(p.feitas).toBe(8);
        expect(p.proxima).toBeNull();
        expect(p.etapas.every(e => e.estado === 'feita' && e.oQueFalta === '')).toBe(true);
    });

    it('a próxima é a primeira não feita na ordem, mesmo com etapas de depois feitas', () => {
        const base = completo();
        const plano = com(base, { taxes: { aliquotaEfetiva: 0 } });
        const p = progressoDoPlano(plano, ANO);
        expect(p.feitas).toBe(7);
        expect(p.proxima?.id).toBe('impostos');
        expect(p.proxima?.view).toBe('taxes');
    });
});
