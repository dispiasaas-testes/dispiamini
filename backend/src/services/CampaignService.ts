import prisma from '../config/database';
import logger from '../config/logger';
import { CampaignStatus, MessageStatus, CampaignConfig, CampaignStats } from '../types';
import { normalizePhoneNumber, getStateFromPhone } from '../utils/phone';
import { campaignQueue } from '../jobs/campaignQueue';
import LicenseService from './LicenseService';

// ============================================
// Serviço de Gestão de Campanhas
// ============================================

export interface CreateCampaignData {
  name: string;
  description?: string;
  messageTemplate: string;
  variables?: Record<string, string>;
  delayMin?: number;
  delayMax?: number;
  scheduleStart?: string | null;
  scheduleEnd?: string | null;
  allowedDays?: number[];
  targetStates?: string[];
  whatsappSessionId?: string;
  licenseId: string;
  createdById: string;
}

export interface AddContactsData {
  campaignId: string;
  contacts: Array<{
    telefone: string;
    nome?: string;
    email?: string;
    [key: string]: unknown;
  }>;
}

class CampaignService {
  /**
   * Criar nova campanha
   */
  async createCampaign(data: CreateCampaignData) {
    // Verificar limites da licença
    const limits = await LicenseService.checkLimits(data.licenseId);
    
    if (limits.campaigns.available <= 0) {
      throw new Error('Limite de campanhas do mês atingido');
    }
    
    // Verificar sessão WhatsApp
    if (data.whatsappSessionId) {
      const session = await prisma.whatsappSession.findFirst({
        where: {
          id: data.whatsappSessionId,
          licenseId: data.licenseId,
          status: 'CONNECTED',
        },
      });
      
      if (!session) {
        throw new Error('Sessão WhatsApp não encontrada ou não conectada');
      }
    }
    
    // Criar campanha
    const campaign = await prisma.campaign.create({
      data: {
        name: data.name,
        description: data.description,
        messageTemplate: data.messageTemplate,
        variables: data.variables || {},
        delayMin: data.delayMin || 10,
        delayMax: data.delayMax || 60,
        scheduleStart: data.scheduleStart,
        scheduleEnd: data.scheduleEnd,
        allowedDays: data.allowedDays || [1, 2, 3, 4, 5],
        targetStates: data.targetStates || [],
        whatsappSessionId: data.whatsappSessionId,
        licenseId: data.licenseId,
        createdById: data.createdById,
        status: 'PENDING',
      },
    });
    
    logger.info('Campanha criada', {
      campaignId: campaign.id,
      name: campaign.name,
      licenseId: data.licenseId,
    });
    
    return campaign;
  }

  /**
   * Buscar campanha por ID
   */
  async getCampaignById(id: string, licenseId?: string) {
    const where: any = { id };
    
    if (licenseId) {
      where.licenseId = licenseId;
    }
    
    const campaign = await prisma.campaign.findFirst({
      where,
      include: {
        createdBy: {
          select: {
            id: true,
            name: true,
            email: true,
          },
        },
        whatsappSession: {
          select: {
            id: true,
            name: true,
            phoneNumber: true,
            status: true,
          },
        },
        _count: {
          select: {
            messages: true,
          },
        },
      },
    });
    
    if (!campaign) {
      throw new Error('Campanha não encontrada');
    }
    
    return campaign;
  }

  /**
   * Listar campanhas
   */
  async listCampaigns(licenseId: string, filters?: {
    status?: CampaignStatus;
    search?: string;
    page?: number;
    limit?: number;
  }) {
    const { status, search, page = 1, limit = 20 } = filters || {};
    
    const where: any = { licenseId };
    
    if (status) {
      where.status = status;
    }
    
    if (search) {
      where.OR = [
        { name: { contains: search, mode: 'insensitive' } },
        { description: { contains: search, mode: 'insensitive' } },
      ];
    }
    
    const [campaigns, total] = await Promise.all([
      prisma.campaign.findMany({
        where,
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: {
          createdBy: {
            select: {
              id: true,
              name: true,
            },
          },
          _count: {
            select: {
              messages: true,
            },
          },
        },
      }),
      prisma.campaign.count({ where }),
    ]);
    
    return {
      data: campaigns,
      meta: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  /**
   * Adicionar contatos à campanha
   */
  async addContacts(data: AddContactsData) {
    const { campaignId, contacts } = data;
    
    // Buscar campanha
    const campaign = await prisma.campaign.findUnique({
      where: { id: campaignId },
      include: { license: true },
    });
    
    if (!campaign) {
      throw new Error('Campanha não encontrada');
    }
    
    if (campaign.status !== 'PENDING') {
      throw new Error('Só é possível adicionar contatos a campanhas pendentes');
    }
    
    // Verificar limite de contatos
    const currentContacts = await prisma.message.count({
      where: { campaignId },
    });
    
    const availableSlots = campaign.license.maxContactsPerCampaign - currentContacts;
    
    if (availableSlots <= 0) {
      throw new Error('Limite de contatos por campanha atingido');
    }
    
    const contactsToAdd = contacts.slice(0, availableSlots);
    
    // Processar contatos
    const processedContacts = await Promise.all(
      contactsToAdd.map(async (contact) => {
        try {
          // Normalizar telefone
          const telefoneNormalizado = normalizePhoneNumber(contact.telefone);
          
          // Verificar se contato já existe na licença
          let dbContact = await prisma.contact.findUnique({
            where: {
              licenseId_telefone: {
                licenseId: campaign.licenseId,
                telefone: contact.telefone,
              },
            },
          });
          
          // Criar ou atualizar contato
          if (!dbContact) {
            dbContact = await prisma.contact.create({
              data: {
                licenseId: campaign.licenseId,
                telefone: contact.telefone,
                telefoneNormalizado,
                nome: contact.nome,
                email: contact.email,
                ddd: telefoneNormalizado.substring(2, 4),
                uf: getStateFromPhone(telefoneNormalizado),
                type: 'INDIVIDUAL',
              },
            });
          }
          
          // Criar mensagem
          const messageContent = this.compileTemplate(
            campaign.messageTemplate,
            contact,
            campaign.variables as Record<string, string>
          );
          
          return prisma.message.create({
            data: {
              campaignId,
              contactId: dbContact.id,
              content: messageContent,
              variables: contact,
              status: 'PENDING',
            },
          });
        } catch (error) {
          logger.error('Erro ao processar contato', {
            telefone: contact.telefone,
            error: (error as Error).message,
          });
          return null;
        }
      })
    );
    
    const successful = processedContacts.filter(Boolean).length;
    
    // Atualizar contagem total
    await prisma.campaign.update({
      where: { id: campaignId },
      data: {
        totalContacts: {
          increment: successful,
        },
      },
    });
    
    logger.info('Contatos adicionados à campanha', {
      campaignId,
      total: contacts.length,
      successful,
      failed: contacts.length - successful,
    });
    
    return {
      total: contacts.length,
      successful,
      failed: contacts.length - successful,
    };
  }

  /**
   * Iniciar campanha
   */
  async startCampaign(campaignId: string, licenseId: string) {
    const campaign = await prisma.campaign.findFirst({
      where: { id: campaignId, licenseId },
      include: {
        messages: {
          where: { status: 'PENDING' },
        },
      },
    });
    
    if (!campaign) {
      throw new Error('Campanha não encontrada');
    }
    
    if (campaign.status !== 'PENDING') {
      throw new Error(`Campanha não pode ser iniciada (status: ${campaign.status})`);
    }
    
    if (campaign.messages.length === 0) {
      throw new Error('Campanha não possui contatos');
    }
    
    // Verificar sessão WhatsApp
    if (!campaign.whatsappSessionId) {
      throw new Error('Nenhuma sessão WhatsApp vinculada à campanha');
    }
    
    const session = await prisma.whatsappSession.findUnique({
      where: { id: campaign.whatsappSessionId },
    });
    
    if (!session || session.status !== 'CONNECTED') {
      throw new Error('Sessão WhatsApp não está conectada');
    }
    
    // Verificar créditos
    const license = await prisma.license.findUnique({
      where: { id: licenseId },
    });
    
    if (!license || license.messageCredits < campaign.messages.length) {
      throw new Error('Créditos insuficientes para esta campanha');
    }
    
    // Atualizar status
    await prisma.campaign.update({
      where: { id: campaignId },
      data: {
        status: 'PROCESSING',
        startedAt: new Date(),
      },
    });
    
    // Adicionar mensagens à fila
    for (const message of campaign.messages) {
      await campaignQueue.add('send-message', {
        campaignId,
        licenseId,
        messageId: message.id,
        contactId: message.contactId,
        phoneNumber: '', // Será preenchido pelo worker
        messageContent: message.content,
        whatsappSessionId: campaign.whatsappSessionId!,
        attempt: 0,
      }, {
        delay: this.calculateDelay(campaign.delayMin, campaign.delayMax),
        attempts: 3,
        backoff: {
          type: 'exponential',
          delay: 5000,
        },
      });
    }
    
    logger.info('Campanha iniciada', {
      campaignId,
      totalMessages: campaign.messages.length,
    });
    
    return { success: true, messageCount: campaign.messages.length };
  }

  /**
   * Pausar campanha
   */
  async pauseCampaign(campaignId: string, licenseId: string) {
    const campaign = await prisma.campaign.findFirst({
      where: { id: campaignId, licenseId },
    });
    
    if (!campaign) {
      throw new Error('Campanha não encontrada');
    }
    
    if (campaign.status !== 'PROCESSING') {
      throw new Error('Só é possível pausar campanhas em andamento');
    }
    
    await prisma.campaign.update({
      where: { id: campaignId },
      data: { status: 'PAUSED' },
    });
    
    // Pausar jobs na fila
    await campaignQueue.pause();
    
    logger.info('Campanha pausada', { campaignId });
    
    return { success: true };
  }

  /**
   * Retomar campanha
   */
  async resumeCampaign(campaignId: string, licenseId: string) {
    const campaign = await prisma.campaign.findFirst({
      where: { id: campaignId, licenseId },
    });
    
    if (!campaign) {
      throw new Error('Campanha não encontrada');
    }
    
    if (campaign.status !== 'PAUSED') {
      throw new Error('Só é possível retomar campanhas pausadas');
    }
    
    await prisma.campaign.update({
      where: { id: campaignId },
      data: { status: 'PROCESSING' },
    });
    
    // Retomar fila
    await campaignQueue.resume();
    
    logger.info('Campanha retomada', { campaignId });
    
    return { success: true };
  }

  /**
   * Cancelar campanha
   */
  async cancelCampaign(campaignId: string, licenseId: string) {
    const campaign = await prisma.campaign.findFirst({
      where: { id: campaignId, licenseId },
    });
    
    if (!campaign) {
      throw new Error('Campanha não encontrada');
    }
    
    if (!['PENDING', 'PROCESSING', 'PAUSED'].includes(campaign.status)) {
      throw new Error('Campanha não pode ser cancelada');
    }
    
    await prisma.campaign.update({
      where: { id: campaignId },
      data: { status: 'CANCELED' },
    });
    
    // Remover jobs pendentes da fila
    await campaignQueue.clean(0, 0, 'wait');
    await campaignQueue.clean(0, 0, 'delayed');
    
    logger.info('Campanha cancelada', { campaignId });
    
    return { success: true };
  }

  /**
   * Obter estatísticas da campanha
   */
  async getCampaignStats(campaignId: string, licenseId: string): Promise<CampaignStats> {
    const campaign = await prisma.campaign.findFirst({
      where: { id: campaignId, licenseId },
      include: {
        _count: {
          select: {
            messages: true,
          },
        },
      },
    });
    
    if (!campaign) {
      throw new Error('Campanha não encontrada');
    }
    
    const messageStats = await prisma.message.groupBy({
      by: ['status'],
      where: { campaignId },
      _count: { status: true },
    });
    
    const stats = {
      total: campaign._count.messages,
      sent: 0,
      delivered: 0,
      read: 0,
      failed: 0,
      pending: 0,
      progress: 0,
    };
    
    for (const stat of messageStats) {
      switch (stat.status) {
        case 'SENT':
          stats.sent = stat._count.status;
          break;
        case 'DELIVERED':
          stats.delivered = stat._count.status;
          break;
        case 'READ':
          stats.read = stat._count.status;
          break;
        case 'FAILED':
          stats.failed = stat._count.status;
          break;
        case 'PENDING':
        case 'QUEUED':
          stats.pending += stat._count.status;
          break;
      }
    }
    
    // Calcular progresso
    if (stats.total > 0) {
      stats.progress = Math.round(((stats.sent + stats.delivered + stats.read + stats.failed) / stats.total) * 100);
    }
    
    return stats;
  }

  /**
   * Compilar template de mensagem com variáveis
   */
  private compileTemplate(
    template: string,
    contact: Record<string, unknown>,
    variables: Record<string, string>
  ): string {
    let compiled = template;
    
    // Substituir variáveis do template
    for (const [key, value] of Object.entries(variables)) {
      const placeholder = `{{${key}}}`;
      const contactValue = contact[value] as string;
      compiled = compiled.replace(new RegExp(placeholder, 'g'), contactValue || '');
    }
    
    // Substituir variáveis padrão
    compiled = compiled.replace(/\{\{nome\}\}/g, (contact.nome as string) || 'Cliente');
    compiled = compiled.replace(/\{\{telefone\}\}/g, (contact.telefone as string) || '');
    compiled = compiled.replace(/\{\{email\}\}/g, (contact.email as string) || '');
    
    return compiled;
  }

  /**
   * Calcular delay aleatório entre min e max
   */
  private calculateDelay(min: number, max: number): number {
    return Math.floor(Math.random() * (max - min + 1) + min) * 1000;
  }

  /**
   * Verificar se está dentro do horário permitido
   */
  isWithinSchedule(campaign: {
    scheduleStart: string | null;
    scheduleEnd: string | null;
    allowedDays: number[];
  }): boolean {
    const now = new Date();
    const currentHour = now.getHours();
    const currentMinute = now.getMinutes();
    const currentDay = now.getDay();
    
    // Verificar dia da semana
    if (!campaign.allowedDays.includes(currentDay)) {
      return false;
    }
    
    // Verificar horário
    if (campaign.scheduleStart && campaign.scheduleEnd) {
      const [startHour, startMinute] = campaign.scheduleStart.split(':').map(Number);
      const [endHour, endMinute] = campaign.scheduleEnd.split(':').map(Number);
      
      const currentTime = currentHour * 60 + currentMinute;
      const startTime = startHour * 60 + startMinute;
      const endTime = endHour * 60 + endMinute;
      
      return currentTime >= startTime && currentTime <= endTime;
    }
    
    return true;
  }
}

export default new CampaignService();
