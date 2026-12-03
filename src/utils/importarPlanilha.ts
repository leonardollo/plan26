import { MONTHS } from '../types';
import type { CustomLineItem, FinancialSheetData, Month, MonthlyData } from '../types';

/**
 * Leitura da planilha colada na Coleta de Dados.
 *
 * Nada aqui grava: `lerPlanilha` devolve uma prévia (o que entra, o que fica de fora e por quê,
 * o que não veio) e só `aplicarNaFolha` monta a folha nova, depois que a pessoa confirma.
 * A versão anterior gravava direto e fechava a janela sem dizer o que tinha entrado.
 */

export type ChaveFinanceira = Exclude<keyof FinancialSheetData, 'customCustosFixos' | 'customCustosVariaveis'>;
export type GrupoPersonalizado = 'customCustosFixos' | 'customCustosVariaveis';

export const LINHAS_DO_SISTEMA: { chave: ChaveFinanceira; rotulo: string }[] = [
    { chave: 'receitaBruta', rotulo: 'Receita Bruta Total (R$)' },
    { chave: 'impostosSobreFaturamento', rotulo: '(-) Impostos (R$)' },
    { chave: 'folhaPagamento', rotulo: 'Folha de Pagamento (R$)' },
    { chave: 'aluguel', rotulo: 'Aluguel (R$)' },
    { chave: 'despesasOperacionais', rotulo: 'Despesas Operacionais (R$)' },
    { chave: 'marketingFixo', rotulo: 'Marketing (R$)' },
    { chave: 'administrativo', rotulo: 'Administrativo (R$)' },
    { chave: 'cmv', rotulo: 'CMV (R$)' },
    { chave: 'comissoes', rotulo: 'Comissões (R$)' },
    { chave: 'fretes', rotulo: 'Fretes (R$)' },
];

// Nomes já normalizados (minúsculas, sem acento, sem parênteses nem símbolos). A comparação é
// exata: procurar por "contém" fazia "% CMV sobre Vendas" gravar a porcentagem por cima do CMV.
const SINONIMOS: Record<ChaveFinanceira, string[]> = {
    receitaBruta: ['receita bruta total', 'receita bruta', 'receita total', 'receita', 'faturamento bruto', 'faturamento total', 'faturamento', 'vendas brutas', 'vendas'],
    impostosSobreFaturamento: ['impostos', 'impostos sobre faturamento', 'impostos sobre vendas', 'impostos sobre a receita', 'tributos', 'deducoes', 'simples nacional'],
    folhaPagamento: ['folha de pagamento', 'folha', 'folha salarial', 'salarios', 'salarios encargos', 'salarios e encargos', 'pessoal'],
    aluguel: ['aluguel', 'alugueis', 'aluguel e condominio'],
    despesasOperacionais: ['despesas operacionais', 'despesas gerais', 'energia telefone', 'agua luz internet', 'agua luz e internet', 'utilidades'],
    marketingFixo: ['marketing', 'marketing fixo', 'marketing e publicidade', 'publicidade', 'propaganda'],
    administrativo: ['administrativo', 'administrativas', 'despesas administrativas', 'contabilidade'],
    cmv: ['cmv', 'cmv real', 'cpv', 'csp', 'custo da mercadoria vendida', 'custo das mercadorias vendidas', 'custo dos produtos vendidos', 'custo dos servicos prestados', 'custo direto'],
    comissoes: ['comissoes', 'comissao', 'comissoes vendas', 'comissoes de vendas', 'comissao de vendas'],
    fretes: ['fretes', 'frete', 'fretes e entregas', 'frete e entregas', 'logistica'],
};

const CHAVE_POR_NOME = new Map<string, ChaveFinanceira>(
    (Object.keys(SINONIMOS) as ChaveFinanceira[]).flatMap(chave => SINONIMOS[chave].map(nome => [nome, chave] as const)),
);

// O sistema calcula estas a partir das outras: importar seria contar duas vezes.
const CALCULADAS = [
    /^total\b/, /\bmargem\b/, /\bliquid[ao]\b/, /\blucro\b/, /\bebitda\b/, /\bresultado\b/,
    /\bticket medio\b/, /\bponto de equilibrio\b/, /^pe em\b/,
];

export type MotivoDeFicarFora = 'calculada' | 'desconhecida' | 'repetida' | 'incompleta';

export interface LinhaReconhecida {
    chave: ChaveFinanceira;
    rotuloDoSistema: string;
    rotuloOriginal: string;
    valores: MonthlyData;
    total: number;
}

export interface LinhaDeFora {
    rotulo: string;
    motivo: MotivoDeFicarFora;
    valores: MonthlyData;
}

export interface PreviaDaPlanilha {
    reconhecidas: LinhaReconhecida[];
    ignoradas: LinhaDeFora[];
    faltando: { chave: ChaveFinanceira; rotulo: string }[];
}

export interface LinhaExtra {
    destino: GrupoPersonalizado;
    nome: string;
    valores: MonthlyData;
}

const semAcento = (texto: string) => texto.normalize('NFD').replace(/[̀-ͯ]/g, '');

function normalizarRotulo(rotulo: string): string {
    return semAcento(rotulo.toLowerCase())
        .replace(/\([^)]*\)/g, ' ')
        .replace(/r\$/g, ' ')
        .replace(/[^a-z0-9% ]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
}

const NOMES_DOS_MESES: Record<string, Month> = {
    jan: 'jan', janeiro: 'jan', fev: 'fev', fevereiro: 'fev', mar: 'mar', marco: 'mar', abr: 'abr', abril: 'abr',
    mai: 'mai', maio: 'mai', jun: 'jun', junho: 'jun', jul: 'jul', julho: 'jul', ago: 'ago', agosto: 'ago',
    set: 'set', setembro: 'set', out: 'out', outubro: 'out', nov: 'nov', novembro: 'nov', dez: 'dez', dezembro: 'dez',
};

/** "Jan", "JANEIRO", "jan/26", "Jan-2026" → 'jan'. */
function mesDaCelula(celula: string): Month | null {
    const m = semAcento(celula.trim().toLowerCase()).match(/^([a-z]+)[\s/.-]*\d{0,4}$/);
    return m ? NOMES_DOS_MESES[m[1]] ?? null : null;
}

/** Posição de cada mês na linha, se ela for um cabeçalho com os 12. */
function colunasDoCabecalho(celulas: string[]): number[] | null {
    const posicao = new Map<Month, number>();
    celulas.forEach((celula, i) => {
        const mes = mesDaCelula(celula);
        if (mes && !posicao.has(mes)) posicao.set(mes, i);
    });
    return posicao.size === 12 ? MONTHS.map(m => posicao.get(m)!) : null;
}

type Formato = 'br' | 'us';

const soNumero = (celula: string) => celula.replace(/[^\d.,]/g, '');
const temLetra = (celula: string) => /[a-z]/i.test(celula.replace(/r\$/gi, ''));
const ehNumero = (celula: string) => /\d/.test(celula) && !temLetra(celula);

/** O que uma célula diz sobre o formato da planilha; null quando serve para os dois. */
function pistaDeFormato(celula: string): Formato | null {
    const s = soNumero(celula);
    const pontos = s.split('.').length - 1;
    const virgulas = s.split(',').length - 1;
    if (pontos && virgulas) return s.lastIndexOf(',') > s.lastIndexOf('.') ? 'br' : 'us';
    if (pontos > 1) return 'br';
    if (virgulas > 1) return 'us';
    // Um separador só: seguido de exatamente 3 dígitos pode ser milhar em um formato ou decimal no outro.
    if (pontos === 1 && s.length - s.indexOf('.') - 1 !== 3) return 'us';
    if (virgulas === 1 && s.length - s.indexOf(',') - 1 !== 3) return 'br';
    return null;
}

function lerNumero(celula: string, formato: Formato): number {
    if (!ehNumero(celula)) return 0;
    const negativo = /^\s*[-(]/.test(celula.replace(/r\$/gi, '').trim());
    const s = soNumero(celula);
    const limpo = formato === 'br' ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '');
    const valor = parseFloat(limpo);
    if (!Number.isFinite(valor)) return 0;
    return negativo ? -valor : valor;
}

interface LinhaBruta {
    rotulo: string;
    celulas: string[];
    completa: boolean;
}

function separarLinhas(texto: string): LinhaBruta[] {
    const linhas = texto.replace(/^﻿/, '').split(/\r?\n/);
    // Copiar do Excel separa por TAB; o arquivo modelo (.csv) separa por ponto e vírgula.
    const separador = linhas.some(l => l.includes('\t')) ? '\t' : ';';
    const brutas: LinhaBruta[] = [];
    let colunas: number[] | null = null;

    for (const linha of linhas) {
        const celulas = linha.split(separador).map(c => c.trim());
        const cabecalho = colunasDoCabecalho(celulas);
        if (cabecalho) {
            colunas = cabecalho;
            continue;
        }
        const inicio = celulas.findIndex(c => c !== '');
        if (inicio === -1) continue;
        const rotulo = celulas[inicio];
        if (ehNumero(rotulo)) continue;
        // Sem cabeçalho, os meses são as 12 células depois do nome; o que sobra (um total) fica de fora.
        const meses = colunas ? colunas.map(i => celulas[i] ?? '') : celulas.slice(inicio + 1, inicio + 13);
        if (!meses.some(ehNumero)) continue;
        brutas.push({ rotulo, celulas: meses, completa: meses.length === 12 });
    }
    return brutas;
}

export function lerPlanilha(texto: string): PreviaDaPlanilha {
    const brutas = separarLinhas(texto);

    // O formato vale para a planilha toda: decidir célula a célula leria "8.000" e "2422.5" de jeitos opostos.
    const pistas = brutas.flatMap(l => l.celulas.filter(ehNumero).map(pistaDeFormato));
    const formato: Formato = pistas.includes('br') || !pistas.includes('us') ? 'br' : 'us';

    const reconhecidas: LinhaReconhecida[] = [];
    const ignoradas: LinhaDeFora[] = [];
    const jaVeio = new Set<ChaveFinanceira>();

    for (const bruta of brutas) {
        const valores: MonthlyData = {};
        MONTHS.forEach((mes, i) => { valores[mes] = lerNumero(bruta.celulas[i] ?? '', formato); });
        const fora = (motivo: MotivoDeFicarFora) => ignoradas.push({ rotulo: bruta.rotulo, motivo, valores });

        const nome = normalizarRotulo(bruta.rotulo);
        if (nome.startsWith('%') || nome.endsWith('%') || CALCULADAS.some(padrao => padrao.test(nome))) {
            fora('calculada');
            continue;
        }
        if (!bruta.completa) {
            fora('incompleta');
            continue;
        }
        const chave = CHAVE_POR_NOME.get(nome.replace(/%/g, '').trim());
        if (!chave) {
            fora('desconhecida');
            continue;
        }
        if (jaVeio.has(chave)) {
            fora('repetida');
            continue;
        }
        jaVeio.add(chave);
        reconhecidas.push({
            chave,
            rotuloDoSistema: LINHAS_DO_SISTEMA.find(l => l.chave === chave)!.rotulo,
            rotuloOriginal: bruta.rotulo,
            valores,
            total: MONTHS.reduce((soma, mes) => soma + (valores[mes] ?? 0), 0),
        });
    }

    return { reconhecidas, ignoradas, faltando: LINHAS_DO_SISTEMA.filter(l => !jaVeio.has(l.chave)) };
}

/** Monta a folha depois da confirmação. Não muda a folha recebida. */
export function aplicarNaFolha(
    folha: FinancialSheetData,
    reconhecidas: Pick<LinhaReconhecida, 'chave' | 'valores'>[],
    extras: LinhaExtra[],
    novoId: () => string,
): FinancialSheetData {
    const nova: FinancialSheetData = {
        ...folha,
        customCustosFixos: [...(folha.customCustosFixos || [])],
        customCustosVariaveis: [...(folha.customCustosVariaveis || [])],
    };
    for (const linha of reconhecidas) {
        nova[linha.chave] = { values2025: { ...linha.valores } };
    }
    const mesmoNome = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
    for (const extra of extras) {
        const nome = extra.nome.trim();
        if (!nome) continue;
        const lista: CustomLineItem[] = nova[extra.destino];
        const i = lista.findIndex(item => mesmoNome(item.name, nome));
        // Importar a mesma planilha duas vezes atualiza a linha em vez de criar outra igual.
        if (i >= 0) lista[i] = { ...lista[i], values2025: { ...extra.valores } };
        else lista.push({ id: novoId(), name: nome, values2025: { ...extra.valores } });
    }
    return nova;
}

/** Arquivo modelo: abre no Excel brasileiro (ponto e vírgula, com BOM para os acentos). */
export function modeloDePlanilha(anoBase: number): string {
    const cabecalho = [`Indicador (${anoBase})`, 'Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'].join(';');
    const linhas = LINHAS_DO_SISTEMA.map(l => l.rotulo + ';'.repeat(12));
    return '﻿' + [cabecalho, ...linhas].join('\r\n') + '\r\n';
}
