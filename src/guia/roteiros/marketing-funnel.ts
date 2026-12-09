import { RoteiroDaTela } from '../tipos';

export const roteiroDoFunil: RoteiroDaTela = {
    tela: 'marketing-funnel',
    titulo: 'Funil de Marketing',
    passos: [
        {
            alvo: '[data-guia="fun-comparativo"]',
            titulo: 'Os dois funis, lado a lado',
            paraQueServe: 'Mostra o caminho do cliente, do anúncio visto até a venda, em duas colunas: o que aconteceu no ano passado e o que o plano projeta para o ano que vem. Serve para ver em que etapa a empresa perde mais gente.',
            comoPreencher: 'Nesta tela você não digita nada. Todos os números vêm de outras telas. Se um número estiver zerado, falta preencher o dado na origem.',
        },
        {
            alvo: '[data-guia="fun-ano-base"]',
            titulo: 'A coluna do ano passado (Realizado)',
            paraQueServe: 'É o funil real do ano base. Impressões, cliques e leads vêm da Coleta de Dados, na parte de Marketing. As vendas fechadas vêm da Coleta de Dados, na parte Comercial. O investimento em marketing e a receita bruta vêm do resumo do ano base.',
            comoPreencher: 'Para corrigir um número desta coluna, abra a Coleta de Dados e ajuste lá, mês a mês.',
        },
        {
            alvo: '[data-guia="fun-ano-plano"]',
            titulo: 'A coluna do ano do plano (Projetado)',
            paraQueServe: 'É a projeção. O sistema aumenta as impressões pelo crescimento do cenário base e mantém as mesmas taxas do ano passado em cada etapa. Se o cenário base está no modo "Partir da meta", o crescimento é o da meta de receita sobre o ano passado. Nos outros modos, é o percentual de crescimento do cenário somado à Pontuação Estratégica da tela Análise Estratégica.',
            comoPreencher: 'Aqui você não digita. Para mudar a projeção, mude o cenário base em Orçamento e Cenários ou a meta de receita em Metas e Objetivos.',
            exemplo: 'Ano passado com 12.000 impressões e cenário base crescendo 25%: a coluna projetada mostra 15.000 impressões.',
        },
        {
            alvo: '[data-guia="fun-topo"]',
            titulo: 'Topo de Funil',
            paraQueServe: 'Impressões são as vezes em que o seu anúncio ou conteúdo foi visto. Cliques são as vezes em que alguém clicou nele. Logo abaixo aparece o CTR, que é a porcentagem de quem viu e clicou (cliques divididos por impressões).',
            comoPreencher: 'Só leitura. Os números do ano passado saem dos relatórios das plataformas de anúncio, lançados na Coleta de Dados.',
            exemplo: '12.000 impressões e 1.200 cliques dão um CTR de 10%.',
        },
        {
            alvo: '[data-guia="fun-meio"]',
            titulo: 'Meio de Funil',
            paraQueServe: 'Leads gerados são as pessoas que deixaram contato ou pediram orçamento. O custo por lead (CPL) é o investimento em marketing dividido pelo número de leads. A taxa logo abaixo mostra quantos cliques viraram lead.',
            comoPreencher: 'Só leitura. Um custo por lead que sobe muito de um ano para o outro é sinal de que a verba cresceu mais que os leads.',
            exemplo: 'R$ 24.000 de investimento e 120 leads: cada lead custou R$ 200.',
        },
        {
            alvo: '[data-guia="fun-fundo"]',
            titulo: 'Fundo de Funil',
            paraQueServe: 'Vendas fechadas é o número de vendas do ano. O CAC é o custo de aquisição de cliente, ou seja, quanto de marketing a empresa gasta para conseguir cada venda. Na coluna projetada, o CAC é o investimento dividido pelas vendas projetadas. A taxa logo abaixo mostra quantos leads viraram venda.',
            comoPreencher: 'Só leitura. Compare o CAC das duas colunas: se o projetado ficou bem maior, o plano está gastando mais para vender o mesmo.',
        },
        {
            alvo: '[data-guia="fun-resultados"]',
            titulo: 'Resultados',
            paraQueServe: 'Mostra o investimento em marketing e a receita bruta de cada ano. Na coluna projetada, o investimento é a soma da verba dos canais e a receita é a soma da receita esperada dos canais, as duas da aba 1 de Comercial e RH. Se os canais estiverem vazios, o sistema usa os valores do ano passado aumentados pelo crescimento do cenário base.',
            comoPreencher: 'Só leitura. Para mudar o investimento ou a receita projetada, ajuste os canais em Comercial e RH, na aba "1. De onde vêm os clientes". Atenção: quando os canais estão preenchidos, a receita projetada aqui é só a dos canais, que são os clientes novos.',
        },
        {
            alvo: '[data-guia="fun-ia"]',
            titulo: 'Análise do Funil com IA',
            paraQueServe: 'O botão "Analisar Funil & Gerar Recomendações" envia os dois funis para a inteligência artificial. Ela devolve um texto que aponta a etapa em que o funil mais trava e sugere três ações para melhorar.',
            comoPreencher: 'É opcional. O texto que voltar fica gravado neste quadro e substitui a análise anterior. Ele não muda nenhum número do plano.',
        },
    ],
};
