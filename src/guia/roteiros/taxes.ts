import { RoteiroDaTela } from '../tipos';

// As três abas da tela são botões comuns: o guia só as abre porque levam `data-guia-abre`.
const ABA_SEUS_IMPOSTOS = '[data-guia="imp-aba-config"]';
const ABA_REFORMA = '[data-guia="imp-aba-reforma"]';
const ABA_ANALISE = '[data-guia="imp-aba-sugestao"]';
// A caixa "5. Detalhes" fechada mantém os campos no HTML, mas sem desenhar: o ponto só vale com ela aberta.
const NOS_DETALHES = 'details[open]';
const ABRIR_DETALHES = '[data-guia="imp-detalhes-abrir"]';

export const roteiroDosImpostos: RoteiroDaTela = {
    tela: 'taxes',
    titulo: 'Impostos',
    passos: [
        {
            alvo: '[data-guia="imp-abas"]',
            titulo: 'As três abas da tela',
            paraQueServe: 'A tela tem três partes. "Seus impostos" é onde você preenche, e é o que o plano usa nas contas. "Reforma tributária" é um texto de consulta com um simulador. "Análise da IA" pede um parecer escrito à inteligência artificial.',
            comoPreencher: 'Comece por "Seus impostos". As outras duas abas não gravam nada no plano.',
        },
        {
            alvo: '[data-guia="imp-regime"]',
            abrir: ABA_SEUS_IMPOSTOS,
            titulo: '1. Regime Tributário Atual',
            paraQueServe: 'Diz em qual regime a empresa paga imposto hoje. É ele que decide como o imposto de renda e a contribuição social da empresa (IRPJ e CSLL) entram no resultado do plano. No Simples Nacional eles já estão dentro da guia única. No Lucro Presumido são um percentual da receita. No Lucro Real o sistema calcula sobre o lucro do orçamento.',
            comoPreencher: 'Escolha uma das três opções: Simples Nacional, Lucro Presumido ou Lucro Real. Se não souber, pergunte ao contador ou veja na guia de imposto que a empresa paga. Plano sem regime escolhido é tratado como Simples Nacional.',
            exemplo: 'Empresa que paga todo mês uma guia só, chamada DAS: Simples Nacional.',
        },
        {
            alvo: '[data-guia="imp-anexo"]',
            abrir: ABA_SEUS_IMPOSTOS,
            titulo: 'Anexo do Simples',
            paraQueServe: 'O Simples tem cinco tabelas, chamadas anexos, uma para cada tipo de atividade. O sistema usa o anexo para calcular o percentual pela tabela do Simples, no item 4, e para comparar os regimes logo abaixo.',
            comoPreencher: 'Escolha de Anexo I a Anexo V. O contador sabe qual é o da sua empresa. Se a empresa não está no Simples, o campo serve só para a comparação entre os regimes. Sem o anexo, a conta do Simples fica sem número e a tela avisa que ele falta.',
            exemplo: 'Loja que vende mercadoria costuma estar no Anexo I. Confirme com o contador.',
        },
        {
            alvo: '[data-guia="imp-o-que-e-cada-regime"]',
            abrir: ABA_SEUS_IMPOSTOS,
            titulo: 'O que é cada regime',
            paraQueServe: 'São três cartões de explicação, um por regime. Cada um diz o que é, quem pode entrar, sobre o que o imposto é cobrado e quando costuma valer a pena.',
            comoPreencher: 'Aqui você não digita. Leia para conversar com o contador sabendo do que se trata.',
        },
        {
            alvo: '[data-guia="imp-quanto-daria"]',
            abrir: ABA_SEUS_IMPOSTOS,
            titulo: 'Quanto daria em cada um, com os seus números',
            paraQueServe: 'Estima quanto de imposto a empresa pagaria no ano em cada regime, em reais e em percentual, sobre a meta de receita do ano do plano. O cartão do regime atual fica destacado e usa os números que o plano já usa. Os outros usam a tabela do Simples e os percentuais da caixa Detalhes. No Lucro Real, o imposto de renda sai do lucro do cenário base do orçamento.',
            comoPreencher: 'Aqui você não digita. Quando falta um dado, o cartão diz qual é e mostra um atalho para o lugar certo: a meta de receita, o anexo, os Detalhes ou os cenários. É uma estimativa. Confirme com o contador antes de mudar de regime.',
        },
        {
            alvo: '[data-guia="imp-aliquota"]',
            abrir: ABA_SEUS_IMPOSTOS,
            titulo: '2. Imposto sobre a venda (%)',
            paraQueServe: 'É o número principal da tela: quanto de imposto a empresa paga sobre cada R$ 100 que vende. Com ele preenchido, é esse percentual que o orçamento e o resultado do plano descontam da receita. Se ficar em branco, o plano usa os campos da caixa Detalhes: o percentual do Simples ou a soma dos impostos separados.',
            comoPreencher: 'Digite o percentual, sem o sinal de %. No Simples, é o percentual da guia única sobre o faturamento. No Lucro Real, não inclua IRPJ e CSLL, porque o sistema calcula os dois sobre o lucro. No Lucro Presumido, a tela pergunta logo abaixo se o número já inclui os dois. Não sabe o número? Use um dos quatro jeitos do item 4. Acima de 40% a tela avisa que é raro. Ao mudar esse número, se a linha de impostos do ano passado na Coleta de Dados estiver vazia, o sistema preenche a linha com a receita vezes o percentual. Se já houver valor digitado lá, ele não mexe.',
            exemplo: 'A empresa vendeu R$ 100.000 no mês e pagou R$ 8.000 de imposto sobre a venda: digite 8.',
        },
        {
            alvo: '[data-guia="imp-conta-no-campo"]',
            abrir: ABA_SEUS_IMPOSTOS,
            titulo: 'A conferência do sistema, ao lado do seu número',
            paraQueServe: 'O sistema refaz a conta pelas regras do ano do plano e compara com o percentual que o plano está usando. Faixa verde: os dois batem. Faixa amarela: a diferença passa de meio ponto, e a tela mostra a conta do sistema. Se a conta não fecha, ela diz o que falta informar.',
            comoPreencher: 'Você só lê. Na faixa amarela aparece o botão "Trocar para ...%". Ele grava o percentual do sistema no campo acima e apaga o que estava lá. Fora do Simples, ele também marca "Não" na pergunta do imposto de renda, para o IRPJ e a CSLL serem descontados à parte. Se o cenário base do orçamento estiver no modo manual, o botão fica desligado e a tela manda mudar o imposto em Orçamento e Cenários.',
        },
        {
            alvo: '[data-guia="imp-pergunta-ir"]',
            abrir: ABA_SEUS_IMPOSTOS,
            titulo: 'Esse percentual já inclui o imposto de renda? (só no Lucro Presumido)',
            paraQueServe: 'Esta pergunta só aparece no Lucro Presumido, com o percentual do item 2 preenchido. Ela evita que o plano desconte o imposto de renda e a contribuição social (IRPJ e CSLL) duas vezes, ou nenhuma. Com "Sim", o plano não desconta nada à parte. Com "Não", o plano desconta o IRPJ e a CSLL à parte, todo mês, como um percentual da receita.',
            comoPreencher: 'Marque "Sim" se o percentual do item 2 é tudo o que a empresa paga, com o imposto de renda dentro. Marque "Não" se ele é só o imposto da nota. Plano antigo, que nunca respondeu, é tratado como "Sim". Se o levantamento da empresa trouxe IRPJ e CSLL pagos à parte, aparece um quadro azul com o botão "Usar ...%". Esse botão marca "Não", grava o total no campo IRPJ e deixa a CSLL em zero.',
            exemplo: 'A empresa paga 8% na nota e, a cada trimestre, uma guia separada de imposto de renda: marque "Não".',
        },
        {
            alvo: '[data-guia="imp-irpj-csll"]',
            abrir: ABA_SEUS_IMPOSTOS,
            titulo: 'IRPJ e CSLL (% sobre a receita)',
            paraQueServe: 'Aparecem quando a resposta acima é "Não". São o imposto de renda (IRPJ) e a contribuição social (CSLL) do Lucro Presumido, escritos como percentual da receita. O plano soma os dois e desconta esse percentual da receita de cada mês, no resultado.',
            comoPreencher: 'Digite cada percentual, sem o sinal de %. Peça ao contador, ou use o botão "Calcular pela regra do governo" logo abaixo. Se os dois ficarem em zero, o imposto de renda sai zerado no resultado, e a tela avisa. São os mesmos campos IRPJ e CSLL da caixa Detalhes.',
            exemplo: 'Empresa de serviços que fatura R$ 1.200.000 no ano: IRPJ de 6 e CSLL de 2,88.',
        },
        {
            alvo: '[data-guia="imp-regra-do-governo"]',
            abrir: [ABA_SEUS_IMPOSTOS, '[data-guia="imp-regra-abrir"]'],
            titulo: 'Calcular pela regra do governo',
            paraQueServe: 'Abre a conta do IRPJ e da CSLL do Lucro Presumido feita pela lei, sobre a meta de receita do ano do plano. O governo supõe que uma parte da receita é lucro (32% em serviços) e cobra 15% de IRPJ, mais 10% sobre o que passa de R$ 240.000 no ano, e 9% de CSLL. A tela mostra duas contas: pela lei em vigor e pelo projeto que aguarda sanção. Elas só se diferenciam para quem fatura mais de R$ 5.000.000 no ano.',
            comoPreencher: 'Escolha a atividade: "Serviços" ou "Comércio e indústria". Confira a conta linha por linha. O botão "Usar IRPJ ...% e CSLL ...%" grava os dois percentuais nos campos acima e apaga o que estava lá. Só uma opção vale. A que está gravada aparece com a etiqueta "Em uso no seu plano". Sem meta de receita, a conta não aparece, e a tela pede para definir a meta em Metas.',
            exemplo: 'Serviços com meta de R$ 1.200.000: o lucro suposto é R$ 384.000. IRPJ de R$ 57.600, adicional de R$ 14.400 e CSLL de R$ 34.560. Total de R$ 106.560, que é 8,88% da receita.',
        },
        {
            alvo: '[data-guia="imp-quanto-da-no-ano"]',
            abrir: ABA_SEUS_IMPOSTOS,
            titulo: '3. Quanto isso dá no ano',
            paraQueServe: 'Transforma os percentuais em dinheiro. Mostra o imposto sobre a venda, o imposto de renda e o total, por ano e por mês. Se o orçamento do ano já existe, o valor é o que o cenário base está descontando. Se ainda não existe, é a meta de receita vezes o percentual.',
            comoPreencher: 'Aqui você não digita. Se a meta de receita ainda não foi definida, a tela pede para ir em Metas. No Lucro Real, o imposto de renda só aparece em reais depois que os cenários do orçamento estiverem montados. Se houver imposto digitado à mão no cenário, a tela mostra a diferença entre os dois valores.',
            exemplo: 'Meta de R$ 1.200.000 no ano com 8% de imposto: R$ 96.000 por ano, R$ 8.000 por mês.',
        },
        {
            alvo: '[data-guia="imp-resumo"]',
            abrir: ABA_SEUS_IMPOSTOS,
            titulo: 'Resumo do Impacto Tributário',
            paraQueServe: 'Quatro números de conferência. O total de impostos sobre a receita no ano do plano, em percentual. A receita bruta do ano passado, que vem da Coleta de Dados. O imposto estimado sobre essa receita. E quanto sobra de receita depois do imposto.',
            comoPreencher: 'Aqui você não digita. Se a receita do ano passado estiver zerada, lance a receita na Coleta de Dados. O aviso verde fala do preenchimento automático da Coleta: ele só acontece quando a linha de impostos de lá está vazia. Para refazer uma linha já preenchida, use o botão "Calcular" da própria Coleta.',
        },
        {
            alvo: '[data-guia="imp-ia"]',
            abrir: ABA_SEUS_IMPOSTOS,
            titulo: '4. Com ajuda da IA',
            paraQueServe: 'É o primeiro dos quatro jeitos de chegar ao percentual quando você não sabe o número. O botão "Preencher com a ajuda da IA" pede à inteligência artificial uma sugestão de regime, anexo e percentuais. Ela pesquisa as regras do ano do plano e usa o CNPJ, o perfil da empresa, o regime, a receita, a meta, a folha e os impostos pagos que já estão no plano.',
            comoPreencher: 'O botão chama a IA, mas não grava nada: a resposta aparece num quadro logo abaixo, para você aceitar linha por linha. Precisa da chave de IA cadastrada em Configurações. A resposta costuma levar de 1 a 3 minutos, e depois de 4 minutos a tela desiste e pede para tentar de novo. O outro botão, "Pedir ajuda à IA", só leva para a aba "Análise da IA".',
        },
        {
            alvo: '[data-guia="imp-sugestao-da-ia"]',
            abrir: ABA_SEUS_IMPOSTOS,
            titulo: 'Sugestão da IA',
            paraQueServe: 'Este quadro só aparece depois que a IA responde. Cada linha mostra o valor de hoje e o valor sugerido, com a explicação e a conta. No percentual, o sistema confere a sugestão com o que a empresa pagou no ano passado e avisa quando a diferença passa de 3 pontos. O quadro também traz o que muda no ano e perguntas para levar ao contador.',
            comoPreencher: '"Usar" grava só aquela linha no plano e apaga o valor de antes. "Ignorar" tira a linha da tela sem gravar. "Usar todos" grava de uma vez todas as linhas que ainda não foram usadas. No Lucro Presumido, o percentual só entra se a IA disse se o imposto de renda está dentro dele, e essa resposta é gravada junto. Confira com o contador antes de aceitar.',
        },
        {
            alvo: '[data-guia="imp-pelos-numeros"]',
            abrir: ABA_SEUS_IMPOSTOS,
            titulo: 'Pelos números do ano passado',
            paraQueServe: 'Segundo jeito: o sistema divide os impostos pela receita que você lançou na Coleta de Dados do ano passado. Só entram os meses que têm receita e imposto lançados.',
            comoPreencher: 'O botão "Usar ...%" grava o resultado no campo do item 2, arredondado para o meio ponto mais próximo, e apaga o que estava lá. Ele fica desligado quando falta receita ou imposto na Coleta, ou quando a linha de impostos de lá foi preenchida pelo próprio sistema, porque aí ela não confere nada. No Lucro Presumido com IRPJ e CSLL preenchidos, aparece um segundo botão que grava a soma de tudo e marca "Sim" na pergunta do imposto de renda.',
            exemplo: 'R$ 96.000 de impostos sobre R$ 1.200.000 de receita: 8%.',
        },
        {
            alvo: '[data-guia="imp-tabela-do-simples"]',
            abrir: ABA_SEUS_IMPOSTOS,
            titulo: 'Pela tabela do Simples',
            paraQueServe: 'Terceiro jeito, só para quem está no Simples Nacional. O sistema acha a faixa da tabela pelo anexo escolhido no item 1 e pelo faturamento, e mostra a conta do percentual. Fora do Simples o cartão só avisa que a tabela não vale.',
            comoPreencher: 'Confira o campo "Faturamento dos últimos 12 meses", em reais. Ele já vem com a receita do ano passado da Coleta, e você pode corrigir. Esse valor serve só para esta conta e não é gravado no plano. O botão "Usar ...%" grava o percentual no campo do item 2, arredondado para o meio ponto, e apaga o que estava lá. Acima do limite do Simples a tela manda falar com o contador.',
            exemplo: 'Anexo III com R$ 1.200.000 de faturamento nos últimos 12 meses: a tela mostra a faixa, a conta e o percentual.',
        },
        {
            alvo: '[data-guia="imp-conta-do-sistema"]',
            abrir: ABA_SEUS_IMPOSTOS,
            titulo: 'Pela regra do governo (conta do sistema)',
            // ano-real:início — datas da reforma tributária, que são do calendário e não do plano
            paraQueServe: 'Quarto jeito: o sistema monta o imposto do ano do plano parcela por parcela, sem IA, e mostra de onde veio cada número. No Simples é a tabela do anexo sobre a meta de receita. Fora do Simples é o imposto sobre a venda mais o IRPJ e a CSLL. O imposto sobre a venda soma o ISS (imposto municipal sobre serviços) ou o ICMS (imposto estadual sobre mercadorias) com a CBS, a contribuição federal que substitui o PIS e a COFINS a partir de 2027.',
            // ano-real:fim
            comoPreencher: 'Fora do Simples, escolha a atividade: "Serviços" ou "Comércio e indústria". Quando falta um dado, aparece um campo para digitar na hora, como o ISS da sua cidade, em %. Esse campo grava direto no plano. A caixa "Não pago ISS nem ICMS" também grava. Os botões "Usar" gravam e apagam o valor de antes: o do imposto sobre a venda grava o percentual do item 2 e marca "Não" na pergunta do imposto de renda, e o do IRPJ e CSLL grava os dois percentuais. Com o cenário base do orçamento em modo manual, o botão do imposto sobre a venda fica desligado.',
            exemplo: 'Serviços com ISS de 5% na sua cidade: digite 5 no campo "ISS da sua cidade (%)".',
        },
        {
            alvo: '[data-guia="imp-por-produto"]',
            abrir: ABA_SEUS_IMPOSTOS,
            titulo: 'Imposto por produto ou serviço',
            paraQueServe: 'Serve quando o imposto não é igual para tudo o que a empresa vende: um produto paga mais que outro, uma parte da venda não paga imposto, ou a empresa do Simples vende coisas de anexos diferentes. O sistema calcula o imposto de cada linha e faz a média pelo peso de cada uma na receita.',
            comoPreencher: 'Clique em "Acrescentar produto ou serviço", ou traga os produtos da Coleta de Dados. Em cada linha, digite a receita do ano. Em "Quanto dessa receita paga imposto", deixe vazio se paga sobre tudo, ou digite 0 se não paga nada. No Simples, escolha o anexo da linha. Se souber o percentual certo, digite em "Imposto (%)": ele vale mais que o anexo. Quando todas as linhas estiverem completas, aparece a média. Ela só entra no plano quando você clica em "Usar ...%". O plano usa esse percentual igual nos doze meses.',
            exemplo: 'Loja com R$ 800.000 no Anexo I e manutenção com R$ 400.000 no Anexo III: 8,83% e 13,03%, média de 10,23%.',
        },
        {
            alvo: '[data-guia="imp-detalhes"]',
            abrir: ABA_SEUS_IMPOSTOS,
            titulo: '5. Detalhes (opcional)',
            paraQueServe: 'Caixa que abre e fecha, com os impostos separados, os encargos da folha e os valores pagos. Se o percentual do item 2 está preenchido, é ele que vale e os impostos daqui não mudam a conta. Eles só entram quando o item 2 está vazio. A exceção é o IRPJ e a CSLL do Lucro Presumido, quando você respondeu "Não" na pergunta do imposto de renda.',
            comoPreencher: 'Clique no título para abrir ou fechar. Preencher é opcional. A caixa já abre sozinha quando há número aqui dentro que as contas usam.',
        },
        {
            alvo: `${NOS_DETALHES} [data-guia="imp-det-impostos"]`,
            abrir: [ABA_SEUS_IMPOSTOS, ABRIR_DETALHES],
            titulo: 'Impostos sobre Faturamento',
            // ano-real:início — datas da reforma tributária, que são do calendário e não do plano
            paraQueServe: 'Para quem prefere informar imposto por imposto em vez de um número só. No Simples há um campo, o percentual da guia única. Fora do Simples aparecem ISS, ICMS, PIS e COFINS (as duas contribuições federais sobre a venda), IRPJ e CSLL. Em plano de 2027 em diante aparece também a CBS, que substitui o PIS e a COFINS. Com o item 2 vazio, o plano soma estes campos para achar o imposto sobre a venda.',
            // ano-real:fim
            comoPreencher: 'Digite cada percentual sobre a receita, sem o sinal de %. Pegue os números com o contador. O que não se aplica fica em zero. A CBS em branco usa a sugestão do sistema: 11,3% sobre a parte da receita que não é custo variável. No Lucro Real, os campos IRPJ e CSLL não entram na conta, porque o sistema calcula os dois sobre o lucro.',
            exemplo: 'Prestadora de serviços no Lucro Presumido: ISS 5, PIS 0,65, COFINS 3.',
        },
        {
            alvo: `${NOS_DETALHES} [data-guia="imp-det-encargos"]`,
            abrir: [ABA_SEUS_IMPOSTOS, ABRIR_DETALHES],
            titulo: 'Encargos sobre Folha',
            paraQueServe: 'Guarda, para sua consulta, os encargos que a empresa paga sobre os salários: INSS Patronal, FGTS e RAT + Terceiros. Eles não entram em nenhuma conta do plano. A folha lançada na Coleta de Dados já deve vir com os encargos.',
            comoPreencher: 'Digite cada percentual sobre a folha, sem o sinal de %. O campo "Total Encargos Folha" é a soma dos três, e o sistema calcula sozinho. Preencher é opcional.',
            exemplo: 'INSS Patronal 20, FGTS 8, RAT + Terceiros 5. Total: 33.',
        },
        {
            alvo: `${NOS_DETALHES} [data-guia="imp-det-pagos"]`,
            abrir: [ABA_SEUS_IMPOSTOS, ABRIR_DETALHES],
            titulo: 'Valores Pagos',
            paraQueServe: 'É quanto a empresa pagou de impostos, em reais, em cada um dos dois últimos anos. Esses valores não entram no orçamento. Eles vão para a IA quando você pede a sugestão ou a análise, e o do ano passado serve para conferir se o percentual sugerido pela IA faz sentido.',
            comoPreencher: 'Digite o total do ano inteiro, em reais, em cada campo. Some as guias pagas ou peça o total ao contador. Preencher é opcional, mas sem o valor do ano passado a conferência da sugestão da IA fica mais fraca.',
            exemplo: 'A empresa pagou R$ 96.000 de impostos no ano passado: digite 96000.',
        },
        {
            alvo: '[data-guia="imp-reforma-o-que-muda"]',
            abrir: ABA_REFORMA,
            titulo: 'Reforma tributária: 1. O que muda e quando',
            // ano-real:início — datas da reforma tributária, que são do calendário e não do plano
            paraQueServe: 'Texto de consulta sobre a troca dos impostos sobre a venda, de 2026 a 2033. Explica a virada de 2027, quando o PIS e a COFINS acabam e entra a CBS, e a retenção do imposto na hora em que o cliente paga, que a tela chama de Split Payment. O cronograma destaca a fase em que cai o ano do seu plano. No fim há uma tabela com os cinco impostos que acabam e o que entra no lugar.',
            // ano-real:fim
            comoPreencher: 'Não há nada para preencher nesta aba. É leitura. As regras do ano do plano para a sua empresa aparecem na aba "Seus impostos", no quadro da sugestão da IA.',
        },
        {
            alvo: '[data-guia="imp-reforma-simulador"]',
            abrir: ABA_REFORMA,
            titulo: 'Reforma tributária: 2. Quanto pode mudar para você',
            // ano-real:início — datas da reforma tributária, que são do calendário e não do plano
            paraQueServe: 'Simulador que só lê o plano. Ele compara o imposto sobre a venda de hoje com uma estimativa do sistema completo, de 2033 em diante, usando o seu regime e a receita do ano passado. Parte de 27,5% de imposto e desconta um crédito estimado conforme o regime. No Simples, mantém o percentual atual. Mostra a diferença por ano e quanto dinheiro deixa de passar pelo caixa por mês e por dia com a retenção na hora do pagamento.',
            // ano-real:fim
            comoPreencher: 'Aqui você não digita, e nada é gravado. Os números mudam quando você muda o regime, o percentual de imposto ou a receita do ano passado. São aproximações para planejar. Não use como valor de guia.',
        },
        {
            alvo: '[data-guia="imp-reforma-o-que-fazer"]',
            abrir: ABA_REFORMA,
            titulo: 'Reforma tributária: 3. O que fazer',
            paraQueServe: 'Orientações dentro da lei para se preparar: rever o regime, aproveitar os créditos de imposto das compras e organizar o caixa para a retenção na hora do pagamento. Termina com uma lista de 12 itens de preparação.',
            comoPreencher: 'É leitura. A lista não tem caixa de marcar e não é gravada. Se algum item virar tarefa da empresa, registre no Plano de Ação. Leve os pontos ao contador antes de decidir.',
        },
        {
            alvo: '[data-guia="imp-analise-gerar"]',
            abrir: ABA_ANALISE,
            titulo: 'Análise da IA: Gerar Sugestão Tributária Personalizada',
            paraQueServe: 'Pede à IA um parecer escrito sobre os impostos da empresa: se o regime atual é o melhor, o efeito da reforma na sua atividade, oportunidades, riscos e um cronograma. O quadro acima do botão mostra o que será enviado: o CNPJ, o regime e a receita do ano passado. Vão junto o percentual de imposto e os valores pagos da caixa Detalhes.',
            comoPreencher: 'O botão chama a IA e leva de 1 a 3 minutos. Ele fica desligado enquanto o CNPJ não estiver cadastrado em Configurações. O parecer aparece na tela e não muda nenhum número do plano. Ele não fica guardado: se você sair da tela, some. Para guardar, use "Baixar Relatório", que salva o texto num arquivo no seu computador. É uma análise de IA. Valide com o contador.',
        },
    ],
};
