"""Gera a planilha de coleta do PLAN (versão completa).

Uso: python3 gerar_modelo.py SAIDA.xlsx
A aba "Levar para o PLAN" traz as linhas com os nomes que o importador reconhece
(src/utils/importarPlanilha.ts, LINHAS_DO_SISTEMA) calculadas a partir do detalhe.
"""
import re
import sys
import unicodedata
from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill, Alignment, Border, Side, Protection
from openpyxl.utils import get_column_letter as L
from openpyxl.worksheet.datavalidation import DataValidation

ANO = 2026
PLANO = ANO + 1
MESES = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez']
PETROLEO, LARANJA, CINZA, BRANCO = '213242', 'EE7533', 'EDEDED', 'FFFFFF'
borda = Border(*(Side(style='thin', color='CCCCCC'),) * 4)
f_titulo = Font(size=18, bold=True, color=PETROLEO)
f_sub = Font(size=13, bold=True, color=LARANJA)
f_cab = Font(bold=True, color=BRANCO)
f_secao = Font(bold=True, color=PETROLEO)
f_nota = Font(italic=True, color='666666')
f_ajuda = Font(color='555555', size=10)
p_cab = PatternFill('solid', fgColor=PETROLEO)
p_secao = PatternFill('solid', fgColor=CINZA)
p_digitar = PatternFill('solid', fgColor='FFF4EC')
p_total = PatternFill('solid', fgColor='DDE6EE')
quebra = Alignment(wrap_text=True, vertical='top')
RS, N, PCT = '#,##0.00', '#,##0', '0.0'

wb = Workbook()

# --- O que garante a leitura pelo sistema -------------------------------------------------
# Cada linha de dado leva uma chave fixa na coluna Z (oculta). O importador lê pela chave,
# nunca pelo texto da coluna A: o aluno pode trocar nomes sem quebrar nada. As abas são
# protegidas (sem senha): só as células de digitação aceitam valor, e ninguém insere linha.
VERSAO = 'PLAN-LEVANTAMENTO v1'
COL_CHAVE = 26
_validacoes = {}
_opcoes = {}  # (aba, célula) -> opções da lista suspensa


def slug(texto):
    t = unicodedata.normalize('NFKD', str(texto)).encode('ascii', 'ignore').decode().lower()
    return re.sub(r'[^a-z0-9]+', '-', t).strip('-')


def chave(w, lin, *partes):
    w.cell(lin, COL_CHAVE, '/'.join(slug(p) for p in partes))


def proteger(w):
    w.column_dimensions['Z'].hidden = True
    w.protection.sheet = True
    w.protection.formatColumns = False
    w.protection.formatRows = False
    w.cell(1, COL_CHAVE, f'{VERSAO};anoBase={ANO};aba={slug(w.title)}')


def validar(c, fmt, negativo):
    if fmt in (RS, N, '0', '0.0', '0.00') and not negativo:
        tipo, regra = 'positivo', dict(type='decimal', operator='greaterThanOrEqual', formula1='0')
        msg = 'Digite só o número, sem R$ e sem texto. Não use valor negativo.'
    else:
        tipo, regra = 'numero', dict(type='decimal', operator='between', formula1='-1000000000000', formula2='1000000000000')
        msg = 'Digite só o número, sem símbolo e sem texto.'
    w = c.parent
    dv = _validacoes.get((w.title, tipo))
    if dv is None:
        dv = DataValidation(allow_blank=True, showErrorMessage=True, errorTitle='Valor inválido', error=msg, **regra)
        w.add_data_validation(dv)
        _validacoes[(w.title, tipo)] = dv
    dv.add(c)


def nova(nome, titulo, nota, larguras):
    w = wb.create_sheet(nome)
    w.sheet_view.showGridLines = False
    proteger(w)
    w['A1'] = titulo
    w['A1'].font = f_titulo
    w['A2'] = nota
    w['A2'].font = f_nota
    for col, larg in larguras.items():
        w.column_dimensions[col].width = larg
    return w


def cabecalho(w, lin, textos, altura=None):
    for i, t in enumerate(textos, 1):
        c = w.cell(lin, i, t)
        c.font, c.fill, c.border = f_cab, p_cab, borda
        c.alignment = Alignment(wrap_text=True, vertical='center', horizontal='left' if i == 1 else 'center')
    if altura:
        w.row_dimensions[lin].height = altura


def digitar(c, fmt=None, negativo=False):
    c.fill, c.border = p_digitar, borda
    c.protection = Protection(locked=False)
    if fmt:
        c.number_format = fmt
        validar(c, fmt, negativo or fmt == PCT)


def subtitulo(w, lin, texto, nota=None):
    w.cell(lin, 1, texto).font = f_sub
    if nota:
        w.cell(lin + 1, 1, nota).font = f_nota
    return lin + (2 if nota else 1)


def tabela_mensal(w, lin, blocos, ajuda_col=15):
    """blocos: [(secao, [(rotulo, ajuda, fmt)], rotulo_do_total | None)] -> {rotulo: linha}"""
    pos = {}
    for secao, itens, total in blocos:
        w.cell(lin, 1, secao).font = f_secao
        for i in range(1, 15):
            w.cell(lin, i).fill, w.cell(lin, i).border = p_secao, borda
        lin += 1
        ini = lin
        for rot, ajuda, fmt in itens:
            a = w.cell(lin, 1, rot)
            a.border = borda
            if rot.startswith(('Produto ou serviço', 'Outro custo fixo')):
                digitar(a)  # nome que o aluno troca
            chave(w, lin, 'mes', secao.split(' (')[0], rot)
            for i in range(2, 14):
                digitar(w.cell(lin, i), fmt, negativo='eNPS' in rot)
            t = w.cell(lin, 14, f'=IF(COUNT(B{lin}:M{lin})=0,"",SUM(B{lin}:M{lin}))')
            t.number_format, t.border, t.fill = fmt, borda, p_total
            if ajuda:
                h = w.cell(lin, ajuda_col, ajuda)
                h.font, h.alignment = f_ajuda, quebra
            pos[rot] = lin
            lin += 1
        if total:
            a = w.cell(lin, 1, total)
            a.font, a.border, a.fill = Font(bold=True), borda, p_total
            for i in range(2, 15):
                c = w.cell(lin, i, f'=IF(COUNT({L(i)}{ini}:{L(i)}{lin - 1})=0,"",SUM({L(i)}{ini}:{L(i)}{lin - 1}))')
                c.number_format, c.border, c.fill, c.font = RS, borda, p_total, Font(bold=True)
            pos[total] = lin
            lin += 1
    return lin, pos


def ficha(w, lin, itens, col_valor=2, col_ajuda=3):
    """itens: [(rotulo, ajuda, fmt | lista de opções)] -> {rotulo: linha}"""
    pos = {}
    for rot, ajuda, fmt in itens:
        a = w.cell(lin, 1, rot)
        a.border, a.alignment = borda, quebra
        v = w.cell(lin, col_valor)
        chave(w, lin, 'campo', rot.replace(str(ANO - 1), 'ano-anterior').replace(str(PLANO), 'ano-plano').replace(str(ANO), 'ano-base'))
        if isinstance(fmt, list):
            digitar(v)
            dv = DataValidation(type='list', formula1='"' + ','.join(fmt) + '"', allow_blank=True)
            w.add_data_validation(dv)
            dv.add(v)
            _opcoes[(w.title, v.coordinate)] = fmt
        else:
            digitar(v, fmt)
        v.alignment = quebra
        h = w.cell(lin, col_ajuda, ajuda)
        h.font, h.alignment = f_ajuda, quebra
        w.row_dimensions[lin].height = 30 if len(ajuda) > 80 else 18
        pos[rot] = lin
        lin += 1
    return lin, pos


def grade(w, lin, colunas, n_linhas, altura=None, ident=None):
    """colunas: [(titulo, fmt | None | lista)] -> linha seguinte"""
    cabecalho(w, lin, [c[0] for c in colunas], altura or 32)
    for k in range(n_linhas):
        chave(w, lin + 1 + k, 'lista', ident)
        for i, (_, fmt) in enumerate(colunas, 1):
            c = w.cell(lin + 1 + k, i)
            if isinstance(fmt, list):
                digitar(c)
                dv = DataValidation(type='list', formula1='"' + ','.join(fmt) + '"', allow_blank=True)
                w.add_data_validation(dv)
                dv.add(c)
                _opcoes[(w.title, c.coordinate)] = fmt
            else:
                digitar(c, fmt)
    return lin + 1 + n_linhas


# =====================================================================
# Como preencher
# =====================================================================
ws = wb.active
ws.title = 'Como preencher'
ws.sheet_view.showGridLines = False
proteger(ws)
for col, larg in {'A': 3, 'B': 34, 'C': 62, 'D': 44, 'E': 44, 'F': 44}.items():
    ws.column_dimensions[col].width = larg
ws['B2'] = f'PLAN {PLANO} · Levantamento completo de {ANO}'
ws['B2'].font = f_titulo
ws['B3'] = 'Gestão de Impacto · tudo o que o plano precisa saber sobre a sua empresa, reunido antes de abrir o sistema'
ws['B3'].font = Font(color='666666')

r = 5
for rot, txt in [
    ('Para que serve', f'Os números de {ANO} são a base do plano de {PLANO}: meta, orçamento, forecast, time e investimentos partem daqui. '
                       'Quanto mais completo, menos chute no plano.'),
    ('Quanto tempo leva', 'De 2 a 4 horas no total, divididas entre as pessoas que têm cada número. Dá para fazer em partes.'),
    ('O que preencher', 'Só as células em laranja claro. As cinzas e azuis são calculadas sozinhas. '
                        f'Um valor por mês, de janeiro a dezembro de {ANO}. Mês que ainda não fechou: melhor estimativa.'),
    ('Como digitar', 'Valores em reais, sem "R$". Pode digitar 1000, 1.000 ou 1.000,00: o Excel em português entende os três e mostra 1.000,00. '
                     'Olhe sempre como a célula ficou depois do Enter. Tudo positivo, inclusive custos e impostos. Sem o dado: deixe em branco, não invente.'),
    ('Mínimo para começar', 'Abas 1 (Empresa) e 2 (Financeiro). Com elas o orçamento já sai. As demais deixam o plano mais preciso.'),
    ('Como levar para o PLAN', 'Salve este arquivo (sem mudar o formato .xlsx) e envie o arquivo inteiro no PLAN, em "Importar levantamento". '
                               'O sistema lê as nove abas, mostra o que entendeu e só grava depois que você confirmar. '
                               'Confira os totais com a aba "Conferência".'),
    ('O arquivo é protegido', 'Só as células em laranja claro aceitam digitação, e não dá para inserir nem apagar linhas. '
                              'É de propósito: garante que o sistema leia cada número no lugar certo. Não copie as abas para outro arquivo.'),
    ('Faltou linha?', 'Em toda lista há linhas "Outro" para trocar o nome. Se ainda faltar, some na linha mais parecida.'),
]:
    ws.cell(r, 2, rot).font = Font(bold=True, color=PETROLEO)
    ws.cell(r, 2).alignment = quebra
    c = ws.cell(r, 3, txt)
    c.alignment = quebra
    ws.merge_cells(start_row=r, start_column=3, end_row=r, end_column=6)
    ws.row_dimensions[r].height = 46 if len(txt) > 190 else 32
    r += 1

r += 1
ws.cell(r, 2, 'Teste do seu Excel (faça antes de começar)').font = f_sub
r += 1
ws.cell(r, 2, 'Digite aqui "mil reais e cinquenta centavos", do jeito que você costuma digitar:').alignment = quebra
teste = ws.cell(r, 3)
teste.fill, teste.border, teste.number_format = p_digitar, borda, RS
teste.protection = Protection(locked=False)
teste.alignment = Alignment(horizontal='left')
resposta = ws.cell(r, 4, f'=IF(ISBLANK(C{r}),"← digite na célula laranja para testar",IF(ISNUMBER(C{r}),IF(ABS(C{r}-1000.5)<0.001,'
                         f'"CERTO. Seu Excel entendeu mil reais e cinquenta centavos. Pode preencher.",'
                         f'"ATENÇÃO. Seu Excel entendeu "&TEXT(C{r},"0.00")&" (com ponto no lugar da vírgula). Nesta planilha, digite sem ponto de milhar e confira cada valor."),'
                         f'"ATENÇÃO. Seu Excel não entendeu como número. Digite só algarismos e o separador de centavos do seu teclado numérico."))')
resposta.alignment, resposta.font = quebra, Font(bold=True, color=PETROLEO)
ws.merge_cells(start_row=r, start_column=4, end_row=r, end_column=6)
ws.row_dimensions[r].height = 46
r += 1

r += 1
ws.cell(r, 2, 'Quem preenche cada aba').font = f_sub
r += 1
for col, t in ((2, 'Aba'), (3, 'Quem costuma ter o número'), (4, 'De onde tirar'), (5, 'Para onde vai no PLAN')):
    c = ws.cell(r, col, t)
    c.font, c.fill = f_cab, p_cab
r += 1
for linha in [
    ('1. Empresa', 'Dono ou sócio', 'Cartão CNPJ, contrato social, contador (regime e alíquota).', 'Configurações e Impostos'),
    ('2. Financeiro', 'Financeiro ou contador', 'DRE, relatório de faturamento, guias de impostos, folha, extratos.', 'Coleta de Dados › Dados Financeiros'),
    ('3. Produtos e clientes', 'Dono, vendas ou financeiro', 'Relatório de vendas por produto e por cliente.', 'Análise Estratégica › Portfólio'),
    ('4. Comercial', 'Vendas', 'CRM, planilha de vendas, caderno de pedidos.', 'Coleta › Comercial, e Comercial e RH › Demanda e Funil'),
    ('5. Pessoas', 'RH, departamento pessoal ou contador', 'Folha, lista de admissões e desligamentos, organograma.', 'Coleta › Pessoas, e Comercial e RH › Contratações'),
    ('6. Marketing', 'Marketing ou agência', 'Gerenciador de anúncios (Meta, Google), notas da agência.', 'Coleta › Marketing'),
    ('7. Caixa e dívidas', 'Financeiro ou contador', 'Extratos, contratos de empréstimo, contas a pagar e a receber, estoque.', 'Coleta › Investimentos, e Planejamento Financeiro'),
    ('8. Mercado', 'Dono ou sócio', 'Conhecimento do mercado, sites dos concorrentes, associação do setor.', 'Análise Estratégica'),
    (f'9. Metas {PLANO}', 'Dono ou sócios, juntos', 'Decisão dos sócios. É o ponto de partida do orçamento.', 'Metas e Objetivos, Orçamento e Comercial e RH'),
    ('Empresa pequena', 'O dono preenche tudo', 'O contador ajuda na aba 2, na folha da aba 5 e nas dívidas da aba 7.', ''),
]:
    for col, txt in enumerate(linha, 2):
        c = ws.cell(r, col, txt)
        c.alignment, c.border = quebra, borda
        if col == 2:
            c.font = Font(bold=True, color=PETROLEO)
    ws.row_dimensions[r].height = 32
    r += 1

r += 1
ws.cell(r, 2, 'Exemplos por tipo de negócio').font = f_sub
r += 1
for col, t in ((2, 'Linha'), (3, 'Comércio (loja, e-commerce, distribuidora)'), (4, 'Serviço (clínica, agência, consultoria, escola)'),
               (5, 'Indústria (fábrica, confecção, alimentos)'), (6, 'Obra ou projeto (construção, instalação, eventos)')):
    c = ws.cell(r, col, t)
    c.font, c.fill, c.alignment = f_cab, p_cab, quebra
ws.row_dimensions[r].height = 32
r += 1
for linha in [
    ('Receita', 'Vendas do mês (loja, site, marketplace).', 'Serviços faturados: consultas, mensalidades, projetos, horas.', 'Vendas dos produtos fabricados.', 'Parcelas ou medições faturadas no mês, não o valor total do contrato.'),
    ('Custo do que foi vendido (CMV)', 'O que você pagou pela mercadoria que vendeu no mês (não a compra para estoque).', 'Custo direto de atender: profissional pago por atendimento, material usado, laboratório, terceiro do projeto.', 'Matéria-prima, embalagem e mão de obra direta da produção do que foi vendido.', 'Material aplicado, mão de obra da obra, subempreiteiros, locação de equipamento.'),
    ('Comissões e taxas', 'Vendedores, taxa de cartão, taxa do marketplace.', 'Comissão de indicação, taxa de cartão, repasse a parceiros.', 'Representantes comerciais, taxa de cartão.', 'Corretagem, comissão de captação.'),
    ('Fretes', 'Entrega ao cliente, correios, motoboy.', 'Quase sempre zero. Deslocamento até o cliente pago pela empresa.', 'Frete de entrega ao cliente (o frete da matéria-prima entra no CMV).', 'Transporte de material e equipe até a obra.'),
    ('Folha (custo fixo)', 'Equipe da loja, estoque e escritório. Vendedor: o fixo aqui, a comissão em Comissões.', 'Toda a equipe fixa, inclusive quem atende. Quem ganha por atendimento vai no CMV.', 'Administrativo e comercial. A mão de obra da produção vai no CMV.', 'Equipe do escritório. Equipe da obra vai no CMV.'),
    ('Despesas operacionais', 'Energia, internet, sistema da loja, sacolas, manutenção.', 'Sistemas, internet, material de consumo, manutenção de equipamentos.', 'Energia do administrativo, sistemas, manutenção geral.', 'Sistemas, veículos, combustível do escritório, ferramentas.'),
]:
    for col, txt in enumerate(linha, 2):
        c = ws.cell(r, col, txt)
        c.alignment, c.border = quebra, borda
        if col == 2:
            c.font = Font(bold=True, color=PETROLEO)
    ws.row_dimensions[r].height = 62
    r += 1
r += 1
ws.cell(r, 2, 'Regra para a dúvida').font = Font(bold=True, color=PETROLEO)
c = ws.cell(r, 3, 'Se o gasto some quando a venda some, é custo variável. Se você paga mesmo com a porta fechada, é custo fixo. '
                  'Na dúvida, escolha uma linha e mantenha a mesma escolha nos 12 meses.')
c.alignment = quebra
ws.merge_cells(start_row=r, start_column=3, end_row=r, end_column=6)
ws.row_dimensions[r].height = 32

# =====================================================================
# 1. Empresa
# =====================================================================
e = nova('1. Empresa', '1. Empresa', 'Quem costuma ter: dono ou sócio, com o contador. Vai para Configurações e Impostos no PLAN.', {'A': 44, 'B': 40, 'C': 80})
lin = subtitulo(e, 4, 'Identificação')
lin, _ = ficha(e, lin, [
    ('Nome da empresa', 'Nome fantasia, como os clientes conhecem.', None),
    ('CNPJ', 'Só os números.', None),
    ('Ramo de atividade', 'Em uma frase: o que vende e para quem. Ex.: "clínica odontológica para famílias, particular e convênio".', None),
    ('Tipo de negócio', 'Escolha o mais próximo. Define os exemplos da aba "Como preencher".', ['Comércio', 'Serviço', 'Indústria', 'Obra ou projeto', 'Misto']),
    ('Cidade e estado', '', None),
    ('Ano de fundação', '', '0'),
    ('Nº de sócios que trabalham na empresa', '', N),
    ('Nº de unidades ou lojas', '', N),
    ('Vende para', 'Quem paga: pessoa física, empresas ou os dois.', ['Pessoa física', 'Empresas', 'Os dois', 'Governo']),
    ('Como o cliente compra', 'Uma venda só, compra que se repete ou contrato mensal.', ['Venda avulsa', 'Compra recorrente', 'Assinatura ou contrato mensal', 'Projeto por contrato']),
    ('Área de atuação', 'Bairro, cidade, região, estado, país.', None),
])
lin = subtitulo(e, lin + 1, 'Impostos', 'Peça ao contador. É o que define quanto de imposto entra no orçamento.')
lin, _ = ficha(e, lin, [
    ('Regime tributário', '', ['Simples Nacional', 'Lucro Presumido', 'Lucro Real', 'MEI']),
    ('Anexo do Simples', 'Só para Simples Nacional. Está no extrato do DAS.', ['Anexo I', 'Anexo II', 'Anexo III', 'Anexo IV', 'Anexo V', 'Não se aplica']),
    (f'Alíquota média sobre a venda em {ANO} (%)', 'Total de impostos sobre a venda ÷ receita bruta × 100. A aba "Conferência" calcula para você conferir.', PCT),
    (f'Total de impostos pagos em {ANO - 1} (R$)', 'Soma das guias do ano anterior, para comparar.', RS),
    ('Algum benefício ou mudança prevista?', f'Ex.: vai mudar de faixa do Simples, de regime, ou abrir filial em {PLANO}.', None),
])
lin = subtitulo(e, lin + 1, 'Operação')
lin, _ = ficha(e, lin, [
    ('Dias de funcionamento por semana', '', N),
    ('Horas de funcionamento por dia', '', '0.0'),
    ('Meses mais fortes do ano', 'Ex.: novembro e dezembro.', None),
    ('Meses mais fracos do ano', '', None),
    ('Capacidade máxima por mês', 'Quanto dá para vender ou atender sem contratar nem investir. Ex.: "400 consultas", "R$ 300 mil", "12 obras".', None),
    (f'Uso da capacidade em {ANO} (%)', 'Quanto da capacidade foi usado, na média.', PCT),
    ('Sistema de gestão usado', 'ERP, sistema de caixa, planilha. De onde saem os relatórios.', None),
    ('Maior dependência do dono', 'O que para se o dono sair 30 dias: vendas, entrega, financeiro?', None),
])

# =====================================================================
# 2. Financeiro (detalhado)
# =====================================================================
f = nova('2. Financeiro', f'2. Financeiro {ANO}',
         'Quem costuma ter: financeiro ou contador. Preencha o que tiver separado; se só tiver o total do grupo, ponha na primeira linha do grupo.',
         {'A': 46, 'N': 15, 'O': 78})
for i in range(2, 14):
    f.column_dimensions[L(i)].width = 12.5
cabecalho(f, 4, ['Indicador'] + MESES + ['Total do ano', 'O que entra'])
f.cell(4, 15).alignment = Alignment(horizontal='left')
lin, pf = tabela_mensal(f, 5, [
    ('RECEITA BRUTA (por linha de produto ou serviço; troque os nomes)', [
        ('Produto ou serviço 1', 'Tudo o que foi faturado desta linha no mês, antes de imposto. Troque o nome (ex.: "Consultas", "Loja física").', RS),
        ('Produto ou serviço 2', 'Ex.: "Procedimentos", "E-commerce".', RS),
        ('Produto ou serviço 3', '', RS),
        ('Produto ou serviço 4', '', RS),
        ('Produto ou serviço 5', '', RS),
        ('Outras receitas da operação', 'Fretes cobrados do cliente, taxas, serviços avulsos. Não entra rendimento de aplicação nem venda de bens.', RS),
    ], 'Receita Bruta Total'),
    ('IMPOSTOS SOBRE A VENDA', [
        ('Simples Nacional (DAS)', 'Valor da guia do mês. Quem é do Simples normalmente preenche só esta.', RS),
        ('ISS', 'Imposto sobre serviços, se pago fora do Simples.', RS),
        ('ICMS', 'Se pago fora do Simples (inclui substituição e diferencial de alíquota).', RS),
        ('PIS e COFINS', 'Se pagos fora do Simples.', RS),
        ('Outros impostos sobre a venda', 'IPI e outros. Não entra imposto de renda nem contribuição sobre o lucro.', RS),
    ], 'Impostos Total'),
    ('CUSTO DO QUE FOI VENDIDO (CMV)', [
        ('Mercadoria ou matéria-prima', 'Custo do que foi vendido no mês, não da compra para estoque.', RS),
        ('Embalagem e insumos', '', RS),
        ('Mão de obra direta', 'Quem produz ou atende e recebe por produção, hora ou atendimento.', RS),
        ('Terceiros e subcontratados', 'Laboratório, freelancer do projeto, subempreiteiro.', RS),
        ('Outros custos diretos', 'Locação de equipamento da obra, energia da fábrica.', RS),
    ], 'CMV Total'),
    ('COMISSÕES E TAXAS', [
        ('Comissão de vendedores', 'Só a parte variável. O fixo vai na folha.', RS),
        ('Comissão de parceiros e indicações', '', RS),
        ('Taxa de cartão e de pagamento', 'Maquininha, link de pagamento, antecipação.', RS),
        ('Taxa de marketplace ou plataforma', 'iFood, Mercado Livre, Hotmart e similares.', RS),
    ], 'Comissões Total'),
    ('FRETES', [
        ('Frete e entrega ao cliente', 'Pago pela empresa. Frete cobrado do cliente entra como receita.', RS),
    ], 'Fretes Total'),
    ('FOLHA DE PAGAMENTO (equipe fixa)', [
        ('Salários', 'Bruto da equipe CLT fixa.', RS),
        ('Pró-labore dos sócios', 'O que os sócios retiram como salário. Distribuição de lucro não entra.', RS),
        ('Encargos (INSS, FGTS)', '', RS),
        ('Benefícios', 'Vale-transporte, alimentação, plano de saúde.', RS),
        ('13º, férias e rescisões', 'No mês em que foi pago.', RS),
        ('Prestadores fixos (PJ)', 'Quem trabalha todo mês para a empresa com nota.', RS),
    ], 'Folha Total'),
    ('ALUGUEL', [
        ('Aluguel', '', RS),
        ('Condomínio e IPTU', '', RS),
    ], 'Aluguel Total'),
    ('DESPESAS OPERACIONAIS', [
        ('Energia', '', RS),
        ('Água', '', RS),
        ('Internet e telefone', '', RS),
        ('Sistemas e assinaturas', 'ERP, CRM, e-mail, ferramentas.', RS),
        ('Manutenção e conservação', '', RS),
        ('Limpeza e segurança', '', RS),
        ('Veículos e combustível', '', RS),
        ('Material de uso e consumo', '', RS),
    ], 'Despesas Operacionais Total'),
    ('MARKETING', [
        ('Anúncios (mídia paga)', 'Meta, Google, TikTok, rádio, outdoor.', RS),
        ('Agência e freelancers', '', RS),
        ('Produção de conteúdo', 'Vídeo, foto, design.', RS),
        ('Eventos, brindes e patrocínios', '', RS),
        ('Outros de marketing', 'Site, ferramentas de marketing.', RS),
    ], 'Marketing Total'),
    ('ADMINISTRATIVO', [
        ('Contabilidade', '', RS),
        ('Jurídico e consultorias', '', RS),
        ('Tarifas bancárias', 'Não entram juros de empréstimo (aba 7).', RS),
        ('Seguros', '', RS),
        ('Viagens e deslocamentos', '', RS),
        ('Treinamentos', '', RS),
        ('Outros administrativos', '', RS),
    ], 'Administrativo Total'),
    ('OUTROS CUSTOS FIXOS (troque os nomes)', [
        ('Outro custo fixo 1', 'Gasto fixo que não cabe acima. Troque o nome.', RS),
        ('Outro custo fixo 2', '', RS),
        ('Outro custo fixo 3', '', RS),
    ], 'Outros Fixos Total'),
    ('FORA DA OPERAÇÃO (não entra na cópia; serve para a aba 7 e para o contador)', [
        ('Juros e parcelas de empréstimos', 'Total pago no mês.', RS),
        ('Retirada de lucros dos sócios', 'Além do pró-labore.', RS),
        ('Investimentos pagos no mês', 'Máquinas, reforma, veículos, software comprado.', RS),
        ('Imposto de renda e CSLL', 'Só Lucro Presumido ou Real.', RS),
    ], None),
])
f.freeze_panes = 'B5'

# =====================================================================
# Levar para o PLAN
# =====================================================================
lv = nova('Levar para o PLAN', 'Levar para o PLAN',
          'Calculada sozinha a partir da aba 2: são as dez linhas que o PLAN usa no orçamento. Não digite nada aqui.',
          {'A': 34})
for i in range(2, 14):
    lv.column_dimensions[L(i)].width = 14
cabecalho(lv, 4, [f'Indicador ({ANO})'] + MESES)
S = "'2. Financeiro'!"
MAPA = [
    ('Receita Bruta Total (R$)', 'Receita Bruta Total'),
    ('(-) Impostos (R$)', 'Impostos Total'),
    ('Folha de Pagamento (R$)', 'Folha Total'),
    ('Aluguel (R$)', 'Aluguel Total'),
    ('Despesas Operacionais (R$)', 'Despesas Operacionais Total'),
    ('Marketing (R$)', 'Marketing Total'),
    ('Administrativo (R$)', 'Administrativo Total'),
    ('CMV (R$)', 'CMV Total'),
    ('Comissões (R$)', 'Comissões Total'),
    ('Fretes (R$)', 'Fretes Total'),
]
plv = {}
for k, (rot, origem) in enumerate(MAPA):
    lin = 5 + k
    a = lv.cell(lin, 1, rot)
    a.border, a.font = borda, Font(bold=True)
    for i in range(2, 14):
        c = lv.cell(lin, i, f'=IF({S}{L(i)}{pf[origem]}="","",ROUND({S}{L(i)}{pf[origem]},2))')
        c.number_format, c.border, c.fill = RS, borda, p_total
    plv[rot] = lin
lv['A16'] = 'Se o envio do arquivo ainda não estiver disponível no seu PLAN: selecione de A4 até M14, copie e cole em "Coleta de Dados".'
lv['A16'].font = f_nota
lv.freeze_panes = 'B5'

# =====================================================================
# Conferência
# =====================================================================
cf = nova('Conferência', f'Conferência {ANO}',
          'Calculada sozinha. Use para ver se os números fazem sentido e para conferir com o que o PLAN mostrar depois de colar.',
          {'A': 44, 'N': 16})
for i in range(2, 14):
    cf.column_dimensions[L(i)].width = 14
cabecalho(cf, 4, ['Resumo'] + MESES + ['Total do ano'])
P = "'Levar para o PLAN'!"
v = lambda c, rot: f'N({P}{c}{plv[rot]})'
fixos = ['Folha de Pagamento (R$)', 'Aluguel (R$)', 'Despesas Operacionais (R$)', 'Marketing (R$)', 'Administrativo (R$)']
variaveis = ['CMV (R$)', 'Comissões (R$)', 'Fretes (R$)']
resumo = [
    ('Receita bruta', lambda c: '=' + v(c, 'Receita Bruta Total (R$)'), RS, False),
    ('(-) Impostos sobre a venda', lambda c: '=' + v(c, '(-) Impostos (R$)'), RS, False),
    ('Receita líquida', lambda c: f'={c}5-{c}6', RS, True),
    ('(-) Custos variáveis (CMV, comissões, fretes)', lambda c: '=' + '+'.join(v(c, x) for x in variaveis), RS, False),
    ('Margem de contribuição', lambda c: f'={c}7-{c}8', RS, True),
    ('(-) Custos fixos', lambda c: '=' + '+'.join(v(c, x) for x in fixos) + f'+N({S}{c}{pf["Outros Fixos Total"]})', RS, False),
    ('Resultado antes do imposto de renda', lambda c: f'={c}9-{c}10', RS, True),
    ('Resultado ÷ receita bruta (%)', lambda c: f'=IF({c}5>0,{c}11/{c}5*100,"")', PCT, False),
    ('Impostos ÷ receita bruta (%)', lambda c: f'=IF({c}5>0,{c}6/{c}5*100,"")', PCT, False),
    ('Custos variáveis ÷ receita bruta (%)', lambda c: f'=IF({c}5>0,{c}8/{c}5*100,"")', PCT, False),
    ('Folha ÷ receita bruta (%)', lambda c: f'=IF({c}5>0,{v(c, "Folha de Pagamento (R$)")}/{c}5*100,"")', PCT, False),
    ('Marketing ÷ receita bruta (%)', lambda c: f'=IF({c}5>0,{v(c, "Marketing (R$)")}/{c}5*100,"")', PCT, False),
    ('Ponto de equilíbrio (receita mínima para não ter prejuízo)', lambda c: f'=IF(AND({c}5>0,{c}9>0),{c}10/({c}9/{c}5),"")', RS, True),
]
for k, (rot, formula, fmt, forte) in enumerate(resumo):
    lin = 5 + k
    a = cf.cell(lin, 1, rot)
    a.border, a.font, a.alignment = borda, Font(bold=forte), quebra
    for i in range(2, 14):
        c = cf.cell(lin, i, formula(L(i)))
        c.number_format, c.border, c.font = fmt, borda, Font(bold=forte)
    t = cf.cell(lin, 14)
    if fmt == RS and 'equilíbrio' not in rot:
        t.value = f'=SUM(B{lin}:M{lin})'
    else:
        t.value = formula('N').replace(P + 'N', P + 'ZZ')  # refeito abaixo para os percentuais
    t.number_format, t.border, t.font, t.fill = fmt, borda, Font(bold=True), p_total
# Totais anuais dos indicadores (não dá para somar percentuais nem ler a coluna N da aba de cópia)
ft = cf.cell(15, 14)
soma_ano = lambda rot: f'SUM({P}B{plv[rot]}:M{plv[rot]})'
cf['N12'] = '=IF(N5>0,N11/N5*100,"")'
cf['N13'] = '=IF(N5>0,N6/N5*100,"")'
cf['N14'] = '=IF(N5>0,N8/N5*100,"")'
cf['N15'] = f'=IF(N5>0,{soma_ano("Folha de Pagamento (R$)")}/N5*100,"")'
cf['N16'] = f'=IF(N5>0,{soma_ano("Marketing (R$)")}/N5*100,"")'
cf['N17'] = '=IF(AND(N5>0,N9>0),N10/(N9/N5),"")'
cf.row_dimensions[17].height = 30
cf['A19'] = 'Sinais de que algo está errado'
cf['A19'].font = f_sub
for k, txt in enumerate([
    'Resultado negativo em todos os meses: provavelmente há custo lançado duas vezes ou receita faltando.',
    'Impostos acima de 20% da receita, ou zerados: confira com o contador.',
    'Um mês muito diferente dos outros sem motivo: confira se o valor não foi digitado com um zero a mais, ou se 1.000 não virou 1,00.',
    'Custos variáveis iguais todos os meses com a receita variando: provavelmente são custos fixos.',
    'Receita líquida diferente do que entrou no banco no ano: falta receita ou sobra imposto.',
]):
    cf.cell(20 + k, 1, '• ' + txt).font = Font(color='444444')
cf.freeze_panes = 'B5'

# =====================================================================
# 3. Produtos e clientes
# =====================================================================
p = nova('3. Produtos e clientes', f'3. Produtos e clientes {ANO}',
         'Quem costuma ter: dono, vendas ou financeiro. Vai para a Análise Estratégica (portfólio). Mostra de onde vem o lucro.',
         {'A': 38, 'B': 18, 'C': 18, 'D': 16, 'E': 16, 'F': 16, 'G': 14, 'H': 34})
lin = subtitulo(p, 4, 'Produtos ou serviços', 'Os que mais vendem primeiro. Até 15. Agrupe os pequenos em "Outros".')
ini = lin + 1
fim = grade(p, lin, [('Produto ou serviço', None), (f'Receita em {ANO} (R$)', RS), (f'Custo direto em {ANO} (R$)', RS), ('Quantidade vendida', N),
                     ('Preço médio (calculado)', None), ('Margem % (calculada)', None), ('% da receita (calculado)', None), ('Observação (sazonal, novo, em queda...)', None)], 15, 44, ident='produtos')
for rr in range(ini, fim):
    for col, formula, fmt in ((5, f'=IF(AND(D{rr}>0,B{rr}>0),B{rr}/D{rr},"")', RS), (6, f'=IF(B{rr}>0,(B{rr}-C{rr})/B{rr}*100,"")', PCT),
                              (7, f'=IF(AND(B{rr}>0,SUM($B${ini}:$B${fim - 1})>0),B{rr}/SUM($B${ini}:$B${fim - 1})*100,"")', PCT)):
        c = p.cell(rr, col, formula)
        c.number_format, c.fill, c.border = fmt, p_total, borda
        c.protection = Protection(locked=True)
lin = subtitulo(p, fim + 1, 'Clientes', 'Mostra o quanto a empresa depende de poucos clientes.')
lin, _ = ficha(p, lin, [
    (f'Nº de clientes que compraram em {ANO}', 'Clientes diferentes, não número de vendas.', N),
    ('Quanto o maior cliente representa da receita (%)', '', PCT),
    ('Quanto os 5 maiores clientes representam (%)', '', PCT),
    ('Quanto os 10 maiores clientes representam (%)', '', PCT),
    ('De quanto em quanto tempo o cliente volta a comprar', 'Ex.: todo mês, a cada 6 meses, uma vez só.', None),
    ('Quanto tempo um cliente fica, em média', 'Em meses ou anos.', None),
    ('Prazo médio que você dá para o cliente pagar (dias)', '', N),
    ('Inadimplência (%)', 'Quanto do faturado não foi recebido.', PCT),
], col_valor=2, col_ajuda=3)
lin = subtitulo(p, lin + 1, 'Preço')
lin, _ = ficha(p, lin, [
    (f'Reajuste de preço feito em {ANO} (%)', 'Média. Zero se não reajustou.', PCT),
    ('Quando foi o último reajuste', 'Mês e ano.', None),
    ('Desconto médio dado sobre a tabela (%)', '', PCT),
    ('Como o preço é definido hoje', 'Custo + margem, olhando o concorrente, valor percebido, tabela do setor.', None),
], col_valor=2, col_ajuda=3)

# =====================================================================
# 4. Comercial
# =====================================================================
c4 = nova('4. Comercial', f'4. Comercial {ANO}',
          'Quem costuma ter: vendas. Sem o dado mês a mês, ponha a média em todos os meses. Vai para Coleta › Comercial e para Comercial e RH.',
          {'A': 42, 'N': 15, 'O': 70})
for i in range(2, 14):
    c4.column_dimensions[L(i)].width = 12
cabecalho(c4, 4, ['Indicador'] + MESES + ['Total do ano', 'O que é'])
lin, _ = tabela_mensal(c4, 5, [
    ('CLIENTES', [('Nº Total Clientes Ativos', 'Quantos clientes compraram ou tinham contrato ativo no mês.', N),
                  ('Nº Clientes Novos', 'Compraram pela primeira vez no mês.', N),
                  ('Nº Clientes Perdidos', 'Cancelaram ou deixaram de comprar no mês.', N)], None),
    ('FUNIL COMERCIAL', [('Nº Leads Gerados', 'Pessoas ou empresas que pediram contato, orçamento ou informação.', N),
                         ('Nº Leads Qualificados', 'Leads com perfil e condição de comprar.', N),
                         ('Nº Propostas Enviadas', 'Propostas ou orçamentos formais.', N),
                         ('Nº Vendas Fechadas', 'Quantidade de vendas fechadas, não o valor.', N)], None),
    ('PIPELINE', [('Pipeline Atual (R$)', 'Soma das propostas em aberto no fim do mês.', RS),
                  ('Ticket Médio Pipeline (R$)', 'Valor médio de uma proposta em aberto.', RS),
                  ('Ciclo de Vendas (dias)', 'Dias, em média, do primeiro contato até fechar.', N)], None),
])
c4.freeze_panes = 'B5'
lin = subtitulo(c4, lin + 1, f'De onde vieram as vendas em {ANO}', 'Um canal por linha: indicação, Instagram, Google, vendedor externo, loja, marketplace, parceiros, licitação...')
ini = lin + 1
fim = grade(c4, lin, [('Canal', None), ('Gasto no ano (R$)', RS), ('Leads no ano', N), ('Vendas no ano', N), ('Receita no ano (R$)', RS),
                      ('Custo por lead (calculado)', None), ('Conversão % (calculada)', None), ('Retorno: receita ÷ gasto (calculado)', None)], 8, 44, ident='canais')
for rr in range(ini, fim):
    for col, formula, fmt in ((6, f'=IF(AND(B{rr}>0,C{rr}>0),B{rr}/C{rr},"")', RS), (7, f'=IF(AND(C{rr}>0,D{rr}>0),D{rr}/C{rr}*100,"")', PCT),
                              (8, f'=IF(AND(B{rr}>0,E{rr}>0),E{rr}/B{rr},"")', '0.0')):
        c = c4.cell(rr, col, formula)
        c.number_format, c.fill, c.border = fmt, p_total, borda
        c.protection = Protection(locked=True)
lin = subtitulo(c4, fim + 1, 'Time de vendas')
lin, _ = ficha(c4, lin, [
    ('Nº de vendedores hoje', 'Quem vende a maior parte do tempo. Conte o dono se ele vende.', N),
    ('Quanto o dono representa das vendas (%)', '', PCT),
    ('Vendas por vendedor por mês (quantidade)', 'Média de um vendedor já treinado.', N),
    ('Meta mensal por vendedor hoje (R$)', '', RS),
    ('Como é a comissão', 'Ex.: 3% sobre a venda, fixo + bônus por meta.', None),
    ('Tempo para um vendedor novo render (meses)', '', N),
    ('Usa CRM ou controle de propostas?', '', ['Sim, CRM', 'Planilha', 'Caderno ou WhatsApp', 'Não controla']),
], col_valor=2, col_ajuda=15)

# =====================================================================
# 5. Pessoas
# =====================================================================
p5 = nova('5. Pessoas', f'5. Pessoas {ANO}',
          'Quem costuma ter: RH, departamento pessoal ou contador. Vai para Coleta › Pessoas e para Comercial e RH › Contratações.',
          {'A': 42, 'N': 15, 'O': 70})
for i in range(2, 14):
    p5.column_dimensions[L(i)].width = 12
cabecalho(p5, 4, ['Indicador'] + MESES + ['Total do ano', 'O que é'])
lin, _ = tabela_mensal(p5, 5, [
    ('EQUIPE', [('Nº Total Colaboradores', 'Pessoas na equipe no fim de cada mês (CLT, PJ fixo e sócios que trabalham).', N),
                ('Nº Contratações', 'Quantas entraram no mês.', N),
                ('Nº Desligamentos Voluntários', 'Quantas pediram para sair.', N),
                ('Nº Desligamentos Involuntários', 'Quantas a empresa desligou.', N)], None),
    ('CUSTOS', [('Folha Total (R$)', 'O mesmo total da folha da aba 2.', RS)], None),
    ('TREINAMENTO', [('Investimento T&D (R$)', 'Cursos, treinamentos e mentorias da equipe.', RS),
                     ('Horas de Treinamento', 'Total de horas da equipe no mês.', N),
                     ('Ganho/Resultado do T&D (R$)', 'Ganho que você atribui ao treinamento. Sem estimativa, em branco.', RS)], None),
    ('CLIMA', [('Taxa Absenteísmo (%)', 'Faltas ÷ dias que deveriam ser trabalhados × 100.', PCT),
               ('eNPS', 'Nota da pesquisa de satisfação da equipe (de -100 a 100). Sem pesquisa, em branco.', N)], None),
])
p5.freeze_panes = 'B5'
lin = subtitulo(p5, lin + 1, 'Equipe por setor, hoje', 'Um setor por linha: comercial, atendimento, produção, entrega, financeiro, administrativo, marketing...')
ini = lin + 1
fim = grade(p5, lin, [('Setor', None), ('Nº de pessoas', N), ('Custo total por mês (R$)', RS), ('Responsável', None), ('Falta gente?', ['Sim', 'Não', 'Sobra']),
                      ('Custo por pessoa (calculado)', None), ('Principal problema do setor', None)], 10, 44, ident='setores')
for rr in range(ini, fim):
    c = p5.cell(rr, 6, f'=IF(AND(B{rr}>0,C{rr}>0),C{rr}/B{rr},"")')
    c.number_format, c.fill, c.border = RS, p_total, borda
    c.protection = Protection(locked=True)
p5.column_dimensions['G'].width = 12

# =====================================================================
# 6. Marketing
# =====================================================================
m6 = nova('6. Marketing', f'6. Marketing {ANO}',
          'Quem costuma ter: marketing ou agência. Quem não anuncia preenche só o investimento. Vai para Coleta › Marketing.',
          {'A': 42, 'N': 15, 'O': 70})
for i in range(2, 14):
    m6.column_dimensions[L(i)].width = 12
cabecalho(m6, 4, ['Indicador'] + MESES + ['Total do ano', 'O que é'])
lin, _ = tabela_mensal(m6, 5, [
    ('INVESTIMENTOS', [('Investimento Total (R$)', 'Tudo o que foi gasto com marketing no mês (o total de Marketing da aba 2).', RS),
                       ('Mídia Paga (R$)', 'Só anúncios.', RS),
                       ('Conteúdo (R$)', 'Agência, vídeo, foto, redator, design.', RS)], None),
    ('ANÚNCIOS NA INTERNET', [('Impressões', 'Quantas vezes os anúncios foram exibidos.', N),
                              ('Cliques', 'Quantos cliques os anúncios tiveram.', N),
                              ('Conversões (Leads)', 'Quantos contatos vieram dos anúncios.', N)], None),
    ('PRESENÇA (opcional)', [('Seguidores no principal canal', 'No fim do mês.', N),
                             ('Visitas ao site', '', N),
                             ('Avaliações no Google (nota média)', '', '0.0')], None),
])
m6.freeze_panes = 'B5'

# =====================================================================
# 7. Caixa e dívidas
# =====================================================================
c7 = nova('7. Caixa e dívidas', '7. Caixa, dívidas e investimentos',
          'Quem costuma ter: financeiro ou contador. Vai para Coleta › Investimentos e para o Planejamento Financeiro (fluxo de caixa e balanço).',
          {'A': 44, 'B': 20, 'C': 18, 'D': 18, 'E': 18, 'F': 18, 'G': 40})
lin = subtitulo(c7, 4, f'Posição no fim de {ANO}')
lin, _ = ficha(c7, lin, [
    ('Dinheiro em caixa e bancos (R$)', 'Saldo de todas as contas e aplicações da empresa.', RS),
    ('A receber de clientes (R$)', 'Vendas feitas e ainda não recebidas.', RS),
    ('Estoque (R$)', 'A preço de custo.', RS),
    ('A pagar a fornecedores (R$)', 'Compras feitas e ainda não pagas.', RS),
    ('Impostos e folha em atraso (R$)', '', RS),
    ('Prazo médio de recebimento (dias)', 'Dias entre vender e receber.', N),
    ('Prazo médio de estoque (dias)', 'Dias que a mercadoria fica parada antes de vender. Serviço: zero.', N),
    ('Prazo médio de pagamento (dias)', 'Dias entre comprar e pagar o fornecedor.', N),
    ('Meses de custo fixo que o caixa cobre', 'Caixa ÷ custo fixo mensal. Calcule de cabeça ou deixe em branco.', '0.0'),
], col_valor=2, col_ajuda=7)
lin = subtitulo(c7, lin + 1, 'Empréstimos e financiamentos em aberto', 'Um por linha. Inclua cartão parcelado e cheque especial usado todo mês.')
lin = grade(c7, lin, [('Credor e finalidade', None), ('Saldo devedor (R$)', RS), ('Parcela mensal (R$)', RS), ('Juros ao mês (%)', '0.00'),
                      ('Parcelas que faltam', N), ('Garantia', None), ('Observação', None)], 6, ident='emprestimos')
lin = subtitulo(c7, lin + 1, f'Investimentos feitos em {ANO}', 'Máquinas, equipamentos, veículos, reforma, software comprado, móveis.')
lin = grade(c7, lin, [('O que foi comprado', None), ('Valor (R$)', RS), ('Mês', None), ('Vida útil (anos)', N), ('Como foi pago', ['À vista', 'Parcelado', 'Financiado', 'Leasing']),
                      ('', None), ('Observação', None)], 5)
lin = subtitulo(c7, lin + 1, f'Investimentos planejados para {PLANO}', 'Inclua marca, site e identidade visual, se forem projetos com custo e data.')
lin = grade(c7, lin, [('O que será feito ou comprado', None), ('Valor previsto (R$)', RS), ('Mês previsto', None), ('Vida útil (anos)', N),
                      ('Como pretende pagar', ['Caixa próprio', 'Empréstimo', 'Aporte dos sócios', 'Ainda não sei']), ('Prioridade', ['Alta', 'Média', 'Baixa']), ('O que isso destrava', None)], 8, ident='investimentos-planejados')

# =====================================================================
# 8. Mercado
# =====================================================================
m8 = nova('8. Mercado', '8. Mercado e estratégia',
          'Quem costuma ter: dono ou sócio. Vai para a Análise Estratégica. Aqui vale a sua leitura; não precisa de número exato.',
          {'A': 44, 'B': 34, 'C': 30, 'D': 30, 'E': 40})
lin = subtitulo(m8, 4, 'Mercado')
lin, _ = ficha(m8, lin, [
    ('Tamanho do mercado na sua área (R$ por ano)', 'Quanto os clientes da sua região gastam por ano com o que você vende. Estimativa.', RS),
    (f'O mercado deve crescer ou cair em {PLANO}? (%)', 'Positivo se cresce, negativo se encolhe.', PCT),
    ('Sua fatia do mercado hoje (%)', 'Sua receita ÷ tamanho do mercado.', PCT),
    ('Nº de concorrentes diretos', '', N),
    ('O que mais pesa na decisão do seu cliente', 'Preço, prazo, confiança, localização, qualidade, atendimento.', None),
    ('Seu principal diferencial', 'O que o cliente diz que só você faz.', None),
    (f'O que mudou no mercado em {ANO}', 'Concorrente novo, lei, tecnologia, hábito do cliente.', None),
    ('Onde você já usa inteligência artificial', 'Atendimento, conteúdo, orçamento, análise. "Não uso" também é resposta.', None),
], col_valor=2, col_ajuda=5)
lin = subtitulo(m8, lin + 1, 'Concorrentes', 'Os três que mais tiram venda de você.')
lin = grade(m8, lin, [('Concorrente', None), ('Preço em relação ao seu', ['Mais barato', 'Parecido', 'Mais caro']), ('Ponto forte dele', None), ('Ponto fraco dele', None), ('Por que o cliente escolhe ele', None)], 3, ident='concorrentes')
lin = subtitulo(m8, lin + 1, 'Forças, fraquezas, oportunidades e ameaças', 'Até cinco de cada. Uma frase curta por linha.')
cabecalho(m8, lin, ['Forças (dentro da empresa, ajudam)', 'Fraquezas (dentro, atrapalham)', 'Oportunidades (fora, ajudam)', 'Ameaças (fora, atrapalham)'], 32)
for k in range(5):
    chave(m8, lin + 1 + k, 'lista', 'swot')
    for i in range(1, 5):
        cc = m8.cell(lin + 1 + k, i)
        digitar(cc)
        cc.alignment = quebra
    m8.row_dimensions[lin + 1 + k].height = 30

# =====================================================================
# 9. Metas
# =====================================================================
m9 = nova(f'9. Metas {PLANO}', f'9. Metas de {PLANO}',
          'Quem preenche: os sócios, juntos. É o ponto de partida do orçamento: o sistema mostra o que cada área precisa entregar para chegar aqui.',
          {'A': 46, 'B': 22, 'C': 18, 'D': 18, 'E': 22, 'F': 40})
lin = subtitulo(m9, 4, 'Onde você quer chegar')
lin, _ = ficha(m9, lin, [
    (f'Quanto quer faturar em {PLANO} (R$)', 'Receita bruta do ano.', RS),
    (f'Quanto quer que sobre em {PLANO} (R$)', 'Lucro líquido do ano, depois de tudo.', RS),
    (f'Quantos clientes ativos quer ter no fim de {PLANO}', '', N),
    ('Ticket médio desejado (R$)', 'Quanto cada cliente gasta por mês, em média.', RS),
    (f'Reajuste médio de preço previsto para {PLANO} (%)', '', PCT),
    (f'Inflação que você espera para {PLANO} (%)', 'Usada para corrigir custos fixos e folha. Na dúvida, deixe em branco.', PCT),
    ('Quanto pode investir em marketing no ano (R$)', '', RS),
    ('Rotatividade máxima aceitável da equipe (%)', '', PCT),
    ('Quanto pretende investir em treinamento (R$)', '', RS),
], col_valor=2, col_ajuda=6)
lin = subtitulo(m9, lin + 1, f'Os três objetivos de {PLANO}', 'O que precisa ser verdade em dezembro para o ano ter valido a pena. Um por linha.')
for k in range(3):
    m9.cell(lin + k, 1, f'Objetivo {k + 1}').border = borda
    chave(m9, lin + k, 'lista', 'objetivos')
    for i in range(2, 7):
        digitar(m9.cell(lin + k, i))
    m9.merge_cells(start_row=lin + k, start_column=2, end_row=lin + k, end_column=6)
lin = subtitulo(m9, lin + 4, f'Contratações previstas para {PLANO}')
lin = grade(m9, lin, [('Cargo', None), ('Setor', None), ('Quantas pessoas', N), ('Mês de entrada', None), ('Custo mensal por pessoa (R$)', RS), ('Por que é necessária', None)], 8, ident='contratacoes')
lin = subtitulo(m9, lin + 1, 'O que pode impedir a meta', 'Os três maiores riscos e o que você faria se acontecerem.')
lin = grade(m9, lin, [('Risco', None), ('Chance', ['Alta', 'Média', 'Baixa']), ('Impacto', ['Alto', 'Médio', 'Baixo']), ('', None), ('', None), ('O que fazer se acontecer', None)], 3, ident='riscos')


# --- Modo exemplo: preenche TODAS as células de digitação com valores previsíveis e grava,
# ao lado, um JSON com o que foi posto em cada chave. É o gabarito dos testes do importador:
# o que o sistema lê do arquivo tem de ser igual a este JSON.
if '--exemplo' in sys.argv:
    import json
    esperado = {}
    for n_aba, w in enumerate(wb.worksheets):
        aba = slug(w.title)
        contagem = {}
        for lin in range(2, w.max_row + 1):
            k = w.cell(lin, COL_CHAVE).value
            if not k:
                continue
            valores = {}
            for col in range(1, COL_CHAVE):
                c = w.cell(lin, col)
                if c.protection.locked or type(c).__name__ == 'MergedCell':
                    continue
                opcoes = _opcoes.get((w.title, c.coordinate))
                if opcoes:
                    c.value = opcoes[(lin + col) % len(opcoes)]
                elif c.number_format == PCT:
                    c.value = round((lin % 40) + col / 10, 1)
                elif c.number_format != 'General':
                    c.value = round((n_aba * 1000 + lin * 10 + col) * 1.5, 2) if c.number_format in (RS, '0.00') else n_aba * 100 + lin + col
                else:
                    c.value = f'Texto {n_aba}-{lin}-{col}'
                valores[L(col)] = c.value
            if k.startswith('lista/'):
                contagem[k] = contagem.get(k, 0) + 1
                esperado.setdefault(aba, {}).setdefault(k, []).append(valores)
            else:
                esperado.setdefault(aba, {})[k] = valores
    with open(sys.argv[1].replace('.xlsx', '.esperado.json'), 'w') as arq:
        json.dump({'versao': VERSAO, 'anoBase': ANO, 'abas': esperado}, arq, ensure_ascii=False, indent=1)

wb.save(sys.argv[1])
print(wb.sheetnames)
print({k: v for k, v in pf.items() if 'Total' in k})
