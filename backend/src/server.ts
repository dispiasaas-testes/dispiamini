import express from 'express';
import { createServer } from 'http';
import cors from 'cors';
import helmet from 'helmet';
import compression from 'compression';
import morgan from 'morgan';
import rateLimit from 'express-rate-limit';
import dotenv from 'dotenv';

// Carregar variáveis de ambiente
dotenv.config();

// Config
import { connectDatabase } from './config/database';
import logger, { morganStream } from './config/logger';
import env from './config/env';

// Middleware
import { errorHandler, notFoundHandler } from './middleware/errorHandler';

// Routes
import routes from './routes';

// WebSocket
import { initializeWebSocket } from './websocket/server';

// Services
import WhatsappService from './services/WhatsappService';

// ============================================
// Inicialização do Servidor
// ============================================

async function bootstrap() {
  const app = express();
  const server = createServer(app);
  
  // ============================================
  // Middlewares de Segurança
  // ============================================
  app.use(helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        styleSrc: ["'self'", "'unsafe-inline'"],
        scriptSrc: ["'self'"],
        imgSrc: ["'self'", "data:", "https:"],
      },
    },
  }));
  
  app.use(cors({
    origin: env.FRONTEND_URL,
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
  }));
  
  // Rate Limiting
  const limiter = rateLimit({
    windowMs: 15 * 60 * 1000, // 15 minutos
    max: 100, // 100 requisições por IP
    message: {
      success: false,
      error: {
        code: 'RATE_LIMIT_EXCEEDED',
        message: 'Muitas requisições, tente novamente mais tarde',
      },
    },
  });
  app.use(limiter);
  
  // Rate Limiting específico para auth
  const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 10,
    message: {
      success: false,
      error: {
        code: 'AUTH_RATE_LIMIT',
        message: 'Muitas tentativas de autenticação',
      },
    },
  });
  app.use('/auth/', authLimiter);
  
  // ============================================
  // Middlewares de Parsing
  // ============================================
  app.use(compression());
  app.use(express.json({ limit: '10mb' }));
  app.use(express.urlencoded({ extended: true, limit: '10mb' }));
  
  // Logging HTTP
  app.use(morgan('combined', { stream: morganStream }));
  
  // ============================================
  // Health Check
  // ============================================
  app.get('/health', (req, res) => {
    res.json({
      status: 'ok',
      timestamp: new Date().toISOString(),
      environment: env.NODE_ENV,
      version: process.env.npm_package_version || '1.0.0',
    });
  });
  
  // ============================================
  // Rotas da API
  // ============================================
  app.use('/api', routes);
  
  // ============================================
  // Tratamento de Erros
  // ============================================
  app.use(notFoundHandler);
  app.use(errorHandler);
  
  // ============================================
  // Conexão com Banco de Dados
  // ============================================
  try {
    await connectDatabase();
    logger.info('Conexão com banco de dados estabelecida');
  } catch (error) {
    logger.error('Erro ao conectar ao banco de dados', { error });
    process.exit(1);
  }
  
  // ============================================
  // Inicializar WebSocket
  // ============================================
  try {
    initializeWebSocket(server);
    logger.info('WebSocket inicializado');
  } catch (error) {
    logger.error('Erro ao inicializar WebSocket', { error });
  }
  
  // ============================================
  // Reconectar Sessões WhatsApp
  // ============================================
  try {
    await WhatsappService.reconnectAllSessions();
  } catch (error) {
    logger.error('Erro ao reconectar sessões WhatsApp', { error });
  }
  
  // ============================================
  // Iniciar Servidor
  // ============================================
  const PORT = env.PORT;
  
  server.listen(PORT, () => {
    logger.info(`========================================`);
    logger.info(`🚀 DispIA Mini Server`);
    logger.info(`📡 Porta: ${PORT}`);
    logger.info(`🌍 Ambiente: ${env.NODE_ENV}`);
    logger.info(`📅 ${new Date().toLocaleString('pt-BR')}`);
    logger.info(`========================================`);
  });
  
  // ============================================
  // Graceful Shutdown
  // ============================================
  process.on('SIGTERM', async () => {
    logger.info('SIGTERM recebido, encerrando servidor...');
    
    server.close(() => {
      logger.info('Servidor HTTP encerrado');
    });
    
    // Desconectar todas as sessões WhatsApp
    // ...
    
    process.exit(0);
  });
  
  process.on('SIGINT', async () => {
    logger.info('SIGINT recebido, encerrando servidor...');
    
    server.close(() => {
      logger.info('Servidor HTTP encerrado');
    });
    
    process.exit(0);
  });
  
  // Tratamento de erros não capturados
  process.on('uncaughtException', (error) => {
    logger.error('Uncaught Exception', { error });
    process.exit(1);
  });
  
  process.on('unhandledRejection', (reason, promise) => {
    logger.error('Unhandled Rejection', { reason, promise });
  });
}

// Iniciar aplicação
bootstrap().catch((error) => {
  logger.error('Erro fatal na inicialização', { error });
  process.exit(1);
});

export default bootstrap;
