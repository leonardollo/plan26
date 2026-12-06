import { describe, expect, it } from 'vitest';
import { bonusDeProdutividade, detalheDoBonus, scoreEstrategico } from './analise';

const mercado = (taxaCrescimentoMercado: number) => ({
    marketCompetition: { taxaCrescimentoMercado },
    swot: { strengthsImpact: 1, weaknessesImpact: 1, opportunitiesImpact: 1, threatsImpact: 1 },
    blueOcean: { factors: [{ yourCompanyScore: 3, competitorScore: 3 }] },
    bowmanClockProducts: [],
}) as any;

const metas = { metaHeadcount: 0, metaTurnover: 0, metaRoiTreinamento: 0 } as any;

describe('scoreEstrategico', () => {
    it('mercado crescendo 12% e o resto neutro: +3', () => {
        expect(scoreEstrategico(mercado(12), []).total).toBeCloseTo(3);
    });

    it('mercado não preenchido (0%): −1,5', () => {
        expect(scoreEstrategico(mercado(0), []).total).toBeCloseTo(-1.5);
    });
});

describe('bonusDeProdutividade', () => {
    const dezPessoas = {
        headcount: { totalColaboradores: { jan: 10 }, desligamentosVoluntarios: { jan: 2 }, desligamentosInvoluntarios: {} },
        custos: { folhaTotalAnual: {} },
        treinamento: { investimentoTD: {}, ganhoTreinamento: {} },
    } as any;

    it('10 pessoas, 2 desligamentos, meta de turnover 0 (sem meta): bônus 0 e receita projetada 1,2 mi', () => {
        const r = bonusDeProdutividade(dezPessoas, { jan: 1200000 }, metas);
        expect(r.productivityGainFactor).toBe(0);
        expect(r.projectedRevenue).toBeCloseTo(1200000);
    });

    it('10 pessoas, 2 desligamentos, meta de turnover 10%: bônus 3 (teto) e receita projetada 1,236 mi', () => {
        const r = bonusDeProdutividade(dezPessoas, { jan: 1200000 }, { ...metas, metaTurnover: 10 });
        expect(r.productivityGainFactor).toBeCloseTo(3);
        expect(r.projectedRevenue).toBeCloseTo(1236000);
    });

    it('plano antigo sem os blocos de pessoas: bônus 0, sem erro (roda dentro da carga)', () => {
        expect(bonusDeProdutividade({} as any, undefined, undefined as any)).toEqual({ productivityGainFactor: 0, projectedRevenue: 0 });
    });
});

describe('detalheDoBonus', () => {
    // 100 pessoas, 24 desligamentos (turnover 24%), T&D 20 mil com ganho de 20 mil (ROI 1x), folha de 1 mi (T&D = 2%).
    const people = {
        headcount: { totalColaboradores: { jan: 100 }, desligamentosVoluntarios: { jan: 14 }, desligamentosInvoluntarios: { jan: 10 } },
        custos: { folhaTotalAnual: { jan: 1000000 } },
        treinamento: { investimentoTD: { jan: 20000 }, ganhoTreinamento: { jan: 20000 } },
    } as any;
    const meta = { metaHeadcount: 0, metaTurnover: 15, metaRoiTreinamento: 2 } as any;

    it('exemplo: turnover 24% para 15% (+3, no teto), ROI 1x para 2x (+1,5), T&D 2% da folha (+0,5) = 5', () => {
        const d = detalheDoBonus(people, meta);
        expect(d).toMatchObject({ turnoverAtual: 24, metaTurnover: 15, roiAtual: 1, metaRoi: 2 });
        expect(d.turnoverBonus).toBeCloseTo(3);
        expect(d.treinamentoBonus).toBeCloseTo(1.5);
        expect(d.investTDBonus).toBeCloseTo(0.5);
        expect(d.tdPercentFolha).toBeCloseTo(2);
    });

    it('a soma dos três é o bônus que o cenário usa (mesmo arredondamento)', () => {
        const d = detalheDoBonus(people, meta);
        const soma = Math.round((d.turnoverBonus + d.treinamentoBonus + d.investTDBonus) * 10) / 10;
        expect(soma).toBe(bonusDeProdutividade(people, { jan: 1200000 }, meta).productivityGainFactor);
        expect(soma).toBe(5);
    });

    it('meta de retorno vazia (como a tela grava: 0) dá o mesmo bônus que sem meta (null, undefined)', () => {
        const semMeta = detalheDoBonus(people, { ...meta, metaRoiTreinamento: null }).treinamentoBonus;
        expect(semMeta).toBeCloseTo(0.5);
        for (const v of [undefined, 0]) {
            expect(detalheDoBonus(people, { ...meta, metaRoiTreinamento: v }).treinamentoBonus).toBe(semMeta);
        }
    });

    it('ROI que já passou da meta mantém até 2 pontos (ROI x 0,5)', () => {
        const d = detalheDoBonus(people, { ...meta, metaRoiTreinamento: 0.5 });
        expect(d.treinamentoBonus).toBeCloseTo(0.5);
    });

    describe('meta de retorno do treinamento nunca rende menos que o campo vazio (retorno de hoje 4x)', () => {
        // Ganho 80 mil sobre 20 mil investidos: retorno de hoje 4x.
        const quatro = { treinamento: { investimentoTD: { jan: 20000 }, ganhoTreinamento: { jan: 80000 } } } as any;
        const bonusCom = (metaRoiTreinamento: unknown) => detalheDoBonus(quatro, { metaRoiTreinamento } as any).treinamentoBonus;

        it('meta vazia: 2,0 (metade de 4, no teto de 2)', () => {
            expect(bonusCom(undefined)).toBeCloseTo(2);
            expect(bonusCom(0)).toBeCloseTo(2);
        });
        it('meta 4,5: 2,0 (antes dava 0,75, menos que o vazio)', () => {
            expect(bonusCom(4.5)).toBeCloseTo(2);
        });
        it('meta 6: 3,0 (teto)', () => {
            expect(bonusCom(6)).toBeCloseTo(3);
        });
        it('meta 3, abaixo do retorno de hoje: 2,0', () => {
            expect(bonusCom(3)).toBeCloseTo(2);
        });
        it('retorno de hoje 0 e meta 1: 1,5', () => {
            expect(detalheDoBonus({} as any, { metaRoiTreinamento: 1 } as any).treinamentoBonus).toBeCloseTo(1.5);
        });
    });

    describe('meta de rotatividade: vazia ou 0 é "sem meta" e não soma (rotatividade de hoje 20%)', () => {
        // 100 pessoas, 20 desligamentos: 20%.
        const vinte = {
            headcount: { totalColaboradores: { jan: 100 }, desligamentosVoluntarios: { jan: 20 }, desligamentosInvoluntarios: {} },
        } as any;
        const bonusCom = (metaTurnover: unknown) => detalheDoBonus(vinte, { metaTurnover } as any).turnoverBonus;

        it('meta vazia (undefined, null, texto vazio, não numérica): 0', () => {
            for (const v of [undefined, null, '', 'abc', NaN]) expect(bonusCom(v)).toBe(0);
        });
        it('meta 0 ou negativa: 0', () => {
            expect(bonusCom(0)).toBe(0);
            expect(bonusCom(-5)).toBe(0);
        });
        it('meta 16: 2 pontos; meta 14: 3 (teto); meta 25 (pior que hoje): 0', () => {
            expect(bonusCom(16)).toBeCloseTo(2);
            expect(bonusCom(14)).toBeCloseTo(3);
            expect(bonusCom(25)).toBe(0);
        });
        it('rotatividade de hoje 0: 0 mesmo com meta', () => {
            expect(detalheDoBonus({ headcount: { totalColaboradores: { jan: 100 } } } as any, { metaTurnover: 10 } as any).turnoverBonus).toBe(0);
        });
    });

    it('sem dados de pessoas: tudo zero e sem percentual da folha', () => {
        expect(detalheDoBonus({} as any, undefined as any)).toMatchObject({
            turnoverBonus: 0, treinamentoBonus: 0, investTDBonus: 0, tdPercentFolha: null,
        });
    });
});
