import prisma from '../config/database';
import logger from '../config/logger';
import { consultarCNPJComCache, isCNPJAtivo, formatarDadosCNPJ } from '../utils/api';
import { consultarCEPComCache, formatarDadosCEP } from '../utils/api';
import { LicenseStatus, UserRole, CnpjData } from '../types';
import { isValidCNPJ } from '../utils/validators';

// ============================================
// Serviço de Gestão de Licenças
// ============================================

export interface CreateLicenseData {
  cnpj: string;
  maxUsers?: number;
  maxWhatsappSessions?: number;
  maxCampaignsPerMonth?: number;
  maxContactsPerCampaign?: number;
  messageCredits?: number;
}

export interface UpdateLicenseData {
  nomeFantasia?: string;
  maxUsers?: number;
  maxWhatsappSessions?: number;
  maxCampaignsPerMonth?: number;
  maxContactsPerCampaign?: number;
  messageCredits?: number;
  status?: LicenseStatus;
}

class LicenseService {
  /**
   * Criar nova licença com validação de CNPJ
   */
  async createLicense(data: CreateLicenseData) {
    const { cnpj, ...config } = data;
    
    // Validar CNPJ
    if (!isValidCNPJ(cnpj)) {
      throw new Error('CNPJ inválido');
    }
    
    const cleanedCNPJ = cnpj.replace(/\D/g, '');
    
    // Verificar se já existe licença com este CNPJ
    const existingLicense = await prisma.license.findUnique({
      where: { cnpj: cleanedCNPJ },
    });
    
    if (existingLicense) {
      throw new Error('Já existe uma licença cadastrada para este CNPJ');
    }
    
    // Consultar CNPJ na API
    let cnpjData: CnpjData;
    try {
      cnpjData = await consultarCNPJComCache(cleanedCNPJ);
    } catch (error) {
      throw new Error(`Erro ao consultar CNPJ: ${(error as Error).message}`);
    }
    
    // Validar situação cadastral
    if (!isCNPJAtivo(cnpjData)) {
      throw new Error(`CNPJ com situação cadastral não ativa: ${cnpjData.descricao_situacao_cadastral}`);
    }
    
    // Formatar dados
    const formattedData = formatarDadosCNPJ(cnpjData);
    
    // Criar licença
    const license = await prisma.license.create({
      data: {
        licenseKey: this.generateLicenseKey(),
        cnpj: cleanedCNPJ,
        razaoSocial: formattedData.razaoSocial,
        nomeFantasia: formattedData.nomeFantasia,
        cnae: formattedData.cnae,
        naturezaJuridica: formattedData.naturezaJuridica,
        situacaoCadastral: formattedData.situacaoCadastral,
        dataAbertura: formattedData.dataAbertura,
        cep: formattedData.endereco.cep,
        logradouro: formattedData.endereco.logradouro,
        numero: formattedData.endereco.numero,
        complemento: formattedData.endereco.complemento,
        bairro: formattedData.endereco.bairro,
        cidade: formattedData.endereco.cidade,
        uf: formattedData.endereco.uf,
        qsa: formattedData.qsa,
        maxUsers: config.maxUsers || 5,
        maxWhatsappSessions: config.maxWhatsappSessions || 1,
        maxCampaignsPerMonth: config.maxCampaignsPerMonth || 10,
        maxContactsPerCampaign: config.maxContactsPerCampaign || 10000,
        messageCredits: config.messageCredits || 0,
        status: 'ACTIVE',
      },
    });
    
    logger.info('Licença criada', {
      licenseId: license.id,
      cnpj: cleanedCNPJ,
      razaoSocial: license.razaoSocial,
    });
    
    return license;
  }

  /**
   * Buscar licença por ID
   */
  async getLicenseById(id: string) {
    const license = await prisma.license.findUnique({
      where: { id },
      include: {
        _count: {
          select: {
            users: true,
            campaigns: true,
            whatsappSessions: true,
          },
        },
      },
    });
    
    if (!license) {
      throw new Error('Licença não encontrada');
    }
    
    return license;
  }

  /**
   * Listar todas as licenças (SUPER_ADMIN)
   */
  async listLicenses(filters?: {
    status?: LicenseStatus;
    search?: string;
    page?: number;
    limit?: number;
  }) {
    const { status, search, page = 1, limit = 20 } = filters || {};
    
    const where: any = {};
    
    if (status) {
      where.status = status;
    }
    
    if (search) {
      where.OR = [
        { razaoSocial: { contains: search, mode: 'insensitive' } },
        { nomeFantasia: { contains: search, mode: 'insensitive' } },
        { cnpj: { contains: search } },
      ];
    }
    
    const [licenses, total] = await Promise.all([
      prisma.license.findMany({
        where,
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: {
          _count: {
            select: {
              users: true,
              campaigns: true,
            },
          },
        },
      }),
      prisma.license.count({ where }),
    ]);
    
    return {
      data: licenses,
      meta: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  /**
   * Atualizar licença
   */
  async updateLicense(id: string, data: UpdateLicenseData) {
    const license = await prisma.license.update({
      where: { id },
      data: {
        ...data,
        updatedAt: new Date(),
      },
    });
    
    logger.info('Licença atualizada', { licenseId: id });
    
    return license;
  }

  /**
   * Suspender licença
   */
  async suspendLicense(id: string, reason?: string) {
    const license = await prisma.license.update({
      where: { id },
      data: {
        status: 'SUSPENDED',
        suspendedAt: new Date(),
      },
    });
    
    // Pausar todas as campanhas ativas
    await prisma.campaign.updateMany({
      where: {
        licenseId: id,
        status: { in: ['PENDING', 'PROCESSING'] },
      },
      data: {
        status: 'PAUSED',
      },
    });
    
    logger.warn('Licença suspensa', { licenseId: id, reason });
    
    return license;
  }

  /**
   * Reativar licença
   */
  async reactivateLicense(id: string) {
    const license = await prisma.license.update({
      where: { id },
      data: {
        status: 'ACTIVE',
        suspendedAt: null,
      },
    });
    
    logger.info('Licença reativada', { licenseId: id });
    
    return license;
  }

  /**
   * Adicionar créditos de mensagens
   */
  async addCredits(licenseId: string, credits: number) {
    const license = await prisma.license.update({
      where: { id: licenseId },
      data: {
        messageCredits: {
          increment: credits,
        },
      },
    });
    
    logger.info('Créditos adicionados', {
      licenseId,
      credits,
      totalCredits: license.messageCredits,
    });
    
    return license;
  }

  /**
   * Consumir créditos de mensagens
   */
  async consumeCredits(licenseId: string, amount: number = 1) {
    const license = await prisma.license.findUnique({
      where: { id: licenseId },
    });
    
    if (!license) {
      throw new Error('Licença não encontrada');
    }
    
    if (license.messageCredits < amount) {
      throw new Error('Créditos insuficientes');
    }
    
    const updated = await prisma.license.update({
      where: { id: licenseId },
      data: {
        messageCredits: {
          decrement: amount,
        },
        messagesSentThisMonth: {
          increment: amount,
        },
      },
    });
    
    return updated;
  }

  /**
   * Verificar limites da licença
   */
  async checkLimits(licenseId: string) {
    const license = await prisma.license.findUnique({
      where: { id: licenseId },
      include: {
        _count: {
          select: {
            users: true,
            campaigns: {
              where: {
                createdAt: {
                  gte: new Date(new Date().getFullYear(), new Date().getMonth(), 1),
                },
              },
            },
            whatsappSessions: true,
          },
        },
      },
    });
    
    if (!license) {
      throw new Error('Licença não encontrada');
    }
    
    return {
      users: {
        current: license._count.users,
        max: license.maxUsers,
        available: license.maxUsers - license._count.users,
      },
      campaigns: {
        current: license._count.campaigns,
        max: license.maxCampaignsPerMonth,
        available: license.maxCampaignsPerMonth - license._count.campaigns,
      },
      whatsappSessions: {
        current: license._count.whatsappSessions,
        max: license.maxWhatsappSessions,
        available: license.maxWhatsappSessions - license._count.whatsappSessions,
      },
      credits: {
        current: license.messageCredits,
      },
    };
  }

  /**
   * Obter estatísticas do dashboard
   */
  async getDashboardStats(licenseId: string) {
    const [
      campaignStats,
      messageStats,
      sessionStats,
      license,
    ] = await Promise.all([
      prisma.campaign.groupBy({
        by: ['status'],
        where: { licenseId },
        _count: { status: true },
      }),
      prisma.message.groupBy({
        by: ['status'],
        where: {
          campaign: { licenseId },
        },
        _count: { status: true },
      }),
      prisma.whatsappSession.groupBy({
        by: ['status'],
        where: { licenseId },
        _count: { status: true },
      }),
      prisma.license.findUnique({
        where: { id: licenseId },
        select: {
          messageCredits: true,
          messagesSentThisMonth: true,
        },
      }),
    ]);
    
    const totalCampaigns = campaignStats.reduce((acc, curr) => acc + curr._count.status, 0);
    const activeCampaigns = campaignStats.find(s => s.status === 'PROCESSING')?._count.status || 0;
    
    const totalMessages = messageStats.reduce((acc, curr) => acc + curr._count.status, 0);
    const sentMessages = messageStats.find(s => s.status === 'SENT')?._count.status || 0;
    const deliveredMessages = messageStats.find(s => s.status === 'DELIVERED')?._count.status || 0;
    const failedMessages = messageStats.find(s => s.status === 'FAILED')?._count.status || 0;
    
    const totalSessions = sessionStats.reduce((acc, curr) => acc + curr._count.status, 0);
    const connectedSessions = sessionStats.find(s => s.status === 'CONNECTED')?._count.status || 0;
    
    return {
      totalCampaigns,
      activeCampaigns,
      totalMessages,
      sentMessages,
      deliveredMessages,
      failedMessages,
      messagesThisMonth: license?.messagesSentThisMonth || 0,
      creditsRemaining: license?.messageCredits || 0,
      whatsappSessions: totalSessions,
      connectedSessions,
    };
  }

  /**
   * Gerar chave de licença única
   */
  private generateLicenseKey(): string {
    const prefix = 'DISP';
    const timestamp = Date.now().toString(36).toUpperCase();
    const random = Math.random().toString(36).substring(2, 6).toUpperCase();
    return `${prefix}-${timestamp}-${random}`;
  }

  /**
   * Buscar licença por CNPJ
   */
  async getLicenseByCNPJ(cnpj: string) {
    const cleanedCNPJ = cnpj.replace(/\D/g, '');
    
    const license = await prisma.license.findUnique({
      where: { cnpj: cleanedCNPJ },
    });
    
    return license;
  }
}

export default new LicenseService();
