import { describe, expect, it } from 'vitest';
import { MONTHS, MonthlyData, OKR } from '../../types';
import { mesclarOkrs, okrsDasMetas, SETORES_DO_OKR } from './okrsDasMetas';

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
        expect(kr(okrs, 'meta-comercial-clientes')).toMatchObject({ targetValue: 120, unit: 'number' });
    });

    it('Marketing, Pessoas e Financeiro com os números da descida e das metas', () => {
        const okrs = okrsDasMetas(plano(), 2027, 1_000_000);
        expect(kr(okrs, 'meta-marketing-leads')!.targetValue).toBe(1667);
        expect(kr(okrs, 'meta-marketing-verba')!.targetValue).toBeCloseTo(100_000, 2);
        expect(kr(okrs, 'meta-pessoas-vendedores')!.targetValue).toBe(2);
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

    it('resultado que passou a ter número é acrescentado ao objetivo que já existe; nada é removido', () => {
        const p = plano();
        p.goals2026.pessoas.metaHeadcount = null as any;
        const uma = mesclarOkrs([], okrsDasMetas(p, 2027, 1_000_000));
        expect(kr(uma, 'meta-pessoas-headcount')).toBeUndefined();
        const duas = mesclarOkrs(uma, okrsDasMetas(plano(), 2027, 1_000_000));
        expect(kr(duas, 'meta-pessoas-headcount')!.targetValue).toBe(25);
        // Sem o número de novo, o resultado fica como estava.
        expect(kr(mesclarOkrs(duas, okrsDasMetas(p, 2027, 1_000_000)), 'meta-pessoas-headcount')!.targetValue).toBe(25);
    });
});
