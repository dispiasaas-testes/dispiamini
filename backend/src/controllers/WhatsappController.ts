import { Request, Response } from 'express';
import WhatsappService from '../services/WhatsappService';
import { asyncHandler } from '../middleware/errorHandler';
import { AuthenticatedRequest } from '../types';

// ============================================
// Controller de WhatsApp
// ============================================

class WhatsappController {
  /**
   * POST /whatsapp/sessions - Criar nova sessão
   */
  createSession = asyncHandler(async (req: Request, res: Response) => {
    const { user } = req as unknown as AuthenticatedRequest;
    const { name } = req.body;
    
    const result = await WhatsappService.createSession(user.licenseId, name);
    
    res.status(201).json({
      success: true,
      data: result,
    });
  });

  /**
   * GET /whatsapp/sessions - Listar sessões
   */
  listSessions = asyncHandler(async (req: Request, res: Response) => {
    const { user } = req as unknown as AuthenticatedRequest;
    
    const sessions = await WhatsappService.listSessions(user.licenseId);
    
    res.json({
      success: true,
      data: sessions,
    });
  });

  /**
   * GET /whatsapp/sessions/:id - Obter sessão por ID
   */
  getSession = asyncHandler(async (req: Request, res: Response) => {
    const { user } = req as unknown as AuthenticatedRequest;
    const { id } = req.params;
    
    const session = await WhatsappService.getSession(id, user.licenseId);
    
    res.json({
      success: true,
      data: session,
    });
  });

  /**
   * POST /whatsapp/sessions/:id/disconnect - Desconectar sessão
   */
  disconnectSession = asyncHandler(async (req: Request, res: Response) => {
    const { user } = req as unknown as AuthenticatedRequest;
    const { id } = req.params;
    
    await WhatsappService.disconnectSession(id, user.licenseId);
    
    res.json({
      success: true,
      message: 'Sessão desconectada com sucesso',
    });
  });

  /**
   * DELETE /whatsapp/sessions/:id - Deletar sessão
   */
  deleteSession = asyncHandler(async (req: Request, res: Response) => {
    const { user } = req as unknown as AuthenticatedRequest;
    const { id } = req.params;
    
    await WhatsappService.deleteSession(id, user.licenseId);
    
    res.json({
      success: true,
      message: 'Sessão deletada com sucesso',
    });
  });

  /**
   * POST /whatsapp/send-message - Enviar mensagem de teste
   */
  sendMessage = asyncHandler(async (req: Request, res: Response) => {
    const { user } = req as unknown as AuthenticatedRequest;
    const { sessionId, phoneNumber, message } = req.body;
    
    const result = await WhatsappService.sendMessage(sessionId, phoneNumber, message);
    
    if (result.success) {
      res.json({
        success: true,
        data: { messageId: result.messageId },
      });
    } else {
      res.status(400).json({
        success: false,
        error: {
          code: 'SEND_ERROR',
          message: result.error || 'Erro ao enviar mensagem',
        },
      });
    }
  });

  /**
   * POST /whatsapp/check-number - Verificar se número existe
   */
  checkNumber = asyncHandler(async (req: Request, res: Response) => {
    const { sessionId, phoneNumber } = req.body;
    
    const result = await WhatsappService.checkNumberStatus(sessionId, phoneNumber);
    
    res.json({
      success: true,
      data: result,
    });
  });
}

export default new WhatsappController();
