import React from 'react';

const fmt = (n: number, casas: number) =>
    new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 0, maximumFractionDigits: casas }).format(n);

/** Texto inteiro e texto curto de um valor da planilha (mês): inteiro com pontos; de 1 milhão em diante o curto é "1,23 mi". */
export function textosDoValor(n: number): { cheio: string; curto: string } {
    const cheio = fmt(n, Math.abs(n) >= 1000 ? 0 : 2);
    const curto = Math.abs(n) >= 1_000_000 ? `${new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(n / 1_000_000)} mi` : cheio;
    return { cheio, curto };
}

/** Valor exato (com centavos) para o title quando o que se vê foi arredondado ou encurtado. */
export const valorExato = (n: number) => fmt(n, 2);

/**
 * Mostra o valor inteiro quando a tabela é larga e compacto quando é estreita. A escolha é do CSS
 * (container query do Tailwind no `@container` da caixa da tabela), sem medir nada por JavaScript.
 */
// (corte de 1150px escrito direto nas classes abaixo, porque o Tailwind só enxerga classes literais)

export const ValorDaPlanilha: React.FC<{ valor: number | null | undefined; className?: string }> = ({ valor, className = '' }) => {
    if (valor === null || valor === undefined || !Number.isFinite(valor)) return <span className={className}>-</span>;
    const { cheio, curto } = textosDoValor(valor);
    const arredondado = Math.abs(valor) >= 1000 && !Number.isInteger(valor);
    const title = arredondado || curto !== cheio ? valorExato(valor) : undefined;
    return (
        <span className={`tabular-nums whitespace-nowrap ${className}`} title={title}>
            {curto === cheio ? cheio : (
                <>
                    {/* Compacto só com a tabela sem rolagem (xl) e a caixa estreita; fora disso o número inteiro. */}
                    <span className="xl:@max-[1150px]:hidden">{cheio}</span>
                    <span className="hidden xl:@max-[1150px]:inline">{curto}</span>
                </>
            )}
        </span>
    );
};

/** Total da linha: sem "R$", nunca compacto; centavos só abaixo de mil (mesma regra do mês). */
export const TotalDaPlanilha: React.FC<{ valor: number }> = ({ valor }) => {
    const arredondado = Math.abs(valor) >= 1000 && !Number.isInteger(valor);
    return (
        <span className="tabular-nums whitespace-nowrap" title={arredondado ? valorExato(valor) : undefined}>
            {fmt(valor, Math.abs(valor) >= 1000 ? 0 : 2)}
        </span>
    );
};

// Tira o "R$" também de negativos ("-R$ 12,50" e "R$ -12,50" viram "-12,50").
export const semRS = (texto: string) => texto.replace(/^(-?)R\$\s?(-?)/, '$1$2');
