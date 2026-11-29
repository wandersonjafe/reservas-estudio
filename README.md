# Reservas Estúdio - Plataforma de Agendamento Fotográfico com Pagamento Simulado

Aplicação Full Stack focada no agendamento de sessões fotográficas e na integração com gateway de pagamento em ambiente de testes (sandbox).

## Objetivo da Aplicação

Permitir que clientes consultem pacotes de ensaios fotográficos, realizem reservas informando data da sessão, dados pessoais e método de pagamento, recebam dados de cobrança simulados (como PIX Copia e Cola e URL de checkout) e acompanhem ou simulem o status do pagamento de forma simples e estruturada.

## Tecnologias Utilizadas

- **Back-end:** Node.js, TypeScript, Express
- **ORM e Banco de Dados:** TypeORM, PostgreSQL 16 (executado via Docker / Docker Compose)
- **Validação de Dados:** Zod
- **Gateway de Pagamento:** Pagsmile / TransferSmile (modo de simulação/sandbox via `PagsmileGatewayService`)
- **Controle de Versão:** Git e GitHub

## Principais Funcionalidades

- **Listagem de Pacotes (`GET /api/packages`):** Retorna os pacotes de ensaio disponíveis (`Retrato Essencial`, `Ensaio Externo Completo` e `Editorial & Estúdio`), ordenados por preço (`priceInCents`), com duração, quantidade de fotos e descrição.
- **Criação de Reserva e Cobrança (`POST /api/bookings`):** Valida o payload com Zod, verifica a existência do pacote, persiste a reserva no PostgreSQL, solicita a criação do pagamento ao gateway e retorna `externalPaymentId`, `paymentUrl`, `pixCopyPaste` e `status`.
- **Consulta e Sincronização de Reserva (`GET /api/bookings/:id`):** Busca uma reserva pelo UUID (com relação ao pacote) e permite sincronizar o status pendente com o gateway via query string `?sync=true`.
- **Simulação de Transição de Pagamento (`POST /api/bookings/:id/simulate`):** Permite simular ações (`approve`, `decline`, `cancel`, `expire`) para testar a mudança de status da reserva no banco de dados.
- **Tratamento de Erros e Validação:** Respostas padronizadas para dados inválidos (`400`), recursos inexistentes (`404`) e falhas inesperadas.

## Identificação e Integração com o Gateway

- **Gateway escolhido:** **Pagsmile** (`PagsmileGatewayService`, com referência a checkout sandbox `TransferSmile`).
- **Como funciona a integração:** Ao criar uma reserva em `POST /api/bookings`, o `BookingController` registra a reserva inicial e chama `this.gateway.createPayment(...)` passando valor em centavos (`amountInCents`), descrição do ensaio, dados do cliente, referência da reserva (`savedBooking.id`) e método de pagamento (`paymentMethod`). O serviço retorna os dados simulados da cobrança (`externalPaymentId`, `paymentUrl` e `pixCopyPaste`), que são salvos na entidade `Booking`. O endpoint `POST /api/bookings/:id/simulate` dispara `simulateAction(...)` para alterar o status do pagamento em ambiente de testes, e `GET /api/bookings/:id?sync=true` permite consultar/sincronizar o status.

## Variáveis de Ambiente

As credenciais e configurações sensíveis ficam fora do versionamento em `backend/.env` (ignorado pelo `.gitignore`). Na pasta `backend/`, copie `.env.example` para `.env` e preencha as variáveis utilizadas pela aplicação:

- `NODE_ENV`: Ambiente de execução da aplicação (ex.: `development`).
- `PORT`: Porta HTTP da API (ex.: `3333`).
- `DB_HOST`: Host do PostgreSQL (ex.: `localhost`).
- `DB_PORT`: Porta do PostgreSQL (ex.: `5432`).
- `DB_USER`: Usuário do banco de dados (ex.: `postgres`).
- `DB_PASSWORD`: Senha do banco de dados (ex.: `postgres_dev_password`).
- `DB_NAME`: Nome do banco de dados (ex.: `reservas_estudio`).
- `PAYMENT_GATEWAY_PROVIDER`: Identificador do provedor de pagamento (ex.: `pagsmile`).
- `PAYMENT_GATEWAY_URL`: URL base da API do gateway em sandbox (ex.: `https://sandbox.transfersmile.com`).
- `PAYMENT_GATEWAY_APP_ID`: Identificador da aplicação no gateway (`seu_app_id_sandbox`).
- `PAYMENT_GATEWAY_SECRET_KEY`: Chave secreta de autenticação no gateway (`sua_secret_key_sandbox`).
- `PAYMENT_GATEWAY_MOCK`: Habilita (`true`) ou desabilita (`false`) a simulação local do gateway.

## Instruções para Execução Local

### 1. Subir o banco de dados com Docker Compose

Na raiz do projeto:

```bash
docker compose up -d
```

### 2. Configurar o ambiente do back-end

```bash
cd backend
cp .env.example .env
```

### 3. Instalar dependências e rodar a aplicação

```bash
npm install
npm run start:dev
```

Na inicialização, o TypeORM conecta ao PostgreSQL, executa o seed dos pacotes iniciais (`src/database/seed.ts`) e sobe a API em `http://localhost:3333`.

## Endpoints da API

Método: GET
Rota: /api/packages
Descrição: Lista os pacotes fotográficos cadastrados.

Método: POST
Rota: /api/bookings
Descrição: Cria uma reserva e gera os dados de pagamento no gateway.

Método: GET
Rota: /api/bookings/:id
Descrição: Consulta uma reserva por ID (suporta ?sync=true).

Método: POST
Rota: /api/bookings/:id/simulate
Descrição: Simula approve, decline, cancel ou expire no pagamento.

## Aplicação Hospedada

No momento, o projeto é executado localmente em ambiente de desenvolvimento (`http://localhost:3333` com PostgreSQL em container Docker), sem deploy público ativo.

## Utilização de Inteligência Artificial

Ferramentas utilizadas: Assistente de IA conversacional (Gemini) integrado ao fluxo de desenvolvimento.

Etapas em que foi utilizada: Diagnóstico de configuração de ambiente e variáveis no Windows, correção de seed e validação de endpoints/fluxos da API, revisão de estrutura e redação da documentação.

Funcionalidades e trechos apoiados: Ajustes pontuais no seed inicial de pacotes, testes manuais de requisições (`POST /api/bookings`, `GET /api/bookings/:id`, `POST /api/bookings/:id/simulate`) e estruturação da documentação técnica.

Finalidade: Acelerar a identificação de erros de configuração/payload, validar hipóteses técnicas e organizar a documentação do projeto.

Revisão, validação e testes: Todo o código e as alterações foram inspecionados manualmente no repositório e testados na prática com o servidor rodando, consultas diretas no PostgreSQL e chamadas HTTP reais antes do commit no GitHub.
