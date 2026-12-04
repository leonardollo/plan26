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
import { MARCA, VERSAO_ACEITA, OBJETIVOS, abasDeDados, nomeDaAba } from './chaves';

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
  aba?: string;
  onde?: string;
  mensagem: string;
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
    for (const [ref, bruto] of aba.celulas) {
      const p = separar(ref);
      const linha = p ? linhas.get(p.lin) : undefined;
      if (!p || !linha || !colunaInteressa(linha.chave, p.col)) continue;
      let valor: ValorDeCelula = bruto;
      if (typeof valor === 'string') {
        valor = valor.trim().slice(0, LIMITE_DE_TEXTO);
        if (!valor) continue;
        if (linha.chave.startsWith('mes/') && p.col !== 'A') {
          problemas.push({
            gravidade: 'aviso',
            aba: slug,
            onde: ref,
            mensagem: `Na aba "${nomeAba}", a célula ${ref} tem texto ("${valor.slice(0, 40)}") onde vai número. Esse valor não entra.`,
          });
          continue;
        }
      } else if (
        // Só os meses: CNPJ digitado como número passa de 1e12 e precisa chegar inteiro; os campos
        // numéricos são conferidos em paraOPlano, que sabe quais são.
        linha.chave.startsWith('mes/') &&
        typeof valor === 'number' &&
        (!Number.isFinite(valor) || Math.abs(valor) > LIMITE_MENSAL)
      ) {
        problemas.push({
          gravidade: 'aviso',
          aba: slug,
          onde: ref,
          mensagem: `Na aba "${nomeAba}", a célula ${ref} tem um número grande demais para ser real. Esse valor não entra.`,
        });
        continue;
      }
      linha.colunas[p.col] = valor;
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
