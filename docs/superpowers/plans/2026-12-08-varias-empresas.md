# Várias empresas no mesmo login — plano de implementação (fase 1)

> **Para quem executa:** use `executing-plans`. Um commit por tarefa. `usePlanData.tsx`: leia por faixa.

**Desenho:** `docs/superpowers/specs/2026-12-08-varias-empresas-design.md` (aprovado pelo Leonardo em 08/12/2026: "ok. faz").

**Nível:** Estrutural + Sensível (`supabase/**`, `src/services/**`, `src/hooks/usePlanData.tsx`).

**Objetivo da fase 1:** trocar de empresa e criar empresa dentro do mesmo login. O quadro do grupo é a fase 2; o admin
abrir as empresas do cliente é a fase 3.

## Restrições globais

- `planos` e `src/services/planos.ts` não mudam: a empresa 1 lê e grava exatamente como hoje (mesmas chamadas, mesmos
  argumentos, mesmas chaves no navegador). Os testes que já existem passam sem edição.
- O app publicado **antes** da migração continua funcionando: sem a tabela nova, a lista é só a empresa 1 e o botão
  "Adicionar empresa" não aparece.
- Nada grava sem clique. Empresa nova abre em branco; só as escolhas de IA do perfil (provedor e chaves) são copiadas,
  e a tela diz isso antes do clique.
- A gravação vai para a empresa **cujos dados estão na tela** (`empresaCarregada`), nunca para a escolhida no seletor.
- Sem `delete`. Sem ano fixo. Texto em português simples. Node 24. Teste visto falhando antes.

## Tarefa 1 — Banco (`supabase/migrations/20261208000000_varias_empresas.sql`, `tests/db/empresas.test.ts`)

`public.planos_das_empresas (user_id, empresa int check 2..5, ano, dados, atualizado_em)`, chave
`(user_id, empresa, ano)`; `dados` com o mesmo check de `planos`; gatilho próprio de `atualizado_em`; RLS e privilégios
no molde de `planos` (select/insert/update só do dono liberado, ano de 2026 ao ano UTC + 1; sem delete).

## Tarefa 2 — Serviço (`src/services/empresas.ts`, `repositorioDoPlano.ts`)

- `EMPRESA_PRINCIPAL = 1`, `MAXIMO_DE_EMPRESAS = 5`, `empresaValida(v): number | null`.
- `listarEmpresas(cliente, uid): Promise<{ empresas: Empresa[]; disponivel: boolean }>` (`Empresa = { numero, nome }`):
  a 1 sempre vem; nome = `companyProfile.name` do ano mais recente; tabela ausente (`42P01`/`PGRST205`) → só a 1 e
  `disponivel: false`; outro erro é lançado.
- `listarPlanosDaEmpresa`, `carregarPlanoDaEmpresa`, `salvarPlanoDaEmpresa`, `criarPlanoDaEmpresaSeNaoExistir`:
  as de `planos.ts`, na tabela nova, com `empresa`.
- `criarEmpresa(cliente, uid, ano, dados): Promise<number>`: próximo número livre; passou do teto → erro em português.
- Navegador: `chaveLocalDaEmpresa(uid, empresa, ano)`, `listarPlanosLocaisDaEmpresa`, `listarEmpresasLocais`.
- `repositorioProprio(cliente, uid, empresa = 1)`: 1 → `planos.ts` como hoje; 2+ → `empresas.ts`.

## Tarefa 3 — Provider (`usePlanData.tsx`, `types.ts`)

Contexto novo: `empresas`, `empresaAberta`, `trocarEmpresa(n)`, `criarEmpresa()`, `criandoEmpresa`, `podeCriarEmpresa`.
`empresaCarregada` entra no estado no mesmo commit dos dados. A empresa aberta fica em `plan:empresa:{uid}`; valor
estragado ou empresa fora da lista = 1. No plano de cliente (admin) nada disso existe: só a empresa 1.

## Tarefa 4 — Menu (`Sidebar.tsx`)

Seletor "Empresa" (com 2 ou mais) e "Adicionar empresa" com confirmação na própria tela (sem `window.confirm`).

## Foco da revisão

1. Trocar de empresa com edição pendente: grava na empresa de origem, nunca na de destino.
2. Autosave disparado durante a troca: não grava (carga em andamento) nem cruza empresas.
3. `plan:empresa:{uid}` estragado, ou apontando para empresa que não existe: abre a 1 e não cria nada.
4. App novo com banco velho (sem a tabela): tudo como hoje.
5. Sexta empresa, duas abas criando ao mesmo tempo: sem sobrescrever plano.

## Passos humanos

1. `supabase db push` (aplica `20261208000000_varias_empresas.sql`) — pode ser antes ou depois de publicar o app.
