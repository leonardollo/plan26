import { RoteiroDaTela } from '../tipos';

export const roteiroDeFecharAMeta: RoteiroDaTela = {
    tela: 'fechar-a-meta',
    titulo: 'Fechar a meta',
    passos: [
        {
            alvo: '[data-guia="fec-quadro"]',
            titulo: 'De onde vem a receita do ano',
            paraQueServe: 'É o quadro que explica a sua meta de receita, parcela por parcela. Ele parte do que a empresa faturou no ano passado e soma o que cada área planejou acrescentar. No fim, compara essa soma com a meta. Este quadro só mostra: nada nele grava nem muda o orçamento.',
            comoPreencher: 'Aqui você não digita. Se aparecer "Falta a meta de receita", defina a meta em Metas e Objetivos primeiro. Se não houver receita do ano passado na Coleta de Dados, o quadro avisa que não tem com o que comparar.',
        },
        {
            alvo: '[data-guia="fec-parcelas"]',
            titulo: 'As parcelas da receita',
            paraQueServe: 'Cada linha é um pedaço da receita do ano. "Mercado" é o quanto você cresce junto com o seu mercado. "Preço" é o efeito do reajuste médio de preço. "Clientes novos" é a receita esperada dos canais de venda. Sem canal preenchido, vale a conta de leads, conversão e ticket da aba Mês a mês de Comercial e RH. "Clientes perdidos" entra com sinal de menos: é a receita que vai embora com quem deixa de comprar. "Produtividade" é o ganho da equipe. A "Soma" junta tudo com a receita do ano passado, e a última linha é a sua meta.',
            comoPreencher: 'Aqui você não digita. Linha com "falta informar" está valendo zero na soma. O link laranja ao lado leva para a tela onde aquele dado é preenchido: Análise Estratégica (mercado), Comercial e RH (canais e equipe) ou Coleta de Dados (clientes perdidos). A linha de preço não tem link: o reajuste se digita nesta tela, quando falta receita, ou no Orçamento e Cenários. A letra miúda cinza de cada linha diz o que aquela parcela faz no orçamento.',
            exemplo: 'Ano passado R$ 1.200.000. Mercado + R$ 48.000. Preço + R$ 72.000. Clientes novos + R$ 162.000. Clientes perdidos − R$ 60.000. Produtividade + R$ 24.000. Soma: R$ 1.446.000.',
        },
        {
            alvo: '[data-guia="fec-veredito"]',
            titulo: 'O veredito: fecha, falta ou passa',
            paraQueServe: 'Diz em uma frase como a soma ficou perto da meta. Verde, "A meta está explicada": a diferença é menor que meio por cento da meta e não há nada a decidir. "Faltam R$ ...": a soma das áreas não chega à meta. "A soma passa da meta": as áreas prometem mais do que a meta pede.',
            comoPreencher: 'Aqui você não digita. Quando falta ou passa, a caixa "Como você quer fechar?" aparece mais abaixo com as opções.',
        },
        {
            alvo: '[data-guia="fec-o-que-muda-no-orcamento"]',
            titulo: 'Como a receita entra no orçamento',
            paraQueServe: 'Lembra de onde o orçamento tira a receita. No cenário em modo "Partir da meta", a receita do orçamento é a própria meta. No modo "% Crescimento", é a receita do ano passado aumentada pelo percentual digitado, pela nota estratégica e pelo bônus de produtividade.',
            comoPreencher: 'Aqui você só lê. O modo de cada cenário se escolhe na tela Orçamento e Cenários.',
        },
        {
            alvo: '[data-guia="fec-comparar"]',
            titulo: 'Outros números do plano, para comparar',
            paraQueServe: 'Mostra dois números de outras telas para você ver se a meta faz sentido. O primeiro é a receita que o cenário base do orçamento projeta. O segundo é a receita que a equipe sustenta: pessoas do ano do plano, vezes o faturamento por pessoa do ano passado, mais o bônus de produtividade.',
            comoPreencher: 'Aqui você não digita. Se algum disser "falta informar", a própria frase conta qual dado falta e em que tela ele fica.',
        },
        {
            alvo: '[data-guia="fec-decisao"]',
            titulo: 'A decisão gravada',
            paraQueServe: 'Aparece depois que você escolhe uma das opções abaixo. Mostra a data, o que foi decidido e o motivo, quando há. Se a meta ou a soma mudarem depois, a caixa fica cinza, vira "Decisão anterior" e a tela pede para você decidir de novo.',
            comoPreencher: 'Aqui você não digita. Para trocar a decisão, escolha outra opção na caixa "Como você quer fechar?".',
        },
        {
            alvo: '[data-guia="fec-opcoes"]',
            titulo: 'Como você quer fechar?',
            paraQueServe: 'É a lista de caminhos para a soma bater com a meta. Só aparece quando falta ou quando passa. Cada opção mostra o antes e o depois, e o sistema não escolhe por você.',
            comoPreencher: 'Leia as opções e escolha uma. Nada muda no plano sem o seu clique num dos botões laranja.',
        },
        {
            alvo: '[data-guia="fec-opcao-meta"]',
            titulo: 'Subir ou baixar a meta',
            paraQueServe: 'Troca a meta de receita pelo valor da soma do quadro. Se a soma passa, a proposta é subir a meta. Se falta, é baixar. Depois do clique, o quadro passa a dizer "A meta está explicada".',
            comoPreencher: 'Confira o valor novo no texto e clique no botão laranja para aceitar. Atenção: ele regrava os 12 meses da Meta de Receita em Metas e Objetivos, repartindo o total como a receita do ano passado. O que você tinha digitado mês a mês é trocado, sem outra confirmação. A decisão fica registrada com a data.',
            exemplo: 'Meta de R$ 1.500.000 e soma de R$ 1.446.000. O botão vira "Baixar a meta para R$ 1.446.000,00".',
        },
        {
            alvo: '[data-guia="fec-mes-a-mes"][open]',
            abrir: '[data-guia="fec-mes-a-mes"] > summary',
            titulo: 'Ver mês a mês',
            paraQueServe: 'Abre uma tabela com a meta de hoje e a meta nova em cada um dos 12 meses. Serve para você ver exatamente o que será gravado antes de aceitar.',
            comoPreencher: 'Clique em "Ver mês a mês" para abrir ou fechar. Abrir a tabela não grava nada.',
        },
        {
            alvo: '[data-guia="fec-opcao-canais"]',
            titulo: 'Baixar a receita esperada dos canais',
            paraQueServe: 'Só aparece quando a soma passa da meta e os canais de venda têm receita esperada. A tabela mostra cada canal com o valor de hoje e o de depois. Todos caem na mesma proporção, até a soma ficar igual à meta.',
            comoPreencher: 'Use se a receita esperada dos canais inclui clientes que já são seus. O certo ali é contar só cliente novo. Ao clicar em "Baixar a receita dos canais", os valores novos são gravados nos canais em Comercial e RH, por cima dos atuais. A decisão fica registrada com a data.',
        },
        {
            alvo: '[data-guia="fec-opcao-de-onde-vem"]',
            titulo: 'Dizer de onde vem o que falta',
            paraQueServe: 'Só aparece quando falta receita para a meta. Lista as parcelas que ainda estão sem número e o link para a tela onde cada uma é informada. Preencher essas parcelas aumenta a soma do quadro.',
            comoPreencher: 'Clique nos links e preencha o que falta nas outras telas. Depois volte aqui e veja se a soma chegou à meta. Se todas as parcelas já têm número, a opção avisa: para fechar, aumente uma delas na tela de origem ou baixe a meta.',
        },
        {
            alvo: '[data-guia="fec-reajuste"]',
            titulo: 'Reajuste médio de preço',
            paraQueServe: 'É quanto, em média, você vai aumentar os seus preços no ano. Ao lado do campo aparece na hora o efeito em R$ na receita. Esse valor preenche a linha "Preço" do quadro. Ele só explica a meta: o reajuste não muda a receita do orçamento. É o mesmo campo que aparece no Orçamento e Cenários, no cenário em modo "Partir da meta".',
            comoPreencher: 'Digite em %, de −100 a 1.000. O valor é gravado quando você sai do campo. Fora desse limite aparece "número fora do limite" e nada é gravado. Apagar o campo deixa a parcela de preço sem dado.',
            exemplo: 'Receita do ano passado de R$ 1.200.000 com reajuste de 6 dá + R$ 72.000 na receita.',
        },
        {
            alvo: '[data-guia="fec-opcao-manter"]',
            titulo: 'Deixar como está',
            paraQueServe: 'Serve para quando você sabe da diferença e decide conviver com ela. A meta e os números não mudam. Fica gravado no plano que a decisão foi consciente, com a data e o seu motivo.',
            comoPreencher: 'Escreva o motivo em até 300 caracteres. É obrigatório: o botão "Gravar a decisão" só acende com o motivo preenchido. Enquanto a meta e a soma não mudarem, a tela mostra a decisão em verde no alto.',
            exemplo: 'Motivo: "A meta foi definida pelos sócios e a diferença virá de um contrato novo em negociação."',
        },
    ],
};
