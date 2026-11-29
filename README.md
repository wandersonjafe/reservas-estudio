# Reservas Estúdio — Sistema de Agendamento e Pagamentos para Estúdio Fotográfico

Aplicação Full Stack para agendamento de sessões fotográficas e geração/simulação de pagamentos em ambiente de testes (Sandbox), construída para o domínio de um estúdio de fotografia com vitrine de pacotes, reserva de datas, autenticação administrativa via JWT e listagem protegida de agendamentos.

## Objetivo da aplicação

Oferecer um fluxo simples e funcional para que clientes escolham um pacote de ensaio fotográfico, agendem uma data e gerem cobranças/simulações de pagamento (como PIX), enquanto o fotógrafo/administrador conta com acesso autenticado para consultar reservas e simular/confirmar o status dos pagamentos sem movimentação financeira real.

## Tecnologias utilizadas

- **Back-end:** Node.js, TypeScript, Express, TypeORM, Zod, JSON Web Token (`jsonwebtoken`), `dotenv`
- **Banco de dados:** PostgreSQL 16 (executado via Docker Compose)
- **Front-end:** React 19, TypeScript, Vite, Tailwind CSS v4
- **Testes e qualidade:** Node test runner (`npm test`), verificação de tipos (`tsc --noEmit` / `npm run typecheck`), ESLint

## Principais funcionalidades

- **Consulta de pacotes (`GET /api/packages`):** lista os pacotes fotográficos disponíveis (`Retrato Essencial`, `Ensaio Externo Completo`, `Editorial & Estúdio`) ordenados por valor.
- **Criação de reserva e cobrança (`POST /api/bookings`):** valida os dados do cliente, do pacote e da data com Zod, persiste a reserva no PostgreSQL e cria a cobrança no gateway em sandbox.
- **Consulta e sincronização de reserva (`GET /api/bookings/:id`):** permite acompanhar o status da reserva e sincronizar o estado do pagamento quando solicitado (`?sync=true`).
- **Autenticação administrativa (`POST /api/auth/login`):** autentica o administrador com credenciais configuradas em variáveis de ambiente e retorna um token JWT (`Bearer`).
- **Listagem administrativa protegida (`GET /api/bookings`):** rota protegida por JWT que retorna as reservas com dados do pacote, suportando filtros opcionais por `status` e `date` (`YYYY-MM-DD`).
- **Simulação de pagamento protegida (`POST /api/bookings/:id/simulate`):** rota protegida por JWT que simula ações no gateway (`approve`, `decline`, `cancel`, `expire`) e atualiza o status da reserva no banco.

## Identificação e integração com o gateway

- **Gateway configurado:** a integração utiliza a classe `PagsmileGatewayService` em ambiente de sandbox/testes (sem cobrança real), com suporte a identificação configurável do provedor via variável de ambiente `PAYMENT_GATEWAY_PROVIDER` (padrão `juntosefaz` quando não especificada).
- **Como funciona a integração:** ao criar uma reserva em `POST /api/bookings`, o back-end salva o registro inicial com status `PENDING` e solicita a criação da transação ao serviço de gateway (`createPayment`), armazenando `externalPaymentId`, `status`, `paymentUrl` e `pixCopyPaste` na entidade `Booking`. Em consultas (`getById` com `?sync=true`) ou simulações administrativas (`simulate`), o serviço consulta ou dispara a ação no gateway e persiste o novo status no PostgreSQL.

## Variáveis de ambiente

 Utilize o arquivo `.env.example` como base:

```env
# Banco de dados (PostgreSQL)
DB_HOST=localhost
DB_PORT=5432
DB_USER=postgres
DB_PASSWORD=postgres
DB_NAME=reservas_estudio

# API e Gateway (Sandbox)
PORT=3333
PAYMENT_GATEWAY_PROVIDER=juntosefaz

# Autenticação JWT (Área Administrativa)
ADMIN_EMAIL=admin@estudio.com
ADMIN_PASSWORD=troque_esta_senha
JWT_SECRET=troque_este_segredo_jwt
JWT_EXPIRES_IN=8h

# Front-end (se aplicável)
VITE_API_URL=http://localhost:3333/api
```

## Instruções para execução local

1. **Subir o banco de dados com Docker Compose:**

   ```bash
   docker compose up -d
   ```

   (Caso o banco já esteja rodando localmente na porta 5432, ajuste as variáveis `DB_*` conforme necessário.)

2. **Configurar variáveis de ambiente:**
   Copie `.env.example` para `.env` na raiz e/ou em `backend/` e preencha os valores locais.

3. **Instalar dependências e rodar o back-end:**

   ```bash
   cd backend
   npm install
   npm run typecheck
   npm test
   npm run dev
   ```

4. **Instalar dependências e rodar o front-end:**

   ```bash
   cd ../frontend
   npm install
   npm run dev
   ```

## Deploy / Aplicação hospedada

Aplicação hospedada: ainda não publicada em ambiente de produção externo; execução local via Docker Compose, Node.js e Vite.

## Uso de inteligência artificial

- **Ferramentas utilizadas:** assistente de IA baseado em modelos Gemini durante o desenvolvimento.
- **Etapas em que foi utilizada:** modelagem e ajustes de endpoints da API, implementação de autenticação JWT e rota protegida de listagem (`GET /api/bookings`), estruturação de validação/erros, revisão de problemas de tipagem/exports, suporte a testes no Insomnia e redação de documentação.
- **Funcionalidades e trechos apoiados por IA:** rotas e controllers de autenticação e reservas, middleware `ensureAuthenticated`, query de filtragem por `status` e `date` em `BookingController`, além de sugestões de organização para a interface administrativa no front-end.
- **Finalidade do uso:** acelerar a implementação e a depuração técnica mantendo o controle arquitetural e as regras de negócio do domínio fotográfico.
- **Revisão, validação e testes:** todo o código foi revisado manualmente no projeto, verificado com `npm run typecheck`, validado com testes automatizados (`npm test`), compilado com `npm run build` e testado ponta a ponta via Insomnia com requisições autenticadas e não autenticadas (401 e 200). As decisões de arquitetura, segurança e regras de negócio são de domínio do autor.
