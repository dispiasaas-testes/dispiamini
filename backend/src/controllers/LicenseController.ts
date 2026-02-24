import { Request, Response } from 'express';
import LicenseService from '../services/LicenseService';
import { asyncHandler } from '../middleware/errorHandler';
import { AuthenticatedRequest } from '../types';

// ============================================
// Controller de Licenças
// ============================================

class LicenseController {
  /**
   * POST /licenses - Criar nova licença (SUPER_ADMIN)
   */
  create = asyncHandler(async (req: Request, res: Response) => {
    const { cnpj, maxUsers, maxWhatsappSessions, messageCredits } = req.body;
    
    const license = await LicenseService.createLicense({
      cnpj,
      maxUsers,
      maxWhatsappSessions,
      messageCredits,
    });
    
    res.status(201).json({
      success: true,
      data: license,
    });
  });

  /**
   * GET /licenses - Listar licenças (SUPER_ADMIN)
   */
  list = asyncHandler(async (req: Request, res: Response) => {
    const { status, search, page, limit } = req.query;
    
    const result = await LicenseService.listLicenses({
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
   * GET /licenses/:id - Obter licença por ID
   */
  getById = asyncHandler(async (req: Request, res: Response) => {
    const { id } = req.params;
    
    const license = await LicenseService.getLicenseById(id);
    
    res.json({
      success: true,
      data: license,
    });
  });

  /**
   * PUT /licenses/:id - Atualizar licença
   */
  update = asyncHandler(async (req: Request, res: Response) => {
    const { id } = req.params;
    const data = req.body;
    
    const license = await LicenseService.updateLicense(id, data);
    
    res.json({
      success: true,
      data: license,
    });
  });

  /**
   * POST /licenses/:id/suspend - Suspender licença
   */
  suspend = asyncHandler(async (req: Request, res: Response) => {
    const { id } = req.params;
    const { reason } = req.body;
    
    const license = await LicenseService.suspendLicense(id, reason);
    
    res.json({
      success: true,
      data: license,
      message: 'Licença suspensa com sucesso',
    });
  });

  /**
   * POST /licenses/:id/reactivate - Reativar licença
   */
  reactivate = asyncHandler(async (req: Request, res: Response) => {
    const { id } = req.params;
    
    const license = await LicenseService.reactivateLicense(id);
    
    res.json({
      success: true,
      data: license,
      message: 'Licença reativada com sucesso',
    });
  });

  /**
   * POST /licenses/:id/credits - Adicionar créditos
   */
  addCredits = asyncHandler(async (req: Request, res: Response) => {
    const { id } = req.params;
    const { credits } = req.body;
    
    if (!credits || credits <= 0) {
      res.status(400).json({
        success: false,
        error: {
          code: 'INVALID_CREDITS',
          message: 'Quantidade de créditos inválida',
        },
      });
      return;
    }
    
    const license = await LicenseService.addCredits(id, credits);
    
    res.json({
      success: true,
      data: license,
      message: `${credits} créditos adicionados com sucesso`,
    });
  });

  /**
   * GET /licenses/:id/limits - Verificar limites
   */
  checkLimits = asyncHandler(async (req: Request, res: Response) => {
    const { id } = req.params;
    
    const limits = await LicenseService.checkLimits(id);
    
    res.json({
      success: true,
      data: limits,
    });
  });

  /**
   * GET /licenses/:id/dashboard - Dashboard da licença
   */
  getDashboard = asyncHandler(async (req: Request, res: Response) => {
    const { id } = req.params;
    
    const stats = await LicenseService.getDashboardStats(id);
    
    res.json({
      success: true,
      data: stats,
    });
  });

  /**
   * GET /licenses/my - Obter licença do usuário atual
   */
  getMyLicense = asyncHandler(async (req: Request, res: Response) => {
    const { user } = req as unknown as AuthenticatedRequest;
    
    const license = await LicenseService.getLicenseById(user.licenseId);
    
    res.json({
      success: true,
      data: license,
    });
  });

  /**
   * GET /licenses/my/dashboard - Dashboard do usuário atual
   */
  getMyDashboard = asyncHandler(async (req: Request, res: Response) => {
    const { user } = req as unknown as AuthenticatedRequest;
    
    const stats = await LicenseService.getDashboardStats(user.licenseId);
    
    res.json({
      success: true,
      data: stats,
    });
  });
}

export default new LicenseController();
