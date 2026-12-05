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
import { MARCA, VERSAO_ACEITA, OBJETIVOS, ABA, EMPRESA, SECOES_DO_FINANCEIRO, abasDeDados, nomeDaAba } from './chaves';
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
  /** só no impedimento de ano errado: o ano base que está no arquivo, para a tela oferecer o plano certo */
  anoBaseDoArquivo?: number;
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
  // só chave própria: "constructor" vem do arquivo e não pode achar o Object do protótipo
  // (Object.hasOwn pede lib es2022, que o tsconfig não tem)
  const proprio = Object.prototype.hasOwnProperty.call(ROTULO_DA_SECAO, secao);
  return `${proprio ? ROTULO_DA_SECAO[secao] : humanizar(secao)} › ${nome}`;
}

/** Formato das chaves que o gerador escreve; o resto (inclusive "__proto__") é ignorado. */
const CHAVE_VALIDA = /^(mes|campo|lista)\/[a-z0-9-]+(\/[a-z0-9-]+)?$/;
const TAMANHO_MAXIMO_DA_CHAVE = 120;
const MAXIMO_DE_LINHAS_POR_ABA = 500;
const MAXIMO_DE_ITENS_POR_LISTA = 200;
/** CNPJ digitado como número tem 14 dígitos: passa do limite geral de números. */
const LIMITE_DO_CNPJ = 99_999_999_999_999;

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

/**
 * Onde o aluno digita: meses (B..M) das linhas `mes/` e o valor (B) das `campo/`. No modelo vazio nenhuma dessas
 * células tem fórmula (o teste "no modelo publicado..." confere), então fórmula ali foi o aluno que pôs.
 */
const celulaDeDigitacao = (chave: string, col: string) =>
  (chave.startsWith('mes/') && COLUNAS_DOS_MESES.includes(col)) || (chave.startsWith('campo/') && col === 'B');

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

  // aba copiada dentro do Excel leva a marca junto: qual das duas vale? Melhor o aluno apagar a cópia.
  const vistos = new Set<string>();
  const duplicadas = new Set<string>();
  for (const m of marcadas) (vistos.has(m.slug) ? duplicadas : vistos).add(m.slug);
  if (duplicadas.size) {
    for (const slug of duplicadas) {
      problemas.push({ gravidade: 'impede', aba: slug, mensagem: `Há duas abas '${nomeDaAba(slug)}' no arquivo. Apague a cópia e envie de novo.` });
    }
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
    // os números iriam para os campos do ano base errado (e as metas, para o ano do plano errado)
    problemas.push({
      gravidade: 'impede',
      mensagem: `Este levantamento é de ${anoBase} e o plano aberto usa ${anoBaseDoPlano} como ano base. Abra o plano certo ou use a planilha de ${anoBaseDoPlano}.`,
      anoBaseDoArquivo: anoBase,
    });
    return { levantamento: null, problemas };
  }

  const levantamento: Levantamento = { versao: `${MARCA} ${versao}`, anoBase, abas: {} };
  for (const slug of abasDeDados(anoBase)) {
    const aba = porSlug.get(slug)!;
    const nomeAba = nomeDaAba(slug);
    const linhas = new Map<number, LinhaLida>();
    const comChave: [number, string][] = [];
    for (const [ref, valor] of aba.celulas) {
      const p = separar(ref);
      if (!p || p.col !== 'Z' || p.lin < 2 || typeof valor !== 'string') continue;
      const chave = valor.trim();
      if (chave.length > TAMANHO_MAXIMO_DA_CHAVE || !CHAVE_VALIDA.test(chave)) continue;
      comChave.push([p.lin, chave]);
    }
    comChave.sort((a, b) => a[0] - b[0]);
    if (comChave.length > MAXIMO_DE_LINHAS_POR_ABA) {
      problemas.push({
        gravidade: 'aviso', aba: slug,
        mensagem: `Aba ${nomeAba}: tem mais de ${MAXIMO_DE_LINHAS_POR_ABA} linhas preenchidas; as que passaram disso ficaram de fora.`,
      });
    }
    for (const [lin, chave] of comChave.slice(0, MAXIMO_DE_LINHAS_POR_ABA)) linhas.set(lin, { chave, nome: null, colunas: {} });
    // Fórmula numa célula de digitação é do aluno (=1500*2): vale o valor que o Excel calculou. Nas listas e nas
    // colunas de total, a fórmula é da planilha e fica de fora. Sem valor calculado, avisa.
    const celulas: [string, ValorDeCelula][] = [...aba.celulas];
    const semCache: { lin: number; col: string }[] = [];
    for (const [ref, v] of aba.formulas ?? []) {
      const p = separar(ref);
      const linha = p ? linhas.get(p.lin) : undefined;
      if (!p || !linha || !celulaDeDigitacao(linha.chave, p.col)) continue;
      if (v === null || v === '') semCache.push(p);
      else celulas.push([ref, v]);
    }
    // Primeiro o texto e os números crus; os meses passam depois pela leitura de número (precisam do nome da linha).
    const mesesCrus = new Map<number, Record<string, ValorDeCelula>>();
    for (const [ref, bruto] of celulas) {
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
        const limite = linha.chave === EMPRESA.cnpj ? LIMITE_DO_CNPJ : LIMITE_MENSAL;
        if (!Number.isFinite(valor) || Math.abs(valor) > limite) {
          const a = linha.colunas.A ?? aba.celulas.get(`A${p.lin}`);
          const onde = `${typeof a === 'string' && a.trim() ? a.trim().slice(0, 60) : humanizar(linha.chave.split('/').pop() ?? '')}, coluna ${p.col}`;
          problemas.push({
            gravidade: 'aviso', tipo: 'numero', aba: slug, onde,
            mensagem: `Aba ${nomeAba}, ${onde}: o número é grande demais para ser real. Esse valor não entra.`,
          });
          continue;
        }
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
    for (const { lin, col } of semCache) {
      const linha = linhas.get(lin)!;
      const a = linha.colunas.A;
      const onde = linha.chave.startsWith('mes/')
        ? `${rotuloDaLinhaMensal(linha.chave, a)}, ${NOME_DO_MES[col]}`
        : typeof a === 'string' && a.trim() ? a.trim().slice(0, 60) : humanizar(linha.chave.split('/').pop() ?? '');
      problemas.push({
        gravidade: 'aviso', tipo: 'numero', aba: slug, onde,
        mensagem: `Aba ${nomeAba}, ${onde}: tem uma fórmula que o sistema não conseguiu ler; digite o número.`,
      });
    }

    // sem protótipo: a chave vem do arquivo e nunca pode alcançar Object.prototype
    const campos: Record<string, LinhaLida> = Object.create(null);
    const listas: Record<string, LinhaLida[]> = Object.create(null);
    const sobra: Record<string, number> = Object.create(null);
    for (const lin of [...linhas.keys()].sort((a, b) => a - b)) {
      const linha = linhas.get(lin)!;
      const a = linha.colunas.A;
      linha.nome = a === undefined || a === null ? null : String(a);
      if (linha.chave.startsWith('lista/')) {
        const preenchidas = Object.keys(linha.colunas).filter((c) => !(c === 'A' && ROTULO_FIXO_NA_A.has(linha.chave)));
        if (!preenchidas.length) continue; // linha de lista em branco: descartada em silêncio
        const lista = (listas[linha.chave] ??= []);
        if (lista.length < MAXIMO_DE_ITENS_POR_LISTA) lista.push(linha);
        else sobra[linha.chave] = (sobra[linha.chave] ?? 0) + 1;
      } else {
        campos[linha.chave] = linha;
      }
    }
    for (const [chave, n] of Object.entries(sobra)) {
      problemas.push({
        gravidade: 'aviso', aba: slug,
        mensagem: `Aba ${nomeAba}, lista de ${chave.slice('lista/'.length).replace(/-/g, ' ')}: só os ${MAXIMO_DE_ITENS_POR_LISTA} primeiros itens entram; os outros ${n} ficaram de fora.`,
      });
    }
    levantamento.abas[slug] = { campos, listas };
  }
  return { levantamento, problemas };
}
