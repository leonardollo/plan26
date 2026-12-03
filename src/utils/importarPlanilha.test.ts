import { describe, expect, it } from 'vitest';
import { aplicarNaFolha, lerPlanilha, modeloDePlanilha, somarNaLinha, substituiPersonalizada } from './importarPlanilha';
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
        expect(previa.ignoradas).toHaveLength(1);
        expect(previa.ignoradas[0]).toMatchObject({ rotulo: '% CMV sobre Vendas', motivo: 'calculada' });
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

    it('porcentagem com o % entre parênteses ou nas células não vira valor em reais', () => {
        const previa = lerPlanilha([
            linha('CMV (%)', ...doze('50,8')),
            linha('Comissões', ...doze('3%')),
            linha('CMV (R$)', ...doze('41000')),
        ].join('\n'));
        expect(previa.reconhecidas.map(l => [l.chave, l.valores.jan])).toEqual([['cmv', 41000]]);
        expect(previa.ignoradas.map(l => l.motivo)).toEqual(['calculada', 'calculada']);
    });

    it('"Vendas" sozinho não é faturamento (pode ser quantidade)', () => {
        const previa = lerPlanilha([linha('Vendas', ...doze('950')), linha('Faturamento Bruto', ...doze('95000'))].join('\n'));
        expect(previa.reconhecidas.map(l => l.valores.jan)).toEqual([95000]);
    });

    it('linha de fora com os 12 meses pode entrar por escolha; a repetida diz qual campo', () => {
        const previa = lerPlanilha([
            linha('Administrativo', ...doze('3000')),
            linha('Contabilidade', ...doze('1200')),
            linha('Participação no Lucro', ...doze('500')),
        ].join('\n'));
        expect(previa.ignoradas).toEqual([
            { rotulo: 'Contabilidade', motivo: 'repetida', chave: 'administrativo', podeEntrar: true, valores: expect.objectContaining({ jan: 1200 }) },
            { rotulo: 'Participação no Lucro', motivo: 'calculada', podeEntrar: true, valores: expect.objectContaining({ jan: 500 }) },
        ]);
        const somada = somarNaLinha(previa.reconhecidas[0], previa.ignoradas[0].valores);
        expect(somada.valores.jan).toBe(4200);
        expect(somada.total).toBe(50400);
    });

    it('"constructor" no lugar de um mês não passa por cabeçalho', () => {
        const previa = lerPlanilha([
            ['Indicador', 'Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'constructor'].join('\t'),
            linha('Aluguel', ...doze('10')),
        ].join('\n'));
        expect(previa.reconhecidas[0].valores.dez).toBe(10);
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

    it('célula vazia e traço valem zero', () => {
        const previa = lerPlanilha(linha('Aluguel', '500', '', ...Array(10).fill('-')));
        expect(previa.reconhecidas[0].valores.jan).toBe(500);
        expect(previa.reconhecidas[0].valores.fev).toBe(0);
        expect(previa.reconhecidas[0].valores.mar).toBe(0);
    });

    it('custo em formato contábil, entre parênteses, entra positivo e a prévia avisa', () => {
        const previa = lerPlanilha([
            linha('Aluguel', ...doze('(8.000,00)')),
            linha('(-) Impostos', ...doze('-14.250,00')),
        ].join('\n'));
        expect(previa.reconhecidas.map(l => [l.valores.jan, l.eraNegativa])).toEqual([[8000, true], [14250, true]]);
        expect(previa.reconhecidas[0].total).toBe(96000);
    });

    it('um mês negativo no meio de um custo positivo é crédito: mantém o sinal', () => {
        const previa = lerPlanilha(linha('Impostos', '-2000', ...Array(11).fill('14250')));
        expect(previa.reconhecidas[0].valores.jan).toBe(-2000);
        expect(previa.reconhecidas[0].total).toBe(154750);
        expect(previa.reconhecidas[0].eraNegativa).toBe(false);
    });

    it('receita negativa em um mês (estorno) mantém o sinal', () => {
        const previa = lerPlanilha(linha('Faturamento Bruto', '-100', ...Array(11).fill('1000')));
        expect(previa.reconhecidas[0].valores.jan).toBe(-100);
        expect(previa.reconhecidas[0].eraNegativa).toBe(false);
    });

    it('planilha americana só com inteiros: 95,000 é noventa e cinco mil', () => {
        const previa = lerPlanilha(linha('Faturamento Bruto', ...doze('95,000')));
        expect(previa.reconhecidas[0].valores.jan).toBe(95000);
    });

    it('com "8.000" e "95,000" misturados sem outra pista, vale o formato brasileiro', () => {
        const previa = lerPlanilha([linha('Aluguel', ...doze('8.000')), linha('Fretes', ...doze('1,500'))].join('\n'));
        expect(previa.reconhecidas[0].valores.jan).toBe(8000);
    });

    it('número absurdo não entra', () => {
        for (const digitos of [308, 400]) {
            const previa = lerPlanilha(linha('Aluguel', '9'.repeat(digitos), ...Array(11).fill('8000')));
            expect(previa.reconhecidas).toHaveLength(0);
            expect(previa.ignoradas[0]).toMatchObject({ motivo: 'invalida', podeEntrar: false });
        }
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

    it('sem cabeçalho, pula a coluna de texto e o total que vêm antes de janeiro', () => {
        const previa = lerPlanilha(['Aluguel (R$)', 'Infraestrutura', '96000', ...doze('8000')].join('\t'));
        expect(previa.reconhecidas[0].valores.jan).toBe(8000);
        expect(previa.reconhecidas[0].total).toBe(96000);
    });

    it('sem cabeçalho, uma coluna vazia depois do nome não desloca os meses', () => {
        const previa = lerPlanilha(['Aluguel', '', ...doze('8000')].join('\t'));
        expect(previa.reconhecidas[0].valores.dez).toBe(8000);
    });

    it('sem cabeçalho e com colunas a mais que não dá para explicar, não chuta', () => {
        const previa = lerPlanilha(linha('Aluguel', '7', ...doze('8000')));
        expect(previa.reconhecidas).toHaveLength(0);
        expect(previa.ignoradas[0]).toMatchObject({ motivo: 'colunas', podeEntrar: false });
    });

    it('vazio antes de janeiro e última célula igual à soma: duas leituras possíveis, não chuta', () => {
        const previa = lerPlanilha(['Folha', '', ...Array(10).fill('0'), '5000', '5000'].join('\t'));
        expect(previa.reconhecidas).toHaveLength(0);
        expect(previa.ignoradas[0]).toMatchObject({ motivo: 'colunas' });
    });

    it('texto no lugar de janeiro com total no fim não desloca os meses', () => {
        const previa = lerPlanilha(['Fretes', 'isento', ...Array(11).fill('500'), '5500'].join('\t'));
        expect(previa.reconhecidas).toHaveLength(0);
        expect(previa.ignoradas[0]).toMatchObject({ motivo: 'colunas' });
    });

    it('total e separador sobrando no fim da linha não impedem a leitura', () => {
        const previa = lerPlanilha('Aluguel;' + doze('8000').join(';') + ';96000;');
        expect(previa.reconhecidas[0].total).toBe(96000);
        const comVazio = lerPlanilha(['Aluguel', '', '96000', ...doze('8000')].join('\t'));
        expect(comVazio.reconhecidas[0].total).toBe(96000);
    });

    it('coluna de numeração antes do nome não esconde a linha', () => {
        const previa = lerPlanilha(['1', 'Aluguel', ...doze('800')].join('\t'));
        expect(previa.reconhecidas[0].valores.jan).toBe(800);
    });

    it('lê .csv separado por vírgula, com aspas nos números brasileiros', () => {
        const previa = lerPlanilha([
            'Aluguel,' + doze('8000').join(','),
            'Fretes,' + doze('"1.234,56"').join(','),
        ].join('\n'));
        expect(previa.reconhecidas.map(l => l.valores.jan)).toEqual([8000, 1234.56]);
    });

    it('colagem gigante é cortada e avisa', () => {
        const linhas = Array.from({ length: 2100 }, (_, i) => linha(`Custo ${i}`, ...doze('1')));
        const previa = lerPlanilha(linhas.join('\n'));
        expect(previa.cortada).toBe(true);
        expect(previa.ignoradas).toHaveLength(2000);
        expect(lerPlanilha(linha('Aluguel', ...doze('1'))).cortada).toBe(false);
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
            { id: 'novo-id', name: 'Embalagens', values2025: expect.objectContaining({ jan: 1530, dez: 1530 }) },
        ]);
        expect(nova.customCustosFixos).toEqual([]);
    });

    it('duas linhas extras de mesmo nome na mesma colagem viram duas, como a prévia prometeu', () => {
        const nova = aplicarNaFolha(
            folhaVazia(), [],
            [
                { destino: 'customCustosFixos', nome: 'Outros', valores: { jan: 500 } },
                { destino: 'customCustosFixos', nome: 'outros ', valores: { jan: 300 } },
            ],
            () => 'id',
        );
        expect(nova.customCustosFixos.map(i => i.values2025.jan)).toEqual([500, 300]);
    });

    it('com um custo de mesmo nome já na folha, duas linhas iguais na colagem atualizam um e criam outro', () => {
        const folha = folhaVazia();
        folha.customCustosFixos = [{ id: 'a', name: 'Outros', values2025: { jan: 1 } }];
        const nova = aplicarNaFolha(
            folha, [],
            [
                { destino: 'customCustosFixos', nome: 'Outros', valores: { jan: 500 } },
                { destino: 'customCustosFixos', nome: 'Outros', valores: { jan: 300 } },
            ],
            () => 'novo',
        );
        expect(nova.customCustosFixos.map(i => [i.id, i.values2025.jan])).toEqual([['a', 500], ['novo', 300]]);
    });

    it('custo personalizado todo negativo entra positivo, e destino fora da lista é recusado', () => {
        const nova = aplicarNaFolha(
            folhaVazia(), [{ chave: '__proto__' as never, valores: { jan: 1 } }],
            [
                { destino: 'customCustosVariaveis', nome: 'Embalagens', valores: { jan: -1530 } },
                { destino: 'receitaBruta' as never, nome: 'Golpe', valores: { jan: 1 } },
            ],
            () => 'id',
        );
        expect(nova.customCustosVariaveis[0].values2025.jan).toBe(1530);
        expect(nova.receitaBruta.values2025).toEqual({});
        expect(substituiPersonalizada(nova, 'customCustosVariaveis', ' EMBALAGENS')).toBe(true);
        expect(substituiPersonalizada(nova, 'customCustosFixos', 'Embalagens')).toBe(false);
    });

    it('importar de novo a mesma linha extra atualiza, não duplica', () => {
        const folha = folhaVazia();
        folha.customCustosFixos = [{ id: 'a', name: 'Seguros + Taxas', hint: 'x', values2025: { jan: 1 } }];
        const nova = aplicarNaFolha(
            folha, [],
            [{ destino: 'customCustosFixos', nome: ' seguros + taxas ', valores: { jan: 800 } }],
            () => 'outro',
        );
        expect(nova.customCustosFixos).toEqual([{ id: 'a', name: 'Seguros + Taxas', hint: 'x', values2025: expect.objectContaining({ jan: 800 }) }]);
    });
});
