import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { lerXlsx, type AbaLida } from './lerXlsx';
import { interpretar, type Levantamento } from './interpretar';
import { chavesConsumidas, PREFIXOS_CONSUMIDOS } from './chaves';

const FIX = join(__dirname, '__fixtures__');
const abrir = (caminho: string): ArrayBuffer => {
  const b = readFileSync(caminho);
  return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer;
};
type Esperado = {
  versao: string;
  anoBase: number;
  abas: Record<string, Record<string, Record<string, string | number> | Record<string, string | number>[]>>;
};
const ESPERADO: Esperado = JSON.parse(readFileSync(join(FIX, 'levantamento-preenchido.esperado.json'), 'utf8'));
const ANO = ESPERADO.anoBase;

/** Compara uma linha esperada, coluna por coluna; devolve as diferenças em texto. */
function diferencas(onde: string, esperado: Record<string, string | number>, lido: Record<string, unknown> | undefined): string[] {
  if (!lido) return [`${onde}: linha ausente`];
  return Object.entries(esperado).flatMap(([col, v]) => {
    const x = lido[col];
    const igual = typeof v === 'number' ? typeof x === 'number' && Math.abs(x - v) <= 0.005 : x === v;
    return igual ? [] : [`${onde} coluna ${col}: esperado ${JSON.stringify(v)}, lido ${JSON.stringify(x)}`];
  });
}

function conferirContraOGabarito(lev: Levantamento): string[] {
  const erros: string[] = [];
  expect(Object.keys(lev.abas).sort()).toEqual(Object.keys(ESPERADO.abas).sort());
  for (const [aba, chaves] of Object.entries(ESPERADO.abas)) {
    const lida = lev.abas[aba];
    for (const [chave, valor] of Object.entries(chaves)) {
      if (Array.isArray(valor)) {
        const linhas = lida.listas[chave] ?? [];
        if (linhas.length !== valor.length) erros.push(`${aba} ${chave}: ${valor.length} linhas esperadas, ${linhas.length} lidas`);
        valor.forEach((v, i) => erros.push(...diferencas(`${aba} ${chave}[${i}]`, v, linhas[i]?.colunas)));
      } else {
        erros.push(...diferencas(`${aba} ${chave}`, valor, lida.campos[chave]?.colunas));
      }
    }
    // e nenhuma chave no arquivo que o gabarito não tenha
    for (const chave of [...Object.keys(lida.campos), ...Object.keys(lida.listas)]) {
      if (!(chave in chaves)) erros.push(`${aba} ${chave}: está no arquivo e não no gabarito`);
    }
  }
  return erros;
}

describe('interpretar: o gabarito (o que o sistema lê é o que o gerador escreveu)', () => {
  for (const arquivo of ['levantamento-preenchido.xlsx', 'levantamento-salvo-pelo-excel.xlsx']) {
    it(`${arquivo}: cada chave e cada coluna batem com o JSON do gerador`, async () => {
      const { levantamento, problemas } = interpretar(await lerXlsx(abrir(join(FIX, arquivo))), ANO);
      expect(problemas).toEqual([]);
      expect(levantamento).not.toBeNull();
      expect(levantamento!.versao).toBe(ESPERADO.versao);
      expect(levantamento!.anoBase).toBe(ANO);
      expect(conferirContraOGabarito(levantamento!)).toEqual([]);
    });
  }

  it('toda chave que o importador consome existe na planilha vazia publicada', async () => {
    const abas = await lerXlsx(abrir(join(__dirname, '..', '..', '..', 'public', 'modelos', 'PLAN-levantamento-2026.xlsx')));
    const chavesPorAba = new Map<string, Set<string>>();
    for (const aba of abas) {
      const z1 = String(aba.celulas.get('Z1') ?? '');
      const slug = /aba=([a-z0-9-]+)$/.exec(z1)?.[1];
      if (!slug) continue;
      const s = new Set<string>();
      for (const [ref, v] of aba.celulas) if (/^Z\d+$/.test(ref) && ref !== 'Z1') s.add(String(v));
      chavesPorAba.set(slug, s);
    }
    const anoDoModelo = Number(/anoBase=(\d{4})/.exec(String(abas[0].celulas.get('Z1')))?.[1]);
    const faltam = chavesConsumidas(anoDoModelo).filter(({ aba, chave }) => !chavesPorAba.get(aba)?.has(chave));
    expect(faltam).toEqual([]);
    const prefixosSemChave = PREFIXOS_CONSUMIDOS.filter(
      ({ aba, prefixo }) => ![...(chavesPorAba.get(aba) ?? [])].some((k) => k.startsWith(prefixo))
    );
    expect(prefixosSemChave).toEqual([]);
  });
});

/* ---------- casos montados à mão ---------- */

const marca = (slug: string, versao = 'v1', ano = ANO) => `PLAN-LEVANTAMENTO ${versao};anoBase=${ano};aba=${slug}`;
const SLUGS = Object.keys(ESPERADO.abas);
function arquivo(extras: Record<string, Record<string, string | number>> = {}, opcoes: { versao?: string; ano?: number; sem?: string } = {}): AbaLida[] {
  return [
    { nome: 'Como preencher', celulas: new Map([['Z1', marca('como-preencher', opcoes.versao, opcoes.ano)]]) },
    ...SLUGS.filter((s) => s !== opcoes.sem).map((slug) => ({
      nome: slug,
      celulas: new Map<string, string | number>([['Z1', marca(slug, opcoes.versao, opcoes.ano)], ...Object.entries(extras[slug] ?? {})]),
    })),
  ];
}

describe('interpretar: arquivo errado', () => {
  it('planilha sem a marca do levantamento impede', () => {
    const r = interpretar([{ nome: 'Plan1', celulas: new Map<string, string | number>([['A1', 'Vendas'], ['B2', 10]]) }], ANO);
    expect(r.levantamento).toBeNull();
    expect(r.problemas).toHaveLength(1);
    expect(r.problemas[0].gravidade).toBe('impede');
    expect(r.problemas[0].mensagem).toMatch(/não é a planilha de levantamento/);
  });

  it('versão futura (v2) impede', () => {
    const r = interpretar(arquivo({}, { versao: 'v2' }), ANO);
    expect(r.levantamento).toBeNull();
    expect(r.problemas[0]).toMatchObject({ gravidade: 'impede' });
    expect(r.problemas[0].mensagem).toMatch(/v2/);
  });

  it('aba de dados faltando impede, dizendo qual', () => {
    const r = interpretar(arquivo({}, { sem: '5-pessoas' }), ANO);
    expect(r.levantamento).toBeNull();
    expect(r.problemas).toEqual([expect.objectContaining({ gravidade: 'impede', aba: '5-pessoas' })]);
    expect(r.problemas[0].mensagem).toMatch(/5\. Pessoas/);
  });

  it('levantamento de outro ano impede', () => {
    const r = interpretar(arquivo(), ANO + 1);
    expect(r.levantamento).toBeNull();
    expect(r.problemas).toEqual([expect.objectContaining({ gravidade: 'impede' })]);
    expect(r.problemas[0].mensagem).toBe(
      `Este levantamento é de ${ANO} e o plano aberto usa ${ANO + 1} como ano base. Abra o plano certo ou use a planilha de ${ANO + 1}.`
    );
  });

  it('aba duplicada (cópia da aba 2) impede', () => {
    const abas = arquivo();
    abas.push({ nome: '2. Financeiro (2)', celulas: new Map([['Z1', marca('2-financeiro')]]) });
    const r = interpretar(abas, ANO);
    expect(r.levantamento).toBeNull();
    expect(r.problemas).toEqual([
      expect.objectContaining({ gravidade: 'impede', mensagem: "Há duas abas '2. Financeiro' no arquivo. Apague a cópia e envie de novo." }),
    ]);
  });
});

describe('interpretar: defesas contra arquivo montado', () => {
  it('chave "__proto__" ou fora do formato na coluna Z é ignorada e não mexe no protótipo', () => {
    const r = interpretar(
      arquivo({ '1-empresa': { Z5: '__proto__', A5: 'x', B5: 'y', Z6: 'campo/Maiuscula', B6: 1, Z7: `campo/${'a'.repeat(120)}`, B7: 2, Z8: 'campo/nome-da-empresa', B8: 'Ok' } }),
      ANO
    );
    const campos = r.levantamento!.abas['1-empresa'].campos;
    expect(Object.keys(campos)).toEqual(['campo/nome-da-empresa']);
    expect((campos as Record<string, unknown>).colunas).toBeUndefined();
    expect(Object.getPrototypeOf(campos)).toBeNull();
    expect(({} as Record<string, unknown>).colunas).toBeUndefined();
  });

  it('"constructor" como seção ou lista: o rótulo não vira código e a lista é própria', () => {
    const r = interpretar(
      arquivo({ '2-financeiro': { Z6: 'mes/constructor/linha', A6: 'Linha', B6: 'abc' }, '8-mercado': { Z9: 'lista/constructor', A9: 'item' } }),
      ANO
    );
    expect(r.problemas[0].mensagem).toBe('Aba 2. Financeiro, Constructor › Linha, janeiro: "abc" não é número. Esse valor não entra.');
    expect(r.levantamento!.abas['8-mercado'].listas['lista/constructor']).toHaveLength(1);
    expect(Object.getPrototypeOf(r.levantamento!.abas['8-mercado'].listas)).toBeNull();
  });

  it('mais de 500 linhas com chave numa aba e mais de 200 itens numa lista: o excedente vira um aviso só', () => {
    const muitas: Record<string, string | number> = {};
    for (let i = 0; i < 520; i++) {
      muitas[`Z${i + 2}`] = i < 250 ? 'lista/produtos' : `campo/linha-${i}`;
      muitas[`A${i + 2}`] = `Item ${i}`;
    }
    const r = interpretar(arquivo({ '3-produtos-e-clientes': muitas }), ANO);
    const aba = r.levantamento!.abas['3-produtos-e-clientes'];
    expect(aba.listas['lista/produtos']).toHaveLength(200);
    expect(Object.keys(aba.campos)).toHaveLength(500 - 250);
    const avisos = r.problemas.filter((p) => p.aba === '3-produtos-e-clientes');
    expect(avisos).toHaveLength(2);
    expect(avisos.map((p) => p.mensagem)).toEqual([
      'Aba 3. Produtos e clientes: tem mais de 500 linhas preenchidas; as que passaram disso ficaram de fora.',
      'Aba 3. Produtos e clientes, lista de produtos: só os 200 primeiros itens entram; os outros 50 ficaram de fora.',
    ]);
  });

  it('número absurdo fora dos meses (campo ou lista) avisa e não entra', () => {
    const r = interpretar(
      arquivo({ '7-caixa-e-dividas': { Z5: 'campo/dinheiro-em-caixa-e-bancos-r', A5: 'Caixa', B5: 5e15, Z9: 'lista/emprestimos', A9: 'Banco', B9: 2e13 } }),
      ANO
    );
    const aba = r.levantamento!.abas['7-caixa-e-dividas'];
    expect(aba.campos['campo/dinheiro-em-caixa-e-bancos-r'].colunas.B).toBeUndefined();
    expect(aba.listas['lista/emprestimos'][0].colunas).toEqual({ A: 'Banco' });
    expect(r.problemas).toHaveLength(2);
    expect(r.problemas[0].mensagem).toMatch(/grande demais/);
  });
});

describe('interpretar: fórmula digitada pelo aluno', () => {
  const comFormulas = (celulas: Record<string, string | number>, formulas: Record<string, string | number | null>): AbaLida[] =>
    arquivo({ '2-financeiro': celulas }).map((a) =>
      a.nome === '2-financeiro' ? { ...a, formulas: new Map(Object.entries(formulas)) } : a
    );

  it('mês com fórmula (=1500*2) e valor em cache: entra o valor calculado; total da coluna N continua de fora', () => {
    const r = interpretar(comFormulas({ Z6: 'mes/aluguel/aluguel', A6: 'Aluguel', B6: 100 }, { C6: 3000, N6: 3100 }), ANO);
    expect(r.problemas).toEqual([]);
    expect(r.levantamento!.abas['2-financeiro'].campos['mes/aluguel/aluguel'].colunas).toEqual({ A: 'Aluguel', B: 100, C: 3000 });
  });

  it('campo com fórmula e cache entra; em lista a fórmula continua ignorada', () => {
    const abas = arquivo({
      '1-empresa': { Z5: 'campo/total-de-impostos-pagos-em-ano-anterior-r', A5: 'Impostos' },
      '3-produtos-e-clientes': { Z8: 'lista/produtos', A8: 'Consulta' },
    }).map((a) =>
      a.nome === '1-empresa' ? { ...a, formulas: new Map([['B5', 42000]]) }
      : a.nome === '3-produtos-e-clientes' ? { ...a, formulas: new Map([['B8', 999]]) } : a
    );
    const r = interpretar(abas, ANO);
    expect(r.levantamento!.abas['1-empresa'].campos['campo/total-de-impostos-pagos-em-ano-anterior-r'].colunas.B).toBe(42000);
    expect(r.levantamento!.abas['3-produtos-e-clientes'].listas['lista/produtos'][0].colunas).toEqual({ A: 'Consulta' });
  });

  it('fórmula sem valor em cache numa célula de digitação avisa com aba, linha e mês', () => {
    const r = interpretar(comFormulas({ Z6: 'mes/aluguel/aluguel', A6: 'Aluguel' }, { D6: null }), ANO);
    expect(r.levantamento!.abas['2-financeiro'].campos['mes/aluguel/aluguel'].colunas).toEqual({ A: 'Aluguel' });
    expect(r.problemas).toEqual([
      expect.objectContaining({
        gravidade: 'aviso',
        mensagem: 'Aba 2. Financeiro, Aluguel › Aluguel, março: tem uma fórmula que o sistema não conseguiu ler; digite o número.',
      }),
    ]);
  });

  it('no modelo publicado, nenhuma célula de digitação com chave tem fórmula (só o total, na coluna N)', async () => {
    const abas = await lerXlsx(abrir(join(__dirname, '..', '..', '..', 'public', 'modelos', 'PLAN-levantamento-2026.xlsx')));
    const achadas: string[] = [];
    let totais = 0;
    for (const aba of abas) {
      for (const ref of aba.formulas?.keys() ?? []) {
        const [, col, lin] = /^([A-Z]+)(\d+)$/.exec(ref)!;
        const chave = aba.celulas.get(`Z${lin}`);
        if (typeof chave !== 'string' || lin === '1') continue;
        if (chave.startsWith('mes/') && col === 'N') { totais++; continue; }
        if (chave.startsWith('mes/') || chave.startsWith('campo/')) achadas.push(`${aba.nome}!${ref} ${chave}`);
      }
    }
    expect(achadas).toEqual([]);
    expect(totais).toBeGreaterThan(80);
  });
});

describe('interpretar: o que o aluno fez', () => {
  it('lê pela chave: nome trocado na coluna A e linha em outra posição não importam', () => {
    const r = interpretar(
      arquivo({ '2-financeiro': { Z40: 'mes/receita-bruta/produto-ou-servico-1', A40: '  Consultas  ', B40: 50000, C40: 500 } }),
      ANO
    );
    const linha = r.levantamento!.abas['2-financeiro'].campos['mes/receita-bruta/produto-ou-servico-1'];
    expect(linha.nome).toBe('Consultas');
    expect(linha.colunas).toEqual({ A: 'Consultas', B: 50000, C: 500 });
  });

  it('mês preenchido pela metade: os meses vazios ficam ausentes, não viram zero', () => {
    const r = interpretar(arquivo({ '2-financeiro': { Z6: 'mes/aluguel/aluguel', A6: 'Aluguel', B6: 3000, C6: 3000 } }), ANO);
    expect(r.levantamento!.abas['2-financeiro'].campos['mes/aluguel/aluguel'].colunas).toEqual({ A: 'Aluguel', B: 3000, C: 3000 });
  });

  it('texto que não é número em célula de mês avisa e não entra', () => {
    const r = interpretar(arquivo({ '2-financeiro': { Z6: 'mes/aluguel/aluguel', A6: 'Aluguel', B6: 'três mil', C6: 3000 } }), ANO);
    expect(r.levantamento!.abas['2-financeiro'].campos['mes/aluguel/aluguel'].colunas).toEqual({ A: 'Aluguel', C: 3000 });
    expect(r.problemas).toEqual([
      {
        gravidade: 'aviso', tipo: 'numero', aba: '2-financeiro', onde: 'Aluguel › Aluguel, janeiro',
        mensagem: 'Aba 2. Financeiro, Aluguel › Aluguel, janeiro: "três mil" não é número. Esse valor não entra.',
      },
    ]);
  });

  it('número guardado como texto é lido e avisado: "1.000,00" vira 1000', () => {
    const r = interpretar(arquivo({ '2-financeiro': { Z6: 'mes/aluguel/aluguel', A6: 'Aluguel', D6: '1.000,00' } }), ANO);
    expect(r.levantamento!.abas['2-financeiro'].campos['mes/aluguel/aluguel'].colunas).toEqual({ A: 'Aluguel', D: 1000 });
    expect(r.problemas).toEqual([
      expect.objectContaining({
        gravidade: 'aviso', tipo: 'numero',
        mensagem: 'Aba 2. Financeiro, Aluguel › Aluguel, março: estava como texto "1.000,00" e foi lido como 1.000,00. Confira.',
      }),
    ]);
  });

  it('"1.000" como texto: lido como mil, com aviso de que pode ser outra coisa', () => {
    const r = interpretar(arquivo({ '2-financeiro': { Z6: 'mes/aluguel/aluguel', B6: '1.000' } }), ANO);
    expect(r.levantamento!.abas['2-financeiro'].campos['mes/aluguel/aluguel'].colunas.B).toBe(1000);
    expect(r.problemas[0].mensagem).toMatch(/foi lido como 1\.000,00.*pode ser 1,00/);
  });

  it('número cru do Excel é arredondado a 2 casas: 3093.0000000000005 vira 3093', () => {
    const r = interpretar(arquivo({ '2-financeiro': { Z6: 'mes/aluguel/aluguel', B6: 3093.0000000000005, C6: 10.006 } }), ANO);
    expect(r.levantamento!.abas['2-financeiro'].campos['mes/aluguel/aluguel'].colunas).toEqual({ B: 3093, C: 10.01 });
    expect(r.problemas).toEqual([]);
  });

  it('valor negativo em linha de reais avisa e não entra; no eNPS pode', () => {
    const r = interpretar(
      arquivo({ '2-financeiro': { Z6: 'mes/aluguel/aluguel', B6: '-1.000,00' }, '5-pessoas': { Z20: 'mes/clima/enps', B20: -30 } }),
      ANO
    );
    expect(r.levantamento!.abas['2-financeiro'].campos['mes/aluguel/aluguel'].colunas).toEqual({});
    expect(r.levantamento!.abas['5-pessoas'].campos['mes/clima/enps'].colunas).toEqual({ B: -30 });
    expect(r.problemas).toEqual([expect.objectContaining({ tipo: 'numero', mensagem: expect.stringMatching(/negativo/) })]);
  });

  it('mês 500 vezes menor que os outros (Excel que leu "11.800" como 11,8): avisa e grava assim mesmo', () => {
    const r = interpretar(
      arquivo({ '2-financeiro': { Z6: 'mes/folha-de-pagamento/salarios', A6: 'Salários', B6: 11800, C6: 11800, D6: 12, E6: 11900 } }),
      ANO
    );
    expect(r.levantamento!.abas['2-financeiro'].campos['mes/folha-de-pagamento/salarios'].colunas.D).toBe(12);
    expect(r.problemas).toEqual([
      expect.objectContaining({
        gravidade: 'aviso', tipo: 'numero', onde: 'Folha de pagamento › Salários, março',
        mensagem: 'Aba 2. Financeiro, Folha de pagamento › Salários, março: 12,00 parece muito diferente dos outros meses (mediana 11.800,00). Confira se o valor está certo.',
      }),
    ]);
  });

  it('valor fora da curva: não avisa com só 2 meses, com mediana abaixo de 100, com zero, nem em linha que não é de reais', () => {
    const r = interpretar(
      arquivo({
        '2-financeiro': {
          Z6: 'mes/aluguel/aluguel', B6: 11800, C6: 12,
          Z7: 'mes/aluguel/condominio-e-iptu', B7: 50, C7: 60, D7: 0.05, E7: 55,
          Z8: 'mes/administrativo/seguros', B8: 1000, C8: 1000, D8: 0, E8: 1000,
        },
        '4-comercial': { Z6: 'mes/clientes/no-total-clientes-ativos', B6: 1000, C6: 1000, D6: 1, E6: 1000 },
      }),
      ANO
    );
    expect(r.problemas).toEqual([]);
  });

  it('valor 500 vezes MAIOR também avisa (um zero a mais várias vezes)', () => {
    const r = interpretar(arquivo({ '6-marketing': { Z6: 'mes/investimentos/midia-paga-r', B6: 200, C6: 200, D6: 100000, E6: 210 } }), ANO);
    expect(r.problemas).toEqual([expect.objectContaining({ tipo: 'numero', onde: expect.stringMatching(/março$/) })]);
  });

  it('número absurdo avisa e não entra', () => {
    const r = interpretar(arquivo({ '2-financeiro': { Z6: 'mes/aluguel/aluguel', B6: 5e12 } }), ANO);
    expect(r.levantamento!.abas['2-financeiro'].campos['mes/aluguel/aluguel'].colunas).toEqual({});
    expect(r.problemas[0]).toMatchObject({ gravidade: 'aviso', tipo: 'numero', onde: 'Aluguel › Aluguel, janeiro' });
  });

  it('texto é aparado e cortado em 500 caracteres', () => {
    const longo = '  ' + 'x'.repeat(800) + '  ';
    const r = interpretar(arquivo({ '1-empresa': { Z5: 'campo/nome-da-empresa', A5: 'Nome da empresa', B5: longo } }), ANO);
    expect(r.levantamento!.abas['1-empresa'].campos['campo/nome-da-empresa'].colunas.B).toBe('x'.repeat(500));
  });

  it('campo guarda só rótulo e valor; a ajuda da coluna C não vem', () => {
    const r = interpretar(arquivo({ '1-empresa': { Z5: 'campo/cnpj', A5: 'CNPJ', B5: 12345678000190, C5: 'Só os números.' } }), ANO);
    expect(r.levantamento!.abas['1-empresa'].campos['campo/cnpj'].colunas).toEqual({ A: 'CNPJ', B: 12345678000190 });
  });

  it('linhas de lista em branco são descartadas; "Objetivo N" sozinho conta como em branco', () => {
    const r = interpretar(
      arquivo({
        '3-produtos-e-clientes': { Z7: 'lista/produtos', Z8: 'lista/produtos', A8: 'Consulta', B8: 1000, Z9: 'lista/produtos' },
        '9-metas-2027': { Z17: 'lista/objetivos', A17: 'Objetivo 1', Z18: 'lista/objetivos', A18: 'Objetivo 2', B18: 'Crescer' },
      }),
      ANO
    );
    expect(r.problemas).toEqual([]);
    expect(r.levantamento!.abas['3-produtos-e-clientes'].listas['lista/produtos'].map((l) => l.nome)).toEqual(['Consulta']);
    expect(r.levantamento!.abas['9-metas-2027'].listas['lista/objetivos']).toEqual([
      { chave: 'lista/objetivos', nome: 'Objetivo 2', colunas: { A: 'Objetivo 2', B: 'Crescer' } },
    ]);
  });
});
