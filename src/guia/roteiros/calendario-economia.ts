import { RoteiroDaTela } from '../tipos';

export const roteiroDoCalendario: RoteiroDaTela = {
    tela: 'calendario-economia',
    titulo: 'Calendário e economia',
    passos: [
        {
            alvo: '[aria-label="Dias de funcionamento por semana"]',
            titulo: 'Dias de funcionamento por semana',
            paraQueServe: 'Diz em quantos dias da semana a empresa abre. O sistema conta a partir da segunda-feira e usa isso para calcular os dias úteis de cada mês. É o mesmo campo que aparece em Configurações: mudar em um lugar muda no outro.',
            comoPreencher: 'Escolha na lista, de 1 a 7. Se você não mexer, o sistema usa 5, de segunda a sexta. A escolha é gravada na hora.',
            exemplo: 'Loja que abre de segunda a sábado: escolha "6 (segunda a sábado)".',
        },
        {
            alvo: '[aria-label="Horas de funcionamento por dia"]',
            titulo: 'Horas de funcionamento por dia',
            paraQueServe: 'Diz quantas horas a empresa funciona em um dia. A tela Ritmo por dia usa este número para mostrar quanto precisa vender por hora.',
            comoPreencher: 'Digite um número de 1 a 24. Pode usar meia hora, como 8,5. O valor é gravado quando você aperta Enter ou sai do campo. Se você não mexer, o sistema usa 8.',
            exemplo: 'Aberto das 9h às 18h: digite 9.',
        },
        {
            alvo: '[data-guia="cal-facultativos"]',
            titulo: 'Contar Carnaval e Corpus Christi como folga',
            paraQueServe: 'A segunda e a terça de Carnaval e o Corpus Christi são ponto facultativo, não feriado nacional. Desmarcado, o sistema conta esses dias como dia de trabalho. Marcado, eles saem dos dias úteis.',
            comoPreencher: 'Marque se a sua empresa fecha nesses dias. A mudança é gravada na hora e os dias úteis dos meses são recalculados.',
        },
        {
            alvo: '[data-guia="cal-levantamento"]',
            titulo: 'Usar o que veio do levantamento',
            paraQueServe: 'Esta faixa amarela só aparece quando a planilha de levantamento que você importou traz dias por semana ou horas por dia diferentes do que está nos campos acima.',
            comoPreencher: 'Confira os números da faixa. Se estiverem certos, clique em "Usar o que veio do levantamento". O botão grava esses números no lugar dos que estão nos campos. Se os campos de cima é que estão certos, não clique.',
        },
        {
            alvo: '[data-guia="cal-total"]',
            titulo: 'Dias úteis no ano',
            paraQueServe: 'É a soma dos dias úteis dos 12 meses: os dias em que a empresa abre, menos os feriados nacionais e os feriados que você cadastrou que caem nesses dias.',
            comoPreencher: 'Aqui você não digita. O número muda quando você muda os dias de funcionamento, a caixa do Carnaval ou os feriados da sua cidade.',
        },
        {
            alvo: '[data-guia="cal-funil"]',
            titulo: 'Os dias úteis do Funil de Vendas',
            paraQueServe: 'O Funil de Vendas, no Planejamento Comercial, tem o seu próprio número de dias úteis. Se ele nunca foi preenchido, o funil usa 252. Esta linha mostra os dois números lado a lado.',
            comoPreencher: 'Quando os números são diferentes, aparece o botão "Usar os ... do calendário". Ao clicar, o sistema grava o total do calendário no campo de dias úteis do funil, no lugar do número que estava lá. O Funil de Vendas passa a usar esse total nas contas dele.',
            exemplo: 'Calendário com 249 dias e funil com 252: o botão troca o funil para 249.',
        },
        {
            alvo: '[data-guia="cal-meses"]',
            titulo: 'O ano mês a mês',
            paraQueServe: 'Um cartão por mês, com os dias úteis e as datas daquele mês. Em cinza, os feriados nacionais. Com "(feriado seu)" ou "(data sua)", o que você cadastrou. Em laranja, as datas do comércio: Dia do Consumidor, Dia das Mães, Dia dos Namorados, Dia dos Pais, Dia das Crianças, Black Friday e Natal.',
            comoPreencher: 'Aqui você não digita. Use para ver os meses com menos dias de venda e as datas em que vale preparar uma campanha.',
        },
        {
            alvo: '[data-guia="cal-nova-data"]',
            titulo: 'Feriados da sua cidade e datas do seu setor',
            paraQueServe: 'Aqui você acrescenta o que o sistema não conhece: feriado municipal, feriado estadual, feira do setor, aniversário da cidade. Tipo "Feriado" tira um dia útil do mês, se cair em dia que a empresa abre. Tipo "Data importante" só aparece no calendário.',
            comoPreencher: 'Escolha a Data, que precisa ser do ano do plano. Escreva o Nome, com até 80 letras. Escolha o Tipo. Clique em "Acrescentar" para gravar. Cabem até 60 datas. Na lista acima dos campos, o link "Tirar" remove a data na hora, sem pedir confirmação.',
            exemplo: 'Data 26/05, Nome "Aniversário da cidade", Tipo "Feriado (a empresa fecha)".',
        },
        {
            alvo: '[data-guia="cal-atualizar"]',
            titulo: 'Economia: o botão Atualizar',
            paraQueServe: 'Os números desta caixa vêm do Banco Central, não da IA. A tela busca sozinha ao abrir, no máximo uma vez por dia, e guarda só neste navegador. O botão "Atualizar" busca de novo e grava os números no plano. É essa cópia gravada que a IA lê nas outras telas.',
            comoPreencher: 'Clique em "Atualizar" pelo menos uma vez. Antes disso a tela avisa que a IA ainda não usa estes números. Clique de novo quando a tela avisar que os dados têm mais de 30 dias ou que os números de cima são mais novos. O clique troca a cópia antiga do plano pela nova.',
        },
        {
            alvo: '[data-guia="cal-economia-hoje"]',
            titulo: 'Selic, inflação e dólar de hoje',
            paraQueServe: 'Mostra a Selic, que é o juro básico do país, a inflação dos últimos 12 meses medida pelo IPCA, que é o índice oficial de preços, e o dólar. Cada linha traz a data do número.',
            comoPreencher: 'Aqui você não digita. "sem dado" quer dizer que aquele número não veio na última busca. Clique em "Atualizar" para tentar de novo.',
        },
        {
            alvo: '[data-guia="cal-economia-focus"]',
            titulo: 'O que o mercado espera para o ano (boletim Focus)',
            paraQueServe: 'O Focus é a pesquisa do Banco Central com as previsões de bancos e consultorias. Aqui aparecem a inflação esperada, a Selic no fim do ano, o crescimento da economia, chamado PIB, e o dólar no fim do ano. A linha azul de cada item diz para que ele serve no plano.',
            comoPreencher: 'Aqui você não digita. Compare o crescimento da economia com o crescimento da sua meta, em Metas e Objetivos.',
        },
        {
            alvo: '[data-guia="cal-inflacao"]',
            titulo: 'Usar a inflação esperada nas Metas',
            paraQueServe: 'Mostra qual inflação prevista as Metas usam hoje. O orçamento usa a inflação prevista para corrigir as despesas fixas do ano.',
            comoPreencher: 'Se o número das Metas for diferente do Focus, aparece o botão "Usar ...% como inflação prevista nas Metas". Ao clicar, o sistema grava a inflação do Focus em Metas e Objetivos, no lugar da que estava lá. Se você prefere outro número, não clique e digite direto em Metas.',
            exemplo: 'Focus prevê 4,20% e as Metas estão com 4,50%: o botão troca para 4,20%.',
        },
        {
            alvo: '[data-guia="cal-sazonalidade"]',
            titulo: 'Clima e sazonalidade',
            paraQueServe: 'Mostra os meses fortes e fracos do seu negócio. As barras usam a receita bruta do ano base, mês a mês, que vem da Coleta de Dados. Se o levantamento importado trouxe os meses fortes e fracos escritos, eles aparecem aqui também.',
            comoPreencher: 'Aqui você não digita. Se aparecer "Sem a receita do ano base mês a mês", preencha a receita na Coleta de Dados. Use esta leitura para distribuir a meta entre os meses.',
        },
    ],
};
