import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';

// Caracterização da tabela do ano do Comparativo DRE: fotografa cartões e totais em três planos de exemplo
// antes de a conta passar a sair da mesma leitura do Forecast. Só o lançamento misto pode mudar (teste à parte).

const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const mesesIguais = (valor: number) => Object.fromEntries(MESES.map(m => [m, valor]));

const { planoFalso } = vi.hoisted(() => ({ planoFalso: {} as any }));
vi.mock('../hooks/usePlanData', () => ({ usePlan: () => planoFalso }));
// A tela mostra "R$ 54k"; a foto precisa do valor exato para pegar diferença de centavos.
vi.mock('../utils/formatters', async (original) => ({
    ...(await original<typeof import('../utils/formatters')>()),
    formatCurrency: (v: number | null | undefined) => (typeof v === 'number' ? `#${Math.round(v * 100) / 100}` : '-'),
}));

import DreComparison from './DreComparison';

afterEach(cleanup);

const projecao = () => ({
    receitaBruta: mesesIguais(100000), impostosSobreFaturamento: mesesIguais(8000), cmv: mesesIguais(30000),
    comissoes: mesesIguais(5000), fretes: mesesIguais(1000),
    folhaPagamento: mesesIguais(20000), aluguel: mesesIguais(5000), despesasOperacionais: mesesIguais(2000),
    marketingFixo: mesesIguais(2000), administrativo: mesesIguais(1000),
    customCustosFixos: [{ id: 'f1', name: 'Software', values: mesesIguais(500) }],
    customCustosVariaveis: [{ id: 'v1', name: 'Embalagem', values: mesesIguais(700) }],
});
const vazio = { receitaRealizada: null, custosRealizados: null, despesasRealizadas: null, analysisText: null };

const montar = (tracking: Record<string, Record<string, number>>, taxes: Record<string, unknown>) => {
    Object.assign(planoFalso, {
        scenarios2026: { Conservador: { growthPercentage: 10, projection: projecao() } },
        tracking2026: Object.fromEntries(Object.entries(tracking).map(([m, t]) => [m, { ...vazio, ...t }])),
        updateTracking2026: vi.fn(), updateOrcamentoRevisado: vi.fn(), generateMonthlyAnalysis: vi.fn(),
        planData: {}, baseScenario: 'Conservador', taxes, anoPlano: 2027,
    });
    render(<DreComparison />);
    // Depois da entrega "Lançar o mês", a tabela do ano fica na aba "Ver o ano".
    const aba = screen.queryByRole('tab', { name: 'Ver o ano' });
    if (aba) fireEvent.click(aba);
};

const cartao = (titulo: string) => screen.getByText(titulo).parentElement!.textContent;
const realizado = (rotulo: string, indiceDoMes: number) => {
    const celula = screen.getByText(rotulo).closest('tr')!.querySelectorAll('td')[1 + indiceDoMes * 3 + 1];
    const campo = celula.querySelector('input');
    return campo ? campo.value : celula.textContent;
};
const foto = () => ({
    cartoes: ['Receita Bruta Acumulada (YTD)', 'EBITDA Acumulado (YTD)', 'Lucro Líquido (Est.) (YTD)'].map(cartao),
    meses: [0, 1, 2].map(i => ['(=) Receita Líquida', '(=) MARGEM DE CONTRIBUIÇÃO', '(=) Total Despesas Fixas', '(=) EBITDA', '(=) Lucro Líquido Estimado']
        .map(r => `${r}: ${realizado(r, i)}`)),
});

describe('Comparativo DRE: caracterização da tabela do ano', () => {
    it('plano 1: só o resumo do Acompanhamento, Lucro Real', () => {
        montar({
            jan: { receitaRealizada: 90000, custosRealizados: 40000, despesasRealizadas: 30000 },
            fev: { receitaRealizada: 120000, custosRealizados: 50000, despesasRealizadas: 31000 },
            mar: { receitaRealizada: 80000, custosRealizados: 45000, despesasRealizadas: 40000 },
        }, { regimeTributario: 'Lucro Real' });
        expect(foto()).toMatchInlineSnapshot(`
          {
            "cartoes": [
              "Receita Bruta Acumulada (YTD)Orçado#300000Realizado#290000#-10000 (3,3%)",
              "EBITDA Acumulado (YTD)Orçado#74400Realizado#54000#-20400 (27,4%)",
              "Lucro Líquido (Est.) (YTD)Orçado#55104Realizado#41040#-14064 (25,5%)",
            ],
            "meses": [
              [
                "(=) Receita Líquida: -",
                "(=) MARGEM DE CONTRIBUIÇÃO: #50000",
                "(=) Total Despesas Fixas: #30000",
                "(=) EBITDA: #20000",
                "(=) Lucro Líquido Estimado: #15200",
              ],
              [
                "(=) Receita Líquida: -",
                "(=) MARGEM DE CONTRIBUIÇÃO: #70000",
                "(=) Total Despesas Fixas: #31000",
                "(=) EBITDA: #39000",
                "(=) Lucro Líquido Estimado: #27740",
              ],
              [
                "(=) Receita Líquida: -",
                "(=) MARGEM DE CONTRIBUIÇÃO: #35000",
                "(=) Total Despesas Fixas: #40000",
                "(=) EBITDA: #-5000",
                "(=) Lucro Líquido Estimado: #-1900",
              ],
            ],
          }
        `);
    });

    it('plano 2: linha por linha no DRE, Lucro Presumido', () => {
        const detalhe = (rb: number) => ({
            receitaBruta: rb, impostos: rb * 0.08, cmv: rb * 0.3, comissoes: rb * 0.05, custom_v1: 700,
            folha: 20000, aluguel: 5000, marketing: 2500, administrativo: 1000, operacional: 2000, custom_f1: 500,
        });
        montar({ jan: detalhe(100000), fev: detalhe(80000), mar: detalhe(130000) },
            { regimeTributario: 'Lucro Presumido', irpj: 4.8, csll: 2.88 });
        expect(foto()).toMatchInlineSnapshot(`
          {
            "cartoes": [
              "Receita Bruta Acumulada (YTD)Orçado#300000Realizado#310000+#10000 (3,3%)",
              "EBITDA Acumulado (YTD)Orçado#74400Realizado#81600+#7200 (9,7%)",
              "Lucro Líquido (Est.) (YTD)Orçado#51360Realizado#57792+#6432 (12,5%)",
            ],
            "meses": [
              [
                "(=) Receita Líquida: #92000",
                "(=) MARGEM DE CONTRIBUIÇÃO: #56300",
                "(=) Total Despesas Fixas: #31000",
                "(=) EBITDA: #25300",
                "(=) Lucro Líquido Estimado: #17620",
              ],
              [
                "(=) Receita Líquida: #73600",
                "(=) MARGEM DE CONTRIBUIÇÃO: #44900",
                "(=) Total Despesas Fixas: #31000",
                "(=) EBITDA: #13900",
                "(=) Lucro Líquido Estimado: #7756",
              ],
              [
                "(=) Receita Líquida: #119600",
                "(=) MARGEM DE CONTRIBUIÇÃO: #73400",
                "(=) Total Despesas Fixas: #31000",
                "(=) EBITDA: #42400",
                "(=) Lucro Líquido Estimado: #32416",
              ],
            ],
          }
        `);
    });

    it('plano 3: resumo, detalhe e resumo com impostos, Simples', () => {
        montar({
            jan: { receitaRealizada: 95000, custosRealizados: 42000, despesasRealizadas: 30000 },
            fev: { receitaBruta: 105000, impostos: 8400, cmv: 32000, fretes: 900, folha: 21000, aluguel: 5000 },
            mar: { receitaRealizada: 99000, custosRealizados: 41000, despesasRealizadas: 29000, impostos: 7900 },
        }, { regimeTributario: 'Simples Nacional', simplesNacional: 8 });
        expect(foto()).toMatchInlineSnapshot(`
          {
            "cartoes": [
              "Receita Bruta Acumulada (YTD)Orçado#300000Realizado#299000#-1000 (0,3%)",
              "EBITDA Acumulado (YTD)Orçado#74400Realizado#89700+#15300 (20,6%)",
              "Lucro Líquido (Est.) (YTD)Orçado#74400Realizado#89700+#15300 (20,6%)",
            ],
            "meses": [
              [
                "(=) Receita Líquida: -",
                "(=) MARGEM DE CONTRIBUIÇÃO: #53000",
                "(=) Total Despesas Fixas: #30000",
                "(=) EBITDA: #23000",
                "(=) Lucro Líquido Estimado: #23000",
              ],
              [
                "(=) Receita Líquida: #96600",
                "(=) MARGEM DE CONTRIBUIÇÃO: #63700",
                "(=) Total Despesas Fixas: #26000",
                "(=) EBITDA: #37700",
                "(=) Lucro Líquido Estimado: #37700",
              ],
              [
                "(=) Receita Líquida: #91100",
                "(=) MARGEM DE CONTRIBUIÇÃO: #58000",
                "(=) Total Despesas Fixas: #29000",
                "(=) EBITDA: #29000",
                "(=) Lucro Líquido Estimado: #29000",
              ],
            ],
          }
        `);
    });
});
