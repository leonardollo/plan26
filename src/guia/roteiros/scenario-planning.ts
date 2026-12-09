import { RoteiroDaTela } from '../tipos';

const NA_ABA = '[role="tabpanel"]:not([hidden])';

export const roteiroDoOrcamento: RoteiroDaTela = {
    tela: 'scenario-planning',
    titulo: 'Orçamento e Cenários',
    passos: [
        {
            alvo: '[data-guia="orc-comparativo"]',
            titulo: 'Os três cenários, lado a lado',
            paraQueServe: 'Mostra três versões do ano: Otimista, Conservador e Disruptivo. Cada cartão traz a receita, o resultado e a margem daquela versão. Um deles é o cenário base, que é o orçamento que o resto do plano usa.',
            comoPreencher: 'Aqui você não digita. Compare os três e, se quiser trocar o orçamento do ano, clique em "Usar o ... como base" no cartão escolhido.',
        },
        {
            alvo: '[data-guia="orc-abas"]',
            titulo: 'Um cenário por vez',
            paraQueServe: 'Abre um cenário para ver e editar. Os outros dois continuam salvos e calculados, só não aparecem ao mesmo tempo.',
            comoPreencher: 'Clique no nome do cenário que quer abrir. O que tem "(base)" no nome é o orçamento do ano.',
        },
        {
            alvo: `${NA_ABA} [data-guia="orc-modo"]`,
            titulo: 'Modo de projeção',
            paraQueServe: 'Diz de onde saem os números deste cenário. São três jeitos, e cada cenário pode usar um diferente.',
            comoPreencher: '"% Crescimento": o sistema aplica um percentual sobre o ano passado. "Manual": você digita cada linha, mês a mês. "Partir da meta": a receita passa a ser a meta que você definiu em Metas e Objetivos.',
            exemplo: 'Para o orçamento fechar com a sua meta, use "Partir da meta" no cenário base.',
        },
        {
            alvo: `${NA_ABA} [data-guia="orc-tabela"]`,
            titulo: 'A tabela do orçamento',
            paraQueServe: 'É o orçamento do ano, linha por linha e mês por mês: receita, impostos, custos, despesas e o resultado.',
            comoPreencher: 'No modo "% Crescimento" e no "Partir da meta" a tabela é calculada. Se você editar uma célula ou adicionar um custo, o cenário passa para o modo "Manual" e o valor digitado é o que vale.',
            exemplo: 'Vai contratar em julho? Aumente a linha de pessoal de julho em diante.',
        },
        {
            alvo: `${NA_ABA} [data-guia="orc-acoes"]`,
            titulo: 'Gatilhos e ações do cenário',
            paraQueServe: 'Registra o que faz você saber que este cenário está acontecendo (os gatilhos) e o que a empresa faz se ele acontecer (as ações).',
            comoPreencher: 'Escreva um gatilho ou uma ação por linha. O botão de IA só sugere um texto; ele entra no plano depois que você aceitar.',
            exemplo: 'Gatilho: vendas 20% acima da meta por dois meses. Ação: antecipar a contratação de dois vendedores.',
        },
        {
            alvo: '[data-guia="orc-recalcular"]',
            titulo: 'Recalcular todos os cenários',
            paraQueServe: 'Refaz os três cenários com os dados atuais do ano passado. Use depois de corrigir algum número na Coleta de Dados.',
            comoPreencher: 'É um clique, e vale para os três cenários de uma vez. Atenção: ele refaz as contas pelo percentual de crescimento, inclusive no cenário que você editou à mão. Se você digitou valores no modo "Manual", anote antes de clicar.',
        },
    ],
};
