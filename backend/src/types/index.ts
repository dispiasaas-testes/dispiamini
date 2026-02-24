// ============================================
// Tipos Compartilhados - DispIA Mini
// ============================================

// Enums
export enum UserRole {
  SUPER_ADMIN = 'SUPER_ADMIN',
  LICENSE_OWNER = 'LICENSE_OWNER',
  USER_OPERATOR = 'USER_OPERATOR',
}

export enum UserStatus {
  ACTIVE = 'ACTIVE',
  INACTIVE = 'INACTIVE',
  PENDING = 'PENDING',
  SUSPENDED = 'SUSPENDED',
}

export enum LicenseStatus {
  ACTIVE = 'ACTIVE',
  INACTIVE = 'INACTIVE',
  SUSPENDED = 'SUSPENDED',
  PENDING = 'PENDING',
  EXPIRED = 'EXPIRED',
}

export enum CampaignStatus {
  PENDING = 'PENDING',
  PROCESSING = 'PROCESSING',
  PAUSED = 'PAUSED',
  CANCELED = 'CANCELED',
  COMPLETED = 'COMPLETED',
  FAILED = 'FAILED',
}

export enum MessageStatus {
  PENDING = 'PENDING',
  QUEUED = 'QUEUED',
  SENT = 'SENT',
  DELIVERED = 'DELIVERED',
  READ = 'READ',
  FAILED = 'FAILED',
}

export enum WhatsappSessionStatus {
  QR_PENDING = 'QR_PENDING',
  CONNECTING = 'CONNECTING',
  CONNECTED = 'CONNECTED',
  DISCONNECTED = 'DISCONNECTED',
  FAILED = 'FAILED',
}

export enum ContactType {
  INDIVIDUAL = 'INDIVIDUAL',
  CORPORATE = 'CORPORATE',
}

// Interfaces de Request/Response
export interface AuthenticatedRequest {
  user: {
    id: string;
    email: string;
    name: string;
    role: UserRole;
    licenseId: string;
  };
}

export interface ApiResponse<T = unknown> {
  success: boolean;
  data?: T;
  error?: {
    code: string;
    message: string;
    details?: unknown;
  };
  meta?: {
    page?: number;
    limit?: number;
    total?: number;
    totalPages?: number;
  };
}

// Dados de CNPJ (BrasilAPI)
export interface CnpjData {
  cnpj: string;
  razao_social: string;
  nome_fantasia: string | null;
  cnae_fiscal: string;
  cnae_fiscal_descricao: string;
  natureza_juridica: string;
  situacao_cadastral: string;
  data_situacao_cadastral: string;
  data_inicio_atividade: string;
  descricao_situacao_cadastral: string;
  logradouro: string;
  numero: string;
  complemento: string | null;
  bairro: string;
  cep: string;
  municipio: string;
  uf: string;
  qsa: Array<{
    nome: string;
    qualificacao: string;
  }>;
}

// Dados de CEP (ViaCEP)
export interface CepData {
  cep: string;
  logradouro: string;
  complemento: string;
  bairro: string;
  localidade: string;
  uf: string;
  ibge: string;
  gia: string;
  ddd: string;
  siafi: string;
}

// Configurações de Campanha
export interface CampaignConfig {
  delayMin: number;
  delayMax: number;
  scheduleStart: string | null;
  scheduleEnd: string | null;
  allowedDays: number[];
  targetStates: string[];
}

// Dados de Contato para Importação
export interface ContactImportData {
  type: ContactType;
  cpf?: string;
  cnpj?: string;
  nome?: string;
  razaoSocial?: string;
  nomeFantasia?: string;
  telefone: string;
  email?: string;
  cep?: string;
  logradouro?: string;
  numero?: string;
  bairro?: string;
  cidade?: string;
  uf?: string;
  [key: string]: unknown;
}

// Job Data para BullMQ
export interface CampaignJobData {
  campaignId: string;
  licenseId: string;
  messageId: string;
  contactId: string;
  phoneNumber: string;
  messageContent: string;
  whatsappSessionId: string;
  attempt: number;
}

// Estatísticas
export interface DashboardStats {
  totalCampaigns: number;
  activeCampaigns: number;
  totalMessages: number;
  sentMessages: number;
  deliveredMessages: number;
  failedMessages: number;
  messagesThisMonth: number;
  creditsRemaining: number;
  whatsappSessions: number;
  connectedSessions: number;
}

export interface CampaignStats {
  total: number;
  sent: number;
  delivered: number;
  read: number;
  failed: number;
  pending: number;
  progress: number;
}

// WebSocket Events
export interface WebSocketEvents {
  'campaign:progress': {
    campaignId: string;
    stats: CampaignStats;
  };
  'campaign:status': {
    campaignId: string;
    status: CampaignStatus;
  };
  'whatsapp:qr': {
    sessionId: string;
    qrCode: string;
  };
  'whatsapp:connected': {
    sessionId: string;
    phoneNumber: string;
  };
  'whatsapp:disconnected': {
    sessionId: string;
    reason?: string;
  };
  'notification': {
    type: 'info' | 'warning' | 'error' | 'success';
    title: string;
    message: string;
  };
}

// Filtros de Query
export interface QueryFilters {
  page?: number;
  limit?: number;
  search?: string;
  status?: string;
  sortBy?: string;
  sortOrder?: 'asc' | 'desc';
  startDate?: string;
  endDate?: string;
}

// Mapeamento de Colunas para Importação
export interface ColumnMapping {
  [columnName: string]: string; // nome da coluna na planilha -> campo no banco
}
