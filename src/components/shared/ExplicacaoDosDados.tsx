import React, { useState } from 'react';

const CHAVE = 'plan:explicacao-dados-recolhida';

const lerRecolhida = (): boolean => {
    try { return localStorage.getItem(CHAVE) === '1'; } catch { return false; }
};

const ITENS: { titulo: string; texto: string }[] = [
    { titulo: 'Receita bruta', texto: 'tudo o que a empresa faturou no mês, antes de tirar imposto ou custo.' },
    { titulo: 'Impostos', texto: 'os que incidem sobre a venda (Simples/DAS, ISS, ICMS, PIS, COFINS). Não entra imposto de renda sobre o lucro nem encargos da folha.' },
    { titulo: 'Custos fixos', texto: 'o que você paga mesmo sem vender nada (folha, aluguel, sistemas, contador).' },
    { titulo: 'Custos variáveis', texto: 'o que sobe e desce com a venda (mercadoria ou custo direto do serviço, comissões, taxa de cartão, frete).' },
    { titulo: 'Resultado', texto: 'o sistema calcula sozinho (receita − impostos − custos). Você não precisa preencher.' },
];

// Aberta na primeira visita; se a pessoa recolher, lembramos para não ocupar a tela de novo.
const ExplicacaoDosDados: React.FC = () => {
    const [aberta, setAberta] = useState(() => !lerRecolhida());

    const alternar = () => {
        const proxima = !aberta;
        setAberta(proxima);
        try { localStorage.setItem(CHAVE, proxima ? '0' : '1'); } catch { /* sem armazenamento: só não lembra */ }
    };

    return (
        <section data-guia="col-fin-explicacao" className="mb-4 rounded-2xl border border-blue-100 bg-blue-50/60 text-sm text-gray-700">
            <button
                type="button"
                onClick={alternar}
                aria-expanded={aberta}
                className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left font-semibold text-blue-900"
            >
                <span>O que é cada coisa?</span>
                <span aria-hidden="true">{aberta ? '▲' : '▼'}</span>
            </button>
            {aberta && (
                <ul className="space-y-1.5 px-4 pb-4">
                    {ITENS.map(i => (
                        <li key={i.titulo}><strong>{i.titulo}:</strong> {i.texto}</li>
                    ))}
                </ul>
            )}
        </section>
    );
};

export default ExplicacaoDosDados;
