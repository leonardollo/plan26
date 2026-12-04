/**
 * Interpreta as abas lidas do .xlsx pela chave da coluna Z, nunca pelo texto da coluna A
 * (o aluno troca nomes) nem pelo número da linha.
 *
 * Três tipos de chave, escritos por `scripts/levantamento/gerar_modelo.py`:
 * - `mes/<seção>/<linha>`: A = nome; B..M = janeiro..dezembro;
 * - `campo/<nome>`: A = rótulo; B = valor;
 * - `lista/<id>`: várias linhas com a mesma chave; colunas na ordem do gerador.
 */
import type { AbaLida, ValorDeCelula } from './lerXlsx';
import { LIMITE_MENSAL } from '../calculos/orcamentoPelaMeta';
import { MARCA, VERSAO_ACEITA, OBJETIVOS, ABA, SECOES_DO_FINANCEIRO, abasDeDados, nomeDaAba } from './chaves';
import { lerNumeroDeTexto } from './lerNumeroDeTexto';
import { MONTHS, MONTH_LABELS, type Month } from '../../types';

export interface LinhaLida {
  chave: string;
  nome: string | null;
  /** "A".."Y" -> valor; só as colunas com valor */
  colunas: Record<string, ValorDeCelula>;
}
export interface Levantamento {
  versao: string;
  anoBase: number;
  /** por slug da aba */
  abas: Record<string, { campos: Record<string, LinhaLida>; listas: Record<string, LinhaLida[]> }>;
}
export interface Problema {
  gravidade: 'impede' | 'aviso';
  /** 'numero': aviso sobre um valor lido (texto, ambíguo, negativo, fora da curva); a prévia junta esses em "Confira estes valores" */
  tipo?: 'numero';
  aba?: string;
  /** linha e mês, em palavras: "Folha de pagamento › Salários, março" */
  onde?: string;
  mensagem: string;
}

/* ------------------------------------------------------------------ */
/* Números                                                             */
/* ------------------------------------------------------------------ */

/** O valor cru da célula, nunca o formato de exibição; 2 casas tiram o ruído de ponto flutuante (3093.0000000000005). */
export const duasCasas = (n: number) => Math.round(n * 100) / 100;

const NOME_DO_MES: Record<string, string> = Object.fromEntries(
  'BCDEFGHIJKLM'.split('').map((c, i) => [c, MONTHS[i]]).map(([c, m]) => [c, MONTH_LABELS[m as Month].toLowerCase()])
);

export const formatarBr = (n: number) => n.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/**
 * Lê uma célula que deveria ser número. Texto que dá para ler vira número com aviso; texto que não dá,
 * número absurdo ou negativo onde não cabe viram aviso e null. Os avisos vão para `problemas`.
 */
export function lerNumeroDaCelula(
  valor: ValorDeCelula | undefined,
  ctx: { aba: string; onde: string; problemas: Problema[]; aceitaNegativo?: boolean }
): number | null {
  if (valor === undefined || valor === null || valor === '') return null;
  const avisar = (mensagem: string) =>
    ctx.problemas.push({ gravidade: 'aviso', tipo: 'numero', aba: ctx.aba, onde: ctx.onde, mensagem: `Aba ${nomeDaAba(ctx.aba)}, ${ctx.onde}: ${mensagem}` });
  let n: number;
  if (typeof valor === 'number') {
    n = valor;
  } else {
    const texto = valor.trim().slice(0, 40);
    if (!texto) return null;
    const lido = lerNumeroDeTexto(texto);
    if (!lido) {
      avisar(`"${texto}" não é número. Esse valor não entra.`);
      return null;
    }
    n = lido.valor;
    if (Number.isFinite(n) && Math.abs(n) <= LIMITE_MENSAL && (n >= 0 || ctx.aceitaNegativo)) {
      const outro = lido.ambiguo ? (texto.includes('.') ? n / 1000 : n * 1000) : null;
      avisar(
        `estava como texto "${texto}" e foi lido como ${formatarBr(duasCasas(n))}.` +
          (outro === null ? ' Confira.' : ` Confira: pode ser ${formatarBr(duasCasas(outro))}.`)
      );
    }
  }
  if (!Number.isFinite(n) || Math.abs(n) > LIMITE_MENSAL) {
    avisar('o número é grande demais para ser real. Esse valor não entra.');
    return null;
  }
  if (n < 0 && !ctx.aceitaNegativo) {
    avisar(`${formatarBr(duasCasas(n))} é negativo, e aqui só cabe valor positivo. Esse valor não entra.`);
    return null;
  }
  return duasCasas(n);
}

/** eNPS vai de -100 a 100; nas outras linhas mensais o gerador não aceita negativo. */
const NEGATIVO_PERMITIDO = new Set(['mes/clima/enps']);

/** Linhas mensais em reais: toda a aba 2 e as das outras abas com "(R$)" no nome (a chave termina em "-r"). */
const EM_REAIS = (aba: string, chave: string) => aba === ABA.financeiro || chave.endsWith('-r');

const ROTULO_DA_SECAO: Record<string, string> = {
  ...Object.fromEntries(SECOES_DO_FINANCEIRO.map((s) => [s.secao.split('/')[1], s.rotulo])),
  'outros-custos-fixos': 'Outros custos fixos',
  'fora-da-operacao': 'Fora da operação',
  clientes: 'Clientes',
  'funil-comercial': 'Funil comercial',
  pipeline: 'Pipeline',
  equipe: 'Equipe',
  custos: 'Custos',
  treinamento: 'Treinamento',
  clima: 'Clima',
  investimentos: 'Investimentos',
  'anuncios-na-internet': 'Anúncios na internet',
  presenca: 'Presença',
};
const humanizar = (slug: string) => (slug.charAt(0).toUpperCase() + slug.slice(1)).replace(/-/g, ' ');

function rotuloDaLinhaMensal(chave: string, a: ValorDeCelula | undefined): string {
  const [, secao = '', linha = ''] = chave.split('/');
  const nome = typeof a === 'string' && a.trim() ? a.trim().slice(0, 60) : humanizar(linha);
  return `${ROTULO_DA_SECAO[secao] ?? humanizar(secao)} › ${nome}`;
}

const mediana = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

/**
 * Excel em outro idioma pode transformar "11.800" em 11,8 sem deixar rastro no arquivo. O que sobra é o
 * desenho: um mês 500 vezes menor (ou maior) que a mediana dos outros. Avisa e grava assim mesmo.
 * Zero não entra na conta (mês sem o gasto é real), e são precisos 3 meses preenchidos e mediana ≥ 100.
 */
function avisarForaDaCurva(linha: LinhaLida, aba: string, rotulo: string, problemas: Problema[]) {
  const meses = COLUNAS_DOS_MESES.filter((c) => typeof linha.colunas[c] === 'number' && (linha.colunas[c] as number) > 0);
  if (meses.length < 3) return;
  for (const col of meses) {
    const v = linha.colunas[col] as number;
    const med = mediana(meses.filter((c) => c !== col).map((c) => linha.colunas[c] as number));
    if (med < 100 || (v * 500 > med && v < med * 500)) continue;
    const onde = `${rotulo}, ${NOME_DO_MES[col]}`;
    problemas.push({
      gravidade: 'aviso',
      tipo: 'numero',
      aba,
      onde,
      mensagem: `Aba ${nomeDaAba(aba)}, ${onde}: ${formatarBr(v)} parece muito diferente dos outros meses (mediana ${formatarBr(med)}). Confira se o valor está certo.`,
    });
  }
}

export const LIMITE_DE_TEXTO = 500;
const COLUNAS_DOS_MESES = 'BCDEFGHIJKLM'.split('');
/** Coluna A de "Objetivo 1..3" é rótulo fixo, não digitação: não conta para a linha estar preenchida. */
const ROTULO_FIXO_NA_A = new Set([OBJETIVOS]);

const MARCA_RE = /^PLAN-LEVANTAMENTO (v\d+);anoBase=(\d{4});aba=([a-z0-9-]+)$/;

function separar(ref: string): { col: string; lin: number } | null {
  const m = /^([A-Z]+)(\d+)$/.exec(ref);
  return m ? { col: m[1], lin: Number(m[2]) } : null;
}

/** Colunas guardadas de cada tipo de linha: o resto (ajuda, fórmulas) é da planilha, não do aluno. */
function colunaInteressa(chave: string, col: string): boolean {
  if (col.length !== 1 || col > 'Y') return false;
  if (chave.startsWith('campo/')) return col === 'A' || col === 'B';
  if (chave.startsWith('mes/')) return col === 'A' || COLUNAS_DOS_MESES.includes(col);
  return true;
}

export function interpretar(
  abas: AbaLida[],
  anoBaseDoPlano: number
): { levantamento: Levantamento | null; problemas: Problema[] } {
  const problemas: Problema[] = [];
  const marcadas = abas
    .map((aba) => {
      const z1 = aba.celulas.get('Z1');
      const m = typeof z1 === 'string' ? MARCA_RE.exec(z1.trim()) : null;
      return m ? { aba, versao: m[1], anoBase: Number(m[2]), slug: m[3] } : null;
    })
    .filter((x): x is NonNullable<typeof x> => x !== null);

  if (!marcadas.length) {
    problemas.push({
      gravidade: 'impede',
      mensagem:
        'Este arquivo não é a planilha de levantamento do PLAN. Baixe a planilha nesta tela, preencha e envie o mesmo arquivo.',
    });
    return { levantamento: null, problemas };
  }

  const { versao, anoBase } = marcadas[0];
  if (versao !== VERSAO_ACEITA) {
    problemas.push({
      gravidade: 'impede',
      mensagem: `Esta planilha é de uma versão que o sistema ainda não conhece (${versao}). Atualize a página e tente de novo; se continuar, fale com a Gestão de Impacto.`,
    });
    return { levantamento: null, problemas };
  }

  const porSlug = new Map(marcadas.map((m) => [m.slug, m.aba]));
  const faltando = abasDeDados(anoBase).filter((s) => !porSlug.has(s));
  for (const slug of faltando) {
    problemas.push({
      gravidade: 'impede',
      aba: slug,
      mensagem: `Falta a aba "${nomeDaAba(slug)}" no arquivo. Envie a planilha inteira, sem apagar nem renomear abas.`,
    });
  }
  if (faltando.length) return { levantamento: null, problemas };

  if (anoBase !== anoBaseDoPlano) {
    problemas.push({
      gravidade: 'aviso',
      mensagem: `Este levantamento é de ${anoBase} e o plano aberto usa ${anoBaseDoPlano}. Confira se é o plano certo antes de confirmar.`,
    });
  }

  const levantamento: Levantamento = { versao: `${MARCA} ${versao}`, anoBase, abas: {} };
  for (const slug of abasDeDados(anoBase)) {
    const aba = porSlug.get(slug)!;
    const nomeAba = nomeDaAba(slug);
    const linhas = new Map<number, LinhaLida>();
    for (const [ref, valor] of aba.celulas) {
      const p = separar(ref);
      if (!p || p.col !== 'Z' || p.lin < 2 || typeof valor !== 'string' || !valor.trim()) continue;
      linhas.set(p.lin, { chave: valor.trim(), nome: null, colunas: {} });
    }
    // Primeiro o texto e os números crus; os meses passam depois pela leitura de número (precisam do nome da linha).
    const mesesCrus = new Map<number, Record<string, ValorDeCelula>>();
    for (const [ref, bruto] of aba.celulas) {
      const p = separar(ref);
      const linha = p ? linhas.get(p.lin) : undefined;
      if (!p || !linha || !colunaInteressa(linha.chave, p.col)) continue;
      if (linha.chave.startsWith('mes/') && p.col !== 'A') {
        (mesesCrus.get(p.lin) ?? mesesCrus.set(p.lin, {}).get(p.lin)!)[p.col] = bruto;
        continue;
      }
      let valor: ValorDeCelula = bruto;
      if (typeof valor === 'string') {
        valor = valor.trim().slice(0, LIMITE_DE_TEXTO);
        if (!valor) continue;
      } else if (typeof valor === 'number') {
        valor = duasCasas(valor);
      }
      linha.colunas[p.col] = valor;
    }
    for (const [lin, crus] of mesesCrus) {
      const linha = linhas.get(lin)!;
      const rotulo = rotuloDaLinhaMensal(linha.chave, linha.colunas.A);
      const aceitaNegativo = NEGATIVO_PERMITIDO.has(linha.chave);
      for (const col of COLUNAS_DOS_MESES) {
        if (!(col in crus)) continue;
        const onde = `${rotulo}, ${NOME_DO_MES[col]}`;
        const n = lerNumeroDaCelula(crus[col], { aba: slug, onde, problemas, aceitaNegativo });
        if (n !== null) linha.colunas[col] = n;
      }
      if (EM_REAIS(slug, linha.chave)) avisarForaDaCurva(linha, slug, rotulo, problemas);
    }

    const campos: Record<string, LinhaLida> = {};
    const listas: Record<string, LinhaLida[]> = {};
    for (const lin of [...linhas.keys()].sort((a, b) => a - b)) {
      const linha = linhas.get(lin)!;
      const a = linha.colunas.A;
      linha.nome = a === undefined || a === null ? null : String(a);
      if (linha.chave.startsWith('lista/')) {
        const preenchidas = Object.keys(linha.colunas).filter((c) => !(c === 'A' && ROTULO_FIXO_NA_A.has(linha.chave)));
        if (!preenchidas.length) continue; // linha de lista em branco: descartada em silêncio
        (listas[linha.chave] ??= []).push(linha);
      } else {
        campos[linha.chave] = linha;
      }
    }
    levantamento.abas[slug] = { campos, listas };
  }
  return { levantamento, problemas };
}
