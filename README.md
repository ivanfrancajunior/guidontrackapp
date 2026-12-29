# Tracker — Área de Clientes (Guidon Rodas)

Tracker interno da **Área de Clientes** da Guidon Rodas: controla as rodas de clientes que estão
na loja, o que já está pronto esperando retirada e há quantos dias — com prazo de 90 dias — e o
que já saiu (arquivados). Visual e componentes seguem o `guidonappv2`.

Fase 1 concluída conforme o design em
[`docs/superpowers/specs/2026-12-29-tracker-area-clientes-design.md`](docs/superpowers/specs/2026-12-29-tracker-area-clientes-design.md)
e o plano em
[`docs/superpowers/plans/2026-12-29-tracker-area-clientes.md`](docs/superpowers/plans/2026-12-29-tracker-area-clientes.md).

## Stack

- **Astro 7** (`output: 'server'`) + **React 19** (islands) + **Tailwind CSS v4** (tokens do Guidon)
- **Turso / libSQL** (`@libsql/client`) — em dev, sem envs, usa o arquivo local `local.db`
- **Vitest** para regras de prazo, validação, busca, repositórios e rotas `/api`
- Deploy no **Netlify** com adapter duplo: `@astrojs/netlify` quando `NETLIFY=true`, senão
  `@astrojs/node` standalone (mesmo padrão do `guidon-storeapp-v2`)

## Rodar localmente

Requisitos: Node 22+ (o projeto usa `node --env-file-if-exists`).

```bash
npm install
npm run dev
```

`npm run dev` aplica as migrações em `db/migrations/` no `local.db` e sobe o Astro em
`http://localhost:4321`.

Para usar o Turso também em dev, copie `.env.example` para `.env` e preencha
`TURSO_DATABASE_URL` e `TURSO_AUTH_TOKEN`.

### Scripts

| Script | O que faz |
| --- | --- |
| `npm run dev` | Migra o banco local e sobe o servidor de desenvolvimento |
| `npm test` | Roda a suíte Vitest (45 testes) |
| `npm run check` | `astro check` (TypeScript + Astro) |
| `npm run build` | Build de produção (Node standalone; na Netlify usa o adapter Netlify) |
| `npm run preview` | Serve o build de produção |
| `npm run db:migrate` | Aplica as migrações no destino de `TURSO_DATABASE_URL` (ou `local.db`) |

## Regras da Fase 1

- **Cartão = cliente + 1..N O.E.s.** Obrigatórios: cliente, telefone, serviço e pelo menos uma
  O.E. (normalizada em maiúsculas, sem duplicatas).
- **Estados:** `Em andamento` → `Concluído (ainda na loja)` → `Arquivado`.
  - **Concluir** exige data de finalização + ≥ 1 foto (validado no servidor).
  - **Reabrir** limpa a data (a data antiga fica no histórico).
  - **Arquivar** é manual, com motivo opcional; **Desarquivar** volta para Concluído se ainda tem
    data + foto, senão Em andamento.
  - **Retirada parcial** só registra um evento no histórico (nota opcional); o cartão continua na
    loja.
- **Prazo de 90 dias** contado da Data de finalização: 0–30 verde, 31–89 âmbar, ≥ 90 vermelho
  ("prazo vencido"). Filtro **Vencidos** na aba/coluna Concluídos. Nada é arquivado ou notificado
  automaticamente.
- **Datas na tela e na digitação em `DD-MM-YYYY`** (máscara `dd-mm-aaaa`); o banco e o cálculo
  usam ISO `YYYY-MM-DD`, no fuso `America/Sao_Paulo`.
- **Fotos:** redimensionadas no navegador (lado maior 1600 px, JPEG ~0,82), guardadas como BLOB no
  Turso e servidas por `GET /api/fotos/[id]`. Não é possível remover a última foto de um cartão
  concluído.
- **Sem login nesta fase.** Toda escrita passa por `/api` para um middleware de autenticação poder
  ser adicionado depois.
- **Arquivados** ficam fora do quadro (`/`), visíveis apenas em `/arquivados`.

## Estrutura

```
db/migrations/0001_init.sql          cards, card_oes, card_fotos, card_historico
scripts/migrate.mjs                  aplicador de migrações (Turso ou local.db)
src/lib/                             regras puras (prazo, validação, busca) + repositórios + db
src/components/                      TrackerApp, CartaoItem, CartaoDialog, CartaoForm, ArquivadosApp
src/components/ui/                   Button, Card, Badge, Input, Dialog (estilo Guidon)
src/layouts/BaseLayout.astro         header/nav/footer do Guidon
src/pages/index.astro                quadro/lista (SSR + ilha)
src/pages/arquivados.astro           arquivados (SSR + ilha)
src/pages/api/cards/...              criar/listar/editar e ações (concluir, arquivar, …)
src/pages/api/fotos/[id].ts          servir (GET) e remover (DELETE) foto
tests/                               Vitest (SQLite temporário em tests/.tmp)
docs/superpowers/                    design, plano e skills do superpowers
.opencode/skills/                    skills do obra/superpowers copiadas para o repo
```

## Deploy no Netlify

1. Crie o banco no Turso e gere um token:

   ```bash
   turso db create guidon-tracker
   turso db show guidon-tracker --url          # TURSO_DATABASE_URL
   turso db tokens create guidon-tracker       # TURSO_AUTH_TOKEN
   ```

2. No Netlify (Site configuration → Environment variables), cadastre as duas variáveis com escopo
   **Builds + Functions** — nunca com prefixo `PUBLIC_`:
   - `TURSO_DATABASE_URL`
   - `TURSO_AUTH_TOKEN`

3. Conecte o repositório. O `netlify.toml` já define:
   - build command `npm run db:migrate && npm run build` (migra o Turso antes do build);
   - `NODE_VERSION = 22`;
   - adapter Netlify ativado automaticamente porque a Netlify define `NETLIFY=true`.

## Fora da Fase 1

Importador CSV (próximas rodadas), login/PIN, notificações automáticas/WhatsApp, preço/sinal/saldo,
O.E. completa, etapas de produção, rodas da casa/estoque, Trello/MCP e módulo jurídico.
