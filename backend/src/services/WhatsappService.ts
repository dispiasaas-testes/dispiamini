import { Client, LocalAuth } from 'whatsapp-web.js';
import qrcode from 'qrcode';
import prisma from '../config/database';
import logger from '../config/logger';
import { WhatsappSessionStatus } from '../types';
import { io } from '../websocket/server';

// ============================================
// Serviço de Gestão de Sessões WhatsApp
// ============================================

interface SessionClient {
  client: Client;
  status: WhatsappSessionStatus;
  qrCode: string | null;
  phoneNumber: string | null;
}

// Mapa de sessões ativas em memória
const activeSessions = new Map<string, SessionClient>();

class WhatsappService {
  /**
   * Criar nova sessão WhatsApp
   */
  async createSession(licenseId: string, name: string): Promise<{ sessionId: string; qrCode?: string }> {
    // Verificar limite de sessões
    const license = await prisma.license.findUnique({
      where: { id: licenseId },
      include: {
        _count: {
          select: { whatsappSessions: true },
        },
      },
    });
    
    if (!license) {
      throw new Error('Licença não encontrada');
    }
    
    if (license._count.whatsappSessions >= license.maxWhatsappSessions) {
      throw new Error(`Limite de ${license.maxWhatsappSessions} sessões WhatsApp atingido`);
    }
    
    // Criar sessão no banco
    const sessionId = `session_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
    
    const session = await prisma.whatsappSession.create({
      data: {
        licenseId,
        name,
        sessionId,
        status: 'QR_PENDING',
      },
    });
    
    // Inicializar cliente WhatsApp
    await this.initializeClient(sessionId, session.id);
    
    logger.info('Sessão WhatsApp criada', { sessionId, licenseId, name });
    
    return {
      sessionId: session.id,
      qrCode: activeSessions.get(sessionId)?.qrCode || undefined,
    };
  }

  /**
   * Inicializar cliente WhatsApp
   */
  private async initializeClient(sessionId: string, dbSessionId: string): Promise<void> {
    const client = new Client({
      authStrategy: new LocalAuth({
        dataPath: `./sessions/${sessionId}`,
      }),
      puppeteer: {
        headless: true,
        args: [
          '--no-sandbox',
          '--disable-setuid-sandbox',
          '--disable-dev-shm-usage',
          '--disable-accelerated-2d-canvas',
          '--no-first-run',
          '--no-zygote',
          '--single-process',
          '--disable-gpu',
        ],
      },
    });

    // Evento de QR Code
    client.on('qr', async (qr) => {
      logger.info('QR Code gerado', { sessionId });
      
      try {
        const qrCodeDataUrl = await qrcode.toDataURL(qr);
        
        // Salvar no mapa
        activeSessions.set(sessionId, {
          client,
          status: 'QR_PENDING',
          qrCode: qrCodeDataUrl,
          phoneNumber: null,
        });
        
        // Atualizar no banco
        await prisma.whatsappSession.update({
          where: { id: dbSessionId },
          data: { qrCode: qrCodeDataUrl, status: 'QR_PENDING' },
        });
        
        // Emitir via WebSocket
        io.to(`license:${(await prisma.whatsappSession.findUnique({ where: { id: dbSessionId } }))?.licenseId}`)
          .emit('whatsapp:qr', { sessionId: dbSessionId, qrCode: qrCodeDataUrl });
      } catch (error) {
        logger.error('Erro ao gerar QR Code', { sessionId, error });
      }
    });

    // Evento de conexão
    client.on('ready', async () => {
      logger.info('WhatsApp conectado', { sessionId });
      
      const info = client.info;
      const phoneNumber = info.wid.user;
      
      // Atualizar mapa
      activeSessions.set(sessionId, {
        client,
        status: 'CONNECTED',
        qrCode: null,
        phoneNumber,
      });
      
      // Atualizar no banco
      await prisma.whatsappSession.update({
        where: { id: dbSessionId },
        data: {
          status: 'CONNECTED',
          phoneNumber,
          qrCode: null,
          connectedAt: new Date(),
        },
      });
      
      // Emitir via WebSocket
      const session = await prisma.whatsappSession.findUnique({ where: { id: dbSessionId } });
      if (session) {
        io.to(`license:${session.licenseId}`)
          .emit('whatsapp:connected', { sessionId: dbSessionId, phoneNumber });
      }
    });

    // Evento de desconexão
    client.on('disconnected', async (reason) => {
      logger.warn('WhatsApp desconectado', { sessionId, reason });
      
      // Atualizar mapa
      activeSessions.delete(sessionId);
      
      // Atualizar no banco
      const session = await prisma.whatsappSession.update({
        where: { id: dbSessionId },
        data: {
          status: 'DISCONNECTED',
          disconnectedAt: new Date(),
        },
      });
      
      // Emitir via WebSocket
      if (session) {
        io.to(`license:${session.licenseId}`)
          .emit('whatsapp:disconnected', { sessionId: dbSessionId, reason });
      }
    });

    // Evento de autenticação falha
    client.on('auth_failure', async (msg) => {
      logger.error('Falha na autenticação WhatsApp', { sessionId, message: msg });
      
      await prisma.whatsappSession.update({
        where: { id: dbSessionId },
        data: { status: 'FAILED' },
      });
    });

    // Inicializar cliente
    try {
      await client.initialize();
      
      // Adicionar ao mapa inicialmente
      activeSessions.set(sessionId, {
        client,
        status: 'CONNECTING',
        qrCode: null,
        phoneNumber: null,
      });
    } catch (error) {
      logger.error('Erro ao inicializar cliente WhatsApp', { sessionId, error });
      
      await prisma.whatsappSession.update({
        where: { id: dbSessionId },
        data: { status: 'FAILED' },
      });
      
      throw error;
    }
  }

  /**
   * Enviar mensagem
   */
  async sendMessage(
    sessionId: string,
    phoneNumber: string,
    message: string
  ): Promise<{ success: boolean; messageId?: string; error?: string }> {
    const session = activeSessions.get(sessionId);
    
    if (!session) {
      return { success: false, error: 'Sessão não encontrada' };
    }
    
    if (session.status !== 'CONNECTED') {
      return { success: false, error: 'Sessão não está conectada' };
    }
    
    try {
      const chatId = `${phoneNumber}@c.us`;
      const result = await session.client.sendMessage(chatId, message);
      
      logger.debug('Mensagem enviada', {
        sessionId,
        phoneNumber,
        messageId: result.id.id,
      });
      
      return {
        success: true,
        messageId: result.id.id,
      };
    } catch (error) {
      logger.error('Erro ao enviar mensagem', {
        sessionId,
        phoneNumber,
        error: (error as Error).message,
      });
      
      return {
        success: false,
        error: (error as Error).message,
      };
    }
  }

  /**
   * Desconectar sessão
   */
  async disconnectSession(sessionId: string, licenseId: string): Promise<void> {
    const session = await prisma.whatsappSession.findFirst({
      where: { id: sessionId, licenseId },
    });
    
    if (!session) {
      throw new Error('Sessão não encontrada');
    }
    
    const clientSession = activeSessions.get(session.sessionId);
    
    if (clientSession) {
      try {
        await clientSession.client.destroy();
      } catch (error) {
        logger.error('Erro ao destruir cliente', { sessionId, error });
      }
      
      activeSessions.delete(session.sessionId);
    }
    
    await prisma.whatsappSession.update({
      where: { id: sessionId },
      data: {
        status: 'DISCONNECTED',
        disconnectedAt: new Date(),
      },
    });
    
    logger.info('Sessão desconectada', { sessionId });
  }

  /**
   * Deletar sessão
   */
  async deleteSession(sessionId: string, licenseId: string): Promise<void> {
    await this.disconnectSession(sessionId, licenseId);
    
    await prisma.whatsappSession.delete({
      where: { id: sessionId },
    });
    
    logger.info('Sessão deletada', { sessionId });
  }

  /**
   * Listar sessões
   */
  async listSessions(licenseId: string) {
    const sessions = await prisma.whatsappSession.findMany({
      where: { licenseId },
      orderBy: { createdAt: 'desc' },
    });
    
    return sessions.map(session => ({
      ...session,
      // Não expor qrCode na listagem
      qrCode: session.status === 'QR_PENDING' ? session.qrCode : null,
    }));
  }

  /**
   * Obter sessão por ID
   */
  async getSession(sessionId: string, licenseId: string) {
    const session = await prisma.whatsappSession.findFirst({
      where: { id: sessionId, licenseId },
    });
    
    if (!session) {
      throw new Error('Sessão não encontrada');
    }
    
    return session;
  }

  /**
   * Verificar status da sessão
   */
  getSessionStatus(sessionId: string): WhatsappSessionStatus | null {
    const session = activeSessions.get(sessionId);
    return session?.status || null;
  }

  /**
   * Obter cliente da sessão
   */
  getClient(sessionId: string): Client | null {
    const session = activeSessions.get(sessionId);
    return session?.client || null;
  }

  /**
   * Reconectar todas as sessões ativas (ao iniciar o servidor)
   */
  async reconnectAllSessions(): Promise<void> {
    const sessions = await prisma.whatsappSession.findMany({
      where: { status: { in: ['CONNECTED', 'CONNECTING'] } },
    });
    
    logger.info(`Reconectando ${sessions.length} sessões WhatsApp...`);
    
    for (const session of sessions) {
      try {
        await this.initializeClient(session.sessionId, session.id);
        logger.info(`Sessão ${session.id} reconectada`);
      } catch (error) {
        logger.error(`Erro ao reconectar sessão ${session.id}`, { error });
        
        // Atualizar status para falha
        await prisma.whatsappSession.update({
          where: { id: session.id },
          data: { status: 'DISCONNECTED' },
        });
      }
    }
  }

  /**
   * Verificar se número existe no WhatsApp
   */
  async checkNumberStatus(
    sessionId: string,
    phoneNumber: string
  ): Promise<{ exists: boolean; isBusiness?: boolean }> {
    const session = activeSessions.get(sessionId);
    
    if (!session || session.status !== 'CONNECTED') {
      return { exists: false };
    }
    
    try {
      const chatId = `${phoneNumber}@c.us`;
      const result = await session.client.getNumberId(chatId);
      
      return {
        exists: !!result,
        isBusiness: result?._serialized?.includes('business') || false,
      };
    } catch (error) {
      return { exists: false };
    }
  }
}

export default new WhatsappService();
export { activeSessions };
