# Área de Clientes (tracker) — Plano de Implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Construir a Fase 1 do tracker da Guidon: quadro/lista da Área de Clientes com cartões por cliente (1..N O.E.s), fotos, conclusão com data + foto obrigatória, prazo de 90 dias, arquivamento separado e desarquivamento.

**Architecture:** Astro 7 SSR (`output: 'server'`) com adapter duplo (`@astrojs/netlify` quando `NETLIFY=true`, senão `@astrojs/node` standalone), React islands para interação, rotas `/api` para todas as escritas, Turso (`@libsql/client`) como banco (arquivo local em dev) com BLOBs de foto. Regras puras (prazo, validação) e repositórios testados com Vitest em SQLite local.

**Tech Stack:** Astro 7, React 19, Tailwind CSS v4, `@fontsource-variable/inter`, lucide-react, class-variance-authority, clsx, tailwind-merge, zod, `@libsql/client`, Vitest, TypeScript.

**Spec:** `docs/superpowers/specs/2026-12-29-tracker-area-clientes-design.md`

## Global Constraints

- Visual do `guidonappv2` (`guidon_wheels/web`, branch `dev`): papel `#f3f0e6`, superfície `#fff`, tinta `#171613`, muted `#5c584e`, linha `#d9d3c3`, linha forte `#8f8877`, marca `#f5e400` / `#e3d300` / `#faf5c8`, ok `#166534` / `#e8f3eb`, warn `#7a4f00` / `#fcf3d9`, danger `#a3241c` / `#fbecea`. Amarelo só em ação primária/ativo. Inter Variable. Ícones lucide stroke 1.5.
- Datas visíveis e digitadas em `DD-MM-YYYY` (máscara `dd-mm-aaaa`); banco guarda `YYYY-MM-DD`; fuso America/Sao_Paulo.
- Obrigatórios no cartão: cliente, telefone, serviço, ≥ 1 O.E. Concluir exige data de finalização válida + ≥ 1 foto (servidor valida).
- 90 dias a partir de `data_finalizacao`: 0–30 ok, 31–89 atenção, ≥ 90 vencido. Nada automático.
- Segredos apenas no servidor (`TURSO_DATABASE_URL`, `TURSO_AUTH_TOKEN`); nunca `PUBLIC_*`. Sem login na Fase 1; escritas só via `/api`. (Fase 2: PIN único da loja via middleware, ver `docs/superpowers/specs/2026-12-30-acesso-pin-design.md`.)
- Fora do escopo: login multiusuário, notificações, preço, OE completa, produção, rodas da casa, jurídico.
- Sem Vercel. Deploy no Netlify.

## Review Focus

- **Fuso/dia virado:** um cartão concluído às 22h em São Paulo deve contar dias por data de calendário em SP, não UTC (teste com `now` em UTC de dia seguinte).
- **Data inválida no input:** `31-02-2026`, `29-02-2025`, texto livre — devem ser recusados no servidor e não gravar.
- **Última foto de cartão concluído:** DELETE deve falhar (409) e manter a foto; após desarquivar/reabrir a regra acompanha o status atual.
- **Transição inválida:** concluir duas vezes, reabrir o que não está concluído, desarquivar o que não está arquivado → 409 com mensagem, sem alterar dados.
- **O.E. duplicada / vazia / com espaços:** normalizada (trim + maiúscula + dedupe) e pelo menos uma obrigatória.

---

### Task 1: Fundação do projeto (Astro + Tailwind Guidon + banco local)

**Files:**
- Create: `package.json`, `astro.config.mjs`, `tsconfig.json`, `vitest.config.ts`, `netlify.toml`, `.env.example`, `.gitignore`
- Create: `src/styles/global.css`, `src/assets/logo-guidon-72.png`, `src/env.d.ts`
- Create: `db/migrations/0001_init.sql`, `scripts/migrate.mjs`

**Interfaces:**
- Produces: `npm run dev` (migra e sobe Astro), `npm run db:migrate`, `npm test`, `npm run build`.

- [ ] Criar `package.json` com scripts `dev`, `build`, `preview`, `check`, `test`, `db:migrate`; deps Astro 7 + React + Tailwind 4 + libsql + zod + lucide + cva/clsx/tailwind-merge + Inter; devDeps Vitest, TypeScript, `@types/*`.
- [ ] `astro.config.mjs`: `output: 'server'`, adapter netlify se `process.env.NETLIFY === 'true'` senão `node({ mode: 'standalone' })`, integração react, plugin `@tailwindcss/vite`, `build.inlineStylesheets: 'always'`.
- [ ] `global.css` com `@theme` dos tokens Guidon (incluindo ok/ok-soft), base (body, selection, focus-visible) e `.anim-enter`/`.scroll-slim` copiados do Guidon.
- [ ] `0001_init.sql` com `cards`, `card_oes`, `card_fotos`, `card_historico` e índices.
- [ ] `scripts/migrate.mjs` lê `db/migrations/*.sql` em ordem e executa com `executeMultiple` no Turso (`TURSO_DATABASE_URL`/`TURSO_AUTH_TOKEN`) ou `file:local.db`.
- [ ] Baixar o logo oficial para `src/assets/logo-guidon-72.png`.
- [ ] Verificar: `npm install`, `npm run db:migrate` cria `local.db`, `npm test` roda (0 testes). Commit.

### Task 2: Tipos, erros, prazo e validação (TDD)

**Files:**
- Create: `src/lib/types.ts`, `src/lib/errors.ts`, `src/lib/prazo.ts`, `src/lib/validation.ts`, `src/lib/constants.ts`, `src/lib/utils.ts`, `src/lib/search.ts`
- Test: `tests/prazo.test.ts`, `tests/validation.test.ts`, `tests/search.test.ts`

**Interfaces:**
- `hojeSP(now?: Date): string` (ISO), `formatarData(iso): string` (`DD-MM-YYYY`), `formatarDataHora(isoDatetime): string` (`DD-MM-YYYY HH:mm` em SP), `parseDataInput(valor: string): string | null` (aceita `DD-MM-YYYY` → ISO), `mascararData(valor: string): string`, `diffDias(dataIso, hojeIso): number`, `diasParados(dataIso, hojeIso): number`, `classificarPrazo(dias): 'ok'|'warn'|'vencido'`.
- `AppError extends Error { status: number }`.
- `parseCardInput(raw: unknown): CardInput`; `parseDataFinalizacao(raw: unknown): string` (ISO); `parseTextoOpcional(raw, max, msg): string | null`; `parseMotivo(raw): string | null`.
- `normalizarBusca(s): string`, `telefoneDigitos(s): string`, `cartaoCombina(card: {cliente, telefone, oes}, q: string): boolean`.
- `RESPONSAVEIS = ['FP','Tiago','Bruno','Alessandro','Outro']`.

- [ ] **Testes primeiro** (`tests/prazo.test.ts`): `formatarData('2026-12-28') === '28-12-2026'`; `parseDataInput('28-12-2026') === '2026-12-28'`; `parseDataInput('31-02-2026') === null`; `parseDataInput('29-02-2025') === null`; `parseDataInput('29-02-2024') === '2024-02-29'`; `mascararData('28122026') === '28-12-2026'`; `diffDias('2026-12-01','2026-12-31') === 30`; `diasParados('2026-12-31','2026-12-01') === 0`; `classificarPrazo(30)==='ok'`, `31==='warn'`, `89==='warn'`, `90==='vencido'`; `hojeSP(new Date('2026-12-29T01:30:00Z')) === '2026-12-28'`; `formatarDataHora('2026-12-29T01:30:00Z') === '28-12-2026 22:30'`.
- [ ] Rodar `npx vitest run tests/prazo.test.ts` → falha (módulo não existe).
- [ ] Implementar `prazo.ts` (cálculo de dias por `Date.UTC` das partes da data; SP via `Intl.DateTimeFormat` timeZone `America/Sao_Paulo`).
- [ ] **Testes** (`validation.test.ts`): cliente/telefone/serviço vazios → ZodError; sem O.E. → erro "Informe pelo menos uma O.E."; `oes: [' 6150 ', '6150', 'abc']` → `['6150','ABC']`; opcionais vazios viram `null`; `parseDataFinalizacao('28-12-2026') === '2026-12-28'`; inválida lança.
- [ ] Implementar `validation.ts` com zod (mensagens em pt-BR). Rodar testes → PASS.
- [ ] **Testes** (`search.test.ts`): busca "joao" casa "João" (sem acento), "9999" casa telefone `(21) 99999-9182`, "6150" casa O.E. `6150`, busca vazia casa tudo. Implementar `search.ts`.
- [ ] Commit.

### Task 3: Banco e repositório de cartões (TDD)

**Files:**
- Create: `src/lib/db.ts`, `src/lib/cards.ts`
- Test: `tests/helpers/db.ts`, `tests/cards.test.ts`

**Interfaces:**
- `getClient(): Client` em `db.ts` (env `TURSO_DATABASE_URL`/`TURSO_AUTH_TOKEN` ou `file:local.db`; `import.meta.env` fallback).
- `CardsPorStatus = { em_andamento: Card[]; concluido: Card[]; arquivado: Card[] }`.
- `getAllCards(db): Promise<CardsPorStatus>`, `getCard(db, id): Promise<Card>`, `createCard(db, input: CardInput, now?: Date): Promise<Card>`, `updateCard(db, id, input: CardInput, now?: Date): Promise<Card>`, `concluirCard(db, id, dataInput: unknown, now?: Date)`, `arquivarCard(db, id, motivoInput?: unknown, now?)`, `desarquivarCard(db, id, now?)`, `reabrirCard(db, id, now?)`, `registrarRetiradaParcial(db, id, notaInput?: unknown, now?)` — todas retornam o `Card` (detalhe com histórico).

- [ ] Testes de `createCard`: cria em `em_andamento`, normaliza O.E.s, grava histórico `criado`; `getCard` inexistente → `AppError` 404; `getAllCards` agrupa e ordena (Concluídos por data asc, Em andamento por criado_em asc).
- [ ] Testes de transições: `concluirCard` sem foto → `AppError` 400; com foto → status `concluido`, data ISO, histórico `concluido`; data inválida → 400; concluir de novo → 409. `arquivarCard` (motivo opcional), `desarquivarCard` volta `concluido` (data+foto) ou `em_andamento`; `reabrirCard` limpa data e registra data antiga na nota; `retiradaParcial` só em `concluido` e grava histórico.
- [ ] Implementar `cards.ts` com `db.batch(..., 'write')` para escritas multi-statement e leitura montando `oes`/`fotos`/`historico`.
- [ ] Rodar `npx vitest run tests/cards.test.ts` → PASS. Commit.

### Task 4: Fotos no banco (TDD)

**Files:**
- Create: `src/lib/fotos.ts`
- Test: `tests/fotos.test.ts`

**Interfaces:**
- `MIME_PERMITIDOS`, `TAMANHO_MAX_FOTO = 2_000_000`.
- `addFoto(db, cardId, arquivo: { mime: string; dados: Uint8Array }, now?): Promise<Card>`.
- `getFoto(db, id): Promise<{ mime: string; dados: Uint8Array; tamanho: number } | null>`.
- `deleteFoto(db, id): Promise<void>`.

- [ ] Testes: adicionar JPEG guarda bytes idênticos; mime inválido/tamanho > max → 400; cartão inexistente → 404; `getFoto` inexistente → null; `deleteFoto` do único de cartão `concluido` → 409 e foto permanece; de cartão `em_andamento` → apaga; com 2 fotos em `concluido` apaga uma.
- [ ] Implementar e rodar → PASS. Commit.

### Task 5: Rotas `/api` (TDD com helpers)

**Files:**
- Create: `src/lib/api.ts`
- Create: `src/pages/api/cards/index.ts`, `src/pages/api/cards/[id]/index.ts`, `src/pages/api/cards/[id]/{concluir,arquivar,desarquivar,reabrir,retirada-parcial,fotos}.ts`, `src/pages/api/fotos/[id].ts`
- Test: `tests/api-cards.test.ts` (chama os handlers `POST`/`GET`/`PATCH` com um `Client` de teste injetado via helper `setClientForTests` em `db.ts`).

**Interfaces:**
- `jsonResponse(data, status = 200)`, `errorResponse(error)` (AppError → status; ZodError → 400 primeira mensagem; resto → 500).
- `GET /api/cards` → `CardsPorStatus`. `POST /api/cards` corpo `CardInput` → 201 `{ card }`. `GET /api/cards/[id]` → `{ card }`. `PATCH /api/cards/[id]` → `{ card }`.
- `POST /api/cards/[id]/concluir` `{ data_finalizacao }` → `{ card }`; `/arquivar` `{ motivo? }`; `/desarquivar`; `/reabrir`; `/retirada-parcial` `{ nota? }`; `/fotos` multipart campo `foto` → 201 `{ card }`.
- `GET /api/fotos/[id]` → bytes com `Content-Type` e `Cache-Control: public, max-age=31536000, immutable`; `DELETE` → `{ ok: true }`.

- [ ] Implementar `db.ts` com `setClientForTests(client: Client | null)` para testes.
- [ ] Testes: POST cria (201), POST inválido (400 com `error`), PATCH edita, concluir sem foto (400), concluir com foto (200), arquivar/desarquivar, DELETE da última foto de concluído (409), GET foto devolve bytes e content-type.
- [ ] Implementar handlers finos (parse → repositório → `errorResponse`). Rodar `npm test` → PASS. Commit.

### Task 6: Layout Guidon + página `/` (SSR + ilha)

**Files:**
- Create: `src/layouts/BaseLayout.astro`, `src/components/ui/{Button,Card,Badge,Input,Field,Dialog}.tsx`
- Create: `src/components/{TrackerApp,CartaoItem}.tsx`, `src/lib/image-client.ts`
- Create: `src/pages/index.astro`

- [ ] `BaseLayout.astro`: header sticky (logo + "Área de Clientes" + subtítulo "GUIdON RODAS"), nav desktop e mobile com abas Clientes (`/`) e Arquivados (`/arquivados`), indicador 3px tinta, `<main class="mx-auto w-full max-w-[1240px] flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">`, footer "Desenvolvido por Ivan · vibecoded with love".
- [ ] `index.astro`: `getAllCards(getClient())` no servidor → `<TrackerApp client:load initial={dados} />`; h1 "Área de Clientes" + lead.
- [ ] `TrackerApp`: busca (cliente/telefone/O.E.), chip Vencidos (contagem), abas mobile (Concluídos default | Em andamento), duas colunas desktop com drag-and-drop, botão Novo cartão (topo em ≥sm; flutuante no mobile), estados vazios.
- [ ] `CartaoItem`: miniatura `/api/fotos/{id}` ou placeholder, cliente, O.E.s em mono, serviço, telefone, selo de dias (`bg-ok-soft/text-ok`, `bg-warn-soft/text-warn`, `bg-danger-soft/text-danger`; "Pronto hoje", "1 dia", "N dias", "· prazo vencido").
- [ ] `image-client.ts`: `redimensionarImagem(file, maxLado=1600, qualidade=0.82): Promise<Blob>` via canvas (fundo branco, JPEG).
- [ ] Verificar `npm run build` e `npm run check`; subir `npm run dev` e abrir a página. Commit.

### Task 7: Diálogo do cartão (detalhe, concluir, fotos) + formulário

**Files:**
- Create: `src/components/CartaoDialog.tsx`, `src/components/CartaoForm.tsx`

- [ ] `CartaoForm`: criar/editar com Cliente*, Telefone*, Serviço*, O.E.s (lista dinâmica, ≥ 1), Itens/descrição, Modelo, Aro x Tala, Observação, Responsável (input com `datalist` de `RESPONSAVEIS`). Envia `POST /api/cards` ou `PATCH /api/cards/[id]`; mostra erro do servidor.
- [ ] `CartaoDialog`: fotos (adicionar via `redimensionarImagem` → `POST /api/cards/[id]/fotos`; remover via `DELETE /api/fotos/[id]`), dados, telefone + link WhatsApp (`https://wa.me/55{digitos}`), histórico formatado em `DD-MM-YYYY HH:mm`.
- [ ] Ações por status: Concluir (input de data mascarado `dd-mm-aaaa`, default hoje, chama `/concluir`), Retirada parcial (nota opcional), Arquivar (motivo opcional), Reabrir, Desarquivar, Editar. Após cada ação, refetch do detalhe e da lista.
- [ ] Ao criar cartão, abrir o detalhe dele em seguida. Toast de sucesso; banner de erro.
- [ ] Verificar fluxo completo no navegador (criar → foto → concluir → vira Concluído com selo). Commit.

### Task 8: Página `/arquivados`

**Files:**
- Create: `src/components/ArquivadosApp.tsx`, `src/pages/arquivados.astro`

- [ ] Lista dos arquivados (cliente, O.E.s, motivo, data de arquivamento em `DD-MM-YYYY`, selo neutro "Arquivado"), busca, estado vazio, diálogo do cartão reutilizado com Desarquivar (remove da lista).
- [ ] Arquivados não aparecem em `/`. Verificar no navegador. Commit.

### Task 9: Deploy, README e revisão final

**Files:**
- Create: `README.md` (como rodar, variáveis no Netlify, deploy, o que ficou fora)
- Update: `.env.example`, `netlify.toml`

- [ ] README com passos: criar banco no Turso, `TURSO_DATABASE_URL`/`TURSO_AUTH_TOKEN` no Netlify (escopo Builds + Functions), build `npm run db:migrate && npm run build`.
- [ ] Rodar `npm test`, `npm run check`, `npm run build`; smoke test no `npm run dev` (criar, editar, concluir, arquivar, desarquivar, excluir foto).
- [ ] Revisar o spec (cobertura de todos os objetivos/regras) e commitar.

## Self-Review

- Cobertura do spec: objetivos 1–4 → Tasks 3, 5, 6, 7, 8; restrições de stack/segurança → Tasks 1, 5, 9; datas `DD-MM-YYYY` → Task 2 e componentes; visual → Task 6; arquivados fora do quadro → Tasks 3, 8.
- Tipos: `Card`, `CardInput`, `CardsPorStatus` definidos na Task 2 e reutilizados nas Tasks 3–8.
- Review Focus tem teste em cada linha (prazo, data inválida, última foto, transições, O.E.s).
