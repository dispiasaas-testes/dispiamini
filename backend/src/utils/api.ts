import axios, { AxiosInstance, AxiosError } from 'axios';
import logger from '../config/logger';
import { CnpjData, CepData } from '../types';

// ============================================
// Integrações com APIs Externas
// ============================================

// Cliente BrasilAPI
const brasilApiClient: AxiosInstance = axios.create({
  baseURL: 'https://brasilapi.com.br/api',
  timeout: 10000,
  headers: {
    'Accept': 'application/json',
  },
});

// Cliente ViaCEP
const viaCepClient: AxiosInstance = axios.create({
  baseURL: 'https://viacep.com.br/ws',
  timeout: 5000,
  headers: {
    'Accept': 'application/json',
  },
});

// Interceptors para logging
brasilApiClient.interceptors.request.use((config) => {
  logger.debug('BrasilAPI Request', {
    url: config.url,
    method: config.method,
  });
  return config;
});

brasilApiClient.interceptors.response.use(
  (response) => response,
  (error: AxiosError) => {
    logger.error('BrasilAPI Error', {
      url: error.config?.url,
      status: error.response?.status,
      message: error.message,
    });
    return Promise.reject(error);
  }
);

viaCepClient.interceptors.request.use((config) => {
  logger.debug('ViaCEP Request', {
    url: config.url,
    method: config.method,
  });
  return config;
});

// ============================================
// Funções de Consulta
// ============================================

/**
 * Consulta CNPJ na BrasilAPI
 * @param cnpj CNPJ (com ou sem formatação)
 */
export async function consultarCNPJ(cnpj: string): Promise<CnpjData> {
  const cleanedCNPJ = cnpj.replace(/\D/g, '');
  
  try {
    const response = await brasilApiClient.get<CnpjData>(`/cnpj/v1/${cleanedCNPJ}`);
    
    logger.info('CNPJ consultado com sucesso', {
      cnpj: cleanedCNPJ,
      razaoSocial: response.data.razao_social,
    });
    
    return response.data;
  } catch (error) {
    if (axios.isAxiosError(error)) {
      if (error.response?.status === 404) {
        throw new Error('CNPJ não encontrado');
      }
      if (error.response?.status === 400) {
        throw new Error('CNPJ inválido');
      }
      throw new Error(`Erro ao consultar CNPJ: ${error.message}`);
    }
    throw error;
  }
}

/**
 * Consulta CEP na ViaCEP
 * @param cep CEP (com ou sem formatação)
 */
export async function consultarCEP(cep: string): Promise<CepData> {
  const cleanedCEP = cep.replace(/\D/g, '');
  
  if (cleanedCEP.length !== 8) {
    throw new Error('CEP deve conter 8 dígitos');
  }
  
  try {
    const response = await viaCepClient.get<CepData>(`/${cleanedCEP}/json/`);
    
    if ('erro' in response.data) {
      throw new Error('CEP não encontrado');
    }
    
    logger.info('CEP consultado com sucesso', {
      cep: cleanedCEP,
      localidade: response.data.localidade,
      uf: response.data.uf,
    });
    
    return response.data;
  } catch (error) {
    if (axios.isAxiosError(error)) {
      throw new Error(`Erro ao consultar CEP: ${error.message}`);
    }
    throw error;
  }
}

/**
 * Valida se a situação cadastral do CNPJ está ATIVA
 * @param cnpjData Dados do CNPJ consultado
 */
export function isCNPJAtivo(cnpjData: CnpjData): boolean {
  // Situações consideradas ativas
  const situacoesAtivas = [
    'ATIVA',
    '01', // Código numérico para ATIVA em algumas APIs
  ];
  
  const situacao = cnpjData.situacao_cadastral?.toUpperCase() || 
                   cnpjData.descricao_situacao_cadastral?.toUpperCase() || '';
  
  return situacoesAtivas.some(s => situacao.includes(s));
}

/**
 * Formata os dados do CNPJ para o formato do banco
 * @param cnpjData Dados brutos da API
 */
export function formatarDadosCNPJ(cnpjData: CnpjData) {
  return {
    cnpj: cnpjData.cnpj.replace(/\D/g, ''),
    razaoSocial: cnpjData.razao_social,
    nomeFantasia: cnpjData.nome_fantasia || null,
    cnae: cnpjData.cnae_fiscal,
    naturezaJuridica: cnpjData.natureza_juridica,
    situacaoCadastral: cnpjData.situacao_cadastral || cnpjData.descricao_situacao_cadastral,
    dataAbertura: cnpjData.data_inicio_atividade ? new Date(cnpjData.data_inicio_atividade) : null,
    endereco: {
      logradouro: cnpjData.logradouro,
      numero: cnpjData.numero,
      complemento: cnpjData.complemento,
      bairro: cnpjData.bairro,
      cep: cnpjData.cep?.replace(/\D/g, ''),
      cidade: cnpjData.municipio,
      uf: cnpjData.uf,
    },
    qsa: cnpjData.qsa || [],
  };
}

/**
 * Formata os dados do CEP para o formato do banco
 * @param cepData Dados brutos da API
 */
export function formatarDadosCEP(cepData: CepData) {
  return {
    cep: cepData.cep.replace(/\D/g, ''),
    logradouro: cepData.logradouro,
    complemento: cepData.complemento || null,
    bairro: cepData.bairro,
    cidade: cepData.localidade,
    uf: cepData.uf,
    ddd: cepData.ddd,
  };
}

// ============================================
// Cache de Consultas
// ============================================

import { getCache, setCache } from '../config/redis';

const CACHE_TTL = 86400; // 24 horas

/**
 * Consulta CNPJ com cache
 */
export async function consultarCNPJComCache(cnpj: string): Promise<CnpjData> {
  const cleanedCNPJ = cnpj.replace(/\D/g, '');
  const cacheKey = `cnpj:${cleanedCNPJ}`;
  
  // Tenta buscar do cache
  const cached = await getCache<CnpjData>(cacheKey);
  if (cached) {
    logger.debug('CNPJ encontrado em cache', { cnpj: cleanedCNPJ });
    return cached;
  }
  
  // Consulta a API
  const data = await consultarCNPJ(cnpj);
  
  // Salva no cache
  await setCache(cacheKey, data, CACHE_TTL);
  
  return data;
}

/**
 * Consulta CEP com cache
 */
export async function consultarCEPComCache(cep: string): Promise<CepData> {
  const cleanedCEP = cep.replace(/\D/g, '');
  const cacheKey = `cep:${cleanedCEP}`;
  
  // Tenta buscar do cache
  const cached = await getCache<CepData>(cacheKey);
  if (cached) {
    logger.debug('CEP encontrado em cache', { cep: cleanedCEP });
    return cached;
  }
  
  // Consulta a API
  const data = await consultarCEP(cep);
  
  // Salva no cache
  await setCache(cacheKey, data, CACHE_TTL);
  
  return data;
}

export default {
  consultarCNPJ,
  consultarCEP,
  consultarCNPJComCache,
  consultarCEPComCache,
  isCNPJAtivo,
  formatarDadosCNPJ,
  formatarDadosCEP,
};
