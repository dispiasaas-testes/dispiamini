import { Server as HttpServer } from 'http';
import { Server as SocketIOServer } from 'socket.io';
import logger from '../config/logger';
import { verifyToken } from '../middleware/auth';

// ============================================
// Servidor WebSocket - Socket.IO
// ============================================

let io: SocketIOServer;

/**
 * Inicializar servidor WebSocket
 */
export function initializeWebSocket(server: HttpServer): SocketIOServer {
  io = new SocketIOServer(server, {
    cors: {
      origin: process.env.FRONTEND_URL || '*',
      methods: ['GET', 'POST'],
      credentials: true,
    },
    transports: ['websocket', 'polling'],
  });

  // Middleware de autenticação
  io.use(async (socket, next) => {
    try {
      const token = socket.handshake.auth.token || socket.handshake.query.token;
      
      if (!token) {
        return next(new Error('Token não fornecido'));
      }
      
      const user = verifyToken(token as string);
      
      if (!user) {
        return next(new Error('Token inválido'));
      }
      
      // Adicionar dados do usuário ao socket
      socket.data.user = user;
      
      next();
    } catch (error) {
      next(new Error('Erro na autenticação'));
    }
  });

  // Evento de conexão
  io.on('connection', (socket) => {
    const user = socket.data.user;
    
    logger.info('Cliente conectado ao WebSocket', {
      socketId: socket.id,
      userId: user.userId,
      licenseId: user.licenseId,
    });
    
    // Entrar na sala da licença (para receber eventos específicos)
    socket.join(`license:${user.licenseId}`);
    
    // Evento de desconexão
    socket.on('disconnect', (reason) => {
      logger.info('Cliente desconectado do WebSocket', {
        socketId: socket.id,
        userId: user.userId,
        reason,
      });
    });
    
    // Evento de subscrição a campanha específica
    socket.on('subscribe:campaign', (campaignId: string) => {
      socket.join(`campaign:${campaignId}`);
      logger.debug('Cliente inscrito na campanha', {
        socketId: socket.id,
        campaignId,
      });
    });
    
    // Evento de cancelar subscrição
    socket.on('unsubscribe:campaign', (campaignId: string) => {
      socket.leave(`campaign:${campaignId}`);
      logger.debug('Cliente cancelou inscrição na campanha', {
        socketId: socket.id,
        campaignId,
      });
    });
    
    // Evento de subscrição a sessão WhatsApp
    socket.on('subscribe:whatsapp', (sessionId: string) => {
      socket.join(`whatsapp:${sessionId}`);
      logger.debug('Cliente inscrito na sessão WhatsApp', {
        socketId: socket.id,
        sessionId,
      });
    });
    
    // Ping/Pong para manter conexão viva
    socket.on('ping', () => {
      socket.emit('pong');
    });
  });

  logger.info('Servidor WebSocket inicializado');
  
  return io;
}

/**
 * Obter instância do Socket.IO
 */
export function getIO(): SocketIOServer {
  if (!io) {
    throw new Error('WebSocket não inicializado');
  }
  return io;
}

/**
 * Emitir evento para uma licença específica
 */
export function emitToLicense(licenseId: string, event: string, data: unknown): void {
  if (!io) return;
  io.to(`license:${licenseId}`).emit(event, data);
}

/**
 * Emitir evento para uma campanha específica
 */
export function emitToCampaign(campaignId: string, event: string, data: unknown): void {
  if (!io) return;
  io.to(`campaign:${campaignId}`).emit(event, data);
}

/**
 * Emitir evento para todos os clientes
 */
export function emitToAll(event: string, data: unknown): void {
  if (!io) return;
  io.emit(event, data);
}

export { io };
export default { initializeWebSocket, getIO, emitToLicense, emitToCampaign, emitToAll };
