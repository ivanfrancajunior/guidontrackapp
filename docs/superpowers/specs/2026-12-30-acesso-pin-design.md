# Design — Fase 2: Acesso por PIN

Data: 30-12-2026
Status: aprovado e implementado

## Intenção e por quê

A Fase 1 deixou o app sem login, com todas as escritas em `/api`. Ao publicar no Netlify, o
tracker ficaria acessível a qualquer pessoa com o link — e os cartões têm nome e telefone de
clientes. A Fase 2 fecha o acesso com **um PIN único da loja** (compartilhado pela equipe) antes
do deploy.

## Escopo

- PIN único em `APP_PIN` (ambiente do servidor, nunca no código do repo) — a loja usa o PIN
  padrão combinado com o usuário.
- `SESSION_SECRET` em ambiente para assinar o cookie de sessão.
- Tela `/login` no visual Guidon (logo, cartão central, campo numérico mascarado).
- `POST /api/auth/login` (JSON `{ pin, next? }`) e `POST /api/auth/logout` (form → 303 `/login`).
- Middleware protegendo todas as páginas e `/api/*`, liberando só `/login`, `/api/auth/login`,
  `/api/auth/logout` e assets.
- Botão **Sair** no header.

## Fora do escopo

Usuários, perfis, permissões, recuperação de senha, "esqueci o PIN", login social, rate-limit
distribuído (Redis) — o limite de tentativas é em memória do processo, best-effort.

## Abordagens consideradas

| Decisão | Escolha | Alternativas descartadas / por quê |
|---|---|---|
| Credencial | **PIN único da loja** em `APP_PIN` | Login por e-mail (mais atrito, mais tabelas); PIN fixo no código (vazaria no repo). |
| Sessão | **Cookie `HttpOnly` assinado com HMAC-SHA256** (Web Crypto) | Sessão em banco (mais uma tabela); `localStorage` (vulnerável a XSS). |
| Duração | **90 dias** | Pedir PIN todo dia atrapalha o balcão. |
| Proteção contra chute | **5 erros/min por IP → bloqueio de 1 min + atraso de 250 ms** | Só atraso (fraco); dependência externa (desnecessária). |
| Falta de config | **Falha fechada** (ninguém entra; login responde 503) | Fallback hardcoded (arriscado em produção). |

## Regras

- `APP_PIN` e `SESSION_SECRET` lidos de `process.env` (fallback `import.meta.env` no dev). Sem os
  dois, `getAuthConfig()` retorna `null`: páginas redirecionam para `/login` (que mostra aviso) e
  login/API negam.
- PIN comparado em tempo constante (hash SHA-256 dos dois lados).
- Login certo: cookie `guidon_tracker_session`, `HttpOnly`, `SameSite=Lax`, `Secure` quando a
  requisição é HTTPS, `Path=/`, `Max-Age` 90 dias; token `<expiraEmMs>.<HMAC(segredo,
  "guidon-tracker:<expiraEmMs>")>` em base64url.
- Login errado: `401 { error: 'PIN incorreto.' }`; 5 falhas em 1 min bloqueiam o IP por 1 min
  (`429`), inclusive com PIN certo durante o bloqueio.
- `next` de `?next=`/corpo só aceita caminho interno (começa com `/`, não `//`, não `/login`, não
  `/api/`), senão vira `/`.
- Página sem sessão → `302 /login` (com `?next=` quando não é a raiz). `/api/*` sem sessão →
  `401 { error: 'Não autorizado.' }`. `/login` com sessão válida → redireciona para o `next` seguro.
- Logout apaga o cookie e responde `303 /login`.

## Arquivos

```
src/lib/auth.ts                    config, token HMAC, compararPin, sanitizarDestino
src/lib/rate-limit.ts              limite de tentativas por IP em memória
src/middleware.ts                  proteção de páginas e /api
src/pages/api/auth/login.ts        POST login
src/pages/api/auth/logout.ts       POST logout
src/pages/login.astro              tela de login
src/components/LoginForm.tsx       formulário (ilha React)
src/layouts/BaseLayout.astro       botão Sair no header
tests/auth.test.ts                 sessão, PIN, sanitização de next
tests/auth-api.test.ts             login/logout, middleware, rate-limit, falha fechada
```

Variáveis de ambiente novas: `APP_PIN`, `SESSION_SECRET` (local no `.env`, ignorado pelo git;
Netlify em Builds + Functions).

## Remoções de escopo (decisão do usuário)

- Importador CSV — descartado.
- Integração MCP / Trello — descartada.
