import { z } from 'zod';

// Schema de validação das variáveis de ambiente
const envSchema = z.object({
  // Servidor
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  PORT: z.string().default('3001'),
  API_URL: z.string().url().default('http://localhost:3001'),
  FRONTEND_URL: z.string().url().default('http://localhost:3000'),
  
  // Banco de Dados
  DATABASE_URL: z.string().min(1),
  
  // Redis
  REDIS_URL: z.string().default('redis://localhost:6379'),
  REDIS_HOST: z.string().default('localhost'),
  REDIS_PORT: z.string().default('6379'),
  REDIS_PASSWORD: z.string().optional(),
  
  // Google OAuth
  GOOGLE_CLIENT_ID: z.string().min(1),
  GOOGLE_CLIENT_SECRET: z.string().min(1),
  GOOGLE_CALLBACK_URL: z.string().url(),
  
  // JWT
  JWT_SECRET: z.string().min(32),
  JWT_EXPIRES_IN: z.string().default('7d'),
  
  // SMTP
  SMTP_HOST: z.string().min(1),
  SMTP_PORT: z.string().default('587'),
  SMTP_USER: z.string().min(1),
  SMTP_PASS: z.string().min(1),
  SMTP_FROM: z.string().min(1),
  
  // WhatsApp Admin
  WHATSAPP_ADMIN_NUMBER: z.string().optional(),
  
  // Limites do Sistema
  MAX_CAMPAIGNS_PER_LICENSE: z.string().default('10'),
  MAX_CONTACTS_PER_CAMPAIGN: z.string().default('10000'),
  DEFAULT_MESSAGE_DELAY_MIN: z.string().default('10'),
  DEFAULT_MESSAGE_DELAY_MAX: z.string().default('60'),
  
  // Horário Comercial
  BUSINESS_HOUR_START: z.string().default('08'),
  BUSINESS_HOUR_END: z.string().default('18'),
  BUSINESS_DAYS: z.string().default('1,2,3,4,5'),
});

// Validar e parsear variáveis de ambiente
const parsedEnv = envSchema.safeParse(process.env);

if (!parsedEnv.success) {
  console.error('Erro na validação das variáveis de ambiente:');
  parsedEnv.error.issues.forEach((issue) => {
    console.error(`  - ${issue.path.join('.')}: ${issue.message}`);
  });
  process.exit(1);
}

// Exportar configurações tipadas
export const env = {
  ...parsedEnv.data,
  PORT: parseInt(parsedEnv.data.PORT),
  REDIS_PORT: parseInt(parsedEnv.data.REDIS_PORT),
  SMTP_PORT: parseInt(parsedEnv.data.SMTP_PORT),
  MAX_CAMPAIGNS_PER_LICENSE: parseInt(parsedEnv.data.MAX_CAMPAIGNS_PER_LICENSE),
  MAX_CONTACTS_PER_CAMPAIGN: parseInt(parsedEnv.data.MAX_CONTACTS_PER_CAMPAIGN),
  DEFAULT_MESSAGE_DELAY_MIN: parseInt(parsedEnv.data.DEFAULT_MESSAGE_DELAY_MIN),
  DEFAULT_MESSAGE_DELAY_MAX: parseInt(parsedEnv.data.DEFAULT_MESSAGE_DELAY_MAX),
  BUSINESS_HOUR_START: parseInt(parsedEnv.data.BUSINESS_HOUR_START),
  BUSINESS_HOUR_END: parseInt(parsedEnv.data.BUSINESS_HOUR_END),
  BUSINESS_DAYS: parsedEnv.data.BUSINESS_DAYS.split(',').map(Number),
};

export default env;
