import { Request, Response, NextFunction } from 'express';
import { AuthenticatedRequest } from '../types';

// ============================================
// Middleware de Multi-tenancy
// ============================================

/**
 * Adiciona o license_id do usuário autenticado em todos os body/params
 * Garante isolamento de dados entre tenants
 */
export function injectTenantContext(
  req: Request,
  res: Response,
  next: NextFunction
): void {
  const user = (req as unknown as AuthenticatedRequest).user;
  
  if (!user) {
    next();
    return;
  }
  
  // Adicionar license_id ao body se não existir
  if (req.body && typeof req.body === 'object') {
    req.body.licenseId = req.body.licenseId || user.licenseId;
  }
  
  // Adicionar license_id aos params
  if (req.params && typeof req.params === 'object') {
    req.params.licenseId = req.params.licenseId || user.licenseId;
  }
  
  // Adicionar license_id à query
  if (req.query && typeof req.query === 'object') {
    req.query.licenseId = req.query.licenseId || user.licenseId;
  }
  
  next();
}

/**
 * Filtra resultados para garantir que só retornem dados do tenant
 * Deve ser usado em conjunto com as queries do Prisma
 */
export function getTenantFilter(req: Request): { licenseId: string } | null {
  const user = (req as unknown as AuthenticatedRequest).user;
  
  if (!user) {
    return null;
  }
  
  // SUPER_ADMIN pode ver todos os dados (quando explicitamente solicitado)
  if (user.role === 'SUPER_ADMIN' && req.query.allTenants === 'true') {
    return null;
  }
  
  return { licenseId: user.licenseId };
}

/**
 * Middleware para validar que o usuário só acessa seus próprios dados
 */
export function validateTenantAccess(
  resourceLicenseId: string,
  req: Request
): boolean {
  const user = (req as unknown as AuthenticatedRequest).user;
  
  if (!user) {
    return false;
  }
  
  // SUPER_ADMIN tem acesso total
  if (user.role === 'SUPER_ADMIN') {
    return true;
  }
  
  return user.licenseId === resourceLicenseId;
}

export default {
  injectTenantContext,
  getTenantFilter,
  validateTenantAccess,
};
