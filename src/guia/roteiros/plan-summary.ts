import { RoteiroDaTela } from '../tipos';

export const roteiroDoResumo: RoteiroDaTela = {
    tela: 'plan-summary',
    titulo: 'Resumo do Plano',
    passos: [
        {
            alvo: '[data-guia="res-cabecalho"]',
            titulo: 'Resumo do Plano',
            paraQueServe: 'Esta tela põe lado a lado o que a empresa fez no ano passado e o que ela planeja para o ano do plano. O cabeçalho diz qual cenário está sendo usado: é o cenário base do orçamento.',
            comoPreencher: 'Aqui você não digita. Se o cenário escrito no cabeçalho não for o que você quer, troque o cenário base em Orçamento e Cenários.',
        },
        {
            alvo: '[data-guia="res-cartoes"]',
            titulo: 'Os sete quadros de comparação',
            paraQueServe: 'Cada quadro mostra o realizado do ano passado, o plano do ano e a variação entre os dois. Receita, EBITDA e margem vêm do cenário base do orçamento. EBITDA é o resultado da operação antes de desgaste dos bens, juros e imposto de renda. Novos clientes, ticket médio (valor médio de cada venda), pessoas no fim do ano e turnover (percentual de pessoas que saem no ano) vêm de Metas e Objetivos.',
            comoPreencher: 'Aqui você não digita. Seta verde é melhora e seta vermelha é piora. No turnover a lógica é invertida: cair é bom. Na margem e no turnover a variação é em pontos percentuais. Para mudar um número, corrija na tela de origem: Coleta de Dados, Metas e Objetivos ou Orçamento e Cenários.',
            exemplo: 'Receita de R$ 2,0 milhões no ano passado e R$ 2,6 milhões no plano: seta verde para cima com 30%.',
        },
        {
            alvo: '[data-guia="res-grafico-financeiro"]',
            titulo: 'Gráfico Financeiro',
            paraQueServe: 'Mostra em barras a receita e o EBITDA. A barra cinza é o realizado do ano passado. A barra laranja é o plano. São os mesmos números dos quadros de cima.',
            comoPreencher: 'Aqui você não digita. Passe o mouse sobre uma barra para ver o valor em reais.',
        },
        {
            alvo: '[data-guia="res-grafico-operacional"]',
            titulo: 'Gráfico Operacional',
            paraQueServe: 'Mostra em barras os novos clientes e o número de pessoas. A barra cinza é o ano passado. A barra azul é a meta do plano.',
            comoPreencher: 'Aqui você não digita. Passe o mouse sobre uma barra para ver o número.',
        },
        {
            alvo: '[data-guia="res-gerar-analise"]',
            titulo: 'Gerar Análise Estratégica Completa',
            paraQueServe: 'Pede à IA para ler os dados do plano, escrever um diagnóstico e propor ações. O texto do diagnóstico fica gravado no plano e aparece no quadro logo abaixo. As ações voltam só como propostas.',
            comoPreencher: 'É um clique e leva alguns segundos. Use quando o plano já estiver preenchido. Atenção: cada clique troca a análise anterior pela nova e limpa da tela as propostas que você ainda não aceitou.',
        },
        {
            alvo: '[data-guia="res-analise"]',
            titulo: 'O texto da análise',
            paraQueServe: 'É onde aparece o diagnóstico escrito pela IA. Antes da primeira análise, o quadro mostra só uma instrução.',
            comoPreencher: 'Aqui você não digita. Leia e use como roteiro de conversa com os sócios. É uma opinião da IA sobre os seus números, não uma conta do sistema.',
        },
        {
            alvo: '[data-guia="res-acoes-sugeridas"]',
            titulo: 'Ações sugeridas pela IA',
            paraQueServe: 'Depois da análise, a IA lista ações para o Plano de Ação. Cada proposta mostra o que fazer, o motivo, o responsável, o prazo e o custo. Nada entra no plano sem o seu clique.',
            comoPreencher: 'Este quadro só aparece depois de gerar a análise. Em cada proposta, clique em "Adicionar ao plano de ação" ou em "Ignorar". "Adicionar todas" grava de uma vez todas as que estão na tela. As ações aceitas vão para a tela Plano de Ação sem ligação com nenhuma meta: abra lá para ligar a um resultado-chave, revisar e pôr o responsável.',
        },
    ],
};
