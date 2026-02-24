# DispIA Mini

Sistema SaaS completo de disparo de mensagens WhatsApp com arquitetura multi-tenant.

## 🚀 Funcionalidades

### Core
- ✅ **Multi-tenancy**: Isolamento completo de dados por licença
- ✅ **Autenticação Google OAuth 2.0** com níveis de acesso (SUPER_ADMIN, LICENSE_OWNER, USER_OPERATOR)
- ✅ **Validação de CNPJ/CEP** via BrasilAPI
- ✅ **Gestão de Licenças** com controle de créditos e limites

### Motor de Disparo Inteligente
- ✅ **Saneamento de dados**: Remoção automática do 9º dígito
- ✅ **Delays randômicos**: Configuráveis por campanha
- ✅ **Trava Não Perturbe**: Horário comercial e dias da semana
- ✅ **Filtro geográfico**: Por estado (UF)

### Campanhas
- ✅ **Máquina de estados**: PENDING → PROCESSING → COMPLETED/FAILED
- ✅ **Importação em lote**: XLSX/CSV com mapeamento fuzzy
- ✅ **WebSockets**: Atualizações em tempo real
- ✅ **Relatórios detalhados**: Exportação de resultados

### WhatsApp
- ✅ **Múltiplas sessões**: Por licença
- ✅ **QR Code**: Escaneamento para conexão
- ✅ **Reconexão automática**: Ao iniciar o servidor

## 🏗 Arquitetura

```
dispia-mini/
├── backend/                 # Node.js + TypeScript
│   ├── src/
│   │   ├── config/         # Database, Redis, Logger
│   │   ├── controllers/    # API Controllers
│   │   ├── middleware/     # Auth, Error Handler, Tenant
│   │   ├── models/         # Prisma models
│   │   ├── routes/         # API Routes
│   │   ├── services/       # Business Logic
│   │   ├── jobs/           # BullMQ Queue Workers
│   │   ├── utils/          # Helpers (phone, validators, api)
│   │   ├── websocket/      # Socket.IO
│   │   └── server.ts       # Entry point
│   └── prisma/
│       └── schema.prisma   # Database schema
│
└── frontend/               # Next.js 14 + TypeScript
    ├── src/
    │   ├── app/           # App Router
    │   ├── components/    # UI Components (shadcn)
    │   ├── hooks/         # Custom hooks
    │   ├── lib/           # API client, utils
    │   ├── store/         # Zustand stores
    │   └── types/         # TypeScript types
    └── public/
```

## 🛠 Tecnologias

### Backend
- **Node.js** + **TypeScript**
- **Express.js**
- **Prisma ORM** + **PostgreSQL**
- **Redis** (BullMQ + Sessions)
- **Socket.IO** (WebSockets)
- **whatsapp-web.js** (WhatsApp integration)
- **BullMQ** (Job queues)
- **Google Auth Library** (OAuth)

### Frontend
- **Next.js 14** (App Router)
- **TypeScript**
- **Tailwind CSS**
- **shadcn/ui** (Components)
- **TanStack Query** (React Query)
- **Zustand** (State management)
- **Socket.IO Client**

## 📦 Instalação

### Pré-requisitos
- Node.js 18+
- PostgreSQL 14+
- Redis 6+
- Conta Google Cloud (OAuth)

### Backend

```bash
cd backend

# Instalar dependências
npm install

# Configurar variáveis de ambiente
cp .env.example .env
# Editar .env com suas configurações

# Gerar Prisma client
npm run db:generate

# Executar migrações
npm run db:migrate

# Iniciar servidor de desenvolvimento
npm run dev
```

### Frontend

```bash
cd frontend

# Instalar dependências
npm install

# Configurar variáveis de ambiente
cp .env.example .env.local
# Editar .env.local com suas configurações

# Iniciar servidor de desenvolvimento
npm run dev
```

## ⚙️ Configuração

### Variáveis de Ambiente (Backend)

```env
# Servidor
NODE_ENV=development
PORT=3001
API_URL=http://localhost:3001
FRONTEND_URL=http://localhost:3000

# Banco de Dados
DATABASE_URL="postgresql://user:password@localhost:5432/dispia_mini"

# Redis
REDIS_URL="redis://localhost:6379"

# Google OAuth
GOOGLE_CLIENT_ID=seu_client_id
GOOGLE_CLIENT_SECRET=seu_client_secret
GOOGLE_CALLBACK_URL=http://localhost:3001/auth/google/callback

# JWT
JWT_SECRET=sua_chave_secreta_minimo_32_caracteres

# SMTP (opcional)
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_USER=seu_email@gmail.com
SMTP_PASS=sua_senha_app
```

### Google OAuth Setup

1. Acesse [Google Cloud Console](https://console.cloud.google.com/)
2. Crie um projeto ou selecione existente
3. Ative a API "Google People API"
4. Crie credenciais OAuth 2.0
5. Adicione os redirect URIs:
   - `http://localhost:3001/auth/google/callback` (desenvolvimento)
   - `https://seu-dominio.com/api/auth/google/callback` (produção)

## 🚀 Deploy

### Backend (Docker)

```dockerfile
FROM node:18-alpine
WORKDIR /app
COPY package*.json ./
RUN npm ci --only=production
COPY . .
RUN npm run build
EXPOSE 3001
CMD ["npm", "start"]
```

### Frontend (Vercel)

```bash
# Build para produção
npm run build

# Deploy na Vercel
vercel --prod
```

## 📋 Checklist de Implementação

- [x] Arquitetura multi-tenant
- [x] Autenticação Google OAuth 2.0
- [x] Schema Prisma completo
- [x] Validação CNPJ/CEP (BrasilAPI)
- [x] Motor de disparo com delays randômicos
- [x] Sistema de filas BullMQ
- [x] Importação XLSX/CSV com mapeamento fuzzy
- [x] Máquina de estados de campanhas
- [x] WebSockets para atualizações real-time
- [x] Painel Super Admin
- [x] Frontend Next.js com dashboards
- [x] Gestão de sessões WhatsApp
- [x] Sistema de créditos e limites

## 📝 Licença

MIT License - DispIA Mini

## 🤝 Contribuição

Contribuições são bem-vindas! Por favor, abra uma issue ou pull request.

## 📞 Suporte

Para suporte, entre em contato através do e-mail: suporte@dispia.com.br
