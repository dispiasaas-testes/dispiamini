// ============================================
// Tipos do Frontend - DispIA Mini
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

// Interfaces
export interface User {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  status: UserStatus;
  licenseId: string;
  avatar?: string;
}

export interface License {
  id: string;
  licenseKey: string;
  status: LicenseStatus;
  cnpj: string;
  razaoSocial: string;
  nomeFantasia?: string;
  cnae?: string;
  naturezaJuridica?: string;
  situacaoCadastral: string;
  cep: string;
  logradouro: string;
  numero: string;
  complemento?: string;
  bairro: string;
  cidade: string;
  uf: string;
  maxUsers: number;
  maxWhatsappSessions: number;
  maxCampaignsPerMonth: number;
  maxContactsPerCampaign: number;
  messageCredits: number;
  messagesSentThisMonth: number;
  createdAt: string;
  updatedAt: string;
  _count?: {
    users: number;
    campaigns: number;
    whatsappSessions: number;
  };
}

export interface Campaign {
  id: string;
  name: string;
  description?: string;
  status: CampaignStatus;
  messageTemplate: string;
  variables?: Record<string, string>;
  delayMin: number;
  delayMax: number;
  scheduleStart?: string;
  scheduleEnd?: string;
  allowedDays: number[];
  targetStates: string[];
  whatsappSessionId?: string;
  whatsappSession?: {
    id: string;
    name: string;
    phoneNumber?: string;
    status: WhatsappSessionStatus;
  };
  createdById: string;
  createdBy?: {
    id: string;
    name: string;
    email: string;
  };
  totalContacts: number;
  sentCount: number;
  deliveredCount: number;
  failedCount: number;
  createdAt: string;
  updatedAt: string;
  startedAt?: string;
  completedAt?: string;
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

export interface Contact {
  id: string;
  type: ContactType;
  cpf?: string;
  cnpj?: string;
  nome?: string;
  razaoSocial?: string;
  nomeFantasia?: string;
  telefone: string;
  telefoneNormalizado?: string;
  email?: string;
  emailDominio?: string;
  cep?: string;
  logradouro?: string;
  numero?: string;
  complemento?: string;
  bairro?: string;
  cidade?: string;
  uf?: string;
  ddd?: string;
  tags: string[];
  origem?: string;
  createdAt: string;
  updatedAt: string;
}

export interface WhatsappSession {
  id: string;
  name: string;
  phoneNumber?: string;
  sessionId: string;
  status: WhatsappSessionStatus;
  qrCode?: string;
  createdAt: string;
  updatedAt: string;
  connectedAt?: string;
  disconnectedAt?: string;
}

export interface Message {
  id: string;
  campaignId: string;
  contactId: string;
  contact?: Contact;
  content: string;
  status: MessageStatus;
  whatsappMessageId?: string;
  createdAt: string;
  sentAt?: string;
  deliveredAt?: string;
  readAt?: string;
  failedAt?: string;
  errorMessage?: string;
}

export interface CampaignLog {
  id: string;
  campaignId: string;
  timestamp: string;
  level: 'INFO' | 'WARN' | 'ERROR';
  message: string;
  contactId?: string;
  status?: 'SUCCESS' | 'FAILURE';
  errorCode?: string;
  errorDetails?: Record<string, unknown>;
}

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

export interface LicenseLimits {
  users: {
    current: number;
    max: number;
    available: number;
  };
  campaigns: {
    current: number;
    max: number;
    available: number;
  };
  whatsappSessions: {
    current: number;
    max: number;
    available: number;
  };
  credits: {
    current: number;
  };
}

// API Response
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

// Filtros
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

// WebSocket Events
export interface WebSocketCampaignProgress {
  campaignId: string;
  stats: CampaignStats;
}

export interface WebSocketCampaignStatus {
  campaignId: string;
  status: CampaignStatus;
}

export interface WebSocketWhatsAppQR {
  sessionId: string;
  qrCode: string;
}

export interface WebSocketWhatsAppConnected {
  sessionId: string;
  phoneNumber: string;
}

export interface WebSocketNotification {
  type: 'info' | 'warning' | 'error' | 'success';
  title: string;
  message: string;
}
