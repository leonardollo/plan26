import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

// Texto de tela sem acento voltou várias vezes (06/12: "Produto/Servico", "Atencao", "Saudavel"). Este teste lê as
// frases das telas (texto entre aspas com espaço, ou começando com maiúscula) e reprova as palavras abaixo sem acento.
// Só palavras que, sem acento, não existem em português; chaves e ids (sem espaço, minúsculas) ficam de fora.
const SEM_ACENTO = [
    'nao', 'voce', 'acao', 'acoes', 'numero', 'numeros', 'periodo', 'necessario', 'necessarios', 'calculo', 'historico',
    'maximo', 'minimo', 'minima', 'proximo', 'tambem', 'ultimo', 'projecao', 'conversao', 'informacao', 'descricao',
    'negocio', 'servico', 'servicos', 'preco', 'precos', 'orcamento', 'grafico', 'metodo', 'sao', 'entao', 'automatico',
    'unico', 'diagnostico', 'operacao', 'relatorio', 'comissao', 'comissoes', 'reuniao', 'reunioes', 'referencia',
    'eficiencia', 'cenario', 'cenarios', 'atencao', 'saudavel', 'critico', 'equilibrio', 'seguranca', 'liquida', 'liquido',
    'variavel', 'variaveis', 'possivel', 'disponivel', 'opcao', 'posicao', 'evolucao', 'composicao', 'formacao', 'apos',
];
const PALAVRA = new RegExp(`(?<![\\wÀ-ÿ$.])(${SEM_ACENTO.join('|')})(?![\\wÀ-ÿ])`, 'i');
const STRING = /'(?:[^'\\\n]|\\.)*'|"(?:[^"\\\n]|\\.)*"|`(?:[^`\\\n]|\\.)*`/g;

/** Frases sem acento numa linha de código de tela (strings com espaço ou com maiúscula, e texto de JSX). */
export function frasesSemAcento(linha: string): string[] {
    const t = linha.trim();
    if (!t || t.startsWith('//') || t.startsWith('*') || t.startsWith('/*') || t.startsWith('import ')) return [];
    const trechos: string[] = [];
    for (const m of linha.matchAll(STRING)) {
        const dentro = m[0].slice(1, -1).replace(/\$\{[^}]*\}/g, '');
        if (/\b(bg|text|border|flex|grid|px|py|rounded)-/.test(dentro)) continue;
        if (dentro.includes(' ') || /^[A-ZÀ-Ý]/.test(dentro)) trechos.push(dentro);
    }
    for (const m of linha.matchAll(/>([^<>{}=\n]*[A-Za-zÀ-ú][^<>{}=\n]*)</g)) trechos.push(m[1]);
    return trechos.filter(x => PALAVRA.test(x));
}

function arquivos(pasta: string): string[] {
    return readdirSync(pasta).flatMap(nome => {
        const caminho = join(pasta, nome);
        return statSync(caminho).isDirectory() ? arquivos(caminho) : [caminho];
    });
}

describe('texto de tela', () => {
    it('acha a palavra sem acento numa frase e ignora chave e id', () => {
        expect(frasesSemAcento('<th>Produto/Servico</th>')).toEqual(['Produto/Servico']);
        expect(frasesSemAcento("label: 'Atencao', bar: 'bg-amber-500'")).toEqual(['Atencao']);
        expect(frasesSemAcento("updateTaxes('aliquotaIncluiIrpjCsll', 'nao');")).toEqual([]);
        expect(frasesSemAcento('<p>Prioridade máxima, atenção moderada</p>')).toEqual([]);
    });

    it('as telas não têm palavra sem acento', () => {
        const raiz = join(__dirname, 'components');
        const achados = arquivos(raiz)
            .filter(c => /\.tsx?$/.test(c) && !/\.test\./.test(c) && !/ 2\./.test(c))
            .flatMap(c => readFileSync(c, 'utf8').split('\n').flatMap((l, i) =>
                frasesSemAcento(l).map(f => `${relative(raiz, c)}:${i + 1}: ${f.slice(0, 80)}`)));
        expect(achados).toEqual([]);
    });
});
