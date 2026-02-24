import axios, { AxiosInstance, AxiosError, InternalAxiosRequestConfig } from 'axios';
import { useAuthStore } from '@/store/authStore';

// ============================================
// Configuração da API - Axios
// ============================================

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';

// Criar instância do Axios
const api: AxiosInstance = axios.create({
  baseURL: `${API_URL}/api`,
  timeout: 30000,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Request interceptor - Adicionar token
api.interceptors.request.use(
  (config: InternalAxiosRequestConfig) => {
    const token = useAuthStore.getState().token;
    
    if (token && config.headers) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    
    return config;
  },
  (error) => Promise.reject(error)
);

// Response interceptor - Tratar erros
api.interceptors.response.use(
  (response) => response,
  (error: AxiosError) => {
    if (error.response?.status === 401) {
      // Token expirado ou inválido
      useAuthStore.getState().logout();
      
      if (typeof window !== 'undefined') {
        window.location.href = '/login';
      }
    }
    
    return Promise.reject(error);
  }
);

// ============================================
// Serviços da API
// ============================================

export const authApi = {
  verifyToken: (token: string) => api.post('/auth/verify', { token }),
  logout: () => api.post('/auth/logout'),
  me: () => api.get('/auth/me'),
};

export const licenseApi = {
  getMyLicense: () => api.get('/licenses/my'),
  getMyDashboard: () => api.get('/licenses/my/dashboard'),
  getLimits: () => api.get('/licenses/my/limits'),
  
  // SUPER_ADMIN
  list: (params?: { page?: number; limit?: number; status?: string; search?: string }) =>
    api.get('/licenses', { params }),
  getById: (id: string) => api.get(`/licenses/${id}`),
  create: (data: {
    cnpj: string;
    maxUsers?: number;
    maxWhatsappSessions?: number;
    messageCredits?: number;
  }) => api.post('/licenses', data),
  update: (id: string, data: unknown) => api.put(`/licenses/${id}`, data),
  suspend: (id: string, reason?: string) => api.post(`/licenses/${id}/suspend`, { reason }),
  reactivate: (id: string) => api.post(`/licenses/${id}/reactivate`),
  addCredits: (id: string, credits: number) => api.post(`/licenses/${id}/credits`, { credits }),
};

export const campaignApi = {
  list: (params?: { page?: number; limit?: number; status?: string; search?: string }) =>
    api.get('/campaigns', { params }),
  getById: (id: string) => api.get(`/campaigns/${id}`),
  create: (data: {
    name: string;
    description?: string;
    messageTemplate: string;
    variables?: Record<string, string>;
    delayMin?: number;
    delayMax?: number;
    scheduleStart?: string;
    scheduleEnd?: string;
    allowedDays?: number[];
    targetStates?: string[];
    whatsappSessionId?: string;
  }) => api.post('/campaigns', data),
  update: (id: string, data: unknown) => api.put(`/campaigns/${id}`, data),
  delete: (id: string) => api.delete(`/campaigns/${id}`),
  
  // Ações
  addContacts: (id: string, contacts: Array<{ telefone: string; nome?: string; email?: string }>) =>
    api.post(`/campaigns/${id}/contacts`, { contacts }),
  start: (id: string) => api.post(`/campaigns/${id}/start`),
  pause: (id: string) => api.post(`/campaigns/${id}/pause`),
  resume: (id: string) => api.post(`/campaigns/${id}/resume`),
  cancel: (id: string) => api.post(`/campaigns/${id}/cancel`),
  
  // Estatísticas
  getStats: (id: string) => api.get(`/campaigns/${id}/stats`),
  getMessages: (id: string, params?: { page?: number; limit?: number; status?: string }) =>
    api.get(`/campaigns/${id}/messages`, { params }),
  getLogs: (id: string, params?: { page?: number; limit?: number }) =>
    api.get(`/campaigns/${id}/logs`, { params }),
};

export const contactApi = {
  list: (params?: { page?: number; limit?: number; search?: string; type?: string; uf?: string }) =>
    api.get('/contacts', { params }),
  getById: (id: string) => api.get(`/contacts/${id}`),
  create: (data: {
    type?: string;
    cpf?: string;
    cnpj?: string;
    nome?: string;
    razaoSocial?: string;
    telefone: string;
    email?: string;
    cep?: string;
    logradouro?: string;
    numero?: string;
    bairro?: string;
    cidade?: string;
    uf?: string;
    tags?: string[];
  }) => api.post('/contacts', data),
  update: (id: string, data: unknown) => api.put(`/contacts/${id}`, data),
  delete: (id: string) => api.delete(`/contacts/${id}`),
  getStats: () => api.get('/contacts/stats'),
  import: (contacts: unknown[], columnMapping?: Record<string, string>) =>
    api.post('/contacts/import', { contacts, columnMapping }),
};

export const whatsappApi = {
  listSessions: () => api.get('/whatsapp/sessions'),
  getSession: (id: string) => api.get(`/whatsapp/sessions/${id}`),
  createSession: (name: string) => api.post('/whatsapp/sessions', { name }),
  disconnect: (id: string) => api.post(`/whatsapp/sessions/${id}/disconnect`),
  delete: (id: string) => api.delete(`/whatsapp/sessions/${id}`),
  sendMessage: (sessionId: string, phoneNumber: string, message: string) =>
    api.post('/whatsapp/send-message', { sessionId, phoneNumber, message }),
  checkNumber: (sessionId: string, phoneNumber: string) =>
    api.post('/whatsapp/check-number', { sessionId, phoneNumber }),
};

export const importApi = {
  preview: (file: File) => {
    const formData = new FormData();
    formData.append('file', file);
    return api.post('/import/preview', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
  },
  importContacts: (file: File, columnMapping?: Record<string, string>, defaultType?: string, tags?: string[]) => {
    const formData = new FormData();
    formData.append('file', file);
    if (columnMapping) formData.append('columnMapping', JSON.stringify(columnMapping));
    if (defaultType) formData.append('defaultType', defaultType);
    if (tags) formData.append('tags', JSON.stringify(tags));
    return api.post('/import/contacts', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
  },
  downloadTemplate: () => api.get('/import/template', { responseType: 'blob' }),
};

export const externalApi = {
  consultarCNPJ: (cnpj: string) => api.get(`/external/cnpj/${cnpj}`),
  consultarCEP: (cep: string) => api.get(`/external/cep/${cep}`),
};

export default api;
