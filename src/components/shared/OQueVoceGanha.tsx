import React from 'react';
import { pontosEscritos } from '../../utils/calculos/efeitosNoCenario';
import type { ScoreEstrategico } from '../../utils/calculos/analise';

export type Ferramenta = 'mercado' | 'portfolio' | 'swot' | 'oceanoAzul' | 'bowman';

/**
 * O que cada ferramenta da Análise Estratégica entrega ao aluno e o que o sistema faz com ela. Cada frase confere
 * com o código: `componente` é o nome da parcela em scoreEstrategico (analise.ts); "a análise da IA" é o prompt de
 * generateComprehensiveStrategicAnalysis; "o relatório" é o ReportPreview.
 */
export const O_QUE_CADA_FERRAMENTA_DA: Record<Ferramenta, { ganha: string; usa: string; componente: string }> = {
    mercado: {
        ganha: 'saber se você cresce junto, acima ou abaixo do mercado',
        usa: 'o crescimento do mercado na nota estratégica e na explicação da meta',
        componente: 'Tendência de Mercado',
    },
    portfolio: {
        ganha: 'ver de quais produtos vem o dinheiro e o risco de depender de um só',
        usa: 'a concentração do maior produto na nota e a lista de produtos na análise da IA',
        componente: 'Risco de Portfólio (ABC)',
    },
    swot: {
        ganha: 'forças para apoiar o plano e fraquezas para virar ação',
        usa: 'as notas na nota estratégica e os textos na análise da IA e no relatório',
        componente: 'Análise SWOT',
    },
    oceanoAzul: {
        ganha: 'onde você é igual ao concorrente (briga de preço) e onde pode ser diferente',
        usa: 'as notas na nota e as quatro ações no relatório e na IA',
        componente: 'Oceano Azul (Diferenciação)',
    },
    bowman: {
        ganha: 'se cada produto está caro, barato ou no ponto para o valor que o cliente percebe',
        usa: 'a diferença entre valor e preço na nota e os produtos no relatório e na análise da IA',
        componente: 'Percepção de Valor (Bowman)',
    },
};

/** Pontos que a ferramenta soma (ou tira) da nota hoje: a parcela dela na mesma conta que os cenários usam. */
export const pontosDaFerramenta = (score: ScoreEstrategico | undefined, ferramenta: Ferramenta): number => {
    const parcela = score?.components?.find(c => c.name === O_QUE_CADA_FERRAMENTA_DA[ferramenta].componente);
    return parcela && Number.isFinite(parcela.score) ? parcela.score : 0;
};

export const frasesDosPontos = (pontos: number): string => {
    // Menos de 0,05 não aparece com uma casa: vale zero (mesma regra de LinhaDoEfeito).
    if (Math.abs(pontos) < 0.05) return 'nenhum ponto: hoje ela não muda a nota';
    const escrito = pontosEscritos(Math.abs(pontos));
    return pontos > 0 ? `soma ${escrito} à nota` : `tira ${escrito} da nota`;
};

/** As três linhas fixas de cada ferramenta: o que você ganha, o que o sistema faz e quantos pontos ela dá hoje. */
const OQueVoceGanha: React.FC<{ ferramenta: Ferramenta; score: ScoreEstrategico | undefined }> = ({ ferramenta, score }) => {
    const { ganha, usa } = O_QUE_CADA_FERRAMENTA_DA[ferramenta];
    return (
        <div aria-label="O que você ganha com esta ferramenta" role="note" className="rounded-xl border border-emerald-100 bg-emerald-50/60 p-3 text-sm text-gray-700 space-y-1">
            <p><strong>O que você ganha:</strong> {ganha}.</p>
            <p><strong>O que o sistema faz com isso:</strong> usa {usa}.</p>
            <p><strong>Quantos pontos esta ferramenta dá hoje:</strong> {frasesDosPontos(pontosDaFerramenta(score, ferramenta))}.</p>
        </div>
    );
};

export default OQueVoceGanha;
