import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import prisma from '../config/database';
import env from '../config/env';
import logger from '../config/logger';
import { UserRole, AuthenticatedRequest } from '../types';

// ============================================
// Middleware de Autenticação
// ============================================

/**
 * Middleware para verificar JWT e autenticar usuário
 */
export async function authenticateToken(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const authHeader = req.headers.authorization;
    const token = authHeader && authHeader.split(' ')[1]; // Bearer TOKEN
    
    if (!token) {
      res.status(401).json({
        success: false,
        error: {
          code: 'UNAUTHORIZED',
          message: 'Token de autenticação não fornecido',
        },
      });
      return;
    }
    
    // Verificar token
    const decoded = jwt.verify(token, env.JWT_SECRET) as {
      userId: string;
      email: string;
      role: UserRole;
      licenseId: string;
    };
    
    // Buscar usuário no banco
    const user = await prisma.user.findUnique({
      where: { id: decoded.userId },
      include: { license: true },
    });
    
    if (!user) {
      res.status(401).json({
        success: false,
        error: {
          code: 'USER_NOT_FOUND',
          message: 'Usuário não encontrado',
        },
      });
      return;
    }
    
    // Verificar se o usuário está ativo
    if (user.status !== 'ACTIVE') {
      res.status(403).json({
        success: false,
        error: {
          code: 'USER_INACTIVE',
          message: 'Usuário inativo ou suspenso',
        },
      });
      return;
    }
    
    // Verificar se a licença está ativa
    if (user.license.status !== 'ACTIVE') {
      res.status(403).json({
        success: false,
        error: {
          code: 'LICENSE_INACTIVE',
          message: 'Licença inativa ou suspensa',
        },
      });
      return;
    }
    
    // Adicionar usuário ao request
    (req as unknown as AuthenticatedRequest).user = {
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role as UserRole,
      licenseId: user.licenseId,
    };
    
    next();
  } catch (error) {
    if (error instanceof jwt.TokenExpiredError) {
      res.status(401).json({
        success: false,
        error: {
          code: 'TOKEN_EXPIRED',
          message: 'Token expirado',
        },
      });
      return;
    }
    
    if (error instanceof jwt.JsonWebTokenError) {
      res.status(401).json({
        success: false,
        error: {
          code: 'INVALID_TOKEN',
          message: 'Token inválido',
        },
      });
      return;
    }
    
    logger.error('Erro na autenticação', { error });
    res.status(500).json({
      success: false,
      error: {
        code: 'AUTH_ERROR',
        message: 'Erro na autenticação',
      },
    });
  }
}

/**
 * Middleware para verificar permissões por role
 */
export function requireRole(...allowedRoles: UserRole[]) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const user = (req as unknown as AuthenticatedRequest).user;
    
    if (!user) {
      res.status(401).json({
        success: false,
        error: {
          code: 'UNAUTHORIZED',
          message: 'Usuário não autenticado',
        },
      });
      return;
    }
    
    if (!allowedRoles.includes(user.role)) {
      res.status(403).json({
        success: false,
        error: {
          code: 'FORBIDDEN',
          message: 'Você não tem permissão para acessar este recurso',
        },
      });
      return;
    }
    
    next();
  };
}

/**
 * Middleware para verificar se é SUPER_ADMIN
 */
export function requireSuperAdmin(req: Request, res: Response, next: NextFunction): void {
  return requireRole(UserRole.SUPER_ADMIN)(req, res, next);
}

/**
 * Middleware para verificar se é LICENSE_OWNER ou superior
 */
export function requireLicenseOwner(req: Request, res: Response, next: NextFunction): void {
  return requireRole(UserRole.SUPER_ADMIN, UserRole.LICENSE_OWNER)(req, res, next);
}

/**
 * Middleware para verificar acesso à licença (multi-tenancy)
 * Garante que o usuário só acesse dados da sua própria licença
 */
export function requireLicenseAccess(
  paramName: string = 'licenseId'
): (req: Request, res: Response, next: NextFunction) => void {
  return (req: Request, res: Response, next: NextFunction): void => {
    const user = (req as unknown as AuthenticatedRequest).user;
    const targetLicenseId = req.params[paramName] || req.body.licenseId;
    
    // SUPER_ADMIN pode acessar qualquer licença
    if (user.role === UserRole.SUPER_ADMIN) {
      next();
      return;
    }
    
    // Verificar se o usuário pertence à licença alvo
    if (targetLicenseId && targetLicenseId !== user.licenseId) {
      res.status(403).json({
        success: false,
        error: {
          code: 'LICENSE_ACCESS_DENIED',
          message: 'Você não tem acesso a esta licença',
        },
      });
      return;
    }
    
    next();
  };
}

/**
 * Gerar token JWT
 */
export function generateToken(payload: {
  userId: string;
  email: string;
  name: string;
  role: UserRole;
  licenseId: string;
}): string {
  return jwt.sign(payload, env.JWT_SECRET, {
    expiresIn: env.JWT_EXPIRES_IN,
  });
}

/**
 * Verificar token JWT (para WebSocket)
 */
export function verifyToken(token: string): {
  userId: string;
  email: string;
  name: string;
  role: UserRole;
  licenseId: string;
} | null {
  try {
    return jwt.verify(token, env.JWT_SECRET) as {
      userId: string;
      email: string;
      name: string;
      role: UserRole;
      licenseId: string;
    };
  } catch (error) {
    return null;
  }
}

export default {
  authenticateToken,
  requireRole,
  requireSuperAdmin,
  requireLicenseOwner,
  requireLicenseAccess,
  generateToken,
  verifyToken,
};
