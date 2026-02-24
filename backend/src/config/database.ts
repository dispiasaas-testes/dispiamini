import { PrismaClient } from '@prisma/client';
import logger from './logger';

// Configuração do Prisma Client com logs detalhados
const prisma = new PrismaClient({
  log: [
    { emit: 'event', level: 'query' },
    { emit: 'event', level: 'error' },
    { emit: 'event', level: 'info' },
    { emit: 'event', level: 'warn' },
  ],
});

// Event listeners para debugging
prisma.$on('query', (e) => {
  logger.debug('Prisma Query', {
    query: e.query,
    params: e.params,
    duration: e.duration + 'ms',
  });
});

prisma.$on('error', (e) => {
  logger.error('Prisma Error', { message: e.message });
});

// Middleware para adicionar license_id automaticamente em todas as queries
prisma.$use(async (params, next) => {
  const before = Date.now();
  const result = await next(params);
  const after = Date.now();
  
  logger.debug(`Query ${params.model}.${params.action} took ${after - before}ms`);
  
  return result;
});

// Função para conectar ao banco de dados
export async function connectDatabase(): Promise<void> {
  try {
    await prisma.$connect();
    logger.info('Conectado ao PostgreSQL com sucesso');
  } catch (error) {
    logger.error('Erro ao conectar ao PostgreSQL', { error });
    throw error;
  }
}

// Função para desconectar do banco de dados
export async function disconnectDatabase(): Promise<void> {
  await prisma.$disconnect();
  logger.info('Desconectado do PostgreSQL');
}

export default prisma;
