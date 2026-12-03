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
const GRUPOS: GrupoPersonalizado[] = ['customCustosFixos', 'customCustosVariaveis'];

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
// "vendas" sozinho fica de fora: em muita planilha é quantidade vendida, não faturamento.
const SINONIMOS: Record<ChaveFinanceira, string[]> = {
    receitaBruta: ['receita bruta total', 'receita bruta', 'receita total', 'receita', 'faturamento bruto', 'faturamento total', 'faturamento', 'vendas brutas'],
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

// O sistema calcula estas a partir das outras. O padrão é não importar, mas a pessoa pode
// mandar a linha para um custo: "Participação no Lucro" é custo e cai aqui pela palavra.
const CALCULADAS = [
    /^total\b/, /\bmargem\b/, /\bliquid[ao]\b/, /\blucro\b/, /\bebitda\b/, /\bresultado\b/,
    /\bticket medio\b/, /\bponto de equilibrio\b/, /^pe em\b/,
];

// Limites: o plano inteiro cabe em 1 MB no banco; uma colagem sem teto deixaria de salvar.
export const MAX_CARACTERES = 1_000_000;
const MAX_LINHAS = 2000;
const MAX_ROTULO = 120;
const MAIOR_VALOR = 1e12;

export type MotivoDeFicarFora = 'calculada' | 'desconhecida' | 'repetida' | 'incompleta' | 'colunas' | 'invalida';

export interface LinhaReconhecida {
    chave: ChaveFinanceira;
    rotuloDoSistema: string;
    rotuloOriginal: string;
    valores: MonthlyData;
    total: number;
    /** Custo que veio negativo ou entre parênteses (formato contábil) e entrou como positivo. */
    eraNegativa: boolean;
}

export interface LinhaDeFora {
    rotulo: string;
    motivo: MotivoDeFicarFora;
    valores: MonthlyData;
    /** Tem os 12 meses lidos: a pessoa pode mandar para um custo personalizado. */
    podeEntrar: boolean;
    /** Só na repetida: o campo que outra linha já preencheu. */
    chave?: ChaveFinanceira;
}

export interface PreviaDaPlanilha {
    reconhecidas: LinhaReconhecida[];
    ignoradas: LinhaDeFora[];
    faltando: { chave: ChaveFinanceira; rotulo: string }[];
    /** A colagem passou do limite de linhas e o resto não foi lido. */
    cortada: boolean;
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

// Map, não objeto: num objeto comum "constructor" passaria por nome de mês.
const NOMES_DOS_MESES = new Map<string, Month>([
    ['jan', 'jan'], ['janeiro', 'jan'], ['fev', 'fev'], ['fevereiro', 'fev'], ['mar', 'mar'], ['marco', 'mar'],
    ['abr', 'abr'], ['abril', 'abr'], ['mai', 'mai'], ['maio', 'mai'], ['jun', 'jun'], ['junho', 'jun'],
    ['jul', 'jul'], ['julho', 'jul'], ['ago', 'ago'], ['agosto', 'ago'], ['set', 'set'], ['setembro', 'set'],
    ['out', 'out'], ['outubro', 'out'], ['nov', 'nov'], ['novembro', 'nov'], ['dez', 'dez'], ['dezembro', 'dez'],
]);

/** "Jan", "JANEIRO", "jan/26", "Jan-2026" → 'jan'. */
function mesDaCelula(celula: string): Month | null {
    const m = semAcento(celula.trim().toLowerCase()).match(/^([a-z]+)[\s/.-]*\d{0,4}$/);
    return m ? NOMES_DOS_MESES.get(m[1]) ?? null : null;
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
type Pista = 'br' | 'us' | 'br-fraca' | 'us-fraca' | null;

const soNumero = (celula: string) => celula.replace(/[^\d.,]/g, '');
const temLetra = (celula: string) => /[a-z]/i.test(celula.replace(/r\$/gi, ''));
const ehNumero = (celula: string) => /\d/.test(celula) && !temLetra(celula);

/** O que uma célula diz sobre o formato da planilha; null quando serve para os dois. */
function pistaDeFormato(celula: string): Pista {
    const s = soNumero(celula);
    const pontos = s.split('.').length - 1;
    const virgulas = s.split(',').length - 1;
    if (pontos && virgulas) return s.lastIndexOf(',') > s.lastIndexOf('.') ? 'br' : 'us';
    if (pontos > 1) return 'br';
    if (virgulas > 1) return 'us';
    // Um separador só, seguido de exatamente 3 dígitos: quase sempre milhar (valor em reais não
    // tem 3 casas), mas é pista fraca, porque no outro formato seria um decimal válido.
    if (pontos === 1) return s.length - s.indexOf('.') - 1 === 3 ? 'br-fraca' : 'us';
    if (virgulas === 1) return s.length - s.indexOf(',') - 1 === 3 ? 'us-fraca' : 'br';
    return null;
}

function formatoDaPlanilha(pistas: Pista[]): Formato {
    if (pistas.includes('br')) return 'br';
    if (pistas.includes('us')) return 'us';
    return pistas.includes('us-fraca') && !pistas.includes('br-fraca') ? 'us' : 'br';
}

function lerNumero(celula: string, formato: Formato): number {
    if (!ehNumero(celula)) return 0;
    const negativo = /^\s*[-(]/.test(celula.replace(/r\$/gi, '').trim());
    const s = soNumero(celula);
    const limpo = formato === 'br' ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '');
    const valor = parseFloat(limpo);
    if (Number.isNaN(valor)) return 0;
    // Infinito (centenas de dígitos) segue adiante para a linha cair em "número fora do normal".
    return negativo ? -valor : valor;
}

/** Divide uma linha de .csv respeitando aspas ("1.234,56" com o separador dentro). */
function dividir(linha: string, separador: string): string[] {
    if (separador === '\t' || !linha.includes('"')) return linha.split(separador);
    const celulas: string[] = [];
    let atual = '';
    let entreAspas = false;
    for (let i = 0; i < linha.length; i++) {
        const c = linha[i];
        if (c === '"') {
            if (entreAspas && linha[i + 1] === '"') { atual += '"'; i++; } else entreAspas = !entreAspas;
        } else if (c === separador && !entreAspas) {
            celulas.push(atual);
            atual = '';
        } else {
            atual += c;
        }
    }
    celulas.push(atual);
    return celulas;
}

interface LinhaBruta {
    rotulo: string;
    /** Com cabeçalho: as 12 células dos meses, já na ordem. */
    meses: string[] | null;
    /** Sem cabeçalho: tudo o que veio depois do nome, para decidir quais são os meses. */
    resto: string[];
    /** Havia coluna de texto entre o nome e os valores ("Instruções", ou um "isento" em janeiro). */
    pulouTexto: boolean;
}

function separarLinhas(texto: string): { brutas: LinhaBruta[]; cortada: boolean } {
    const todas = texto.replace(/^﻿/, '').split(/\r?\n/);
    const linhas = todas.slice(0, MAX_LINHAS);
    // Copiar do Excel separa por TAB; o modelo (.csv) por ponto e vírgula; o Google Sheets exporta com vírgula.
    const separador = linhas.some(l => l.includes('\t')) ? '\t' : linhas.some(l => l.includes(';')) ? ';' : ',';
    const brutas: LinhaBruta[] = [];
    let colunas: number[] | null = null;

    for (const linha of linhas) {
        const celulas = dividir(linha, separador).map(c => c.trim());
        const cabecalho = colunasDoCabecalho(celulas);
        if (cabecalho) {
            colunas = cabecalho;
            continue;
        }
        // O nome é a primeira célula de texto: uma coluna de numeração antes dele não conta.
        const inicio = celulas.findIndex(c => c !== '' && !ehNumero(c));
        if (inicio === -1) continue;
        const rotulo = celulas[inicio].slice(0, MAX_ROTULO);
        const depois = celulas.slice(inicio + 1);
        // Colunas de texto logo depois do nome ("Instruções") não são meses.
        const primeiroValor = depois.findIndex(c => !temLetra(c));
        const resto = primeiroValor === -1 ? [] : depois.slice(primeiroValor);
        const meses = colunas ? colunas.map(i => celulas[i] ?? '') : null;
        if (!(meses ?? resto).some(ehNumero)) continue;
        brutas.push({ rotulo, meses, resto, pulouTexto: primeiroValor > 0 });
    }
    return { brutas, cortada: todas.length > MAX_LINHAS };
}

const perto = (a: number, b: number) => Math.abs(a - b) <= Math.max(1, Math.abs(b) * 0.005);
const soma = (numeros: number[]) => numeros.reduce((total, n) => total + n, 0);

/**
 * Sem cabeçalho, acha os 12 meses entre as células. Quando há duas leituras possíveis
 * (a coluna a mais é um total ou é um mês?), não chuta: a linha fica de fora com o motivo.
 */
function mesesSemCabecalho(bruta: LinhaBruta, formato: Formato): string[] | 'incompleta' | 'colunas' {
    const resto = [...bruta.resto];
    // Separador sobrando no fim do .csv, ou coluna vazia depois do total.
    while (resto.length > 12 && resto[resto.length - 1] === '') resto.pop();
    if (resto.length < 12) return 'incompleta';
    const n = resto.map(c => lerNumero(c, formato));
    if (resto.length === 12) {
        // O texto pulado podia ser janeiro ("isento") e a última célula, o total do ano.
        const ultimaEhTotal = n[11] !== 0 && perto(n[11], soma(n.slice(0, 11)));
        return bruta.pulouTexto && ultimaEhTotal ? 'colunas' : resto;
    }
    if (resto.length === 13) {
        const totalNoFim = perto(n[12], soma(n.slice(0, 12)));
        const totalNoComeco = perto(n[0], soma(n.slice(1)));
        if (resto[0] === '') return totalNoFim ? 'colunas' : resto.slice(1);
        if (totalNoFim !== totalNoComeco) return totalNoFim ? resto.slice(0, 12) : resto.slice(1);
        return 'colunas';
    }
    // Vazio e total antes de janeiro.
    if (resto.length === 14 && resto[0] === '' && perto(n[1], soma(n.slice(2)))) return resto.slice(2);
    return 'colunas';
}

const ehCusto = (chave: ChaveFinanceira) => chave !== 'receitaBruta';

/**
 * DRE em formato contábil traz o custo negativo ou entre parênteses; o sistema subtrai custo
 * positivo. Só inverte quando a linha inteira veio negativa: um mês negativo no meio de meses
 * positivos é crédito ou estorno, e inverter aumentaria o custo do ano.
 */
export function comoCusto(valores: MonthlyData): { valores: MonthlyData; inverteu: boolean } {
    const preenchidos = MONTHS.map(mes => valores[mes] ?? 0).filter(v => v !== 0);
    const inverteu = preenchidos.length > 0 && preenchidos.every(v => v < 0);
    const novo: MonthlyData = {};
    MONTHS.forEach(mes => { novo[mes] = inverteu ? Math.abs(valores[mes] ?? 0) : valores[mes] ?? 0; });
    return { valores: novo, inverteu };
}

/** Linha que a pessoa mandou, na prévia, para um campo do sistema que não tinha vindo. */
export function comoLinhaDoSistema(chave: ChaveFinanceira, rotuloOriginal: string, valores: MonthlyData): LinhaReconhecida {
    const custo = ehCusto(chave) ? comoCusto(valores) : { valores: { ...valores }, inverteu: false };
    return {
        chave,
        rotuloDoSistema: LINHAS_DO_SISTEMA.find(l => l.chave === chave)!.rotulo,
        rotuloOriginal,
        valores: custo.valores,
        total: totalDe(custo.valores),
        eraNegativa: custo.inverteu,
    };
}

const totalDe = (valores: MonthlyData) => MONTHS.reduce((total, mes) => total + (valores[mes] ?? 0), 0);

export function lerPlanilha(texto: string): PreviaDaPlanilha {
    const { brutas, cortada } = separarLinhas(texto.slice(0, MAX_CARACTERES));

    // O formato vale para a planilha toda: decidir célula a célula leria "8.000" e "2422.5" de jeitos opostos.
    const formato = formatoDaPlanilha(brutas.flatMap(l => (l.meses ?? l.resto).filter(ehNumero).map(pistaDeFormato)));

    const reconhecidas: LinhaReconhecida[] = [];
    const ignoradas: LinhaDeFora[] = [];
    const jaVeio = new Set<ChaveFinanceira>();

    for (const bruta of brutas) {
        const achados = bruta.meses ?? mesesSemCabecalho(bruta, formato);
        const celulas = Array.isArray(achados) ? achados : [];
        const valores: MonthlyData = {};
        MONTHS.forEach((mes, i) => { valores[mes] = lerNumero(celulas[i] ?? '', formato); });
        const foraDaFaixa = MONTHS.some(mes => Math.abs(valores[mes] ?? 0) > MAIOR_VALOR);
        const lida = Array.isArray(achados) && !foraDaFaixa;
        const fora = (motivo: MotivoDeFicarFora, chave?: ChaveFinanceira) =>
            ignoradas.push({ rotulo: bruta.rotulo, motivo, valores: lida ? valores : {}, podeEntrar: lida, ...(chave ? { chave } : {}) });

        const nome = normalizarRotulo(bruta.rotulo);
        const numericas = (bruta.meses ?? bruta.resto).filter(ehNumero);
        // "Impostos (15%)" é linha em reais; "CMV (%)" e células com % são porcentagem.
        const ehPorcentagem = nome.startsWith('%') || nome.endsWith('%') || /\(\s*%/.test(bruta.rotulo)
            || numericas.filter(c => c.includes('%')).length * 2 >= numericas.length;
        if (ehPorcentagem || CALCULADAS.some(padrao => padrao.test(nome))) {
            fora('calculada');
            continue;
        }
        if (!Array.isArray(achados)) {
            fora(achados);
            continue;
        }
        if (foraDaFaixa) {
            fora('invalida');
            continue;
        }
        const chave = CHAVE_POR_NOME.get(nome.replace(/%/g, '').trim());
        if (!chave) {
            fora('desconhecida');
            continue;
        }
        if (jaVeio.has(chave)) {
            fora('repetida', chave);
            continue;
        }
        jaVeio.add(chave);
        reconhecidas.push(comoLinhaDoSistema(chave, bruta.rotulo, valores));
    }

    return { reconhecidas, ignoradas, faltando: LINHAS_DO_SISTEMA.filter(l => !jaVeio.has(l.chave)), cortada };
}

/** Soma outra linha da planilha num campo já reconhecido (ex.: "Contabilidade" em Administrativo). */
export function somarNaLinha(linha: LinhaReconhecida, valores: MonthlyData): LinhaReconhecida {
    const parcela = ehCusto(linha.chave) ? comoCusto(valores).valores : valores;
    const novos: MonthlyData = {};
    MONTHS.forEach(mes => { novos[mes] = (linha.valores[mes] ?? 0) + (parcela[mes] ?? 0); });
    return { ...linha, valores: novos, total: totalDe(novos) };
}

const mesmoNome = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** A linha extra vai trocar os valores de um custo personalizado que já existe com esse nome? */
export function substituiPersonalizada(folha: FinancialSheetData, destino: GrupoPersonalizado, nome: string): boolean {
    return (folha[destino] || []).some(item => mesmoNome(item.name, nome));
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
        // A chave vem da prévia, mas a gravação só aceita as linhas fixas do sistema.
        if (!LINHAS_DO_SISTEMA.some(l => l.chave === linha.chave)) continue;
        nova[linha.chave] = { values2025: { ...linha.valores } };
    }
    const jaExistiam: Record<GrupoPersonalizado, number> = {
        customCustosFixos: nova.customCustosFixos.length,
        customCustosVariaveis: nova.customCustosVariaveis.length,
    };
    const atualizadas: Record<GrupoPersonalizado, Set<number>> = {
        customCustosFixos: new Set(),
        customCustosVariaveis: new Set(),
    };
    for (const extra of extras) {
        const nome = extra.nome.trim().slice(0, MAX_ROTULO);
        if (!nome || !GRUPOS.includes(extra.destino)) continue;
        const lista: CustomLineItem[] = nova[extra.destino];
        const valores = comoCusto(extra.valores).valores;
        // Importar a mesma planilha de novo atualiza a linha que já existia, uma vez só. Duas linhas
        // de mesmo nome na mesma colagem viram duas: a prévia prometeu esse número de linhas.
        const i = lista.findIndex((item, posicao) =>
            posicao < jaExistiam[extra.destino] && !atualizadas[extra.destino].has(posicao) && mesmoNome(item.name, nome));
        if (i >= 0) {
            lista[i] = { ...lista[i], values2025: valores };
            atualizadas[extra.destino].add(i);
        } else {
            lista.push({ id: novoId(), name: nome, values2025: valores });
        }
    }
    return nova;
}

/** Arquivo modelo: abre no Excel brasileiro (ponto e vírgula, com BOM para os acentos). */
export function modeloDePlanilha(anoBase: number): string {
    const cabecalho = [`Indicador (${anoBase})`, 'Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'].join(';');
    const linhas = LINHAS_DO_SISTEMA.map(l => l.rotulo + ';'.repeat(12));
    return '﻿' + [cabecalho, ...linhas].join('\r\n') + '\r\n';
}
