import { describe, expect, it } from 'vitest';
import { MONTHS, MonthlyData, OKR } from '../../types';
import { acoesSeguras, atualizarResultadosDaMeta, ehAcumuladoNoAno, faltasParaMontar, okrsDasMetasDoPlano, progressoDoResultado, jaEhOkr, vendasEClientesDivergem, mesclarOkrs, okrsDasMetas, okrsSeguros, realizadoDoAnoDoPlano, realizadoDoResultado, resultadosDesatualizados, SETORES_DO_OKR } from './okrsDasMetas';

const todoMes = (v: number): MonthlyData => MONTHS.reduce((acc, m) => ({ ...acc, [m]: v }), {} as MonthlyData);

// Base 1.000.000; meta 1.500.000 → faltam 500.000 de clientes novos.
// Canal: 1.000 leads, verba 60.000, receita esperada 300.000; funil 50% × 50% × 20% = 5% → 50 vendas, ticket 6.000.
// Descida: 500.000 ÷ 6.000 = 83,3 → 84 vendas; 83,3 ÷ 5% = 1.666,7 → 1.667 leads; × R$ 60 = 100.000 de verba;
// 1.666,7 ÷ (4 × 250) → 2 vendedores.
const plano = () => ({
    planData: {
        financialSheet: { receitaBruta: { values2025: todoMes(1_000_000 / 12) } },
        commercialPlanning: {
            demandPlanning: { channels: [{ id: 'c', name: 'Site', budget: 60_000, leads: 1000, expectedRevenue: 300_000 }], analysis: '' },
            salesFunnel: { conversionRateLeadToMql: 50, conversionRateMqlToSql: 50, conversionRateSqlToSale: 20, activitiesPerRep: 4, workingDays: 250, avgTicket: null, rampUpTime: null },
        },
    } as any,
    goals2026: {
        inflacaoPrevista: null,
        financeiras: { metaReceita: todoMes(125_000), metaMargemEbitda: null, metaLucroLiquido: 150_000 },
        comerciais: { metaNumClientes: { ...todoMes(100), dez: 120 }, metaTicketMedio: 1000, metaTaxaConversao: null },
        pessoas: { metaHeadcount: 25, metaTurnover: 10, metaInvestimentoTD: 50_000, metaRoiTreinamento: null, metaAbsenteismo: null },
        objetivosEstrategicos: { objective1: '', objective2: '', objective3: '' },
    },
});

const kr = (okrs: OKR[], id: string) => okrs.flatMap(o => o.keyResults).find(k => k.id === id);

describe('okrsDasMetas', () => {
    it('um objetivo por setor, na ordem da lista, com ids determinísticos', () => {
        const okrs = okrsDasMetas(plano(), 2027, 1_000_000);
        expect(okrs.map(o => o.id)).toEqual(['meta-comercial', 'meta-marketing', 'meta-pessoas', 'meta-financeiro', 'meta-operacao']);
        expect(okrs.map(o => o.setor)).toEqual(SETORES_DO_OKR.map(s => s.id));
        expect(okrs.every(o => o.origem === 'metas')).toBe(true);
        expect(okrs[0].objective).toBe('Bater a meta de faturamento de 2027');
        expect(okrs[4].keyResults).toEqual([]);
    });

    it('Comercial: receita da base até a meta, vendas da descida, ticket e clientes de dezembro', () => {
        const okrs = okrsDasMetas(plano(), 2027, 1_000_000);
        expect(kr(okrs, 'meta-comercial-receita')).toMatchObject({ startValue: 1_000_000, unit: 'currency', origemDaMeta: 'receita' });
        expect(kr(okrs, 'meta-comercial-receita')!.targetValue).toBeCloseTo(1_500_000, 2);
        expect(kr(okrs, 'meta-comercial-vendas')).toMatchObject({ targetValue: 84, unit: 'number' });
        expect(kr(okrs, 'meta-comercial-ticket')).toMatchObject({ targetValue: 1000, unit: 'currency' });
        // Meta de clientes é de clientes novos por mês: o resultado é a soma do ano (11 × 100 + 120).
        expect(kr(okrs, 'meta-comercial-clientes')).toMatchObject({ targetValue: 1220, unit: 'number', name: 'Clientes novos no ano' });
    });

    it('rotatividade: começa na do ano base quando ela é maior que a meta; senão, início vazio', () => {
        expect(kr(okrsDasMetas(plano(), 2027, 1_000_000, 18), 'meta-pessoas-turnover')).toMatchObject({ startValue: 18, targetValue: 10 });
        expect(kr(okrsDasMetas(plano(), 2027, 1_000_000, 8), 'meta-pessoas-turnover')!.startValue).toBeNull();
        expect(kr(okrsDasMetas(plano(), 2027, 1_000_000), 'meta-pessoas-turnover')!.startValue).toBeNull();
    });

    it('margem absurda não vira Infinity', () => {
        const p = plano();
        p.goals2026.financeiras.metaLucroLiquido = 1e307;
        expect(kr(okrsDasMetas(p, 2027, 1_000_000), 'meta-financeiro-margem')).toBeUndefined();
        p.goals2026.financeiras.metaLucroLiquido = 1e200;
        expect(kr(okrsDasMetas(p, 2027, 1_000_000), 'meta-financeiro-margem')!.targetValue).toBe(1000);
    });

    it('Marketing, Pessoas e Financeiro com os números da descida e das metas', () => {
        const okrs = okrsDasMetas(plano(), 2027, 1_000_000);
        expect(kr(okrs, 'meta-marketing-leads')!.targetValue).toBe(1667);
        expect(kr(okrs, 'meta-marketing-verba')!.targetValue).toBeCloseTo(100_000, 2);
        // 1.666,7 leads + 25% em SQL (416,7 atendimentos) = 2.083,3 atividades ÷ (4 × 250) → 3 vendedores.
        expect(kr(okrs, 'meta-pessoas-vendedores')!.targetValue).toBe(3);
        expect(kr(okrs, 'meta-pessoas-headcount')!.targetValue).toBe(25);
        expect(kr(okrs, 'meta-pessoas-turnover')).toMatchObject({ targetValue: 10, unit: 'percentage' });
        expect(kr(okrs, 'meta-pessoas-td')).toMatchObject({ targetValue: 50_000, unit: 'currency' });
        expect(kr(okrs, 'meta-financeiro-lucro')).toMatchObject({ targetValue: 150_000, unit: 'currency' });
        expect(kr(okrs, 'meta-financeiro-margem')!.targetValue).toBeCloseTo(10, 6);
    });

    it('sem dado, não inventa: resultado só nasce de número > 0', () => {
        const p = plano();
        p.planData = { financialSheet: p.planData.financialSheet } as any;
        p.goals2026.comerciais.metaTicketMedio = null as any;
        p.goals2026.pessoas.metaTurnover = 0 as any;
        p.goals2026.financeiras.metaLucroLiquido = null as any;
        const okrs = okrsDasMetas(p, 2027, 1_000_000);
        const ids = okrs.flatMap(o => o.keyResults.map(k => k.id));
        expect(ids).not.toContain('meta-comercial-vendas');
        expect(ids).not.toContain('meta-comercial-ticket');
        expect(ids).not.toContain('meta-marketing-leads');
        expect(ids).not.toContain('meta-pessoas-turnover');
        expect(ids).not.toContain('meta-financeiro-lucro');
        expect(ids).not.toContain('meta-financeiro-margem');
        expect(okrs.find(o => o.id === 'meta-marketing')!.keyResults).toEqual([]);
    });

    it('sem meta de receita, a lista é vazia', () => {
        const p = plano();
        p.goals2026.financeiras.metaReceita = {} as MonthlyData;
        expect(okrsDasMetas(p, 2027, 1_000_000)).toEqual([]);
        expect(okrsDasMetas({}, 2027, 0)).toEqual([]);
    });

    it('sem ano base, a receita parte de vazio (não de zero inventado)', () => {
        const okrs = okrsDasMetas(plano(), 2027, 0);
        expect(kr(okrs, 'meta-comercial-receita')!.startValue).toBeNull();
    });
});

describe('mesclarOkrs', () => {
    const manual: OKR = { id: 'm1', objective: 'Abrir loja nova', keyResults: [{ id: 'k1', name: 'Loja aberta', startValue: 0, currentValue: 0, targetValue: 1, unit: 'number' }] };

    it('acrescenta depois dos atuais e não mexe no OKR manual', () => {
        const novos = okrsDasMetas(plano(), 2027, 1_000_000);
        const r = mesclarOkrs([manual], novos);
        expect(r[0]).toBe(manual);
        expect(r.slice(1).map(o => o.id)).toEqual(novos.map(o => o.id));
    });

    it('mesclar duas vezes dá o mesmo que uma', () => {
        const novos = okrsDasMetas(plano(), 2027, 1_000_000);
        const uma = mesclarOkrs([manual], novos);
        expect(mesclarOkrs(uma, novos)).toEqual(uma);
    });

    it('meta mudou: atualiza só alvo e início dos resultados das metas; atual, nome, responsável e manuais ficam', () => {
        const uma = mesclarOkrs([], okrsDasMetas(plano(), 2027, 1_000_000));
        const editado = uma.map(o => o.id !== 'meta-comercial' ? o : {
            ...o, objective: 'Faturar mais', responsavel: 'Ana',
            keyResults: [
                ...o.keyResults.map(k => k.id === 'meta-comercial-receita' ? { ...k, name: 'Meu faturamento', currentValue: 400_000 } : k),
                { id: 'k-manual', name: 'Indicações', startValue: 0, currentValue: 3, targetValue: 10, unit: 'number' as const },
            ],
        });
        const p = plano();
        p.goals2026.financeiras.metaReceita = todoMes(150_000);
        const r = mesclarOkrs(editado, okrsDasMetas(p, 2027, 1_000_000));
        const comercial = r.find(o => o.id === 'meta-comercial')!;
        expect(comercial.objective).toBe('Faturar mais');
        expect(comercial.responsavel).toBe('Ana');
        const receita = comercial.keyResults.find(k => k.id === 'meta-comercial-receita')!;
        expect(receita.name).toBe('Meu faturamento');
        expect(receita.currentValue).toBe(400_000);
        expect(receita.targetValue).toBeCloseTo(1_800_000, 2);
        expect(comercial.keyResults.find(k => k.id === 'k-manual')).toEqual({ id: 'k-manual', name: 'Indicações', startValue: 0, currentValue: 3, targetValue: 10, unit: 'number' });
        expect(r.length).toBe(uma.length);
    });

    it('remontar não apaga o início digitado quando a meta não traz início', () => {
        const uma = mesclarOkrs([], okrsDasMetas(plano(), 2027, 1_000_000));
        const editado = uma.map(o => ({ ...o, keyResults: o.keyResults.map(k => k.id === 'meta-comercial-vendas' ? { ...k, startValue: 40 } : k) }));
        const r = mesclarOkrs(editado, okrsDasMetas(plano(), 2027, 1_000_000));
        expect(kr(r, 'meta-comercial-vendas')!.startValue).toBe(40);
    });

    it('número de origem que sumiu: Montar não mexe no resultado (alvo e origem ficam, para o aviso continuar)', () => {
        const uma = mesclarOkrs([], okrsDasMetas(plano(), 2027, 1_000_000));
        const p = plano();
        p.goals2026.pessoas.metaHeadcount = null as any;
        const r = mesclarOkrs(uma, okrsDasMetas(p, 2027, 1_000_000));
        expect(kr(r, 'meta-pessoas-headcount')).toEqual(kr(uma, 'meta-pessoas-headcount'));
        expect(kr(r, 'meta-pessoas-turnover')!.origemDaMeta).toBe('turnover');
    });

    it('resultado que passou a ter número é acrescentado ao objetivo que já existe', () => {
        const p = plano();
        p.goals2026.pessoas.metaHeadcount = null as any;
        const uma = mesclarOkrs([], okrsDasMetas(p, 2027, 1_000_000));
        expect(kr(uma, 'meta-pessoas-headcount')).toBeUndefined();
        const duas = mesclarOkrs(uma, okrsDasMetas(plano(), 2027, 1_000_000));
        expect(kr(duas, 'meta-pessoas-headcount')!.targetValue).toBe(25);
        // Sem o número de novo, o resultado fica como estava.
        const tres = mesclarOkrs(duas, okrsDasMetas(p, 2027, 1_000_000));
        expect(kr(tres, 'meta-pessoas-headcount')!.targetValue).toBe(25);
        // O número voltou: o mesmo resultado volta a ser da meta, sem duplicar.
        const quatro = mesclarOkrs(tres, okrsDasMetas(plano(), 2027, 1_000_000));
        const ids = quatro.flatMap(o => o.keyResults.map(k => k.id));
        expect(ids.filter(i => i === 'meta-pessoas-headcount')).toHaveLength(1);
        expect(kr(quatro, 'meta-pessoas-headcount')!.origemDaMeta).toBe('headcount');
    });
});

describe('o OKR avisa quando a meta mudou', () => {
    const metaDe = (receitaAno: number) => {
        const p = plano();
        p.goals2026.financeiras.metaReceita = todoMes(receitaAno / 12);
        return okrsDasMetas(p, 2027, 1_000_000);
    };
    const daReceita = (l: ReturnType<typeof resultadosDesatualizados>) => l.find(d => d.krId === 'meta-comercial-receita');

    it('o resultado nasce com o valor de origem igual ao alvo', () => {
        const okrs = okrsDasMetas(plano(), 2027, 1_000_000);
        for (const k of okrs.flatMap(o => o.keyResults)) expect(k.valorDeOrigem).toBe(k.targetValue);
    });

    it('meta 1.500.000 vira 1.800.000: "era 1.500.000, agora 1.800.000"; atualizar troca alvo e o aviso some', () => {
        const atuais = mesclarOkrs([], metaDe(1_500_000));
        const novos = metaDe(1_800_000);
        const aviso = daReceita(resultadosDesatualizados(atuais, novos))!;
        expect(aviso.okrId).toBe('meta-comercial');
        expect(aviso.era).toBeCloseTo(1_500_000, 2);
        expect(aviso.agora).toBeCloseTo(1_800_000, 2);
        expect(aviso.digitado).toBeNull();
        const depois = atualizarResultadosDaMeta(atuais, novos, ['meta-comercial-receita']);
        expect(kr(depois, 'meta-comercial-receita')!.targetValue).toBeCloseTo(1_800_000, 2);
        expect(kr(depois, 'meta-comercial-receita')!.valorDeOrigem).toBeCloseTo(1_800_000, 2);
        expect(daReceita(resultadosDesatualizados(depois, novos))).toBeUndefined();
        // Só o resultado pedido mudou: os outros desatualizados continuam com o aviso.
        expect(resultadosDesatualizados(depois, novos).length).toBe(resultadosDesatualizados(atuais, novos).length - 1);
    });

    it('sem mudança na meta, nenhum aviso', () => {
        const atuais = mesclarOkrs([], metaDe(1_500_000));
        expect(resultadosDesatualizados(atuais, metaDe(1_500_000))).toEqual([]);
    });

    it('alvo digitado 1.600.000 e a meta vira 1.800.000: aviso com "você digitou"; Montar de novo não troca; só o clique troca', () => {
        const uma = mesclarOkrs([], metaDe(1_500_000));
        const editado = uma.map(o => ({ ...o, keyResults: o.keyResults.map(k => k.id === 'meta-comercial-receita' ? { ...k, targetValue: 1_600_000 } : k) }));
        const novos = metaDe(1_800_000);
        const aviso = daReceita(resultadosDesatualizados(editado, novos))!;
        expect(aviso.digitado).toBe(1_600_000);
        expect(aviso.agora).toBeCloseTo(1_800_000, 2);
        const remontado = mesclarOkrs(editado, novos);
        expect(kr(remontado, 'meta-comercial-receita')!.targetValue).toBe(1_600_000);
        expect(kr(remontado, 'meta-comercial-receita')!.valorDeOrigem).toBeCloseTo(1_500_000, 2);
        expect(daReceita(resultadosDesatualizados(remontado, novos))!.digitado).toBe(1_600_000);
        const atualizado = atualizarResultadosDaMeta(remontado, novos);
        expect(kr(atualizado, 'meta-comercial-receita')!.targetValue).toBeCloseTo(1_800_000, 2);
        expect(resultadosDesatualizados(atualizado, novos)).toEqual([]);
    });

    const semOrigem = (okrs: OKR[]) => okrs.map(o => ({ ...o, keyResults: o.keyResults.map(({ valorDeOrigem: _v, ...k }) => k) }));

    it('plano antigo (sem valor de origem) com o alvo igual ao da meta de hoje: nenhum aviso, nada muda', () => {
        const antigo = semOrigem(mesclarOkrs([], metaDe(1_500_000)));
        expect(resultadosDesatualizados(antigo, metaDe(1_500_000))).toEqual([]);
        expect(atualizarResultadosDaMeta(antigo, metaDe(1_500_000))).toBe(antigo);
    });

    it('plano antigo e duas remontagens seguidas: o alvo (que pode ter sido digitado) fica e a origem continua desconhecida', () => {
        const antigo = semOrigem(mesclarOkrs([], metaDe(1_500_000)));
        const novos = metaDe(1_800_000);
        const uma = mesclarOkrs(antigo, novos);
        const duas = mesclarOkrs(uma, novos);
        for (const r of [uma, duas]) {
            expect(kr(r, 'meta-comercial-receita')!.targetValue).toBeCloseTo(1_500_000, 2);
            expect(kr(r, 'meta-comercial-receita')!.valorDeOrigem).toBeUndefined();
        }
        // O aviso: "a meta hoje dá Y; este resultado está com Z", com Atualizar.
        const aviso = daReceita(resultadosDesatualizados(duas, novos))!;
        expect(aviso).toMatchObject({ tipo: 'semOrigem', era: null, digitado: 1_500_000 });
        expect(aviso.agora).toBeCloseTo(1_800_000, 2);
        // Só o clique naquele resultado troca o alvo e passa a gravar a origem.
        const atualizado = atualizarResultadosDaMeta(duas, novos, ['meta-comercial-receita']);
        expect(kr(atualizado, 'meta-comercial-receita')!.targetValue).toBeCloseTo(1_800_000, 2);
        expect(kr(atualizado, 'meta-comercial-receita')!.valorDeOrigem).toBeCloseTo(1_800_000, 2);
        expect(daReceita(resultadosDesatualizados(atualizado, novos))).toBeUndefined();
    });

    it('valor de origem estragado no banco conta como origem desconhecida, sem lançar', () => {
        const uma = mesclarOkrs([], metaDe(1_500_000));
        const estragado = uma.map(o => ({ ...o, keyResults: o.keyResults.map(k => ({ ...k, valorDeOrigem: { toString: null } as any })) }));
        expect(() => resultadosDesatualizados(estragado, metaDe(1_800_000))).not.toThrow();
        // A meta maior mexe também na descida (vendas, leads…): todos viram origem desconhecida, nenhum "mudou".
        const l = resultadosDesatualizados(estragado, metaDe(1_800_000));
        expect(daReceita(l)).toMatchObject({ tipo: 'semOrigem', era: null });
        expect(l.every(d => d.tipo === 'semOrigem')).toBe(true);
        expect(resultadosDesatualizados(estragado, metaDe(1_500_000))).toEqual([]);
        expect(resultadosDesatualizados(null as any, metaDe(1_800_000))).toEqual([]);
    });
});

describe('a origem do resultado deixou de existir', () => {
    const comContratacoes = (n: number) => {
        const p = plano();
        p.planData.hiringProjection = n > 0 ? [{ id: 'h', department: 'Operação', currentHeadcount: 1, newHires: n, avgAnnualCost: 0 }] : [];
        return p;
    };
    const casos: [string, () => ReturnType<typeof plano>, () => ReturnType<typeof plano>, string, number][] = [
        ['contratações de 5 para 0', () => comContratacoes(5), () => comContratacoes(0), 'meta-pessoas-contratacoes', 5],
        ['meta de lucro apagada', plano, () => { const p = plano(); p.goals2026.financeiras.metaLucroLiquido = null as any; return p; }, 'meta-financeiro-lucro', 150_000],
        ['vendas da descida deixam de existir (funil sem a última taxa)', plano,
            () => { const p = plano(); p.planData.commercialPlanning.salesFunnel.conversionRateSqlToSale = null; return p; }, 'meta-comercial-vendas', 84],
    ];

    for (const [nome, antes, depois, id, alvo] of casos) {
        it(`${nome}: aviso "não existe mais", sem atualizar, e o alvo fica`, () => {
            const atuais = mesclarOkrs([], okrsDasMetas(antes(), 2027, 1_000_000));
            const novos = okrsDasMetas(depois(), 2027, 1_000_000);
            const aviso = resultadosDesatualizados(atuais, novos).find(d => d.krId === id)!;
            expect(aviso).toMatchObject({ tipo: 'sumiu', agora: null });
            expect(atualizarResultadosDaMeta(atuais, novos, [id])).toBe(atuais);
            const remontado = mesclarOkrs(atuais, novos);
            expect(kr(remontado, id)!.targetValue).toBe(alvo);
            expect(resultadosDesatualizados(remontado, novos).find(d => d.krId === id)!.tipo).toBe('sumiu');
        });
    }

    it('origem inalterada não acusa nada', () => {
        const atuais = mesclarOkrs([], okrsDasMetas(comContratacoes(5), 2027, 1_000_000));
        expect(resultadosDesatualizados(atuais, okrsDasMetas(comContratacoes(5), 2027, 1_000_000))).toEqual([]);
    });
});

describe('progresso do resultado', () => {
    it('faturamento gerado de verdade: início = ano base 1.000.000, alvo 1.200.000, realizado 270.000 → 22,5% (acumulado parte do zero)', () => {
        const p = plano();
        p.goals2026.financeiras.metaReceita = todoMes(100_000);
        const receita = kr(okrsDasMetas(p, 2027, 1_000_000), 'meta-comercial-receita')!;
        expect(receita.startValue).toBe(1_000_000);
        expect(ehAcumuladoNoAno(receita)).toBe(true);
        expect(progressoDoResultado(receita, 270_000)).toBeCloseTo(22.5, 9);
        expect(progressoDoResultado(receita, 2_000_000)).toBe(100);
    });

    it('acumulados: faturamento, lucro, vendas, leads, contratações, verba e clientes novos; os de nível não', () => {
        for (const o of ['receita', 'lucro', 'vendas', 'leads', 'contratacoes', 'verba', 'clientes']) expect(ehAcumuladoNoAno({ origemDaMeta: o })).toBe(true);
        for (const o of ['margem', 'ticket', 'turnover', 'td', 'headcount', 'custoVariavel', 'margemBruta', 'vendedores', undefined]) expect(ehAcumuladoNoAno({ origemDaMeta: o })).toBe(false);
    });

    it('nível e manual seguem a fórmula de sempre: início → alvo, e "quanto menos, melhor"', () => {
        expect(progressoDoResultado({ origemDaMeta: 'turnover', startValue: 15, targetValue: 10 }, 12)).toBeCloseTo(60, 9);
        expect(progressoDoResultado({ origemDaMeta: 'ticket', startValue: 800, targetValue: 1000 }, 900)).toBeCloseTo(50, 9);
        expect(progressoDoResultado({ startValue: 100, targetValue: 200 }, 150)).toBeCloseTo(50, 9);
    });

    it('sem atual (vazio, NaN, objeto estranho): 0%', () => {
        expect(progressoDoResultado({ origemDaMeta: 'receita', targetValue: 100 }, null)).toBe(0);
        expect(progressoDoResultado({ origemDaMeta: 'receita', targetValue: 100 }, NaN)).toBe(0);
        expect(progressoDoResultado({ startValue: { toString: null } as any, targetValue: 100 }, 50)).toBe(50);
    });
});

describe('o progresso lê o realizado do Lançar o mês', () => {
    const krDe = (origemDaMeta?: string) => ({ id: 'k', name: 'x', startValue: null, currentValue: null, targetValue: 1_200_000, unit: 'currency' as const, ...(origemDaMeta ? { origemDaMeta } : {}) });
    const realizado = { receita: 270_000, lucroLiquido: 27_000, ultimoMes: 'mar' as const };

    it('faturamento, lucro e margem leem o acumulado do ano; os outros, nada', () => {
        expect(realizadoDoResultado(krDe('receita'), realizado)).toBe(270_000);
        expect(realizadoDoResultado(krDe('lucro'), realizado)).toBe(27_000);
        expect(realizadoDoResultado(krDe('margem'), realizado)).toBeCloseTo(10, 9);
        expect(realizadoDoResultado(krDe('vendas'), realizado)).toBeNull();
        expect(realizadoDoResultado(krDe(), realizado)).toBeNull();
    });

    it('sem mês lançado: nada; margem sem receita: nada (sem divisão por zero)', () => {
        expect(realizadoDoResultado(krDe('receita'), null)).toBeNull();
        expect(realizadoDoResultado(krDe('margem'), { receita: 0, lucroLiquido: -5, ultimoMes: 'jan' })).toBeNull();
    });

    it('acumulado do ano pela mesma leitura do Forecast: jan–mar de 90.000 somam 270.000, até março', () => {
        const tracking = { jan: { receitaBruta: 90_000 }, fev: { receitaBruta: 90_000 }, mar: { receitaRealizada: 90_000 } } as any;
        const r = realizadoDoAnoDoPlano(tracking, undefined, {})!;
        expect(r.receita).toBe(270_000);
        expect(r.ultimoMes).toBe('mar');
        expect(typeof r.lucroLiquido).toBe('number');
        // Sem custos nem despesas lançados, o resultado (receita − custos − despesas) é a própria receita.
        expect(r.resultado).toBe(270_000);
    });

    it('nenhum mês lançado, ou lançamento estragado: null, sem lançar', () => {
        expect(realizadoDoAnoDoPlano(undefined, undefined, {})).toBeNull();
        expect(realizadoDoAnoDoPlano({} as any, undefined, {})).toBeNull();
        expect(() => realizadoDoAnoDoPlano({ jan: 'lixo', fev: { receitaBruta: { toString: null } } } as any, { customCustosFixos: [null] } as any, null as any)).not.toThrow();
    });
});

describe('setores completos e avisos do que falta', () => {
    // Orçamento do cenário base: receita 100.000/mês; impostos 10.000 + CMV 30.000 = custos 40.000 → margem bruta 60%.
    const projecao = { receitaBruta: todoMes(100_000), impostosSobreFaturamento: todoMes(10_000), cmv: todoMes(30_000), folhaPagamento: todoMes(20_000) } as any;
    const comContratacoes = () => {
        const p = plano();
        p.planData.hiringProjection = [
            { id: 'h1', department: 'Comercial', currentHeadcount: 2, newHires: 2, avgAnnualCost: 0 },
            { id: 'h2', department: 'Operação', currentHeadcount: 5, newHires: '3', avgAnnualCost: 0 },
            null,
        ];
        return p;
    };

    it('Pessoas: "Contratações no ano" soma as contratações planejadas; sem contratação, não cria', () => {
        expect(kr(okrsDasMetas(comContratacoes(), 2027, 1_000_000), 'meta-pessoas-contratacoes')).toMatchObject({ name: 'Contratações no ano', targetValue: 5, unit: 'number' });
        expect(kr(okrsDasMetas(plano(), 2027, 1_000_000), 'meta-pessoas-contratacoes')).toBeUndefined();
    });

    it('Operação: margem bruta e custo variável sobre a receita do orçamento do cenário base; sem orçamento, não cria', () => {
        const okrs = okrsDasMetas(plano(), 2027, 1_000_000, null, projecao);
        expect(kr(okrs, 'meta-operacao-margemBruta')).toMatchObject({ name: 'Margem bruta', unit: 'percentage' });
        expect(kr(okrs, 'meta-operacao-margemBruta')!.targetValue).toBeCloseTo(60, 9);
        expect(kr(okrs, 'meta-operacao-custoVariavel')).toMatchObject({ name: 'Custo variável sobre a receita', unit: 'percentage' });
        expect(kr(okrs, 'meta-operacao-custoVariavel')!.targetValue).toBeCloseTo(40, 9);
        expect(okrsDasMetas(plano(), 2027, 1_000_000, null, {} as any)[4].keyResults).toEqual([]);
        expect(okrsDasMetas(plano(), 2027, 1_000_000, null, { receitaBruta: { jan: 'x' } } as any)[4].keyResults).toEqual([]);
    });

    it('o que não deu para montar: por falta de funil e canais, de contratações e de orçamento, com a tela e a aba certas', () => {
        const p = plano();
        p.planData = { financialSheet: p.planData.financialSheet } as any;
        const faltas = faltasParaMontar(p, null);
        expect(faltas).toEqual([
            { itens: ['vendas', 'leads', 'verba', 'vendedores'], falta: 'a receita esperada e os leads dos canais, e as taxas do funil (Comercial e RH)', view: 'commercial-planning', aba: 'demand' },
            { itens: ['contratações'], falta: 'as contratações do ano (Comercial e RH)', view: 'commercial-planning', aba: 'hiring' },
            { itens: ['margem bruta', 'custo variável sobre a receita'], falta: 'o orçamento do cenário base (Cenários)', view: 'scenario-planning' },
        ]);
    });

    it('só o funil faltando: leads e o que depende dele pedem as taxas do funil, na aba do funil', () => {
        const p = plano();
        p.planData.commercialPlanning.salesFunnel = { ...p.planData.commercialPlanning.salesFunnel, conversionRateSqlToSale: null };
        const faltas = faltasParaMontar(p, projecao);
        expect(faltas[0]).toMatchObject({ view: 'commercial-planning' });
        expect(faltas.flatMap(f => f.itens)).toContain('leads');
        expect(faltasParaMontar(comContratacoes(), projecao)).toEqual([]);
    });

    it('sem meta de faturamento, nada a avisar', () => {
        expect(faltasParaMontar({}, null)).toEqual([]);
    });

    it('vendas e clientes novos no mesmo objetivo: avisa quando divergem mais de 0,5%', () => {
        const okr = (vendas: number, clientes: number): OKR => ({ id: 'meta-comercial', objective: 'x', keyResults: [
            { id: 'a', name: 'Vendas', startValue: null, currentValue: null, targetValue: vendas, unit: 'number', origemDaMeta: 'vendas' },
            { id: 'b', name: 'Clientes', startValue: null, currentValue: null, targetValue: clientes, unit: 'number', origemDaMeta: 'clientes' },
        ] });
        expect(vendasEClientesDivergem(okr(84, 1220))).toEqual({ vendas: 84, clientes: 1220 });
        expect(vendasEClientesDivergem(okr(1000, 1004))).toBeNull();
        expect(vendasEClientesDivergem({ ...okr(84, 1220), keyResults: [okr(84, 1220).keyResults[0]] })).toBeNull();
        expect(vendasEClientesDivergem(null as any)).toBeNull();
    });

    it('"Virar OKR" não duplica: o mesmo título (sem ligar para espaços e maiúsculas) já é um OKR', () => {
        const okrs = [{ id: 'o', objective: 'Expandir para o Sudeste', keyResults: [] }] as OKR[];
        expect(jaEhOkr(okrs, '  expandir para o sudeste ')).toBe(true);
        expect(jaEhOkr(okrs, 'Lançar produto X')).toBe(false);
        expect(jaEhOkr([null, { objective: { toString: null } }] as any, 'x')).toBe(false);
    });
});

describe('dado estragado no banco não derruba a montagem', () => {
    const estranho = { toString: null } as any;
    const estragado = () => {
        const p = plano();
        p.goals2026.comerciais.metaTicketMedio = estranho;
        p.goals2026.comerciais.metaNumClientes = { ...todoMes(100), jan: estranho } as any;
        p.goals2026.financeiras.metaLucroLiquido = estranho;
        p.goals2026.financeiras.metaReceita = { ...todoMes(125_000), fev: estranho } as any;
        p.goals2026.pessoas.metaHeadcount = estranho;
        p.planData.financialSheet.receitaBruta.values2025 = { ...todoMes(1_000_000 / 12), mar: estranho };
        p.planData.commercialPlanning.salesFunnel.conversionRateLeadToMql = estranho;
        p.planData.commercialPlanning.demandPlanning.channels[0].leads = estranho;
        p.planData.hiringProjection = [{ id: 'h', department: estranho, newHires: estranho }];
        return p;
    };

    it('metas, funil, contratações e orçamento com objeto estranho: monta o que dá, sem lançar; o campo estragado vale vazio', () => {
        let okrs: OKR[] = [];
        expect(() => { okrs = okrsDasMetasDoPlano(estragado(), 2027, estranho, { receitaBruta: { jan: estranho }, cmv: estranho }); }).not.toThrow();
        expect(kr(okrs, 'meta-comercial-ticket')).toBeUndefined();
        expect(kr(okrs, 'meta-financeiro-lucro')).toBeUndefined();
        expect(kr(okrs, 'meta-comercial-receita')!.targetValue).toBeCloseTo(125_000 * 11, 2);
        expect(() => faltasParaMontar(estragado(), { receitaBruta: { jan: estranho } })).not.toThrow();
    });

    it('realizadoDoResultado com resultado ou realizado estragados: null, sem lançar', () => {
        expect(realizadoDoResultado({ origemDaMeta: estranho } as any, { receita: 1, lucroLiquido: 1, ultimoMes: 'jan' })).toBeNull();
        expect(realizadoDoResultado({ origemDaMeta: 'margem' }, { receita: estranho, lucroLiquido: estranho, ultimoMes: 'jan' })).toBeNull();
    });
});

describe('okrsSeguros e acoesSeguras (carga e resposta da IA)', () => {
    let n = 0;
    const novoId = () => `id-${++n}`;

    it('descarta o que não é objeto, dá id a quem não tem e tira setor inválido', () => {
        n = 0;
        const lido = [null, 'lixo', 3,
            { objective: 'Sem id', setor: 'qualquer', keyResults: [null, { name: 'kr sem id' }, { id: 'k1', name: 'ok' }] },
            { id: 'o2', objective: 'Com id', setor: 'pessoas', keyResults: 'não é lista' }];
        const r = okrsSeguros(lido, novoId);
        expect(r).toHaveLength(2);
        expect(r[0].id).toBe('id-1');
        expect('setor' in r[0]).toBe(false);
        expect(r[0].keyResults.map(k => k.id)).toEqual(['id-2', 'k1']);
        expect(r[1]).toMatchObject({ id: 'o2', setor: 'pessoas', keyResults: [] });
        expect(okrsSeguros('não é lista', novoId)).toEqual([]);
    });

    it('OKR já válido sai igual', () => {
        const okr = { id: 'm1', objective: 'X', setor: 'comercial' as const, keyResults: [{ id: 'k', name: 'n', startValue: 0, currentValue: 0, targetValue: 1, unit: 'number' as const }] };
        expect(okrsSeguros([okr], novoId)).toEqual([okr]);
    });

    it('ações: descarta o que não é objeto e dá id a quem não tem', () => {
        n = 0;
        const r = acoesSeguras([null, 'x', { what: 'a' }, { id: 'a2', what: 'b' }], novoId);
        expect(r).toEqual([{ id: 'id-1', what: 'a' }, { id: 'a2', what: 'b' }]);
        expect(acoesSeguras(undefined, novoId)).toEqual([]);
    });
});

describe('situacaoDoObjetivo', () => {
    it('conta resultados e ações ligadas ao OKR do mesmo título; sem OKR, null; dado estragado não derruba', async () => {
        const { situacaoDoObjetivo } = await import('./okrsDasMetas');
        const okrs = [null, { id: 'o1', objective: 'Atingir NPS 80', keyResults: [{ id: 'k1' }, null, { id: 'k2' }] }];
        const acoes = [{ okrId: 'o1' }, { okrId: 'o2' }, 'x', { okrId: 'o1', keyResultId: 'k9' }];
        expect(situacaoDoObjetivo(okrs, acoes, '  atingir nps 80 ')).toEqual({ okrId: 'o1', resultados: 2, acoes: 2 });
        expect(situacaoDoObjetivo(okrs, acoes, 'Outro')).toBeNull();
        expect(situacaoDoObjetivo('x', null, 'Atingir NPS 80')).toBeNull();
        expect(situacaoDoObjetivo([{ id: 'o1', objective: 'A', keyResults: 'x' }], 'x', 'A')).toEqual({ okrId: 'o1', resultados: 0, acoes: 0 });
    });
});
