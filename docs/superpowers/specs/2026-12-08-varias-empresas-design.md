# Várias empresas no mesmo login — desenho

**Origem:** Leonardo, 08/12/2026, a partir da dúvida de um aluno com mais de uma empresa: "eu preciso poder ver mais de
uma empresa" e "a pessoa tem acesso por login... e pode ter mais de uma empresa... isso não muda".

**Nível:** Estrutural + Sensível (`supabase/**`, `src/services/planos.ts`, `src/hooks/usePlanData.tsx`, `src/App.tsx`).

## O que se quer

- O acesso continua sendo por login (uma conta, uma liberação, uma assinatura). Isso não muda.
- Dentro do login a pessoa pode ter mais de uma empresa. Cada empresa tem o seu plano completo, igual ao de hoje.
- A pessoa troca de empresa na tela e vê as empresas juntas num quadro do grupo.

## O que não se quer

- Nenhum plano que já existe muda de número, de lugar ou de formato. Ele vira a "empresa 1" sem ser tocado.
- Nada é copiado de uma empresa para outra sem clique. Empresa nova abre em branco.
- O quadro do grupo não inventa conta: é soma simples, e diz isso na tela.

## Abordagens

1. **Tabela nova só para as empresas a mais (escolhida).** `planos` fica como está (empresa 1). As empresas 2 em
   diante moram em `planos_das_empresas (user_id, empresa, ano, dados)`, com as mesmas regras de acesso de `planos`.
   O banco pode ser atualizado a qualquer hora, antes do app: o app antigo nem enxerga a tabela nova.
2. Coluna `empresa` em `planos`, com a chave passando a `(user_id, empresa, ano)`. Uma tabela só, mas troca a chave
   da tabela que guarda todos os planos de hoje: entre aplicar no banco e publicar o app, toda gravação falharia
   (o app grava com `onConflict: 'user_id,ano'`), e as funções do admin teriam de mudar no mesmo passo.
3. Guardar as empresas dentro do JSON do plano. Descartada: o limite de 1 MiB por plano estoura e todas as telas
   teriam de aprender a ler "qual empresa".

A 1 custa um desvio no código de leitura e gravação e ganha o que mais importa aqui: zero risco para os planos de hoje.

## Desenho

### Banco (migração nova; aplicar é passo humano)

- `public.planos_das_empresas`: `user_id uuid` (→ `auth.users`, cascade), `empresa int check (empresa between 2 and 5)`,
  `ano int`, `dados jsonb` (mesmo check de objeto e de 1 MiB), `atualizado_em`; chave `(user_id, empresa, ano)`.
- RLS igual à de `planos`: cada um só lê e grava o que é seu, com `posso_usar_o_espaco()` e os mesmos limites de ano.
- Teto de 5 empresas por login (empresa 1 + 4): sem teto, uma conta liberada encheria o banco.
- Admin (fase 3): funções `anos_da_empresa_do_cliente`, `plano_da_empresa_do_cliente`, `salvar_plano_da_empresa_do_cliente`,
  no molde das que já existem, com a mesma conferência de `sou_admin()` e o mesmo registro.

### App

- `services/planos.ts`: `listarEmpresas`, e `empresa` (padrão 1) em `listarPlanos`, `carregarPlano`, `salvarPlano`,
  `criarPlanoSeNaoExistir`. Empresa 1 → `planos`, sem mudar nenhuma chamada de hoje; 2+ → tabela nova.
  Navegador (modo local): empresa 1 usa as chaves de hoje; 2+ usa `plan_data_{uid}_e{n}` e `plan_data_{uid}_e{n}_{ano}`.
- `usePlanData`: estado `empresaAberta` (padrão 1), `empresas` (número + nome), `trocarEmpresa(n)`, `criarEmpresa()`.
  Trocar de empresa segue o caminho de trocar de ano: grava o que está pendente, cancela a carga em andamento, carrega.
  A empresa aberta fica lembrada no navegador; valor estragado ou empresa que não existe = empresa 1.
- Nome da empresa: `companyProfile.name` do plano mais recente dela; vazio = "Empresa 2".
- Tela: seletor de empresa junto do seletor de ano, com "Adicionar empresa" (pede confirmação, abre em branco em
  Configurações). Com uma empresa só, a tela fica como hoje mais o botão de adicionar.
- **Quadro "Grupo"** (view nova, só aparece com 2 ou mais empresas): para o ano aberto, uma linha por empresa e a
  linha do total, só leitura: receita do ano base, meta de receita, receita e resultado do cenário base, caixa no fim
  do ano. Empresa sem plano no ano aparece como "sem plano em {ano}", fora da soma. Frase fixa: "Soma simples: o que
  uma empresa vende para a outra não é descontado." Cada linha tem "Abrir esta empresa".
- Chave de IA: é do navegador e do login, vale para todas as empresas.

### Fases (cada uma publicável sozinha)

1. Banco + serviços + trocar e criar empresa.
2. Quadro do grupo.
3. Admin abre as empresas do cliente; painel do admin conta as empresas.

## Decisões minhas (o dono pode trocar)

- Total do grupo é soma simples, sem descontar vendas entre as empresas.
- Vale para todos os logins, sem liberação à parte.
- Teto de 5 empresas por login.
- Excluir empresa não entra agora (apagar dado é passo humano).

## O que fica para quem implementa

Nomes internos, layout do seletor e do quadro, e os textos, dentro das regras do projeto (português simples, sem ano fixo).
