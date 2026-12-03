import { describe, expect, it } from 'vitest';
import { aplicarNaFolha, lerPlanilha, modeloDePlanilha } from './importarPlanilha';
import type { FinancialSheetData } from '../types';

const linha = (rotulo: string, ...valores: (string | number)[]) => [rotulo, ...valores].join('\t');
const doze = (v: string | number) => Array<string | number>(12).fill(v);

const folhaVazia = (): FinancialSheetData => ({
    receitaBruta: { values2025: {} },
    impostosSobreFaturamento: { values2025: {} },
    folhaPagamento: { values2025: {} },
    aluguel: { values2025: {} },
    despesasOperacionais: { values2025: {} },
    marketingFixo: { values2025: {} },
    administrativo: { values2025: {} },
    customCustosFixos: [],
    cmv: { values2025: {} },
    comissoes: { values2025: {} },
    fretes: { values2025: {} },
    customCustosVariaveis: [],
});

describe('lerPlanilha — nomes das linhas', () => {
    it('reconhece os nomes do próprio sistema, com (R$) e (-)', () => {
        const previa = lerPlanilha([
            linha('Receita Bruta Total (R$)', ...doze('1000')),
            linha('(-) Impostos (R$)', ...doze('100')),
            linha('Folha de Pagamento (R$)', ...doze('300')),
        ].join('\n'));
        expect(previa.reconhecidas.map(l => l.chave)).toEqual(['receitaBruta', 'impostosSobreFaturamento', 'folhaPagamento']);
        expect(previa.reconhecidas[0].total).toBe(12000);
    });

    it('reconhece os nomes da planilha de indicadores da GI', () => {
        const previa = lerPlanilha([
            linha('Faturamento Bruto', ...doze('95000')),
            linha('Impostos (15%)', ...doze('14250')),
            linha('Salários + Encargos', ...doze('25000')),
            linha('Marketing Fixo', ...doze('5000')),
            linha('Energia + Telefone', ...doze('1500')),
            linha('CMV REAL', ...doze('41000')),
            linha('Comissões Vendas (3%)', ...doze('2422,5')),
            linha('Fretes e Entregas', ...doze('2125')),
        ].join('\n'));
        expect(previa.reconhecidas.map(l => l.chave)).toEqual([
            'receitaBruta', 'impostosSobreFaturamento', 'folhaPagamento', 'marketingFixo',
            'despesasOperacionais', 'cmv', 'comissoes', 'fretes',
        ]);
    });

    it('a linha "% CMV sobre Vendas" não sobrescreve o CMV', () => {
        const previa = lerPlanilha([
            linha('CMV REAL', ...doze('41000')),
            linha('% CMV sobre Vendas', ...doze('50,8%')),
        ].join('\n'));
        expect(previa.reconhecidas).toHaveLength(1);
        expect(previa.reconhecidas[0].valores.jan).toBe(41000);
        expect(previa.ignoradas).toEqual([{ rotulo: '% CMV sobre Vendas', motivo: 'calculada', valores: expect.any(Object) }]);
    });

    it('totais, margens e lucros são linhas que o sistema calcula', () => {
        const previa = lerPlanilha([
            linha('Total Custos Fixos', ...doze('41000')),
            linha('Faturamento Líquido', ...doze('80750')),
            linha('Margem Bruta R$', ...doze('39750')),
            linha('Margem Contrib. %', ...doze('0,39')),
            linha('Ticket Médio', ...doze('95')),
        ].join('\n'));
        expect(previa.reconhecidas).toHaveLength(0);
        expect(previa.ignoradas.map(l => l.motivo)).toEqual(['calculada', 'calculada', 'calculada', 'calculada', 'calculada']);
    });

    it('linha que o sistema não conhece fica na lista, com os valores, para o usuário decidir', () => {
        const previa = lerPlanilha(linha('Embalagens', ...doze('1530')));
        expect(previa.ignoradas).toHaveLength(1);
        expect(previa.ignoradas[0]).toMatchObject({ rotulo: 'Embalagens', motivo: 'desconhecida' });
        expect(previa.ignoradas[0].valores.dez).toBe(1530);
    });

    it('a segunda linha com o mesmo destino não substitui a primeira', () => {
        const previa = lerPlanilha([
            linha('Faturamento Bruto', ...doze('100')),
            linha('Receita Bruta', ...doze('999')),
        ].join('\n'));
        expect(previa.reconhecidas).toHaveLength(1);
        expect(previa.reconhecidas[0].valores.jan).toBe(100);
        expect(previa.ignoradas[0].motivo).toBe('repetida');
    });

    it('títulos de seção e linhas sem número somem sem aviso', () => {
        const previa = lerPlanilha([
            '💰 FATURAMENTO E VENDAS\t\t\t\t\t\t\t\t\t\t\t\t',
            '',
            linha('Faturamento Bruto', ...doze('100')),
        ].join('\n'));
        expect(previa.reconhecidas).toHaveLength(1);
        expect(previa.ignoradas).toHaveLength(0);
    });

    it('linha com menos de 12 meses é avisada, não importada pela metade', () => {
        const previa = lerPlanilha(linha('Aluguel', 8000, 8000, 8000));
        expect(previa.reconhecidas).toHaveLength(0);
        expect(previa.ignoradas[0]).toMatchObject({ rotulo: 'Aluguel', motivo: 'incompleta' });
    });

    it('diz quais linhas do sistema não vieram', () => {
        const previa = lerPlanilha(linha('Aluguel', ...doze(8000)));
        expect(previa.faltando.map(f => f.chave)).toContain('receitaBruta');
        expect(previa.faltando.map(f => f.chave)).not.toContain('aluguel');
    });
});

describe('lerPlanilha — números', () => {
    it('formato brasileiro: ponto de milhar e vírgula decimal', () => {
        const previa = lerPlanilha(linha('Aluguel', ...doze('R$ 1.234,56')));
        expect(previa.reconhecidas[0].valores.jan).toBe(1234.56);
    });

    it('formato americano: 2422.5 não vira 24225', () => {
        const previa = lerPlanilha(linha('Comissões', ...doze('2422.5')));
        expect(previa.reconhecidas[0].valores.jan).toBe(2422.5);
    });

    it('formato americano com milhar: 1,234.56', () => {
        const previa = lerPlanilha(linha('Aluguel', ...doze('1,234.56')));
        expect(previa.reconhecidas[0].valores.jan).toBe(1234.56);
    });

    it('sem pista do formato, "8.000" é oito mil (planilha brasileira)', () => {
        const previa = lerPlanilha(linha('Aluguel', ...doze('8.000')));
        expect(previa.reconhecidas[0].valores.jan).toBe(8000);
    });

    it('negativo entre parênteses e célula vazia como zero', () => {
        const previa = lerPlanilha(linha('Aluguel', '(500)', '', ...Array(10).fill('-')));
        expect(previa.reconhecidas[0].valores.jan).toBe(-500);
        expect(previa.reconhecidas[0].valores.fev).toBe(0);
        expect(previa.reconhecidas[0].valores.mar).toBe(0);
    });
});

describe('lerPlanilha — colunas', () => {
    it('usa o cabeçalho de meses para achar as colunas, mesmo com Instruções e Total no meio', () => {
        const previa = lerPlanilha([
            ['Indicador', 'Instruções', 'Total', 'Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'].join('\t'),
            ['Aluguel (R$)', 'Infraestrutura', '96000', ...doze('8000')].join('\t'),
        ].join('\n'));
        expect(previa.reconhecidas[0].valores.jan).toBe(8000);
        expect(previa.reconhecidas[0].total).toBe(96000);
    });

    it('sem cabeçalho, ignora uma coluna de total depois de dezembro', () => {
        const previa = lerPlanilha(linha('Aluguel', ...doze('8000'), '96000'));
        expect(previa.reconhecidas[0].total).toBe(96000);
    });

    it('aceita o arquivo modelo (ponto e vírgula) de volta', () => {
        const modelo = modeloDePlanilha(2026).replace(/^﻿/, '');
        const preenchido = modelo.split('\r\n').map((l, i) => (i === 0 || !l ? l : l.replace(/;+$/, '') + ';' + doze('10').join(';'))).join('\r\n');
        const previa = lerPlanilha(preenchido);
        expect(previa.reconhecidas).toHaveLength(10);
        expect(previa.faltando).toHaveLength(0);
        expect(previa.ignoradas).toHaveLength(0);
    });

    it('texto vazio ou sem tabela devolve prévia vazia', () => {
        expect(lerPlanilha('').reconhecidas).toHaveLength(0);
        expect(lerPlanilha('qualquer coisa').ignoradas).toHaveLength(0);
    });
});

describe('aplicarNaFolha', () => {
    it('grava as linhas reconhecidas e não toca nas outras', () => {
        const folha = folhaVazia();
        folha.aluguel = { values2025: { jan: 5 } };
        const previa = lerPlanilha(linha('Faturamento Bruto', ...doze('100')));
        const nova = aplicarNaFolha(folha, previa.reconhecidas, [], () => 'id');
        expect(nova.receitaBruta.values2025.jan).toBe(100);
        expect(nova.aluguel.values2025.jan).toBe(5);
        expect(folha.receitaBruta.values2025.jan).toBeUndefined();
    });

    it('linha extra vira custo personalizado no grupo escolhido', () => {
        const previa = lerPlanilha(linha('Embalagens', ...doze('1530')));
        const nova = aplicarNaFolha(
            folhaVazia(), [],
            [{ destino: 'customCustosVariaveis', nome: 'Embalagens', valores: previa.ignoradas[0].valores }],
            () => 'novo-id',
        );
        expect(nova.customCustosVariaveis).toEqual([
            { id: 'novo-id', name: 'Embalagens', values2025: previa.ignoradas[0].valores },
        ]);
        expect(nova.customCustosFixos).toEqual([]);
    });

    it('importar de novo a mesma linha extra atualiza, não duplica', () => {
        const folha = folhaVazia();
        folha.customCustosFixos = [{ id: 'a', name: 'Seguros + Taxas', hint: 'x', values2025: { jan: 1 } }];
        const nova = aplicarNaFolha(
            folha, [],
            [{ destino: 'customCustosFixos', nome: ' seguros + taxas ', valores: { jan: 800 } }],
            () => 'outro',
        );
        expect(nova.customCustosFixos).toEqual([{ id: 'a', name: 'Seguros + Taxas', hint: 'x', values2025: { jan: 800 } }]);
    });
});
