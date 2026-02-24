import { z } from 'zod';

// ============================================
// Validadores - DispIA Mini
// ============================================

/**
 * Valida CPF
 */
export function isValidCPF(cpf: string): boolean {
  const cleaned = cpf.replace(/\D/g, '');
  
  if (cleaned.length !== 11) return false;
  if (/^(\d)\1{10}$/.test(cleaned)) return false;
  
  let sum = 0;
  let remainder: number;
  
  for (let i = 1; i <= 9; i++) {
    sum += parseInt(cleaned.substring(i - 1, i)) * (11 - i);
  }
  
  remainder = (sum * 10) % 11;
  if (remainder === 10 || remainder === 11) remainder = 0;
  if (remainder !== parseInt(cleaned.substring(9, 10))) return false;
  
  sum = 0;
  for (let i = 1; i <= 10; i++) {
    sum += parseInt(cleaned.substring(i - 1, i)) * (12 - i);
  }
  
  remainder = (sum * 10) % 11;
  if (remainder === 10 || remainder === 11) remainder = 0;
  if (remainder !== parseInt(cleaned.substring(10, 11))) return false;
  
  return true;
}

/**
 * Valida CNPJ
 */
export function isValidCNPJ(cnpj: string): boolean {
  const cleaned = cnpj.replace(/\D/g, '');
  
  if (cleaned.length !== 14) return false;
  if (/^(\d)\1{13}$/.test(cleaned)) return false;
  
  let size = cleaned.length - 2;
  let numbers = cleaned.substring(0, size);
  const digits = cleaned.substring(size);
  let sum = 0;
  let pos = size - 7;
  
  for (let i = size; i >= 1; i--) {
    sum += parseInt(numbers.charAt(size - i)) * pos--;
    if (pos < 2) pos = 9;
  }
  
  let result = sum % 11 < 2 ? 0 : 11 - (sum % 11);
  if (result !== parseInt(digits.charAt(0))) return false;
  
  size = size + 1;
  numbers = cleaned.substring(0, size);
  sum = 0;
  pos = size - 7;
  
  for (let i = size; i >= 1; i--) {
    sum += parseInt(numbers.charAt(size - i)) * pos--;
    if (pos < 2) pos = 9;
  }
  
  result = sum % 11 < 2 ? 0 : 11 - (sum % 11);
  if (result !== parseInt(digits.charAt(1))) return false;
  
  return true;
}

/**
 * Formata CPF
 */
export function formatCPF(cpf: string): string {
  const cleaned = cpf.replace(/\D/g, '');
  return cleaned.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4');
}

/**
 * Formata CNPJ
 */
export function formatCNPJ(cnpj: string): string {
  const cleaned = cnpj.replace(/\D/g, '');
  return cleaned.replace(/(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})/, '$1.$2.$3/$4-$5');
}

// Schemas Zod para validação
export const cpfSchema = z.string().refine(isValidCPF, {
  message: 'CPF inválido',
});

export const cnpjSchema = z.string().refine(isValidCNPJ, {
  message: 'CNPJ inválido',
});

export const phoneSchema = z.string().regex(
  /^\d{10,11}$/,
  'Telefone deve conter 10 ou 11 dígitos'
);

export const emailSchema = z.string().email('E-mail inválido');

export const cepSchema = z.string().regex(
  /^\d{8}$/,
  'CEP deve conter 8 dígitos'
);

// Schema de criação de usuário
export const createUserSchema = z.object({
  name: z.string().min(3, 'Nome deve ter pelo menos 3 caracteres'),
  email: emailSchema,
  cpf: cpfSchema,
  dataNascimento: z.string().datetime().optional(),
  telefone: phoneSchema.optional(),
  cargo: z.string().optional(),
  role: z.enum(['SUPER_ADMIN', 'LICENSE_OWNER', 'USER_OPERATOR']).default('USER_OPERATOR'),
});

// Schema de criação de licença
export const createLicenseSchema = z.object({
  cnpj: cnpjSchema,
  razaoSocial: z.string().min(3),
  nomeFantasia: z.string().optional(),
  cnae: z.string().optional(),
  naturezaJuridica: z.string().optional(),
  cep: cepSchema,
  logradouro: z.string().min(3),
  numero: z.string(),
  complemento: z.string().optional(),
  bairro: z.string().min(2),
  cidade: z.string().min(2),
  uf: z.string().length(2),
  maxUsers: z.number().int().positive().default(5),
  maxWhatsappSessions: z.number().int().positive().default(1),
});

// Schema de criação de campanha
export const createCampaignSchema = z.object({
  name: z.string().min(3, 'Nome deve ter pelo menos 3 caracteres'),
  description: z.string().optional(),
  messageTemplate: z.string().min(10, 'Mensagem deve ter pelo menos 10 caracteres'),
  variables: z.record(z.string()).optional(),
  delayMin: z.number().int().min(5).default(10),
  delayMax: z.number().int().min(5).default(60),
  scheduleStart: z.string().regex(/^([0-1]?[0-9]|2[0-3]):[0-5][0-9]$/).optional(),
  scheduleEnd: z.string().regex(/^([0-1]?[0-9]|2[0-3]):[0-5][0-9]$/).optional(),
  allowedDays: z.array(z.number().int().min(0).max(6)).default([1, 2, 3, 4, 5]),
  targetStates: z.array(z.string().length(2)).default([]),
  whatsappSessionId: z.string().uuid().optional(),
});

// Schema de importação de contatos
export const importContactsSchema = z.object({
  file: z.any(), // Será validado pelo multer
  columnMapping: z.record(z.string()).optional(),
  defaultType: z.enum(['INDIVIDUAL', 'CORPORATE']).default('INDIVIDUAL'),
  tags: z.array(z.string()).default([]),
});
