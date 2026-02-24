import { Request, Response } from 'express';
import CampaignService from '../services/CampaignService';
import { asyncHandler } from '../middleware/errorHandler';
import { AuthenticatedRequest } from '../types';

// ============================================
// Controller de Campanhas
// ============================================

class CampaignController {
  /**
   * POST /campaigns - Criar nova campanha
   */
  create = asyncHandler(async (req: Request, res: Response) => {
    const { user } = req as unknown as AuthenticatedRequest;
    const {
      name,
      description,
      messageTemplate,
      variables,
      delayMin,
      delayMax,
      scheduleStart,
      scheduleEnd,
      allowedDays,
      targetStates,
      whatsappSessionId,
    } = req.body;
    
    const campaign = await CampaignService.createCampaign({
      name,
      description,
      messageTemplate,
      variables,
      delayMin,
      delayMax,
      scheduleStart,
      scheduleEnd,
      allowedDays,
      targetStates,
      whatsappSessionId,
      licenseId: user.licenseId,
      createdById: user.id,
    });
    
    res.status(201).json({
      success: true,
      data: campaign,
    });
  });

  /**
   * GET /campaigns - Listar campanhas
   */
  list = asyncHandler(async (req: Request, res: Response) => {
    const { user } = req as unknown as AuthenticatedRequest;
    const { status, search, page, limit } = req.query;
    
    const result = await CampaignService.listCampaigns(user.licenseId, {
      status: status as any,
      search: search as string,
      page: page ? parseInt(page as string) : 1,
      limit: limit ? parseInt(limit as string) : 20,
    });
    
    res.json({
      success: true,
      data: result.data,
      meta: result.meta,
    });
  });

  /**
   * GET /campaigns/:id - Obter campanha por ID
   */
  getById = asyncHandler(async (req: Request, res: Response) => {
    const { user } = req as unknown as AuthenticatedRequest;
    const { id } = req.params;
    
    const campaign = await CampaignService.getCampaignById(id, user.licenseId);
    
    res.json({
      success: true,
      data: campaign,
    });
  });

  /**
   * PUT /campaigns/:id - Atualizar campanha
   */
  update = asyncHandler(async (req: Request, res: Response) => {
    const { user } = req as unknown as AuthenticatedRequest;
    const { id } = req.params;
    const data = req.body;
    
    // Campanhas só podem ser atualizadas se estiverem pendentes
    const campaign = await CampaignService.getCampaignById(id, user.licenseId);
    
    if (campaign.status !== 'PENDING') {
      res.status(400).json({
        success: false,
        error: {
          code: 'INVALID_STATUS',
          message: 'Só é possível editar campanhas pendentes',
        },
      });
      return;
    }
    
    // TODO: Implementar update no service
    // const updated = await CampaignService.updateCampaign(id, user.licenseId, data);
    
    res.json({
      success: true,
      data: campaign,
    });
  });

  /**
   * DELETE /campaigns/:id - Deletar campanha
   */
  delete = asyncHandler(async (req: Request, res: Response) => {
    const { user } = req as unknown as AuthenticatedRequest;
    const { id } = req.params;
    
    const campaign = await CampaignService.getCampaignById(id, user.licenseId);
    
    // Só permite deletar campanhas pendentes ou canceladas
    if (!['PENDING', 'CANCELED', 'FAILED'].includes(campaign.status)) {
      res.status(400).json({
        success: false,
        error: {
          code: 'INVALID_STATUS',
          message: 'Só é possível deletar campanhas pendentes, canceladas ou com falha',
        },
      });
      return;
    }
    
    // TODO: Implementar delete no service
    
    res.json({
      success: true,
      message: 'Campanha deletada com sucesso',
    });
  });

  /**
   * POST /campaigns/:id/contacts - Adicionar contatos
   */
  addContacts = asyncHandler(async (req: Request, res: Response) => {
    const { user } = req as unknown as AuthenticatedRequest;
    const { id } = req.params;
    const { contacts } = req.body;
    
    const result = await CampaignService.addContacts({
      campaignId: id,
      contacts,
    });
    
    res.json({
      success: true,
      data: result,
    });
  });

  /**
   * POST /campaigns/:id/start - Iniciar campanha
   */
  start = asyncHandler(async (req: Request, res: Response) => {
    const { user } = req as unknown as AuthenticatedRequest;
    const { id } = req.params;
    
    const result = await CampaignService.startCampaign(id, user.licenseId);
    
    res.json({
      success: true,
      data: result,
    });
  });

  /**
   * POST /campaigns/:id/pause - Pausar campanha
   */
  pause = asyncHandler(async (req: Request, res: Response) => {
    const { user } = req as unknown as AuthenticatedRequest;
    const { id } = req.params;
    
    const result = await CampaignService.pauseCampaign(id, user.licenseId);
    
    res.json({
      success: true,
      data: result,
    });
  });

  /**
   * POST /campaigns/:id/resume - Retomar campanha
   */
  resume = asyncHandler(async (req: Request, res: Response) => {
    const { user } = req as unknown as AuthenticatedRequest;
    const { id } = req.params;
    
    const result = await CampaignService.resumeCampaign(id, user.licenseId);
    
    res.json({
      success: true,
      data: result,
    });
  });

  /**
   * POST /campaigns/:id/cancel - Cancelar campanha
   */
  cancel = asyncHandler(async (req: Request, res: Response) => {
    const { user } = req as unknown as AuthenticatedRequest;
    const { id } = req.params;
    
    const result = await CampaignService.cancelCampaign(id, user.licenseId);
    
    res.json({
      success: true,
      data: result,
    });
  });

  /**
   * GET /campaigns/:id/stats - Estatísticas da campanha
   */
  getStats = asyncHandler(async (req: Request, res: Response) => {
    const { user } = req as unknown as AuthenticatedRequest;
    const { id } = req.params;
    
    const stats = await CampaignService.getCampaignStats(id, user.licenseId);
    
    res.json({
      success: true,
      data: stats,
    });
  });

  /**
   * GET /campaigns/:id/messages - Mensagens da campanha
   */
  getMessages = asyncHandler(async (req: Request, res: Response) => {
    const { user } = req as unknown as AuthenticatedRequest;
    const { id } = req.params;
    const { page = '1', limit = '50', status } = req.query;
    
    // Verificar se campanha existe e pertence à licença
    await CampaignService.getCampaignById(id, user.licenseId);
    
    // Buscar mensagens
    const where: any = { campaignId: id };
    if (status) {
      where.status = status;
    }
    
    const [messages, total] = await Promise.all([
      req.app.locals.prisma.message.findMany({
        where,
        skip: (parseInt(page as string) - 1) * parseInt(limit as string),
        take: parseInt(limit as string),
        orderBy: { createdAt: 'desc' },
        include: {
          contact: {
            select: {
              id: true,
              nome: true,
              telefone: true,
              email: true,
            },
          },
        },
      }),
      req.app.locals.prisma.message.count({ where }),
    ]);
    
    res.json({
      success: true,
      data: messages,
      meta: {
        page: parseInt(page as string),
        limit: parseInt(limit as string),
        total,
        totalPages: Math.ceil(total / parseInt(limit as string)),
      },
    });
  });

  /**
   * GET /campaigns/:id/logs - Logs da campanha
   */
  getLogs = asyncHandler(async (req: Request, res: Response) => {
    const { user } = req as unknown as AuthenticatedRequest;
    const { id } = req.params;
    const { page = '1', limit = '50' } = req.query;
    
    // Verificar se campanha existe
    await CampaignService.getCampaignById(id, user.licenseId);
    
    const [logs, total] = await Promise.all([
      req.app.locals.prisma.campaignLog.findMany({
        where: { campaignId: id },
        skip: (parseInt(page as string) - 1) * parseInt(limit as string),
        take: parseInt(limit as string),
        orderBy: { timestamp: 'desc' },
      }),
      req.app.locals.prisma.campaignLog.count({ where: { campaignId: id } }),
    ]);
    
    res.json({
      success: true,
      data: logs,
      meta: {
        page: parseInt(page as string),
        limit: parseInt(limit as string),
        total,
        totalPages: Math.ceil(total / parseInt(limit as string)),
      },
    });
  });
}

export default new CampaignController();
