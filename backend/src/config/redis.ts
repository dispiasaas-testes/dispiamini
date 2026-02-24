import Redis from 'ioredis';
import logger from './logger';

// Configuração do Redis
const redisConfig = {
  host: process.env.REDIS_HOST || 'localhost',
  port: parseInt(process.env.REDIS_PORT || '6379'),
  password: process.env.REDIS_PASSWORD || undefined,
  retryStrategy: (times: number) => {
    const delay = Math.min(times * 50, 2000);
    return delay;
  },
  maxRetriesPerRequest: 3,
  enableReadyCheck: true,
};

// Cliente Redis principal
export const redis = new Redis(redisConfig);

// Cliente Redis para BullMQ (necessário ter conexões separadas)
export const redisBullmq = new Redis(redisConfig);
export const redisBullmqSubscriber = new Redis(redisConfig);

// Event listeners
redis.on('connect', () => {
  logger.info('Redis conectado');
});

redis.on('ready', () => {
  logger.info('Redis pronto para uso');
});

redis.on('error', (err) => {
  logger.error('Erro no Redis', { error: err.message });
});

redis.on('reconnecting', () => {
  logger.warn('Redis reconectando...');
});

// Funções utilitárias para cache
export async function getCache<T>(key: string): Promise<T | null> {
  try {
    const data = await redis.get(key);
    return data ? JSON.parse(data) : null;
  } catch (error) {
    logger.error('Erro ao buscar cache', { key, error });
    return null;
  }
}

export async function setCache<T>(
  key: string,
  value: T,
  ttlSeconds?: number
): Promise<void> {
  try {
    const data = JSON.stringify(value);
    if (ttlSeconds) {
      await redis.setex(key, ttlSeconds, data);
    } else {
      await redis.set(key, data);
    }
  } catch (error) {
    logger.error('Erro ao salvar cache', { key, error });
  }
}

export async function deleteCache(key: string): Promise<void> {
  try {
    await redis.del(key);
  } catch (error) {
    logger.error('Erro ao deletar cache', { key, error });
  }
}

export async function deleteCachePattern(pattern: string): Promise<void> {
  try {
    const keys = await redis.keys(pattern);
    if (keys.length > 0) {
      await redis.del(...keys);
    }
  } catch (error) {
    logger.error('Erro ao deletar cache por pattern', { pattern, error });
  }
}

// Chaves de cache prefixadas por license_id (multi-tenancy)
export function getLicenseCacheKey(licenseId: string, key: string): string {
  return `license:${licenseId}:${key}`;
}

export default redis;
