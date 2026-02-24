import { Request, Response } from 'express';
import AuthService from '../services/AuthService';
import logger from '../config/logger';
import { asyncHandler } from '../middleware/errorHandler';

// ============================================
// Controller de Autenticação
// ============================================

class AuthController {
  /**
   * GET /auth/google - Redirecionar para OAuth do Google
   */
  googleAuth = asyncHandler(async (req: Request, res: Response) => {
    const url = AuthService.getGoogleAuthUrl();
    res.redirect(url);
  });

  /**
   * GET /auth/google/callback - Callback do Google OAuth
   */
  googleCallback = asyncHandler(async (req: Request, res: Response) => {
    const { code } = req.query;
    
    if (!code || typeof code !== 'string') {
      res.status(400).json({
        success: false,
        error: {
          code: 'INVALID_CODE',
          message: 'Código de autorização não fornecido',
        },
      });
      return;
    }
    
    try {
      const result = await AuthService.handleGoogleCallback(code);
      
      // Redirecionar para o frontend com o token
      const redirectUrl = `${process.env.FRONTEND_URL}/auth/callback?token=${result.token}`;
      res.redirect(redirectUrl);
    } catch (error) {
      logger.error('Erro no callback do Google', { error });
      
      const errorMessage = encodeURIComponent((error as Error).message);
      res.redirect(`${process.env.FRONTEND_URL}/auth/error?message=${errorMessage}`);
    }
  });

  /**
   * POST /auth/verify - Verificar token
   */
  verifyToken = asyncHandler(async (req: Request, res: Response) => {
    const { token } = req.body;
    
    if (!token) {
      res.status(400).json({
        success: false,
        error: {
          code: 'TOKEN_REQUIRED',
          message: 'Token é obrigatório',
        },
      });
      return;
    }
    
    const user = await AuthService.validateToken(token);
    
    if (!user) {
      res.status(401).json({
        success: false,
        error: {
          code: 'INVALID_TOKEN',
          message: 'Token inválido ou expirado',
        },
      });
      return;
    }
    
    res.json({
      success: true,
      data: { user },
    });
  });

  /**
   * POST /auth/logout - Logout
   */
  logout = asyncHandler(async (req: Request, res: Response) => {
    const authHeader = req.headers.authorization;
    const token = authHeader && authHeader.split(' ')[1];
    
    if (token) {
      await AuthService.logout(token);
    }
    
    res.json({
      success: true,
      data: { message: 'Logout realizado com sucesso' },
    });
  });

  /**
   * GET /auth/me - Obter usuário atual
   */
  getMe = asyncHandler(async (req: Request, res: Response) => {
    const { user } = req as any;
    
    res.json({
      success: true,
      data: { user },
    });
  });
}

export default new AuthController();
