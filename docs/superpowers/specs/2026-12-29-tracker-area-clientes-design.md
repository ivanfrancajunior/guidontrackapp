# Design — Fase 1: Área de Clientes (tracker)

Data: 29-12-2026
Status: aprovado

## Intenção e por quê

A oficina (Guidon Rodas) tem rodas de clientes paradas na loja há meses — algumas desde 2024.
O tracker é a fonte da verdade da **Área de Clientes**: o que está pronto esperando retirada, há
quantos dias, e o que já saiu. Uso interno, mobile primeiro, visual da Guidon. Fase 1 cobre
apenas a Área de Clientes; não substitui a OE em papel nem a planilha de projetos do gestor.

## Objetivos

1. Ver tudo o que está **pronto e ainda na loja**, do mais antigo para o mais novo, com o prazo de
   90 dias à vista.
2. Registrar **cliente + O.E.(s) + serviço** com esforço mínimo; **1 foto obrigatória** ao concluir.
3. Saber há quantos dias cada cartão está parado e filtrar os **vencidos (≥ 90 dias)**.
4. Arquivar quem saiu; consultar **arquivados separadamente** e poder desarquivar.

## Não-objetivos (fora da Fase 1)

Login multiusuário, notificações/WhatsApp automático, preço/sinal/saldo, OE completa, etapas de
produção, rodas da casa/estoque, parte jurídica.

## Anti-objetivos (seria falha se…)

- Exigir treinamento ou login para usar.
- Telas de desktop espremidas no celular.
- Descartar, arquivar ou notificar sozinho.
- Fugir do visual do Guidon.

## Restrições

- **Stack:** Astro 7 + React islands + Tailwind v4 com os tokens do `guidon_wheels/web` +
  Inter Variable + lucide-react + cva/clsx/tailwind-merge + zod + Vitest.
- **Servidor:** igual ao `guidon-storeapp-v2` — `output: 'server'`; adapter `@astrojs/netlify`
  quando `NETLIFY=true`, senão `@astrojs/node` standalone.
- **Banco:** Turso via `@libsql/client`. Segredos só no servidor (`TURSO_DATABASE_URL`,
  `TURSO_AUTH_TOKEN` nas variáveis de ambiente do Netlify, nunca em `PUBLIC_*`). Sem essas
  variáveis, dev usa o arquivo local `file:local.db`.
- **Sem login na Fase 1**; toda escrita passa por rotas `/api` (o PIN único da loja entrou na
  Fase 2 — ver `2026-12-30-acesso-pin-design.md`).
- **Datas visíveis e digitadas em `DD-MM-YYYY`** (ex.: `28-12-2026`), com máscara `dd-mm-aaaa`.
  Internamente (banco, ordenação, cálculo) guarda-se `YYYY-MM-DD`. Fuso America/Sao_Paulo.
- Cadastro manual no app.
- Deploy no Netlify; nada de Vercel.

## Abordagens consideradas

| Decisão | Escolha | Alternativas descartadas / por quê |
|---|---|---|
| Unidade do cartão | **Cartão = cliente, com 1..N O.E.s ligadas** | Cartão por OE (2 serviços = 2 cartões) — rejeitada pelo usuário. Cartão por roda — rejeitada ("cliente é o produto"). Quantidade de rodas não é campo de decisão. |
| Fotos | **BLOB no Turso**, redimensionada no navegador | Cloudinary (mais um cadastro/segredo), Netlify Blobs (prende ao runtime), Supabase (mais um serviço). |
| Autenticação | **Sem login na Fase 1**; escritas centralizadas em `/api` | Login multiusuário (fora). Na Fase 2 entrou um PIN único da loja via middleware (ver spec 2026-12-30). |
| Adapter | **Duplo Netlify (em deploy) / Node standalone (local)** | Só Node (Netlify não serve SSR); só Netlify (ruim de rodar local). |
| Aparência | **Tokens e componentes do `guidonappv2`** | Visual novo — rejeitado; usuário quer apps da loja parecidos. |

## Modelo de dados (4 tabelas)

- **`cards`** — `id` (uuid), `cliente`, `telefone`, `servico`, `itens` (o que entrou, texto
  livre), `modelo`, `aro_tala`, `observacao`, `responsavel`, `status`
  (`em_andamento` | `concluido` | `arquivado`), `data_finalizacao` (ISO `YYYY-MM-DD`),
  `motivo_arquivo`, `arquivado_em`, `criado_em`, `atualizado_em`.
- **`card_oes`** — `id`, `card_id`, `numero`, `posicao`; único por cartão. Permite buscar por nº
  de O.E.
- **`card_fotos`** — `id` (uuid), `card_id`, `mime`, `dados` (BLOB), `tamanho`, `criado_em`.
  A primeira (mais antiga) é a principal.
- **`card_historico`** — `id`, `card_id`, `tipo`, `nota`, `criado_em`. Tipos: `criado`,
  `concluido`, `retirada_parcial`, `arquivado`, `desarquivado`, `reaberto`.

## Regras

- **Obrigatórios no cadastro:** Cliente, Telefone, Serviço e **pelo menos uma O.E.**
  (normalizadas em maiúsculas, sem duplicatas). Demais campos opcionais: Itens/descrição,
  Modelo, Aro x Tala, Observação, Responsável.
- **Responsável:** texto livre com sugestões (FP, Tiago, Bruno, Alessandro, Outro) — a lista
  pode ser mudada no código sem migração.
- **Transições:**
  - `em_andamento → concluido` (Concluir) exige `data_finalizacao` válida em `DD-MM-YYYY` e
    **≥ 1 foto** — validado no servidor.
  - Arquivar é manual, a partir de `em_andamento` ou `concluido`, motivo opcional; guarda
    `arquivado_em`.
  - Desarquivar: volta para `concluido` se ainda tem `data_finalizacao` e ≥ 1 foto; senão
    `em_andamento`. Limpa motivo/`arquivado_em`.
  - Reabrir (`concluido → em_andamento`) limpa `data_finalizacao` (data antiga fica no histórico).
  - Retirada parcial (`concluido`): só registra um evento no histórico (nota opcional), sem
    mudar status.
  - Concluir só a partir de `em_andamento`.
- **Arquivados:** nunca aparecem no quadro (`/`); só em `/arquivados`, com busca e Desarquivar.
- **Prazo:** dias = hoje(SP) − `data_finalizacao` em dias de calendário (nunca negativo).
  `0–30` ok (verde), `31–89` atenção (âmbar), `≥ 90` vencido (vermelho "Prazo vencido").
  Filtro "Vencidos" na aba/coluna Concluídos. O app nunca age sozinho.
- **Ordem:** Concluídos por `data_finalizacao` ascendente; Em andamento por `criado_em`
  ascendente; Arquivados por `arquivado_em` descendente.
- **Busca:** nome do cliente, telefone (comparando só dígitos) e nº de O.E. — sem acento/caixa.
- **Fotos:** redimensionadas no navegador (lado maior 1600 px, JPEG ~0,82, teto 2 MB); MIME
  aceitos jpeg/png/webp; servidas em `GET /api/fotos/[id]` com `Content-Type` e cache longo.
  Não é possível remover a última foto de um cartão concluído.

## Telas

- **`/` no mobile:** abas **Concluídos** | **Em andamento**; busca + chip **Vencidos**; lista de
  cartões (miniatura, cliente, O.E.s em mono, serviço, telefone, selo de dias colorido);
  botão flutuante **+ Novo cartão**; botão **Novo cartão** no topo em telas maiores.
- **`/` no desktop:** duas colunas lado a lado (Em andamento | Concluídos) com arrastar entre
  elas. Soltar em Concluídos abre o diálogo de conclusão (data + foto); soltar em Em andamento
  reabre o cartão.
- **Diálogo do cartão (sheet no mobile / diálogo central no desktop):** fotos (principal +
  extras, adicionar/remover), dados, O.E.s, telefone com link de WhatsApp, histórico e ações
  conforme o status (Editar, Concluir, Retirada parcial, Arquivar, Reabrir, Desarquivar).
- **`/arquivados`:** lista com busca, motivo/data de arquivamento e **Desarquivar**.
- **Visual:** tokens, header, tipografia, botões e animação do `guidonappv2`; logotipo Guidon;
  Inter; papel `#f3f0e6`; amarelo `#f5e400` só na ação primária/estado ativo.

## Arquitetura de código

```
db/migrations/0001_init.sql        scripts/migrate.mjs
src/lib/{db,errors,types,prazo,validation,search,cards,fotos,api,format,constants}.ts
src/lib/image-client.ts            (redimensionamento no navegador)
src/layouts/BaseLayout.astro       src/styles/global.css
src/assets/logo-guidon-72.png
src/components/ui/*                (Button, Card, Badge, Input, Field, Dialog…)
src/components/{TrackerApp,CartaoItem,CartaoDialog,CartaoForm,ArquivadosApp}.tsx
src/pages/index.astro              src/pages/arquivados.astro
src/pages/api/cards/index.ts
src/pages/api/cards/[id]/index.ts
src/pages/api/cards/[id]/{concluir,arquivar,desarquivar,reabrir,retirada-parcial,fotos}.ts
src/pages/api/fotos/[id].ts
tests/*.test.ts
```

## Decisões deixadas ao construtor

Nomes internos de classes/componentes, layout exato dos formulários dentro dos tokens Guidon,
implementação do redimensionamento de imagem e do drag-and-drop desktop.
