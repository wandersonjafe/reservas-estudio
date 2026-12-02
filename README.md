# WJ Photography – Reservas Estúdio

Aplicação Full Stack para reserva de ensaios fotográficos, com pagamento via **Pix** integrado ao **Mercado Pago em ambiente de testes (sandbox)**, sem movimentação de dinheiro real.

| | |
|---|---|
| **Gateway escolhido** | Mercado Pago (API de Orders, Checkout Transparente, somente Pix, sandbox) |
| **Aplicação hospedada** | Não há deploy; a execução é local (instruções abaixo) |
| **Repositório** | https://github.com/wandersonjafe/reservas-estudio |

## Objetivo da aplicação

Oferecer um fluxo simples e funcional para que o cliente escolha um pacote de ensaio, informe data e horário, gere a cobrança Pix e acompanhe o status do pagamento. O fotógrafo (administrador) acessa um painel autenticado para consultar as reservas, filtrar por status e data, remarcar horários e reconsultar o pagamento no gateway.

## Tecnologias utilizadas

- **Back-end:** Node.js, Express 5, TypeScript, TypeORM, Zod (validação), JSON Web Token (`jsonwebtoken`), `dotenv`
- **Banco de dados:** PostgreSQL 16, executado via Docker Compose
- **Front-end:** React, TypeScript, Vite, Tailwind CSS
- **Qualidade:** Node test runner (`node --test` com `tsx`), `tsc --noEmit`, ESLint, GitHub Actions (CI)

## Gateway escolhido: Mercado Pago (sandbox, somente Pix)

O contexto dessa escolha de gateway está descrito no e-mail de entrega.

A arquitetura foi pensada para que trocar de gateway seja simples (veja a seção seguinte).

### Como a integração funciona

- **Interface `PaymentGateway`** (`backend/src/services/payment-gateway.service.ts`): define `providerName`, `createPayment` e `getPayment`, além dos tipos e do erro `PaymentGatewayError`.
- **`MercadoPagoGatewayService`** (`backend/src/services/mercadopago-gateway.service.ts`): implementa a interface chamando a API de Orders do Mercado Pago.
- **Criação do pagamento:** `POST https://api.mercadopago.com/v1/orders` (`type: online`, método Pix). A resposta traz o id da order, o status `action_required`, o código Pix copia e cola (`qr_code`) e a URL do checkout (`ticket_url`).
- **Idempotência:** cada chamada usa a chave `booking-<id da reserva>`, evitando cobranças duplicadas para a mesma reserva.
- **Consulta do pagamento:** `GET https://api.mercadopago.com/v1/orders/{id}`, usada quando a reserva é consultada com `?sync=true` ou pelo botão "Verificar no gateway" do painel.
- **Teste × produção:** a URL é a mesma; quem define o ambiente é o Access Token. A aplicação usa o **token de teste** da conta, então nenhum valor real é cobrado.

Fluxo de uma reserva:

1. O cliente envia o formulário (`POST /api/bookings`) e o back-end valida os dados com Zod.
2. A reserva é gravada no PostgreSQL com status `PENDING`.
3. O back-end cria a order Pix no Mercado Pago e grava `externalPaymentId`, `status`, `paymentUrl` e `pixCopyPaste` na reserva.
4. Se o gateway falhar, a reserva é marcada como `FAILED` e o erro é devolvido ao cliente.
5. O cliente copia o código Pix ou abre o checkout do sandbox; depois, a reconsulta (`?sync=true`) atualiza o status para `PAID`, `PENDING`, `CANCELED`, `EXPIRED` ou `FAILED`.

Tratamento de erros do gateway (`PaymentGatewayError`, com `statusCode`):

| Situação | Status HTTP |
|---|---|
| Valor zero ou negativo | 400 |
| Método de pagamento diferente de Pix | 400 |
| `MP_ACCESS_TOKEN` não configurado | 500 |
| Mercado Pago recusa a chamada (por exemplo, token inválido) | 502 |

Para usar outro gateway, basta criar uma classe que implemente `PaymentGateway` e trocar a instância usada em `BookingController`.

## Principais funcionalidades

**Cliente**
- Vitrine com três pacotes: Retrato Essencial (R$ 250,00), Ensaio Externo Completo (R$ 450,00) e Editorial & Estúdio (R$ 680,00).
- Formulário de reserva (data, horário, nome, e-mail, CPF e observações) e geração da cobrança Pix.
- Exibição do status do pagamento, código Pix copia e cola, botão para abrir o checkout do sandbox e botão "Verificar no gateway".
- Mensagens de erro e feedback visual para dados inválidos e falhas da API.

**Administrador (Painel do Estúdio)**
- Login com JWT.
- Histórico de reservas com filtros por status e data.
- Alteração de data e horário de uma reserva.
- Reconsulta do pagamento no Mercado Pago.

**Back-end**
- API REST com validação (Zod), tratamento global de erros, persistência com TypeORM e seed automático dos pacotes fora de produção.
- Autenticação JWT e rotas administrativas protegidas.
- Testes automatizados, incluindo um teste de integração real com o sandbox.

## Endpoints da API

Base: `http://localhost:3333/api`

| Método | Rota | Acesso | Descrição |
|---|---|---|---|
| `POST` | `/auth/login` | Público | Login do administrador; retorna `{ "token": "..." }` |
| `GET` | `/packages` | Público | Lista os pacotes, ordenados por valor |
| `POST` | `/bookings` | Público | Cria a reserva e a cobrança Pix |
| `GET` | `/bookings/:id` | Público | Consulta uma reserva; com `?sync=true` reconsulta o gateway. Não retorna o CPF |
| `GET` | `/bookings` | Admin (JWT) | Lista reservas; filtros opcionais `status` e `date` (`YYYY-MM-DD`) |
| `PATCH` | `/bookings/:id/schedule` | Admin (JWT) | Altera data e horário da reserva |

Rotas protegidas exigem o cabeçalho `Authorization: Bearer <token>`.

Exemplo de corpo para `POST /bookings`:

```json
{
  "packageId": "<uuid de um pacote retornado por GET /packages>",
  "sessionDate": "2026-12-15T14:00:00-03:00",
  "paymentMethod": "PIX",
  "locationNotes": "Estúdio principal",
  "customer": {
    "name": "Nome do Cliente",
    "email": "cliente@exemplo.com",
    "document": "12345678909"
  }
}
```

Exemplo de corpo para `PATCH /bookings/:id/schedule`:

```json
{ "sessionDate": "2026-12-16T10:00:00-03:00" }
```

Status possíveis de uma reserva: `PENDING`, `PAID`, `CANCELED`, `EXPIRED` e `FAILED`.

## Instruções para execução local

**Pré-requisitos:** Node.js (versão LTS recente), Docker Desktop, Git e uma conta no Mercado Pago com credenciais de **teste** (veja a próxima seção).

1. **Clonar o repositório**

   ```bash
   git clone https://github.com/wandersonjafe/reservas-estudio.git
   cd reservas-estudio
   ```

2. **Subir o PostgreSQL (Docker)**

   ```bash
   docker compose up -d
   ```

   O `docker-compose.yml` sobe somente o banco (container `reservas-estudio-db`); back-end e front-end rodam fora do Docker.

3. **Configurar e iniciar o back-end**

   ```bash
   cd backend
   cp .env.example .env        # no PowerShell: Copy-Item .env.example .env
   # edite o .env com seus valores (veja "Variáveis de ambiente")
   npm install
   npm run start:dev
   ```

   A API sobe em `http://localhost:3333`. Fora de produção, o seed dos pacotes roda automaticamente.

4. **Iniciar o front-end** (em outro terminal)

   ```bash
   cd frontend
   npm install
   npm run dev
   ```

   Acesse o endereço exibido pelo Vite (normalmente `http://localhost:5173`).

Para apagar todos os dados do banco local e recomeçar: `docker compose down -v` seguido de `docker compose up -d`.

## Variáveis de ambiente

As credenciais **nunca** são versionadas: o `.env` está no `.gitignore` e o repositório traz apenas os arquivos `.env.example`.

**`backend/.env.example`**

| Variável | Descrição |
|---|---|
| `NODE_ENV` | Ambiente (`development`) |
| `PORT` | Porta da API (`3333`) |
| `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME` | Conexão com o PostgreSQL; devem corresponder às credenciais do banco definido no `docker-compose.yml` |
| `MP_ACCESS_TOKEN` | Access Token de **teste** do Mercado Pago |
| `MP_TEST_PAYER_FIRST_NAME` | Opcional. Com o valor `APRO`, o ambiente de teste aprova o pagamento; vazio, o pagamento fica pendente |
| `JWT_SECRET` | Segredo usado para assinar os tokens JWT |
| `JWT_EXPIRES_IN` | Validade do token (por exemplo, `8h`) |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | Credenciais do administrador, usadas no login do painel |

**`frontend/.env.example`**

| Variável | Descrição |
|---|---|
| `VITE_API_URL` | URL da API. Opcional: se ausente, o front usa `http://localhost:3333/api` |

Variáveis iniciadas por `VITE_` ficam visíveis no navegador, por isso nenhum segredo é colocado no front-end.

### Obtendo o token de teste do Mercado Pago

Crie uma aplicação no painel de desenvolvedores do Mercado Pago (https://www.mercadopago.com.br/developers) e copie o **Access Token de teste** para `MP_ACCESS_TOKEN` no `backend/.env`. Sem o token, as demais rotas funcionam, mas a criação de reservas retorna erro e a reserva fica com status `FAILED`.

### Testando o fluxo no sandbox

1. Com `MP_TEST_PAYER_FIRST_NAME` vazio, a reserva é criada como **Pendente**; use o código Pix ou o botão "Abrir checkout em sandbox" e depois "Verificar no gateway".
2. Com `MP_TEST_PAYER_FIRST_NAME=APRO`, o ambiente de teste aprova o pagamento e a reserva aparece como **Pago**.
3. Para acessar o painel, use o botão de login do fotógrafo com o `ADMIN_EMAIL` e o `ADMIN_PASSWORD` definidos no `.env`.

## Testes e qualidade

```bash
# back-end
cd backend
npm run typecheck
npm test

# front-end
cd frontend
npm run lint
npm run build
```

A suíte do back-end (12 testes) cobre:

- Validação Zod das reservas (dados válidos, data no passado, método inválido, documento incorreto e UUID).
- Middleware `ensureAuthenticated` (sem cabeçalho, token inválido e token válido).
- `MercadoPagoGatewayService` **sem mocks**: valor inválido, método não Pix, token ausente, token inválido (chamada real recusada, convertida em erro 502) e um teste de integração real que cria e consulta um Pix no sandbox. Esse último só roda quando `MP_ACCESS_TOKEN` está configurado; sem o token, ele é pulado (é o caso no CI).

O repositório também tem um workflow de CI no GitHub Actions (`.github/workflows/main.yml`).

## Segurança e validação

- Todo dado recebido é validado com **Zod** no back-end; erros de validação retornam HTTP 400 com mensagens claras, exibidas na interface.
- Middleware global de erros: `ZodError` vira 400, `PaymentGatewayError` usa o status do próprio erro e qualquer outro erro vira 500.
- Credenciais em variáveis de ambiente, fora do Git; apenas `.env.example` no repositório.
- Rotas administrativas protegidas por JWT.
- A consulta pública de reserva (`GET /bookings/:id`) não devolve o CPF.
- Chave de idempotência por reserva nas chamadas ao gateway.

## Limitações conhecidas

- Apenas Pix; cartão e boleto estão fora do escopo.
- Sem webhook: o status é atualizado quando a reserva é consultada com `?sync=true` (botão "Verificar no gateway").
- Remarcar o horário não altera o pagamento; o status só muda conforme o Mercado Pago informa.
- Sem checagem de conflito de horário: duas reservas podem ocupar o mesmo horário.
- CPF validado apenas pela quantidade de dígitos (sem cálculo dos dígitos verificadores).
- O token JWT fica no `localStorage` do navegador.
- Sem limite de tentativas no login.
- CORS aberto.
- Back-end e front-end não rodam em Docker (o Compose sobe só o PostgreSQL).
- Sem deploy.
- O teste de integração real com o Mercado Pago é pulado no CI por falta do token.

## Próximos passos

- Galeria de fotos dos ensaios.
- Checagem de conflito de horário nas reservas.
- Webhook do Mercado Pago para atualizar o status automaticamente.
- Deploy da aplicação e Dockerização do back-end e do front-end.
- Validação completa do CPF (dígitos verificadores).

## Estrutura do projeto

```text
reservas-estudio/
├── docker-compose.yml          # PostgreSQL
├── .github/workflows/main.yml  # CI
├── backend/
│   ├── .env.example
│   └── src/
│       ├── app.ts              # Express + middleware global de erros
│       ├── config/
│       ├── controllers/        # auth e bookings
│       ├── database/           # seed dos pacotes
│       ├── entities/           # Booking, PhotoPackage (TypeORM)
│       ├── middlewares/        # ensureAuthenticated (JWT)
│       ├── routes/
│       ├── schemas/            # validação Zod
│       ├── services/           # auth, PaymentGateway e Mercado Pago
│       └── tests/
└── frontend/
    ├── .env.example
    └── src/
        ├── App.tsx             # fluxo do cliente e painel do estúdio
        ├── services/api.ts     # chamadas à API
        └── types/booking.ts
```

## Uso de inteligência artificial

### Ferramentas utilizadas

- **Gemini**, na fase inicial do projeto.
- **Claude** (Anthropic), na integração com o gateway, nos testes e na revisão final.

### Etapas e finalidade

- **Fase inicial (Gemini):** apoio na modelagem e nos ajustes dos endpoints, na autenticação JWT e na rota protegida de listagem, na estruturação de validação e erros, na revisão de problemas de tipagem e exports, nos testes de rotas no Insomnia e no primeiro rascunho da documentação.
- **Integração e refatoração (Claude):** integração com o Mercado Pago, criação da interface `PaymentGateway`, testes do gateway, ajustes no back-end e no front-end (remoção dos mocks e da simulação de pagamento, fluxo somente Pix), estilo do fundo da interface, revisão geral do projeto e atualização deste README.

A finalidade foi acelerar a implementação e a depuração, usando a IA como apoio e como base para adaptar o código, mantendo comigo as decisões do projeto: a ideia, a escolha das tecnologias, a arquitetura e as regras de negócio.

### Funcionalidades e trechos desenvolvidos com auxílio de IA

- Schemas de validação com Zod (`backend/src/schemas/booking.schema.ts`).
- Rotas e controllers de autenticação e de reservas, incluindo o filtro por `status` e `date`.
- Middleware `ensureAuthenticated`.
- Interface `PaymentGateway` e `MercadoPagoGatewayService`.
- Testes automatizados (`backend/src/tests/`).
- Interface do front-end (`frontend/src/App.tsx`), incluindo o painel administrativo, e o estilo do fundo.

### Como revisei, validei e testei o código gerado

- Revisão manual dos arquivos e adaptação ao projeto; removi código gerado que saiu do escopo (mocks, simulação de pagamento, cartão e boleto).
- `npm run typecheck`, `npm test` (12 testes), `npm run lint` e `npm run build` executados antes do envio, e CI verde no GitHub Actions.
- **Teste real no sandbox do Mercado Pago:** criei reservas pela interface, gerei o código Pix, abri o checkout do sandbox e confirmei os status Pendente e Pago, além do botão "Verificar no gateway".
- Teste manual do painel administrativo: login, filtros, alteração de horário e logout.
- Conferência dos dados gravados diretamente no PostgreSQL (DBeaver e `psql`).
- Testes manuais de requisições autenticadas e não autenticadas (401 e 200) no Insomnia.
- Estou à disposição para explicar as decisões técnicas, a arquitetura e as regras de negócio em uma eventual entrevista.
