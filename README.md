# MeuBolso

Aplicação full stack de finanças pessoais com **React, TypeScript, Node.js, Express e PostgreSQL**. Reúne receitas, despesas, categorias e metas em um painel com filtro mensal.

Projeto de portfólio de [Lucas Amorim](https://github.com/LUCASAMR23), para praticar a integração entre interface, API autenticada e banco relacional.

## Funcionalidades

- Cadastro e login, hash de senha com bcrypt e token JWT.
- Criação de categorias de receita e despesa.
- Lançamentos com descrição, valor, categoria e data.
- Resumo mensal de receitas, despesas e saldo.
- Distribuição de despesas por categoria e seis lançamentos mais recentes.
- Cadastro de metas com valor desejado e prazo.
- Interface responsiva com estados de carregamento e erro.

O resumo financeiro usa o mês selecionado; os lançamentos recentes e as metas são consultados separadamente, sem esse filtro.

## Arquitetura

```text
React + TypeScript
        │ HTTP / JSON + Bearer token
        ▼
Express + TypeScript
        │ consultas SQL parametrizadas
        ▼
PostgreSQL
```

| Diretório | Responsabilidade |
| --- | --- |
| `frontend/src/` | Interface, sessão e cliente HTTP |
| `backend/src/routes/auth.ts` | Cadastro e login |
| `backend/src/routes/finance.ts` | Categorias, lançamentos, metas e dashboard |
| `backend/src/middleware/auth.ts` | Validação do JWT |
| `database/schema.sql` | Tabelas, restrições e índice |

## Executar localmente

Use Node.js 22.12 ou superior compatível com as dependências, npm e PostgreSQL.

### Banco

Na raiz do repositório, crie um banco vazio e aplique o schema:

```sh
createdb -U postgres meubolso
psql -U postgres -d meubolso -v ON_ERROR_STOP=1 -f database/schema.sql
```

As ferramentas PostgreSQL precisam estar no PATH. Também é possível executar o arquivo em um cliente gráfico. Aplique o schema inicial em um banco vazio.

### Configuração

Copie `backend/.env.example` para `backend/.env`. No PowerShell:

```powershell
Copy-Item backend/.env.example backend/.env
```

Ajuste `DATABASE_URL`, defina uma chave própria em `JWT_SECRET` e mantenha `PORT=3333` para usar o endereço padrão da interface. Não versione o arquivo real de ambiente.

### Serviços

Em um terminal, partindo da raiz:

```sh
cd backend
npm ci
npm run dev
```

Em outro terminal, também partindo da raiz:

```sh
cd frontend
npm ci
npm run dev
```

Abra o endereço do Vite. A API usa `http://localhost:3333`; o frontend usa `http://localhost:3333/api/v1`. Para mudar a API, configure `VITE_API_URL` em `frontend/.env.local`.

No PowerShell, use `npm.cmd` se a política local bloquear `npm.ps1`.

## API

| Método | Rota | Acesso |
| --- | --- | --- |
| GET | `/health` | Público; verifica se o servidor responde |
| POST | `/api/v1/auth/register` | Público |
| POST | `/api/v1/auth/login` | Público |
| GET | `/api/v1/dashboard?month=2026-12` | JWT |
| GET / POST | `/api/v1/categories` | JWT |
| POST | `/api/v1/transactions` | JWT |
| POST | `/api/v1/goals` | JWT |

Rotas protegidas recebem `Authorization: Bearer <token>`.

## Verificação

Execute em cada diretório, `backend/` e `frontend/`:

```sh
npm run typecheck
npm run build
```

Esses comandos verificam tipos e compilação; não substituem testes com PostgreSQL.

## Limites e evolução

MVP para estudo. Ainda não há edição/exclusão de lançamentos nem rota para atualizar o progresso das metas. O token fica no armazenamento local do navegador.

Próximas melhorias: testes de integração, validação rigorosa dos dados e da propriedade de categorias, edição de lançamentos e evolução da autenticação. Use dados fictícios nas demonstrações.
