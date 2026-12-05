# Meu Planejamento Financeiro

![Hero](frontend/src/assets/hero.png)

**Uma aplicação completa para acompanhar renda, despesas, orçamento mensal, fundos e investimentos.**

Organize suas finanças pessoais com uma visão clara do que entra, do que é gasto e de quanto está sendo direcionado para seus objetivos.

[![Laravel](https://img.shields.io/badge/Laravel-13-FF2D20?logo=laravel&logoColor=white)](https://laravel.com)
[![React](https://img.shields.io/badge/React-19-20232A?logo=react&logoColor=61DAFB)](https://react.dev)
[![TypeScript](https://img.shields.io/badge/TypeScript-6-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-17-4169E1?logo=postgresql&logoColor=white)](https://www.postgresql.org)
[![Docker](https://img.shields.io/badge/Docker-Compose-2496ED?logo=docker&logoColor=white)](https://www.docker.com)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4-38B2AC?logo=tailwindcss&logoColor=white)](https://tailwindcss.com)

---

## Funcionalidades

- **Visão geral do mês**
  - Renda normal e renda extra
  - Despesas realizadas e pendentes
  - Gastos no cartão de crédito
  - Comparação entre orçamento planejado e gasto real

- **Planejamento mensal**
  - Distribuição da renda por categoria
  - Percentuais diferentes para renda normal e renda extra
  - Categorias de despesas essenciais, estilo de vida e investimentos
  - Navegação entre meses

- **Controle de despesas**
  - Cadastro, edição e exclusão de lançamentos
  - Pagamento via Pix ou cartão de crédito
  - Despesas recorrentes e parceladas
  - Marcação de despesas como pagas

- **Fundos e metas**
  - Contas de fundo com saldo
  - Depósitos e retiradas
  - Metas de compra com prioridades e imagens
  - Atualização de progresso das metas

- **Investimentos**
  - Ações brasileiras, stocks, caixa e Bitcoin
  - Quantidade e cotação de cada ativo
  - Percentual ideal da carteira
  - Gráfico de alocação da carteira

- **Interface moderna**
  - Layout responsivo
  - Tema claro e escuro
  - Gráficos interativos
  - Navegação lateral

---

## Tecnologias

### Front-end

- React 19
- TypeScript
- Vite
- Tailwind CSS 4
- Recharts
- Lucide React

### Back-end

- Laravel 13
- PHP 8.3
- Laravel Sanctum
- PHPUnit

### Infraestrutura

- PostgreSQL 17
- Docker Compose
- Node.js 22

---

## Arquitetura

```text
meu-planejamento-financeiro/
├── frontend/                 # Aplicação React
│   └── src/
│       ├── App.tsx           # Telas e componentes da interface
│       ├── DistributionChart.tsx
│       └── InvestmentAllocationChart.tsx
├── backend/                  # API Laravel
│   ├── app/                  # Controllers e modelos
│   ├── database/
│   │   ├── migrations/
│   │   └── seeders/
│   ├── routes/api.php
│   └── tests/
├── docker/
│   └── php/Dockerfile
├── scripts/
│   └── backup-database.ps1
└── compose.yaml
```

O front-end usa `/api` como padrão e o Vite encaminha essas requisições para o back-end. No Docker, o proxy aponta para `http://backend:8000`; fora dele, o destino padrão é `http://127.0.0.1:8000`.

---

## Executando com Docker

### Pré-requisitos

- Docker Desktop com WSL 2 no Windows
- Git

### 1. Clone o projeto

```powershell
git clone https://github.com/mhdomendes/meu-planejamento-financeiro.git
cd meu-planejamento-financeiro
```

### 2. Configure a senha do banco

Copie o arquivo de exemplo da raiz:

```powershell
Copy-Item .env.example .env
```

Edite o arquivo `.env` e defina uma senha para `DB_PASSWORD`:

```dotenv
DB_PASSWORD=sua_senha_segura
```

### 3. Inicie os serviços

```powershell
docker compose up --build
```

Na primeira inicialização, o Compose executa automaticamente:

- instalação das dependências do Composer
- migrações do banco
- seed das categorias e contas iniciais
- inicialização da API Laravel
- instalação das dependências do front-end

### 4. Acesse a aplicação

| Serviço | Endereço |
| --- | --- |
| Front-end | http://localhost:5173 |
| API Laravel | http://localhost:8000 |
| PostgreSQL | `127.0.0.1:5433` |

### Comandos úteis

```powershell
# Iniciar em segundo plano
docker compose up -d

# Ver logs
docker compose logs -f

# Parar os serviços
docker compose down

# Parar os serviços e remover o banco
docker compose down -v

# Executar migrações manualmente
docker compose exec backend php artisan migrate

# Executar os seeders manualmente
docker compose exec backend php artisan db:seed
```

> **Importante:** `docker compose down -v` exclui o volume PostgreSQL e todos os dados financeiros. Use apenas em um ambiente descartável.

---

## Executando sem Docker

### Pré-requisitos

- PHP 8.3+
- Composer
- Node.js 22+
- PostgreSQL 17+

### API

```powershell
cd backend
Copy-Item .env.example .env
composer install
php artisan key:generate
```

Configure no `backend/.env` a conexão PostgreSQL:

```dotenv
DB_CONNECTION=pgsql
DB_HOST=127.0.0.1
DB_PORT=5432
DB_DATABASE=financeiro
DB_USERNAME=postgres
DB_PASSWORD=sua_senha
```

Crie o banco `financeiro` no PostgreSQL e execute:

```powershell
php artisan migrate --seed
php artisan serve --host=127.0.0.1 --port=8000
```

### Front-end

Em outro terminal:

```powershell
cd frontend
npm install
npm run dev
```

A aplicação estará disponível em http://localhost:5173.

---

## Testes e verificações

### Front-end

```powershell
cd frontend
npm run lint
npm run build
```

### Back-end

```powershell
cd backend
php artisan test
```

Os testes cobrem o planejamento mensal e os módulos financeiros de despesas, investimentos, fundos e metas.

---

## Backup do banco

O PostgreSQL usado pelo app roda no Docker Compose e seus dados ficam no volume persistente `financeiro_postgres_data`. Esse volume sobrevive a reinicializações dos containers, mas não protege contra perda do disco ou exclusão do volume.

No PowerShell, na pasta do projeto, crie e valide um backup com:

```powershell
.\scripts\backup-database.ps1
```

O arquivo `.dump` é salvo em `backups/`, e o script verifica sua integridade com `pg_restore --list`. A pasta está excluída do Git porque os backups contêm todos os dados financeiros.

O comando requer Docker e WSL em execução.

Para automatizar, crie uma tarefa diária no Agendador de Tarefas do Windows:

- **Programa:** `powershell.exe`
- **Argumentos:** `-NoProfile -ExecutionPolicy Bypass -File "D:\dev\projetos\financeiro\scripts\backup-database.ps1"`
- **Iniciar em:** `D:\dev\projetos\financeiro`

Guarde uma cópia dos arquivos de backup fora deste computador. Antes de restaurar, preserve o banco atual; restaurar sobre o banco ativo pode substituir os dados existentes.

---

## Estrutura da API

A API é exposta em `/api` e inclui endpoints para:

- planos mensais e renda recorrente
- categorias e distribuição da renda
- despesas recorrentes e parceladas
- contas, movimentações e metas
- investimentos e suas imagens

O exemplo público de integração está disponível em:

```text
GET http://localhost:8000/api/teste-json
```

Consulte [backend/routes/api.php](backend/routes/api.php) para a lista completa de rotas.

---

## Observações

- Dados financeiros armazenados em bancos locais ou Docker podem conter informações sensíveis.
- Não use senhas reais em arquivos versionados.
- Mantenha backups regulares e fora do dispositivo principal.
- O projeto está configurado para uso local; antes de publicar, revise autenticação, CORS, variáveis de ambiente e exposição dos serviços.

---

## Contribuindo

1. Faça um fork do projeto.
2. Crie uma branch para sua alteração.
3. Execute lint, build e testes antes de enviar.
4. Abra um Pull Request descrevendo claramente o que foi alterado.

---

## Licença

Nenhuma licença foi definida neste projeto. Entre em contato com o autor antes de reutilizar ou redistribuir o código.
