import { RoteiroDaTela } from '../tipos';

// As abas desta tela são botões comuns marcados com data-guia-abre: o guia só troca de aba, nunca grava.
const ABA_1 = '[data-guia="fin-aba-investimentos"]';
const ABA_DRE = '[data-guia="fin-aba-dre"]';
const ABA_DFC = '[data-guia="fin-aba-dfc"]';
const ABA_BP = '[data-guia="fin-aba-bp"]';

export const roteiroDoFinanceiro: RoteiroDaTela = {
    tela: 'financial-planning',
    titulo: 'Planejamento Financeiro',
    passos: [
        {
            alvo: '[data-guia="fin-cenario"]',
            titulo: 'Cenário usado na conta',
            paraQueServe: 'Diz qual dos três cenários do orçamento alimenta esta tela: Conservador, Otimista ou Disruptivo. A receita, os custos e as despesas das tabelas abaixo vêm dele.',
            comoPreencher: 'Escolha na lista. Atenção: trocar aqui troca o cenário base do plano inteiro, o mesmo que você escolhe em Orçamento e Cenários. O Resumo do Plano e os relatórios passam a usar o cenário escolhido.',
        },
        {
            alvo: '[data-guia="fin-atualizar"]',
            titulo: 'Atualizar o planejamento financeiro',
            paraQueServe: 'Refaz as três tabelas (resultado, fluxo de caixa e balanço) com o cenário escolhido, os impostos e o que você digitou na aba 1. O resultado da conta fica gravado no plano e é o que os relatórios mostram.',
            comoPreencher: 'É um clique. Ele não apaga nem muda nada do que você digitou: só refaz as contas. O sistema já refaz sozinho quando você muda um número. Se aparecer o aviso amarelo "Estes números são de antes da sua última mudança", clique aqui.',
        },
        {
            alvo: '[data-guia="fin-cartoes"]',
            titulo: 'Os quatro números do ano',
            paraQueServe: 'Resumem o ano em quatro quadros. "Sobra no ano" é o lucro líquido, o que fica depois de todos os custos, juros e impostos. "Caixa no fim do ano" é o dinheiro na conta em dezembro. "Menor caixa do ano" mostra o mês mais apertado. "Dívida no fim do ano" é o que ainda resta de empréstimos em dezembro.',
            comoPreencher: 'Aqui você não digita. Um traço no lugar do número quer dizer que a conta ainda não foi feita. Se o caixa ficar negativo em algum mês, aparece um aviso vermelho logo abaixo com o mês e o valor que falta.',
            exemplo: 'Lucro de R$ 300 mil no ano e menor caixa de R$ 5 mil em março: a empresa dá lucro, mas março pede atenção.',
        },
        {
            alvo: '[data-guia="fin-avisos"]',
            titulo: 'O que pode deixar o caixa diferente do real',
            paraQueServe: 'Lista o que você ainda não informou e que pode fazer o caixa mostrado ficar diferente do caixa de verdade: saldo a receber e a pagar, mês em que os impostos saem, retirada dos sócios, dívida de longo prazo e verba de marketing.',
            comoPreencher: 'Leia cada linha. As que têm "Informar na aba 1" levam para a aba onde você digita. Quando o ponto é resolvido, a linha some. Os avisos não mudam nenhum número sozinhos.',
        },
        {
            alvo: '[data-guia="fin-como-ler"]',
            titulo: 'Como ler',
            paraQueServe: 'Explica em três frases a diferença entre as três tabelas. O resultado diz se sobra dinheiro. O fluxo de caixa diz quando o dinheiro entra e sai. O balanço diz o que a empresa tem e deve.',
        },
        {
            alvo: '[data-guia="fin-abas"]',
            titulo: 'As quatro abas',
            paraQueServe: 'A tela tem quatro abas, na ordem de uso. Na aba 1 você digita o que vai acontecer no ano. As abas 2, 3 e 4 são tabelas calculadas, só para ler.',
            comoPreencher: 'Comece pela aba 1. Depois leia o Resultado, o Fluxo de caixa e o Balanço, nessa ordem.',
        },
        {
            alvo: '[data-guia="fin-inv-investimentos"]',
            abrir: ABA_1,
            titulo: 'Investimentos do ano',
            paraQueServe: 'É a lista do que a empresa vai comprar para durar: máquina, equipamento, veículo, reforma. O valor sai do caixa no mês da compra. No resultado ele pesa aos poucos, como desgaste (depreciação), a partir do mês seguinte. As ações do Plano de Ação que você levou para os investimentos aparecem aqui.',
            comoPreencher: 'Clique em "Adicionar investimento" e preencha a linha: descrição, valor total em R$, mês da compra e vida útil em anos (quanto tempo o bem dura). Sem vida útil, o sistema usa 5 anos. Linha sem valor não entra na conta. Cuidado com o "×" no fim da linha: ele apaga na hora, sem perguntar.',
            exemplo: 'Máquina de R$ 60.000,00 comprada em março, vida útil de 5 anos: saem R$ 60 mil do caixa em março e R$ 1.000,00 por mês do resultado a partir de abril.',
        },
        {
            alvo: '[data-guia="fin-inv-emprestimos"]',
            abrir: ABA_1,
            titulo: 'Empréstimos novos',
            paraQueServe: 'É o dinheiro que a empresa vai pegar emprestado durante o ano. O valor entra no caixa no mês de entrada. A primeira parcela sai no mês seguinte. Os juros diminuem o lucro e o resto da parcela diminui a dívida.',
            comoPreencher: 'Clique em "Adicionar empréstimo" e preencha: descrição, valor em R$, mês em que o dinheiro entra, juros ao mês em % e número de parcelas. A coluna "Parcela" é calculada com parcelas iguais. Sem o número de parcelas, a linha não entra na conta. Os números estão no contrato ou na proposta do banco. O "×" apaga a linha na hora.',
            exemplo: 'R$ 100.000,00 em janeiro, juros de 2% ao mês, 24 parcelas: parcela de cerca de R$ 5.287,00 a partir de fevereiro.',
        },
        {
            alvo: '[data-guia="fin-inv-aportes"]',
            abrir: ABA_1,
            titulo: 'Aportes de sócios',
            paraQueServe: 'É o dinheiro que os sócios vão colocar na empresa no ano. Entra no caixa no mês escolhido e aumenta o patrimônio no balanço. Não é venda, então não entra no resultado.',
            comoPreencher: 'Clique em "Adicionar aporte" e preencha a descrição, o valor em R$ e o mês. Se não vai haver aporte, deixe a lista vazia. O "×" apaga a linha na hora.',
        },
        {
            alvo: '[data-guia="fin-inv-divida"]',
            abrir: ABA_1,
            titulo: 'Dívida atual',
            paraQueServe: 'Mostra a dívida que a empresa já tinha no fim do ano passado. A de curto prazo é paga em 12 partes iguais ao longo do ano. A de longo prazo fica parada. Os juros das duas entram no resultado todo mês.',
            comoPreencher: 'Os valores de curto e de longo prazo vêm da Coleta de Dados e não se editam aqui. Você digita só os juros médios ao mês, em %. Tire dos contratos ou pergunte ao banco. Vazio conta como zero de juros.',
            exemplo: 'Dívida de R$ 200.000,00 com juros de 1,5% ao mês: cerca de R$ 3.000,00 de juros em janeiro.',
        },
        {
            alvo: '[data-guia="fin-inv-retirada"]',
            abrir: ABA_1,
            titulo: 'Retirada de lucros dos sócios',
            paraQueServe: 'É quanto os sócios tiram de lucro da empresa por mês. Sai do caixa todo mês, de janeiro a dezembro. Não entra no resultado, porque não é despesa da empresa.',
            comoPreencher: 'Digite o valor por mês, em R$, somando todos os sócios. Olhe no extrato quanto os sócios tiraram por mês no ano passado. Se ninguém retira lucro, deixe em zero.',
            exemplo: 'Dois sócios que tiram R$ 8.000,00 cada: digite R$ 16.000,00.',
        },
        {
            alvo: '[data-guia="fin-inv-saldos"]',
            abrir: ABA_1,
            titulo: 'A receber e a pagar em 31/12',
            paraQueServe: 'É o que os clientes ainda deviam à empresa e o que a empresa ainda devia aos fornecedores no último dia do ano passado. Muda o caixa dos primeiros meses. Não muda o lucro.',
            comoPreencher: 'É opcional. Digite os dois saldos em R$, tirados do contas a receber e do contas a pagar do seu sistema ou do contador. Se deixar vazio, o sistema usa uma estimativa feita pelos prazos médios. O valor da estimativa aparece embaixo de cada campo.',
        },
        {
            alvo: '[data-guia="fin-inv-saldos-por-mes"]',
            abrir: ABA_1,
            titulo: 'Em que mês esse saldo entra ou sai',
            paraQueServe: 'Distribui o saldo de 31/12 pelos meses em que o cliente vai pagar, ou em que você vai pagar o fornecedor. Sem isso, o sistema considera tudo em janeiro.',
            comoPreencher: 'Este quadro só aparece depois que você informa um saldo maior que zero no campo de cima. É opcional. Digite em cada mês a parte do saldo que entra ou sai, em R$. O que você não puser em mês nenhum fica em janeiro. Se a soma passar do saldo, a tela avisa e o que passa não entra na conta.',
            exemplo: 'Saldo a receber de R$ 90.000,00: R$ 50 mil em janeiro, R$ 30 mil em fevereiro e R$ 10 mil em março.',
        },
        {
            alvo: '[data-guia="fin-inv-impostos"]',
            abrir: ABA_1,
            titulo: 'Quando os impostos saem do caixa',
            paraQueServe: 'Diz em que mês o dinheiro dos impostos sai da conta. Não muda o lucro. Muda só o mês em que o caixa diminui.',
            comoPreencher: 'Marque a caixa se você paga os impostos da venda no mês seguinte, e o imposto de renda no mês depois de cada trimestre. Sem marcar, o sistema tira o imposto do caixa no mesmo mês da venda. Na dúvida, pergunte ao contador a data das guias.',
        },
        {
            alvo: '[data-guia="fin-inv-prazos"]',
            abrir: ABA_1,
            titulo: 'Prazos do capital de giro',
            paraQueServe: 'São três prazos, em dias: quanto tempo o cliente leva para pagar, quanto tempo a mercadoria fica no estoque e quanto tempo você tem para pagar o fornecedor. Com eles o sistema calcula quanto dinheiro fica preso fora do caixa a cada mês.',
            comoPreencher: 'Digite cada prazo em dias. Zero quer dizer à vista, ou sem estoque. É o mesmo número da Coleta de Dados: mudar aqui muda lá. Use a média do que acontece de verdade, tirada do financeiro.',
            exemplo: 'Vende no boleto de 30 dias, guarda estoque por 45 dias e paga o fornecedor em 28 dias: 30, 45 e 28.',
        },
        {
            alvo: '[data-guia="fin-ver"]',
            abrir: ABA_DRE,
            titulo: 'Ver: mês a mês, por trimestre ou só o ano',
            paraQueServe: 'Muda as colunas das três tabelas. Não muda nenhum número.',
            comoPreencher: 'Escolha "mês a mês" para ver os 12 meses, "por trimestre" para ver quatro colunas ou "só o ano" para ver apenas o total. No celular, "só o ano" cabe melhor na tela.',
        },
        {
            alvo: '[data-guia="fin-dre"]',
            abrir: ABA_DRE,
            titulo: 'Resultado (DRE)',
            paraQueServe: 'DRE é a tabela que mostra se a operação dá lucro ou prejuízo. Ela começa na receita e vai tirando impostos, custos, despesas, desgaste dos bens e juros, até chegar ao lucro líquido. EBITDA é o resultado da operação antes do desgaste, dos juros e do imposto de renda.',
            comoPreencher: 'Aqui você não digita. Embaixo do nome de cada linha está escrito de onde vem o número. As linhas com fundo azul são os subtotais. Valor negativo aparece em vermelho. Para mudar a receita ou um custo, volte a Orçamento e Cenários.',
        },
        {
            alvo: '[data-guia="fin-dfc"]',
            abrir: ABA_DFC,
            titulo: 'Fluxo de caixa (DFC)',
            paraQueServe: 'DFC é a tabela que mostra quando o dinheiro entra e sai da conta. Ela parte do lucro e acerta o que não é dinheiro na hora: prazo de clientes, estoque, fornecedores, compras de bens, empréstimos, aportes e retiradas. A última linha é o caixa no fim de cada mês.',
            comoPreencher: 'Aqui você não digita. Olhe a linha "Caixa no fim do mês": ela não pode ficar negativa. Quando o caixa diminui em algum mês, aparece embaixo da tabela o quadro "Meses em que o caixa diminui", com o item que mais pesou.',
        },
        {
            alvo: '[data-guia="fin-bp"]',
            abrir: ABA_BP,
            titulo: 'Balanço (BP)',
            paraQueServe: 'O balanço é uma foto do que a empresa tem (ativos) e do que ela deve (passivo), mês a mês. A diferença entre os dois é o patrimônio líquido, a parte que é dos sócios. A coluna de destaque mostra o saldo de dezembro, não uma soma.',
            comoPreencher: 'Aqui você não digita. A última linha, "Conferência", tem de dar zero. Se aparecer o aviso vermelho "O balanço não fecha", avise o suporte.',
        },
    ],
};
