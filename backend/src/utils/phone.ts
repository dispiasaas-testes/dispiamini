import { parsePhoneNumber, isValidPhoneNumber } from 'libphonenumber-js';
import logger from '../config/logger';

// ============================================
// Utilitários de Normalização de Telefone
// ============================================

/**
 * Remove todos os caracteres não numéricos
 */
export function sanitizePhoneNumber(phone: string): string {
  return phone.replace(/\D/g, '');
}

/**
 * Verifica se o número já tem o prefixo 55
 */
export function hasBrazilPrefix(phone: string): boolean {
  const sanitized = sanitizePhoneNumber(phone);
  return sanitized.startsWith('55');
}

/**
 * Adiciona o prefixo 55 se não existir
 */
export function addBrazilPrefix(phone: string): string {
  const sanitized = sanitizePhoneNumber(phone);
  if (hasBrazilPrefix(sanitized)) {
    return sanitized;
  }
  return `55${sanitized}`;
}

/**
 * Remove o 9º dígito de números de celular brasileiros
 * Regra: Se o número tiver 13 dígitos (55 + DDD + 9 + 8 dígitos), remove o 9
 */
export function removeNinthDigit(phone: string): string {
  const sanitized = sanitizePhoneNumber(phone);
  
  // Se tem 55 + DDD (2) + 9 + 8 dígitos = 13 dígitos
  if (sanitized.length === 13 && sanitized.startsWith('55')) {
    // Remove o 5º dígito (o 9 após o DDD)
    // 55 11 9 99999999 -> 55 11 99999999
    return sanitized.slice(0, 4) + sanitized.slice(5);
  }
  
  return sanitized;
}

/**
 * Aplica a regra de ouro do DispIA Mini:
 * 1. Saneamento (remove caracteres especiais)
 * 2. Verifica/adiciona prefixo 55
 * 3. Remove o 9º dígito se necessário
 */
export function normalizePhoneNumber(phone: string): string {
  if (!phone || typeof phone !== 'string') {
    throw new Error('Número de telefone inválido');
  }
  
  // 1. Saneamento
  let normalized = sanitizePhoneNumber(phone);
  
  // 2. Adiciona prefixo 55 se necessário
  normalized = addBrazilPrefix(normalized);
  
  // 3. Remove o 9º dígito se necessário
  normalized = removeNinthDigit(normalized);
  
  logger.debug('Telefone normalizado', {
    original: phone,
    normalized,
  });
  
  return normalized;
}

/**
 * Extrai o DDD do número de telefone
 */
export function extractDDD(phone: string): string | null {
  const normalized = normalizePhoneNumber(phone);
  
  if (normalized.length >= 4 && normalized.startsWith('55')) {
    return normalized.substring(2, 4);
  }
  
  return null;
}

/**
 * Mapeamento de DDDs por Estado
 */
export const dddToState: { [ddd: string]: string } = {
  // SP
  '11': 'SP', '12': 'SP', '13': 'SP', '14': 'SP', '15': 'SP',
  '16': 'SP', '17': 'SP', '18': 'SP', '19': 'SP',
  // RJ
  '21': 'RJ', '22': 'RJ', '24': 'RJ',
  // MG
  '31': 'MG', '32': 'MG', '33': 'MG', '34': 'MG', '35': 'MG', '37': 'MG',
  // PR
  '41': 'PR', '42': 'PR', '43': 'PR', '44': 'PR', '45': 'PR', '46': 'PR',
  // RS
  '51': 'RS', '53': 'RS', '54': 'RS', '55': 'RS',
  // BA
  '71': 'BA', '73': 'BA', '74': 'BA', '75': 'BA', '77': 'BA',
  // CE
  '85': 'CE', '88': 'CE',
  // PE
  '81': 'PE', '87': 'PE',
  // GO
  '62': 'GO', '64': 'GO',
  // DF
  '61': 'DF',
  // ES
  '27': 'ES', '28': 'ES',
  // SC
  '47': 'SC', '48': 'SC', '49': 'SC',
  // MA
  '98': 'MA', '99': 'MA',
  // PB
  '83': 'PB',
  // PA
  '91': 'PA', '93': 'PA', '94': 'PA',
  // RN
  '84': 'RN',
  // AL
  '82': 'AL',
  // PI
  '86': 'PI', '89': 'PI',
  // SE
  '79': 'SE',
  // TO
  '63': 'TO',
  // AC
  '68': 'AC',
  // AP
  '96': 'AP',
  // AM
  '92': 'AM', '97': 'AM',
  // RR
  '95': 'RR',
  // RO
  '69': 'RO',
  // MS
  '67': 'MS',
  // MT
  '65': 'MT', '66': 'MT',
};

/**
 * Obtém o estado (UF) a partir do DDD
 */
export function getStateFromDDD(ddd: string): string | null {
  return dddToState[ddd] || null;
}

/**
 * Obtém o estado a partir do número de telefone completo
 */
export function getStateFromPhone(phone: string): string | null {
  const ddd = extractDDD(phone);
  if (ddd) {
    return getStateFromDDD(ddd);
  }
  return null;
}

/**
 * Valida se o número de telefone é válido para o Brasil
 */
export function isValidBrazilianPhone(phone: string): boolean {
  try {
    const normalized = normalizePhoneNumber(phone);
    
    // Deve ter entre 12 e 13 dígitos (com 55)
    if (normalized.length < 12 || normalized.length > 13) {
      return false;
    }
    
    // Deve começar com 55
    if (!normalized.startsWith('55')) {
      return false;
    }
    
    // Validação adicional com libphonenumber
    const phoneNumber = parsePhoneNumber(normalized, 'BR');
    return phoneNumber ? phoneNumber.isValid() : false;
  } catch (error) {
    return false;
  }
}

/**
 * Formata o número de telefone para exibição
 * Ex: 5511999999999 -> (11) 99999-9999
 */
export function formatPhoneForDisplay(phone: string): string {
  const normalized = normalizePhoneNumber(phone);
  
  if (normalized.length === 12) {
    // Fixo: 55 11 9999 9999
    return normalized.replace(/(\d{2})(\d{2})(\d{4})(\d{4})/, '+$1 ($2) $3-$4');
  } else if (normalized.length === 13) {
    // Celular com 9: 55 11 9 9999 9999
    return normalized.replace(/(\d{2})(\d{2})(\d{5})(\d{4})/, '+$1 ($2) $3-$4');
  }
  
  return normalized;
}

/**
 * Gera o número no formato internacional para WhatsApp
 */
export function formatForWhatsApp(phone: string): string {
  const normalized = normalizePhoneNumber(phone);
  return `${normalized}@c.us`;
}
