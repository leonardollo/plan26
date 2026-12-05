/**
 * Lê um arquivo .xlsx no navegador, sem biblioteca.
 *
 * Um .xlsx é um ZIP de XML. Aqui o ZIP é aberto à mão (diretório central no fim do arquivo,
 * entradas sem compressão ou com deflate via DecompressionStream) e cada aba vira um mapa
 * "B6" -> valor. Células com fórmula vão para um mapa à parte, com o valor em cache (o que o
 * Excel calculou) ou null: o arquivo gerado não traz cache. Quem decide se usa é `interpretar`.
 */

export type ValorDeCelula = string | number | null;
export interface AbaLida {
  nome: string;
  /** "B6" -> valor; células com fórmula, vazias ou com erro ficam de fora */
  celulas: Map<string, ValorDeCelula>;
  /** "N6" -> valor em cache da fórmula, ou null sem cache (opcional só para os testes montados à mão) */
  formulas?: Map<string, ValorDeCelula>;
}
export class ArquivoInvalido extends Error {}

const NAO_E_PLANILHA = 'Este arquivo não é uma planilha do Excel (.xlsx) que dê para ler.';
const GRANDE_DEMAIS = 'O arquivo é grande demais para ser a planilha de levantamento. Use a planilha original.';

/*
 * Tetos: um .xlsx de 5 MB pode descomprimir para gigabytes (bomba de ZIP) e o navegador do aluno trava. A planilha
 * de verdade tem 12 abas, cada XML com menos de 1 MB e poucos milhares de células.
 */
const TETO_POR_ENTRADA = 20 * 1024 * 1024;
const TETO_TOTAL = 60 * 1024 * 1024;
const MAXIMO_DE_ABAS = 30;
const MAXIMO_DE_CELULAS_POR_ABA = 200_000;

const NAVEGADOR_ANTIGO = 'Seu navegador é antigo e não consegue abrir a planilha. Atualize o navegador ou use o Chrome.';

/** Safari antes do 16.4 e navegadores velhos não têm `DecompressionStream('deflate-raw')`. */
function navegadorAbreZip(): boolean {
  try {
    if (typeof DecompressionStream !== 'function') return false;
    new DecompressionStream('deflate-raw');
    return true;
  } catch {
    return false;
  }
}

/* ------------------------------------------------------------------ */
/* ZIP                                                                 */
/* ------------------------------------------------------------------ */

interface EntradaZip {
  nome: string;
  metodo: number;
  tamanhoComprimido: number;
  inicioLocal: number;
}

function lerDiretorio(bytes: Uint8Array): Map<string, EntradaZip> {
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  // o fim do diretório central fica nos últimos 22 bytes + comentário (até 64 KB)
  let fim = -1;
  for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 22 - 0xffff); i--) {
    if (dv.getUint32(i, true) === 0x06054b50) {
      fim = i;
      break;
    }
  }
  if (fim < 0) throw new ArquivoInvalido(NAO_E_PLANILHA);
  const total = dv.getUint16(fim + 10, true);
  let p = dv.getUint32(fim + 16, true);
  const dec = new TextDecoder();
  const entradas = new Map<string, EntradaZip>();
  for (let k = 0; k < total; k++) {
    if (p + 46 > bytes.length || dv.getUint32(p, true) !== 0x02014b50) throw new ArquivoInvalido(NAO_E_PLANILHA);
    const metodo = dv.getUint16(p + 10, true);
    const tamanhoComprimido = dv.getUint32(p + 20, true);
    const nLen = dv.getUint16(p + 28, true);
    const xLen = dv.getUint16(p + 30, true);
    const cLen = dv.getUint16(p + 32, true);
    const inicioLocal = dv.getUint32(p + 42, true);
    const nome = dec.decode(bytes.subarray(p + 46, p + 46 + nLen));
    entradas.set(nome, { nome, metodo, tamanhoComprimido, inicioLocal });
    p += 46 + nLen + xLen + cLen;
  }
  return entradas;
}

async function descomprimir(dados: Uint8Array, teto: number): Promise<Uint8Array> {
  // Escreve e lê o stream direto (sem Blob/Response), para funcionar igual no navegador e nos testes.
  const ds = new DecompressionStream('deflate-raw');
  const escritor = ds.writable.getWriter();
  const escrita = escritor.write(dados.slice()).then(() => escritor.close());
  escrita.catch(() => undefined); // o erro aparece na leitura; aqui só evita a rejeição solta
  const leitor = ds.readable.getReader();
  const pedacos: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await leitor.read();
    if (done) break;
    total += value.length;
    if (total > teto) {
      // para de descomprimir na hora: não espera o resto da bomba
      await leitor.cancel().catch(() => undefined);
      throw new ArquivoInvalido(GRANDE_DEMAIS);
    }
    pedacos.push(value);
  }
  await escrita;
  const saida = new Uint8Array(total);
  let o = 0;
  for (const p of pedacos) {
    saida.set(p, o);
    o += p.length;
  }
  return saida;
}

async function extrair(bytes: Uint8Array, e: EntradaZip, teto: number): Promise<Uint8Array> {
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const p = e.inicioLocal;
  if (p + 30 > bytes.length || dv.getUint32(p, true) !== 0x04034b50) throw new ArquivoInvalido(NAO_E_PLANILHA);
  const inicio = p + 30 + dv.getUint16(p + 26, true) + dv.getUint16(p + 28, true);
  const fim = inicio + e.tamanhoComprimido;
  if (fim > bytes.length) throw new ArquivoInvalido(NAO_E_PLANILHA);
  const dados = bytes.subarray(inicio, fim);
  if (e.metodo === 0) {
    if (dados.length > teto) throw new ArquivoInvalido(GRANDE_DEMAIS);
    return dados;
  }
  if (e.metodo !== 8) throw new ArquivoInvalido(NAO_E_PLANILHA);
  try {
    return await descomprimir(dados, teto);
  } catch (erro) {
    if (erro instanceof ArquivoInvalido) throw erro;
    throw new ArquivoInvalido('O arquivo está danificado. Abra no Excel, salve de novo e tente outra vez.');
  }
}

/* ------------------------------------------------------------------ */
/* XML                                                                 */
/* ------------------------------------------------------------------ */

function xml(texto: string): Document {
  // DTD não existe num .xlsx de verdade; com ela vêm as entidades que se expandem sem fim ("billion laughs")
  if (/<!DOCTYPE|<!ENTITY/i.test(texto)) throw new ArquivoInvalido(NAO_E_PLANILHA);
  const doc = new DOMParser().parseFromString(texto, 'application/xml');
  if (doc.getElementsByTagName('parsererror').length) throw new ArquivoInvalido(NAO_E_PLANILHA);
  return doc;
}

/** Filhos diretos com o nome local dado (ignora o prefixo de namespace). */
const filhos = (el: Element, nome: string): Element[] =>
  Array.from(el.children).filter((c) => c.localName === nome);

/** Texto de um <si> ou <is>: <t> direto ou vários <r><t>; a fonética (<rPh>) fica de fora. */
function textoRico(el: Element): string {
  const direto = filhos(el, 't');
  const partes = filhos(el, 'r').flatMap((r) => filhos(r, 't'));
  return [...direto, ...partes].map((t) => t.textContent ?? '').join('');
}

/** Caminho do alvo de uma relação: relativo a xl/ ou absoluto ("/xl/worksheets/..."). */
function caminhoDoAlvo(alvo: string): string {
  if (alvo.startsWith('/')) return alvo.slice(1);
  const partes = ['xl'];
  for (const p of alvo.split('/')) {
    if (p === '..') partes.pop();
    else if (p !== '.') partes.push(p);
  }
  return partes.join('/');
}

function valorDaCelula(c: Element, compartilhados: string[]): ValorDeCelula | undefined {
  const t = c.getAttribute('t');
  const v = filhos(c, 'v')[0]?.textContent ?? null;
  if (t === 'inlineStr') {
    const is = filhos(c, 'is')[0];
    return is ? textoRico(is) : undefined;
  }
  if (v === null || v === '') return undefined;
  if (t === 's') return compartilhados[Number(v)] ?? undefined;
  if (t === 'str') return v;
  if (t === 'e') return undefined; // #DIV/0!, #N/D...: sem valor
  if (t === 'b') return v === '1' || v === 'true' ? 1 : 0;
  if (t === 'd') return v; // data ISO (raro): fica como texto
  const n = Number(v);
  return Number.isFinite(n) ? n : v;
}

/* ------------------------------------------------------------------ */
/* Leitor                                                              */
/* ------------------------------------------------------------------ */

export async function lerXlsx(arquivo: ArrayBuffer): Promise<AbaLida[]> {
  if (!navegadorAbreZip()) throw new ArquivoInvalido(NAVEGADOR_ANTIGO);
  const bytes = new Uint8Array(arquivo);
  const entradas = lerDiretorio(bytes);
  // cada caminho é descomprimido uma vez só, e tudo junto não passa de TETO_TOTAL
  const cache = new Map<string, string | null>();
  let orcamento = TETO_TOTAL;
  const ler = async (nome: string): Promise<string | null> => {
    if (cache.has(nome)) return cache.get(nome)!;
    const e = entradas.get(nome);
    let texto: string | null = null;
    if (e) {
      const dados = await extrair(bytes, e, Math.min(TETO_POR_ENTRADA, orcamento));
      orcamento -= dados.length;
      texto = new TextDecoder().decode(dados);
    }
    cache.set(nome, texto);
    return texto;
  };

  const workbook = await ler('xl/workbook.xml');
  const rels = await ler('xl/_rels/workbook.xml.rels');
  if (!workbook || !rels) throw new ArquivoInvalido(NAO_E_PLANILHA);

  const alvos = new Map<string, string>();
  for (const r of Array.from(xml(rels).getElementsByTagName('*')).filter((e) => e.localName === 'Relationship')) {
    alvos.set(r.getAttribute('Id') ?? '', caminhoDoAlvo(r.getAttribute('Target') ?? ''));
  }

  const sst = await ler('xl/sharedStrings.xml');
  const compartilhados = sst
    ? Array.from(xml(sst).documentElement.children)
        .filter((e) => e.localName === 'si')
        .map(textoRico)
    : [];

  const folhas = Array.from(xml(workbook).getElementsByTagName('*')).filter((e) => e.localName === 'sheet');
  if (folhas.length > MAXIMO_DE_ABAS) throw new ArquivoInvalido(GRANDE_DEMAIS);
  const abas: AbaLida[] = [];
  for (const folha of folhas) {
    const rid = Array.from(folha.attributes).find((a) => a.localName === 'id')?.value ?? '';
    const caminho = alvos.get(rid);
    const conteudo = caminho ? await ler(caminho) : null;
    if (!conteudo) throw new ArquivoInvalido(NAO_E_PLANILHA);
    const celulas = new Map<string, ValorDeCelula>();
    const formulas = new Map<string, ValorDeCelula>();
    const cs = Array.from(xml(conteudo).getElementsByTagName('*')).filter((e) => e.localName === 'c');
    if (cs.length > MAXIMO_DE_CELULAS_POR_ABA) throw new ArquivoInvalido(GRANDE_DEMAIS);
    for (const c of cs) {
      const ref = c.getAttribute('r');
      if (!ref) continue;
      const valor = valorDaCelula(c, compartilhados);
      const cheio = valor !== undefined && valor !== null && valor !== '';
      if (filhos(c, 'f').length) formulas.set(ref, cheio ? valor : null);
      else if (cheio) celulas.set(ref, valor);
    }
    abas.push({ nome: folha.getAttribute('name') ?? '', celulas, formulas });
  }
  return abas;
}
