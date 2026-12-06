import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { lerXlsx, ArquivoInvalido, type AbaLida } from './lerXlsx';
import { interpretar } from './interpretar';

const FIX = join(__dirname, '__fixtures__');
const abrir = (nome: string): ArrayBuffer => {
  const b = readFileSync(join(FIX, nome));
  return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer;
};

/** ZIP mínimo (método 0, sem compressão) para os casos de arquivo errado. */
function zipSemCompressao(arquivos: Record<string, string>): ArrayBuffer {
  const enc = new TextEncoder();
  return zipComEntradas(Object.entries(arquivos).map(([nome, conteudo]) => ({ nome, dados: enc.encode(conteudo), metodo: 0 })));
}

/** ZIP com o método de cada entrada (0 = guardado, 8 = deflate; `dados` já comprimidos). */
function zipComEntradas(entradas: { nome: string; dados: Uint8Array; metodo: number }[]): ArrayBuffer {
  const enc = new TextEncoder();
  const partes: Uint8Array[] = [];
  const central: Uint8Array[] = [];
  let pos = 0;
  for (const { nome, dados: d, metodo } of entradas) {
    const n = enc.encode(nome);
    const local = new Uint8Array(30 + n.length);
    const lv = new DataView(local.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(8, metodo, true);
    lv.setUint32(18, d.length, true);
    lv.setUint32(22, d.length, true);
    lv.setUint16(26, n.length, true);
    local.set(n, 30);
    const c = new Uint8Array(46 + n.length);
    const cv = new DataView(c.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(10, metodo, true);
    cv.setUint32(20, d.length, true);
    cv.setUint32(24, d.length, true);
    cv.setUint16(28, n.length, true);
    cv.setUint32(42, pos, true);
    c.set(n, 46);
    partes.push(local, d);
    central.push(c);
    pos += local.length + d.length;
  }
  const tamCentral = central.reduce((a, c) => a + c.length, 0);
  const fim = new Uint8Array(22);
  const fv = new DataView(fim.buffer);
  fv.setUint32(0, 0x06054b50, true);
  fv.setUint16(8, central.length, true);
  fv.setUint16(10, central.length, true);
  fv.setUint32(12, tamCentral, true);
  fv.setUint32(16, pos, true);
  const tudo = [...partes, ...central, fim];
  const saida = new Uint8Array(tudo.reduce((a, p) => a + p.length, 0));
  let o = 0;
  for (const p of tudo) {
    saida.set(p, o);
    o += p.length;
  }
  return saida.buffer;
}

const NS = 'xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"';
const RELNS = 'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"';
function xlsxDeUmaAba(sheetData: string, sharedStrings?: string): ArrayBuffer {
  const arquivos: Record<string, string> = {
    'xl/workbook.xml': `<workbook ${NS} ${RELNS}><sheets><sheet name="Aba" sheetId="1" r:id="rId1"/></sheets></workbook>`,
    'xl/_rels/workbook.xml.rels':
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>',
    'xl/worksheets/sheet1.xml': `<worksheet ${NS}><sheetData>${sheetData}</sheetData></worksheet>`,
  };
  if (sharedStrings) arquivos['xl/sharedStrings.xml'] = `<sst ${NS}>${sharedStrings}</sst>`;
  return zipSemCompressao(arquivos);
}

const comoObjeto = (abas: AbaLida[]) =>
  abas.map((a) => ({ nome: a.nome, celulas: Object.fromEntries([...a.celulas.entries()].sort()) }));

describe('lerXlsx', () => {
  it('lê as doze abas do arquivo gerado, na ordem, com textos e números', async () => {
    const abas = await lerXlsx(abrir('levantamento-preenchido.xlsx'));
    expect(abas.map((a) => a.nome)).toEqual([
      'Como preencher', '1. Empresa', '2. Financeiro', 'Levar para o PLAN', 'Conferência',
      '3. Produtos e clientes', '4. Comercial', '5. Pessoas', '6. Marketing', '7. Caixa e dívidas',
      '8. Mercado', expect.stringMatching(/^9\. Metas \d{4}$/),
    ]);
    const fin = abas[2].celulas;
    expect(fin.get('Z1')).toMatch(/^PLAN-LEVANTAMENTO v1;anoBase=\d{4};aba=2-financeiro$/);
    expect(fin.get('A7')).toBe('Texto 2-7-1');
    expect(fin.get('B7')).toBe(3108);
    expect(fin.get('C7')).toBe(3109.5);
    expect(fin.get('Z7')).toBe('mes/receita-bruta/produto-ou-servico-2');
  });

  it('fórmula não é lida: a célula de total fica de fora', async () => {
    const abas = await lerXlsx(abrir('levantamento-preenchido.xlsx'));
    expect(abas[2].celulas.has('N7')).toBe(false);
    const excel = await lerXlsx(abrir('levantamento-salvo-pelo-excel.xlsx'));
    // o Excel grava o valor calculado junto da fórmula; mesmo assim, não é lido
    expect(excel[2].celulas.has('N7')).toBe(false);
  });

  it('fórmula vai para um mapa à parte: com o valor em cache, ou null quando o arquivo não tem cache', async () => {
    const gerado = await lerXlsx(abrir('levantamento-preenchido.xlsx'));
    expect(gerado[2].formulas!.has('N7')).toBe(true);
    expect(gerado[2].formulas!.get('N7')).toBeNull();
    const excel = await lerXlsx(abrir('levantamento-salvo-pelo-excel.xlsx'));
    expect(typeof excel[2].formulas!.get('N7')).toBe('number');
    const um = await lerXlsx(xlsxDeUmaAba('<row r="1"><c r="H1"><f>SUM(F1:G1)</f><v>3090</v></c><c r="I1" t="str"><f>A1</f><v>oi</v></c></row>'));
    expect(Object.fromEntries(um[0].formulas!)).toEqual({ H1: 3090, I1: 'oi' });
  });

  it('navegador sem DecompressionStream("deflate-raw"): avisa para atualizar, antes de ler', async () => {
    const original = globalThis.DecompressionStream;
    try {
      // simula navegador antigo
      globalThis.DecompressionStream = undefined as unknown as typeof DecompressionStream;
      await expect(lerXlsx(abrir('levantamento-preenchido.xlsx'))).rejects.toThrow(
        'Seu navegador é antigo e não consegue abrir a planilha. Atualize o navegador ou use o Chrome.'
      );
      globalThis.DecompressionStream = class { constructor() { throw new TypeError('formato não suportado'); } } as unknown as typeof DecompressionStream;
      await expect(lerXlsx(abrir('levantamento-preenchido.xlsx'))).rejects.toThrow(/Seu navegador é antigo/);
    } finally {
      globalThis.DecompressionStream = original;
    }
  });

  it('o arquivo regravado pelo Excel (textos em sharedStrings) dá o mesmo resultado', async () => {
    const gerado = await lerXlsx(abrir('levantamento-preenchido.xlsx'));
    const excel = await lerXlsx(abrir('levantamento-salvo-pelo-excel.xlsx'));
    expect(comoObjeto(excel)).toEqual(comoObjeto(gerado));
  });

  it('o arquivo regravado pelo Numbers dá o mesmo levantamento, aba por aba, sem problema que impede', async () => {
    const gerado = await lerXlsx(abrir('levantamento-preenchido.xlsx'));
    const numbers = await lerXlsx(abrir('levantamento-salvo-pelo-numbers.xlsx'));
    const ano = Number(/anoBase=(\d{4})/.exec(String(gerado[1].celulas.get('Z1')))?.[1]);
    const doGerado = interpretar(gerado, ano);
    const doNumbers = interpretar(numbers, ano);
    expect(doNumbers.problemas.filter((p) => p.gravidade === 'impede')).toEqual([]);
    expect(doGerado.levantamento).not.toBeNull();
    expect(doNumbers.levantamento).not.toBeNull();
    const abasG = doGerado.levantamento!.abas;
    const abasN = doNumbers.levantamento!.abas;
    expect(Object.keys(abasG).length).toBeGreaterThan(5);
    expect(Object.keys(abasN).sort()).toEqual(Object.keys(abasG).sort());
    for (const aba of Object.keys(abasG)) {
      expect(JSON.stringify(abasN[aba]), `aba ${aba}`).toBe(JSON.stringify(abasG[aba]));
    }
  });

  // Arquivo enviado ao Google Drive, convertido em Planilha Google e baixado de volta como .xlsx (06/12/2026).
  it('o arquivo que passou pelo Google Planilhas dá o mesmo levantamento, aba por aba, sem problema nenhum', async () => {
    const gerado = await lerXlsx(abrir('levantamento-preenchido.xlsx'));
    const google = await lerXlsx(abrir('levantamento-salvo-pelo-google-planilhas.xlsx'));
    const ano = Number(/anoBase=(\d{4})/.exec(String(gerado[1].celulas.get('Z1')))?.[1]);
    const doGerado = interpretar(gerado, ano);
    const doGoogle = interpretar(google, ano);
    expect(doGoogle.problemas).toEqual(doGerado.problemas);
    expect(doGoogle.levantamento).not.toBeNull();
    const abasG = doGerado.levantamento!.abas;
    const abasS = doGoogle.levantamento!.abas;
    expect(Object.keys(abasS).sort()).toEqual(Object.keys(abasG).sort());
    for (const aba of Object.keys(abasG)) {
      expect(JSON.stringify(abasS[aba]), `aba ${aba}`).toBe(JSON.stringify(abasG[aba]));
    }
  });

  it('cada tipo de célula: sharedString com partes, inline, str, booleano, erro, número', async () => {
    const abas = await lerXlsx(
      xlsxDeUmaAba(
        '<row r="1">' +
          '<c r="A1" t="s"><v>0</v></c>' +
          '<c r="B1" t="inlineStr"><is><t>em linha</t></is></c>' +
          '<c r="C1" t="str"><v>texto</v></c>' +
          '<c r="D1" t="b"><v>1</v></c>' +
          '<c r="E1" t="e"><v>#DIV/0!</v></c>' +
          '<c r="F1"><v>3093.0000000000005</v></c>' +
          '<c r="G1" t="n"><v>-2.5</v></c>' +
          '<c r="H1"><f>SUM(F1:G1)</f><v>3090</v></c>' +
          '<c r="I1" t="s"><v>1</v></c>' +
          '<c r="J1" s="3"/>' +
        '</row>',
        '<si><r><t>Pri</t></r><r><t xml:space="preserve">meira </t></r><r><t>parte</t></r></si>' +
          '<si><t>com fonética</t><rPh sb="0" eb="1"><t>X</t></rPh></si>'
      )
    );
    const c = abas[0].celulas;
    expect(c.get('A1')).toBe('Primeira parte');
    expect(c.get('B1')).toBe('em linha');
    expect(c.get('C1')).toBe('texto');
    expect(c.get('D1')).toBe(1);
    expect(c.get('E1') ?? null).toBeNull();
    expect(c.get('F1')).toBeCloseTo(3093, 6);
    expect(c.get('G1')).toBe(-2.5);
    expect(c.has('H1')).toBe(false);
    expect(c.get('I1')).toBe('com fonética');
    expect(c.has('J1')).toBe(false);
  });

  it('arquivo de texto renomeado para .xlsx é recusado', async () => {
    const txt = new TextEncoder().encode('isto não é uma planilha, é um texto qualquer').buffer;
    await expect(lerXlsx(txt as ArrayBuffer)).rejects.toBeInstanceOf(ArquivoInvalido);
  });

  it('ZIP cortado no meio é recusado', async () => {
    const b = new Uint8Array(abrir('levantamento-preenchido.xlsx'));
    await expect(lerXlsx(b.slice(0, Math.floor(b.length / 2)).buffer)).rejects.toBeInstanceOf(ArquivoInvalido);
  });

  it('ZIP com o conteúdo comprimido estragado é recusado', async () => {
    const b = new Uint8Array(abrir('levantamento-preenchido.xlsx')).slice();
    for (let i = 200; i < 4000; i++) b[i] = 0x55;
    await expect(lerXlsx(b.buffer)).rejects.toBeInstanceOf(ArquivoInvalido);
  });

  it('entrada que descomprime para mais de 20 MB é recusada, sem ler o resto', async () => {
    // 21 MB de espaços viram poucos KB comprimidos: o tamanho do .xlsx não denuncia
    const cs = new CompressionStream('deflate-raw');
    const w = cs.writable.getWriter();
    void w.write(new Uint8Array(21 * 1024 * 1024).fill(0x20)).then(() => w.close());
    const comprimido = new Uint8Array(await new Response(cs.readable).arrayBuffer());
    expect(comprimido.length).toBeLessThan(200 * 1024);
    const zip = zipComEntradas([
      { nome: 'xl/workbook.xml', dados: new TextEncoder().encode(`<workbook ${NS}/>`), metodo: 0 },
      { nome: 'xl/_rels/workbook.xml.rels', dados: comprimido, metodo: 8 },
    ]);
    await expect(lerXlsx(zip)).rejects.toThrow('O arquivo é grande demais para ser a planilha de levantamento. Use a planilha original.');
  });

  it('1.000 abas apontando para o mesmo conteúdo são recusadas', async () => {
    const folhas = Array.from({ length: 1000 }, (_, i) => `<sheet name="A${i}" sheetId="${i + 1}" r:id="rId1"/>`).join('');
    const zip = zipSemCompressao({
      'xl/workbook.xml': `<workbook ${NS} ${RELNS}><sheets>${folhas}</sheets></workbook>`,
      'xl/_rels/workbook.xml.rels':
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="x" Target="worksheets/sheet1.xml"/></Relationships>',
      'xl/worksheets/sheet1.xml': `<worksheet ${NS}><sheetData><row r="1"><c r="A1"><v>1</v></c></row></sheetData></worksheet>`,
    });
    await expect(lerXlsx(zip)).rejects.toThrow(/grande demais/);
  });

  it('XML com DOCTYPE ou ENTITY é recusado', async () => {
    for (const cabeca of ['<!DOCTYPE x [<!ENTITY a "aaaa">]>', '<!ENTITY a "b">']) {
      const zip = xlsxDeUmaAba('<row r="1"><c r="A1"><v>1</v></c></row>').slice(0);
      const comDoctype = zipSemCompressao({
        'xl/workbook.xml': `${cabeca}<workbook ${NS} ${RELNS}><sheets><sheet name="Aba" sheetId="1" r:id="rId1"/></sheets></workbook>`,
        'xl/_rels/workbook.xml.rels':
          '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="x" Target="worksheets/sheet1.xml"/></Relationships>',
        'xl/worksheets/sheet1.xml': `<worksheet ${NS}><sheetData/></worksheet>`,
      });
      await expect(lerXlsx(zip)).resolves.toHaveLength(1);
      await expect(lerXlsx(comDoctype)).rejects.toBeInstanceOf(ArquivoInvalido);
    }
  });

  it('documento do Word (.docx) renomeado é recusado', async () => {
    const docx = zipSemCompressao({
      '[Content_Types].xml': '<Types/>',
      'word/document.xml': '<w:document xmlns:w="x"/>',
    });
    await expect(lerXlsx(docx)).rejects.toBeInstanceOf(ArquivoInvalido);
  });
});
