import { RoteiroDaTela } from '../tipos';

export const roteiroDeTrazerDados: RoteiroDaTela = {
    tela: 'importar-levantamento',
    titulo: 'Trazer meus dados',
    passos: [
        {
            alvo: '[data-guia="trz-intro"]',
            titulo: 'Trazer meus dados',
            paraQueServe: 'Esta tela traz os números do ano base para o plano sem você digitar tudo na Coleta de Dados. São três jeitos, um em cada cartão. Nenhum deles grava nada antes de você conferir.',
            comoPreencher: 'Escolha um cartão conforme o que você tem em mãos. Dá para usar mais de um. A planilha de levantamento é o caminho mais completo.',
        },
        {
            alvo: '[data-guia="trz-cartao-planilha"]',
            titulo: 'Planilha de levantamento (Excel)',
            paraQueServe: 'É a planilha de 9 abas que você baixa nesta tela, preenche com calma e envia de volta. Ela preenche a Coleta de Dados inteira, os impostos e as metas. É o caminho recomendado.',
            comoPreencher: 'O botão "Enviar a planilha" só rola a tela até a parte de envio, mais abaixo. Ele não grava nada.',
        },
        {
            alvo: '[data-guia="trz-cartao-diagnostico"]',
            titulo: 'Respostas do Diagnóstico',
            paraQueServe: 'Aproveita o formulário de diagnóstico que você respondeu no site. Traz números do ano (parte deles estimada), portfólio, concorrência, SWOT (forças, fraquezas, oportunidades e ameaças), metas e plano de ação.',
            comoPreencher: 'Use se você já respondeu o diagnóstico e tem o link dele. O botão "Abrir o Diagnóstico" leva para a tela do Diagnóstico. A importação é feita lá.',
        },
        {
            alvo: '[data-guia="trz-cartao-colar"]',
            titulo: 'Colar números do Excel',
            paraQueServe: 'Serve para quem tem só a tabela financeira em outra planilha. Preenche apenas a aba Dados Financeiros da Coleta de Dados.',
            comoPreencher: 'O botão "Colar números" abre uma janela. Copie da sua planilha o nome de cada indicador e os 12 meses, um indicador por linha, e cole no campo. Clique em "Ver o que vai entrar" para conferir. Só o botão "Importar ... linhas" grava. Linha que já estava preenchida na Coleta é trocada pela da planilha, e a janela avisa isso antes.',
            exemplo: 'Uma linha colada: Receita Bruta, seguida dos valores de janeiro a dezembro, cada um em uma coluna.',
        },
        {
            alvo: '[data-guia="trz-baixar"]',
            titulo: 'Baixe o levantamento',
            paraQueServe: 'É o link para baixar a planilha de levantamento em branco. O sistema só aceita esta planilha. Outro arquivo do Excel é recusado.',
            comoPreencher: 'Clique em "Baixe o levantamento". Abra o arquivo no Excel ou no Google Planilhas e preencha o que souber. Tire os números do DRE do contador (o demonstrativo de resultado), dos extratos e do sistema de vendas. Ao terminar, salve no formato .xlsx. Envie a planilha inteira: não apague, não copie e não renomeie abas.',
        },
        {
            alvo: '[data-guia="trz-enviar"]',
            titulo: 'Solte o arquivo aqui ou "Escolher arquivo"',
            paraQueServe: 'É por aqui que a planilha preenchida entra. O arquivo é lido no seu navegador e não é enviado a lugar nenhum. Depois de ler, o sistema mostra uma prévia. Nada é gravado nesta etapa.',
            comoPreencher: 'Arraste o arquivo para a área tracejada ou clique em "Escolher arquivo" e selecione a planilha. Só aceita arquivo .xlsx de até 5 MB. Se a planilha for de outro ano, a tela recusa e diz o que fazer.',
        },
        {
            alvo: '[data-guia="trz-previa-abas"]',
            titulo: 'Prévia: o que veio em cada aba',
            paraQueServe: 'Aparece depois que você envia o arquivo. Mostra um cartão para cada aba da planilha, com quantos campos vieram preenchidos.',
            comoPreencher: 'Só confira. Se uma aba que você preencheu aparece com poucos campos, cancele, corrija a planilha e envie de novo.',
            exemplo: 'Uma aba com "118 de 120 campos preenchidos" veio quase completa.',
        },
        {
            alvo: '[data-guia="trz-previa-resumo"]',
            titulo: 'Resumo do ano, calculado do arquivo',
            paraQueServe: 'Mostra cinco totais do ano que o sistema calculou com a sua planilha: receita bruta, impostos sobre a venda, custos variáveis, custos fixos e resultado.',
            comoPreencher: 'Compare com a aba Conferência da sua planilha. Os números têm de ser os mesmos. Se não forem, não confirme: corrija a planilha e envie de novo.',
        },
        {
            alvo: '[data-guia="trz-previa-grupos"]',
            titulo: 'O que vai mudar no plano',
            paraQueServe: 'Lista campo por campo o que acontece se você confirmar. "Vai entrar": campos que estavam vazios no plano. "Vai substituir": campos que já tinham valor, com o valor de antes e o de depois. "Já estava igual": nada muda. "Fica só guardado": informação que ainda não tem tela, salva junto do plano para não se perder.',
            comoPreencher: 'Leia com atenção o grupo "Vai substituir". Tudo o que está nele será trocado pelo valor da planilha, inclusive o que você digitou à mão.',
            exemplo: 'Em "Vai substituir": tinha 50.000, vai ficar 62.000.',
        },
        {
            alvo: '[data-guia="trz-previa-conferir"]',
            titulo: 'Confira estes valores',
            paraQueServe: 'Só aparece quando o sistema teve dúvida ao ler algum número, por exemplo um valor que estava como texto na planilha. Cada item diz a aba, o campo e como o valor foi lido.',
            comoPreencher: 'Olhe cada um na planilha. Se algum estiver errado, corrija na planilha e envie o arquivo de novo.',
        },
        {
            alvo: '[data-guia="trz-confirmar"]',
            titulo: 'Botão "Confirmar e gravar"',
            paraQueServe: 'É o único botão desta parte que muda o plano. Ele grava o que a prévia mostrou: os números entram na Coleta de Dados, nos impostos e nas metas. O que está em "Vai substituir" é trocado.',
            comoPreencher: 'Clique só depois de conferir o resumo do ano e a lista de mudanças. Aparece "Gravando…". Não feche a página até aparecer "Levantamento importado". Enviar o mesmo arquivo de novo depois não duplica nada.',
        },
        {
            alvo: '[data-guia="trz-cancelar"]',
            titulo: 'Botão "Cancelar"',
            paraQueServe: 'Descarta a prévia e volta para a área de envio. Nada é gravado e o plano fica como estava.',
            comoPreencher: 'Use se achou erro na prévia. Corrija a planilha e envie de novo.',
        },
        {
            alvo: '[data-guia="trz-gravado"]',
            titulo: 'Levantamento importado',
            paraQueServe: 'Aparece quando a gravação terminou. Os números já estão no plano.',
            comoPreencher: 'Clique em "Ir para a Coleta de Dados" e confira as abas. "Enviar outro arquivo" volta para a área de envio.',
        },
    ],
};
