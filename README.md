# Caderno de Rifas

Aplicação **mobile-first** para administrar rifas de **25 bichos** ou **100 dezenas**.

Feita para quem organiza rifas no dia a dia: cadastrar cartelas, marcar reservas e pagamentos, gerar mensagens de WhatsApp e acompanhar o caixa — tudo em um só lugar.

**Repositório:** [github.com/jandrey/cardenorifa](https://github.com/jandrey/cardenorifa)

---

## O que o app faz

| Área | O que você consegue fazer |
| --- | --- |
| **Caderno** | Cartela da rifa ativa, venda rápida, seleção em lote, totais (pagos / reservados / livres / caixa) |
| **Rifas** | Criar, listar, filtrar e abrir várias rifas |
| **Participantes** | Cadastro reutilizável por nome e telefone |
| **Templates** | Biblioteca central de mensagens WhatsApp + **chave Pix padrão** da conta |
| **Mensagens** | Divulgação completa, números livres, cobrança e resultado — com variáveis e prévia |
| **Apuração** | Registrar resultado (grupo/dezena) e gerar mensagem do ganhador |

### Destaques

- Login administrativo (sem cadastro público)
- Múltiplas rifas com configuração própria (título, prêmio, valor, data, Pix, tamanho)
- Templates de mensagem **centralizados**, com um marcado como padrão das novas rifas
- Chave **Pix padrão** da conta (pré-preenche novas rifas e pode aplicar nas já criadas)
- Interface pensada para celular, com navegação inferior nos atalhos principais

---

## Stack

- [Next.js](https://nextjs.org/) (App Router) + React + TypeScript
- [Neon](https://neon.tech/) Postgres
- [Drizzle ORM](https://orm.drizzle.team/)
- [Zod](https://zod.dev/) para validação
- [Lucide](https://lucide.dev/) para ícones

---

## Pré-requisitos

- Node.js 20+ (recomendado)
- Conta no [Neon](https://neon.tech/) (ou outro Postgres compatível) com uma `DATABASE_URL`

---

## Como rodar localmente

### 1. Clone o repositório

```bash
git clone git@github.com:jandrey/cardenorifa.git
cd cardenorifa
```

### 2. Instale as dependências

```bash
npm install
```

### 3. Configure o ambiente

```bash
cp .env.example .env.local
```

Edite `.env.local` e preencha:

```env
DATABASE_URL=postgresql://usuario:senha@host/banco?sslmode=require
```

Opcionais (usados no seed do admin):

```env
DEFAULT_ADMIN_USER=admin
DEFAULT_ADMIN_PASSWORD=Rifa@2026!
```

### 4. Aplique as migrações

```bash
npm run db:migrate
```

Isso cria as tabelas (`admin_users`, `raffles`, `tickets`, `customers`, `message_templates`, `app_settings`, etc.).

### 5. Crie o administrador

```bash
npm run db:seed-admin
```

Por padrão:

| Campo | Valor |
| --- | --- |
| Usuário | `admin` |
| Senha | `Rifa@2026!` |

Troque a senha em produção. Rodar o seed de novo **atualiza** a senha do usuário informado.

### 6. Suba o app

```bash
npm run dev
```

Abra [http://localhost:3000](http://localhost:3000) e faça login.

---

## Fluxo rápido de uso

1. **Login** com o admin criado no seed  
2. Em **Templates**, defina a **chave Pix padrão** e, se quiser, um template de mensagem padrão  
3. Crie uma **rifa** (título, prêmio, valor, tamanho 25 ou 100)  
4. No **Caderno**, reserve/pague números ou use venda rápida / lote  
5. Na aba **Mensagem**, copie o texto pronto para WhatsApp  
6. Ao finalizar, registre o **resultado** e divulgue o ganhador  

---

## Estrutura do projeto

```text
app/
  (admin)/          # Rotas autenticadas (caderno, rifas, participantes, templates)
  components/       # UI compartilhada (nav, formulários, paginação)
  actions.ts        # Server Actions das rifas / tickets / clientes
  template-actions.ts
  settings-actions.ts
  raffle-dashboard.tsx
db/
  schema.ts         # Schema Drizzle
  index.ts          # Conexão com o banco
drizzle/            # Migrações SQL versionadas
lib/
  auth.ts           # Sessão administrativa
  message-templates.ts
scripts/
  seed-admin.mjs
  e2e-auth.mjs
```

---

## Comandos úteis

| Comando | Descrição |
| --- | --- |
| `npm run dev` | Desenvolvimento local |
| `npm run build` | Build de produção |
| `npm run start` | Serve o build |
| `npm run lint` | ESLint |
| `npm run db:generate` | Gera migração após mudar `db/schema.ts` |
| `npm run db:migrate` | Aplica migrações |
| `npm run db:studio` | Abre o Drizzle Studio |
| `npm run db:seed-admin` | Cria/atualiza o admin |
| `npm run test:e2e-auth` | Smoke test de login/participantes (Chrome local) |

---

## Banco de dados

Schema principal em `db/schema.ts`. Migrações em `drizzle/`.

Tabelas importantes:

- `admin_users` / `admin_sessions` — autenticação
- `raffles` — rifas e cópia local dos textos de mensagem / Pix
- `tickets` — números reservados ou pagos
- `customers` — participantes reutilizáveis
- `message_templates` — biblioteca central de mensagens
- `app_settings` — padrões da conta (ex.: Pix padrão)

Fluxo típico após alterar o schema:

```bash
npm run db:generate
npm run db:migrate
```

---

## Deploy (visão geral)

1. Crie um projeto Postgres (Neon recomendado)  
2. Configure `DATABASE_URL` no ambiente de produção  
3. Rode `npm run db:migrate` e `npm run db:seed-admin`  
4. Faça deploy do Next.js (Vercel ou similar)  
5. **Troque a senha padrão** do admin  

> Não commite `.env.local`. O `.gitignore` já ignora arquivos `.env*` (exceto `.env.example`).

---

## Segurança

- Não há cadastro público de administradores  
- Senhas são hasheadas com `scrypt`  
- Sessão por cookie HTTP-only  
- Em produção, use senha forte e Postgres com SSL  

---

## Licença

Uso privado / pessoal, a critério do autor do repositório.
