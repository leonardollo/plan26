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

  it('levantamento de outro ano só avisa', () => {
    const r = interpretar(arquivo(), ANO + 1);
    expect(r.levantamento).not.toBeNull();
    expect(r.problemas).toEqual([expect.objectContaining({ gravidade: 'aviso' })]);
    expect(r.problemas[0].mensagem).toBe(`Este levantamento é de ${ANO} e o plano aberto usa ${ANO + 1}. Confira se é o plano certo antes de confirmar.`);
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

  it('texto em célula de mês avisa e não entra', () => {
    const r = interpretar(arquivo({ '2-financeiro': { Z6: 'mes/aluguel/aluguel', B6: 'três mil', C6: 3000 } }), ANO);
    expect(r.levantamento!.abas['2-financeiro'].campos['mes/aluguel/aluguel'].colunas).toEqual({ C: 3000 });
    expect(r.problemas).toEqual([expect.objectContaining({ gravidade: 'aviso', aba: '2-financeiro', onde: 'B6' })]);
  });

  it('número absurdo avisa e não entra', () => {
    const r = interpretar(arquivo({ '2-financeiro': { Z6: 'mes/aluguel/aluguel', B6: 5e12 } }), ANO);
    expect(r.levantamento!.abas['2-financeiro'].campos['mes/aluguel/aluguel'].colunas).toEqual({});
    expect(r.problemas[0]).toMatchObject({ gravidade: 'aviso', onde: 'B6' });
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
