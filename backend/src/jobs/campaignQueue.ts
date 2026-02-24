import { Queue, Worker, Job } from 'bullmq';
import { redisBullmq, redisBullmqSubscriber } from '../config/redis';
import logger from '../config/logger';
import prisma from '../config/database';
import WhatsappService from '../services/WhatsappService';
import LicenseService from '../services/LicenseService';
import { CampaignJobData } from '../types';
import { io } from '../websocket/server';

// ============================================
// Fila de Campanhas - BullMQ
// ============================================

// Nome da fila
const QUEUE_NAME = 'campaign-messages';

// Criar fila
export const campaignQueue = new Queue(QUEUE_NAME, {
  connection: redisBullmq,
  defaultJobOptions: {
    attempts: 3,
    backoff: {
      type: 'exponential',
      delay: 5000,
    },
    removeOnComplete: {
      age: 86400, // 24 horas
      count: 1000,
    },
    removeOnFail: {
      age: 86400 * 7, // 7 dias
      count: 5000,
    },
  },
});

// Worker para processar mensagens
const campaignWorker = new Worker<CampaignJobData>(
  QUEUE_NAME,
  async (job) => {
    const {
      campaignId,
      licenseId,
      messageId,
      whatsappSessionId,
    } = job.data;
    
    logger.debug('Processando job de mensagem', {
      jobId: job.id,
      campaignId,
      messageId,
    });
    
    try {
      // Buscar campanha e verificar status
      const campaign = await prisma.campaign.findUnique({
        where: { id: campaignId },
      });
      
      if (!campaign || campaign.status !== 'PROCESSING') {
        logger.warn('Campanha não está em processamento, ignorando job', {
          campaignId,
          status: campaign?.status,
        });
        return { skipped: true, reason: 'Campaign not processing' };
      }
      
      // Verificar horário permitido (Não Perturbe)
      const now = new Date();
      const currentHour = now.getHours();
      const currentMinute = now.getMinutes();
      const currentDay = now.getDay();
      const currentTime = currentHour * 60 + currentMinute;
      
      // Verificar dia da semana
      if (!campaign.allowedDays.includes(currentDay)) {
        logger.info('Fora dos dias permitidos, adiando job', {
          campaignId,
          currentDay,
          allowedDays: campaign.allowedDays,
        });
        
        // Reagendar para o próximo dia permitido
        const nextAllowedDay = getNextAllowedDay(currentDay, campaign.allowedDays);
        const delayMs = nextAllowedDay * 24 * 60 * 60 * 1000;
        
        await job.moveToDelayed(Date.now() + delayMs);
        return { delayed: true, reason: 'Outside allowed days' };
      }
      
      // Verificar horário
      if (campaign.scheduleStart && campaign.scheduleEnd) {
        const [startHour, startMinute] = campaign.scheduleStart.split(':').map(Number);
        const [endHour, endMinute] = campaign.scheduleEnd.split(':').map(Number);
        
        const startTime = startHour * 60 + startMinute;
        const endTime = endHour * 60 + endMinute;
        
        if (currentTime < startTime || currentTime > endTime) {
          logger.info('Fora do horário permitido, adiando job', {
            campaignId,
            currentTime: `${currentHour}:${currentMinute}`,
            schedule: `${campaign.scheduleStart}-${campaign.scheduleEnd}`,
          });
          
          // Calcular delay até o próximo horário permitido
          let delayMs: number;
          if (currentTime < startTime) {
            // Ainda não começou hoje
            delayMs = (startTime - currentTime) * 60 * 1000;
          } else {
            // Já passou do horário, agendar para amanhã
            const tomorrowStart = startTime + 24 * 60;
            delayMs = (tomorrowStart - currentTime) * 60 * 1000;
          }
          
          await job.moveToDelayed(Date.now() + delayMs);
          return { delayed: true, reason: 'Outside schedule hours' };
        }
      }
      
      // Buscar mensagem
      const message = await prisma.message.findUnique({
        where: { id: messageId },
        include: { contact: true },
      });
      
      if (!message) {
        throw new Error('Mensagem não encontrada');
      }
      
      if (message.status !== 'PENDING' && message.status !== 'QUEUED') {
        return { skipped: true, reason: 'Message already processed' };
      }
      
      // Atualizar status para QUEUED
      await prisma.message.update({
        where: { id: messageId },
        data: { status: 'QUEUED' },
      });
      
      // Verificar créditos
      try {
        await LicenseService.consumeCredits(licenseId, 1);
      } catch (error) {
        // Pausar campanha por falta de créditos
        await prisma.campaign.update({
          where: { id: campaignId },
          data: { status: 'PAUSED' },
        });
        
        // Notificar usuários
        io.to(`license:${licenseId}`).emit('notification', {
          type: 'error',
          title: 'Campanha Pausada',
          message: 'Créditos insuficientes para continuar o envio',
        });
        
        throw new Error('Créditos insuficientes');
      }
      
      // Enviar mensagem via WhatsApp
      const phoneNumber = message.contact.telefoneNormalizado || message.contact.telefone;
      const result = await WhatsappService.sendMessage(
        whatsappSessionId,
        phoneNumber,
        message.content
      );
      
      if (result.success) {
        // Atualizar mensagem como enviada
        await prisma.message.update({
          where: { id: messageId },
          data: {
            status: 'SENT',
            sentAt: new Date(),
            whatsappMessageId: result.messageId,
          },
        });
        
        // Incrementar contagem da campanha
        await prisma.campaign.update({
          where: { id: campaignId },
          data: {
            sentCount: { increment: 1 },
          },
        });
        
        // Criar log
        await prisma.campaignLog.create({
          data: {
            campaignId,
            timestamp: new Date(),
            level: 'INFO',
            message: 'Mensagem enviada com sucesso',
            contactId: message.contactId,
            status: 'SUCCESS',
            whatsappSessionId,
          },
        });
        
        // Emitir progresso via WebSocket
        await emitCampaignProgress(campaignId, licenseId);
        
        return { success: true, messageId: result.messageId };
      } else {
        throw new Error(result.error || 'Erro ao enviar mensagem');
      }
    } catch (error) {
      // Atualizar mensagem como falha
      await prisma.message.update({
        where: { id: messageId },
        data: {
          status: 'FAILED',
          failedAt: new Date(),
          errorMessage: (error as Error).message,
        },
      });
      
      // Incrementar contagem de falhas
      await prisma.campaign.update({
        where: { id: campaignId },
        data: {
          failedCount: { increment: 1 },
        },
      });
      
      // Criar log de erro
      await prisma.campaignLog.create({
        data: {
          campaignId,
          timestamp: new Date(),
          level: 'ERROR',
          message: 'Falha ao enviar mensagem',
          contactId: job.data.contactId,
          status: 'FAILURE',
          errorCode: 'SEND_ERROR',
          errorDetails: { message: (error as Error).message },
          whatsappSessionId,
        },
      });
      
      // Emitir progresso via WebSocket
      await emitCampaignProgress(campaignId, licenseId);
      
      throw error;
    }
  },
  {
    connection: redisBullmqSubscriber,
    concurrency: 5, // Processar até 5 mensagens simultâneas
    limiter: {
      max: 10,
      duration: 1000, // 10 mensagens por segundo
    },
  }
);

// Event listeners do Worker
campaignWorker.on('completed', (job) => {
  logger.debug('Job completado', {
    jobId: job.id,
    campaignId: job.data.campaignId,
    result: job.returnvalue,
  });
});

campaignWorker.on('failed', (job, error) => {
  logger.error('Job falhou', {
    jobId: job?.id,
    campaignId: job?.data.campaignId,
    messageId: job?.data.messageId,
    error: error.message,
  });
});

campaignWorker.on('stalled', (jobId) => {
  logger.warn('Job stalled', { jobId });
});

// ============================================
// Funções Auxiliares
// ============================================

/**
 * Calcular próximo dia permitido
 */
function getNextAllowedDay(currentDay: number, allowedDays: number[]): number {
  const sortedDays = allowedDays.sort((a, b) => a - b);
  
  for (const day of sortedDays) {
    if (day > currentDay) {
      return day - currentDay;
    }
  }
  
  // Se não encontrou, volta para o primeiro dia da próxima semana
  return 7 - currentDay + sortedDays[0];
}

/**
 * Emitir progresso da campanha via WebSocket
 */
async function emitCampaignProgress(campaignId: string, licenseId: string) {
  try {
    const stats = await prisma.message.groupBy({
      by: ['status'],
      where: { campaignId },
      _count: { status: true },
    });
    
    const totalMessages = await prisma.message.count({
      where: { campaignId },
    });
    
    const statsObj = {
      total: totalMessages,
      sent: 0,
      delivered: 0,
      read: 0,
      failed: 0,
      pending: 0,
      progress: 0,
    };
    
    for (const stat of stats) {
      switch (stat.status) {
        case 'SENT':
          statsObj.sent = stat._count.status;
          break;
        case 'DELIVERED':
          statsObj.delivered = stat._count.status;
          break;
        case 'READ':
          statsObj.read = stat._count.status;
          break;
        case 'FAILED':
          statsObj.failed = stat._count.status;
          break;
        case 'PENDING':
        case 'QUEUED':
          statsObj.pending += stat._count.status;
          break;
      }
    }
    
    if (statsObj.total > 0) {
      statsObj.progress = Math.round(
        ((statsObj.sent + statsObj.delivered + statsObj.read + statsObj.failed) / statsObj.total) * 100
      );
    }
    
    // Verificar se campanha foi concluída
    if (statsObj.pending === 0 && statsObj.progress > 0) {
      await prisma.campaign.update({
        where: { id: campaignId },
        data: {
          status: statsObj.failed === statsObj.total ? 'FAILED' : 'COMPLETED',
          completedAt: new Date(),
        },
      });
      
      // Notificar conclusão
      io.to(`license:${licenseId}`).emit('campaign:status', {
        campaignId,
        status: statsObj.failed === statsObj.total ? 'FAILED' : 'COMPLETED',
      });
    }
    
    // Emitir progresso
    io.to(`license:${licenseId}`).emit('campaign:progress', {
      campaignId,
      stats: statsObj,
    });
  } catch (error) {
    logger.error('Erro ao emitir progresso', { campaignId, error });
  }
}

/**
 * Limpar fila de uma campanha
 */
export async function clearCampaignQueue(campaignId: string): Promise<void> {
  const jobs = await campaignQueue.getJobs(['waiting', 'paused', 'delayed']);
  
  for (const job of jobs) {
    if (job.data.campaignId === campaignId) {
      await job.remove();
    }
  }
  
  logger.info('Fila da campanha limpa', { campaignId });
}

/**
 * Obter estatísticas da fila
 */
export async function getQueueStats() {
  const [waiting, active, completed, failed, delayed] = await Promise.all([
    campaignQueue.getWaitingCount(),
    campaignQueue.getActiveCount(),
    campaignQueue.getCompletedCount(),
    campaignQueue.getFailedCount(),
    campaignQueue.getDelayedCount(),
  ]);
  
  return {
    waiting,
    active,
    completed,
    failed,
    delayed,
    total: waiting + active + completed + failed + delayed,
  };
}

export default campaignQueue;
