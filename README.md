# Tracker — Área de Clientes (Guidon Rodas)

Tracker interno da **Área de Clientes** da Guidon Rodas: controla as rodas de clientes que estão
na loja, o que já está pronto esperando retirada e há quantos dias — com prazo de 90 dias — e o
que já saiu (arquivados). Visual e componentes seguem o `guidonappv2`. O acesso é protegido por
um **PIN único da loja**.

Fase 1 conforme o design em
[`docs/superpowers/specs/2026-12-29-tracker-area-clientes-design.md`](docs/superpowers/specs/2026-12-29-tracker-area-clientes-design.md)
e o plano em
[`docs/superpowers/plans/2026-12-29-tracker-area-clientes.md`](docs/superpowers/plans/2026-12-29-tracker-area-clientes.md).
Fase 2 (acesso por PIN) em
[`docs/superpowers/specs/2026-12-30-acesso-pin-design.md`](docs/superpowers/specs/2026-12-30-acesso-pin-design.md).

## Stack

- **Astro 7** (`output: 'server'`) + **React 19** (islands) + **Tailwind CSS v4** (tokens do Guidon)
- **Turso / libSQL** (`@libsql/client`) — em dev, sem envs, usa o arquivo local `local.db`
- **Acesso por PIN** com cookie de sessão `HttpOnly` assinado (HMAC-SHA256 via Web Crypto)
- **Vitest** para regras de prazo, validação, busca, repositórios, rotas `/api` e autenticação
- Deploy no **Netlify** com adapter duplo: `@astrojs/netlify` quando `NETLIFY=true`, senão
  `@astrojs/node` standalone (mesmo padrão do `guidon-storeapp-v2`)

## Rodar localmente

Requisitos: Node 22+ (o projeto usa `node --env-file-if-exists`).

```bash
npm install
cp .env.example .env   # preencha APP_PIN e SESSION_SECRET (obrigatórios para entrar)
npm run dev
```

`npm run dev` aplica as migrações em `db/migrations/` no `local.db` e sobe o Astro em
`http://localhost:4321`. Sem `APP_PIN` ou `SESSION_SECRET` no ambiente, o app abre a tela de login
com aviso de acesso não configurado e não libera nada (falha fechada).

Para usar o Turso também em dev, preencha `TURSO_DATABASE_URL` e `TURSO_AUTH_TOKEN` no `.env`.
Para gerar o `SESSION_SECRET`:

```bash
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

### Scripts

| Script | O que faz |
| --- | --- |
| `npm run dev` | Migra o banco local e sobe o servidor de desenvolvimento |
| `npm test` | Roda a suíte Vitest (66 testes) |
| `npm run check` | `astro check` (TypeScript + Astro) |
| `npm run build` | Build de produção (Node standalone; na Netlify usa o adapter Netlify) |
| `npm run preview` | Serve o build de produção |
| `npm run db:migrate` | Aplica as migrações no destino de `TURSO_DATABASE_URL` (ou `local.db`) |

## Regras da Fase 1

- **Serviço = cliente + 1..N O.E.s.** Obrigatórios: cliente, telefone, serviço e pelo menos uma
  O.E. (normalizada em maiúsculas, sem duplicatas).
- **Estados:** `Em andamento` → `Concluído (ainda na loja)` → `Arquivado`.
  - **Concluir** exige data de finalização + ≥ 1 foto (validado no servidor).
  - **Reabrir** limpa a data (a data antiga fica no histórico).
  - **Arquivar** é manual, com motivo opcional; **Desarquivar** volta para Concluído se ainda tem
    data + foto, senão Em andamento.
  - **Retirada parcial** só registra um evento no histórico (nota opcional); o serviço continua na
    loja.
- **Prazo de 90 dias** contado da Data de finalização: 0–30 verde, 31–89 âmbar, ≥ 90 vermelho
  ("prazo vencido"). Filtro **Vencidos** na aba/coluna Concluídos. Nada é arquivado ou notificado
  automaticamente.
- **Datas na tela e na digitação em `DD-MM-YYYY`** (máscara `dd-mm-aaaa`); o banco e o cálculo
  usam ISO `YYYY-MM-DD`, no fuso `America/Sao_Paulo`.
- **Fotos:** redimensionadas no navegador (lado maior 1600 px, JPEG ~0,82), guardadas como BLOB no
  Turso e servidas por `GET /api/fotos/[id]`. Não é possível remover a última foto de um serviço
  concluído.
- **Acesso por PIN** (abaixo). Toda escrita passa por `/api`.
- **Arquivados** ficam fora do quadro (`/`), visíveis apenas em `/arquivados`.

## Acesso (PIN)

- **Um PIN único da loja** em `APP_PIN` (variável de ambiente do servidor, nunca no código) e
  `SESSION_SECRET` para assinar a sessão. O `.env` local é ignorado pelo git.
- **`/login`** pede o PIN (só dígitos). PIN certo cria um cookie `guidon_tracker_session` com
  `HttpOnly`, `SameSite=Lax`, `Secure` em HTTPS (produção), válido por **90 dias**.
- **Middleware** (`src/middleware.ts`) protege todas as páginas e rotas `/api`: sem sessão,
  páginas redirecionam para `/login?next=<caminho>` e `/api/*` responde `401`. Ficam públicas só
  `/login`, `/api/auth/login`, `/api/auth/logout` e assets.
- **Sair** no header faz `POST /api/auth/logout`, apaga o cookie e volta para `/login`.
- **Tentativas erradas:** após 5 erros em 1 minuto, o IP fica bloqueado por 1 minuto (limitador em
  memória, best-effort por instância) e cada erro tem um atraso curto.
- **Falha fechada:** sem `APP_PIN` ou `SESSION_SECRET`, ninguém entra e o login responde `503`.
- **Não há usuários, perfis ou permissões** — é um PIN compartilhado pela equipe.

## Estrutura

```
db/migrations/0001_init.sql          cards, card_oes, card_fotos, card_historico
scripts/migrate.mjs                  aplicador de migrações (Turso ou local.db)
src/middleware.ts                    protege páginas e /api (sessão por PIN)
src/lib/                             regras puras (prazo, validação, busca, auth, rate-limit) + repositórios + db
src/components/                      TrackerApp, CartaoItem, CartaoDialog, CartaoForm, ArquivadosApp, LoginForm
src/components/ui/                   Button, Card, Badge, Input, Dialog (estilo Guidon)
src/layouts/BaseLayout.astro         header/nav/footer do Guidon (com botão Sair)
src/pages/index.astro                quadro/lista (SSR + ilha)
src/pages/arquivados.astro           arquivados (SSR + ilha)
src/pages/login.astro                tela de PIN
src/pages/api/auth/                  login (POST) e logout (POST)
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

   Coloque os dois valores no `.env` da raiz e rode `npm run db:migrate` para criar as
   tabelas no Turso (o script valida o token e mostra as tabelas criadas). O mesmo comando é
   executado no build da Netlify, então as migrações também rodam no deploy.

2. No Netlify (Site configuration → Environment variables), cadastre as variáveis com escopo
   **Builds + Functions** — nunca com prefixo `PUBLIC_`:
   - `TURSO_DATABASE_URL`
   - `TURSO_AUTH_TOKEN`
   - `APP_PIN` (o PIN combinado da loja)
   - `SESSION_SECRET` (string aleatória longa; gerar como acima — se trocar, todas as sessões caem)

3. Conecte o repositório. O `netlify.toml` já define:
   - build command `npm run db:migrate && npm run build` (migra o Turso antes do build);
   - `NODE_VERSION = 22`;
   - adapter Netlify ativado automaticamente porque a Netlify define `NETLIFY=true`.

## Roadmap

- **Fase 1 — tracker da Área de Clientes:** concluída (serviços, O.E.s, fotos, prazo de 90 dias,
  arquivados, retirada parcial).
- **Fase 2 — acesso por PIN + deploy:** PIN implementado; falta publicar (Turso + Netlify).
- **Depois:** ajustes guiados pelo uso real no balcão; lembrete/aviso de vencidos, se fizer sentido.
- **Fora do roadmap:** importador CSV, login multiusuário/perfis, notificações automáticas/WhatsApp,
  preço/sinal/saldo, O.E. completa, etapas de produção, rodas da casa/estoque, módulo jurídico.
