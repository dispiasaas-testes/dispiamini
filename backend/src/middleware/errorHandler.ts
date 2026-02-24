import { Request, Response, NextFunction } from 'express';
import { ZodError } from 'zod';
import logger from '../config/logger';

// ============================================
// Handler de Erros Global
// ============================================

export interface AppError extends Error {
  statusCode?: number;
  code?: string;
  isOperational?: boolean;
}

/**
 * Criar erro operacional (erros esperados da aplicação)
 */
export function createError(
  message: string,
  statusCode: number = 500,
  code: string = 'INTERNAL_ERROR'
): AppError {
  const error = new Error(message) as AppError;
  error.statusCode = statusCode;
  error.code = code;
  error.isOperational = true;
  return error;
}

/**
 * Middleware de tratamento de erros
 */
export function errorHandler(
  err: AppError,
  req: Request,
  res: Response,
  _next: NextFunction
): void {
  // Log do erro
  logger.error('Erro na requisição', {
    error: err.message,
    stack: err.stack,
    url: req.url,
    method: req.method,
    code: err.code,
    statusCode: err.statusCode,
  });
  
  // Erros do Zod (validação)
  if (err instanceof ZodError) {
    const formattedErrors = err.errors.map((e) => ({
      field: e.path.join('.'),
      message: e.message,
    }));
    
    res.status(400).json({
      success: false,
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Dados inválidos',
        details: formattedErrors,
      },
    });
    return;
  }
  
  // Erros operacionais (esperados)
  if (err.isOperational) {
    res.status(err.statusCode || 400).json({
      success: false,
      error: {
        code: err.code || 'BAD_REQUEST',
        message: err.message,
      },
    });
    return;
  }
  
  // Erros do Prisma
  if (err.name === 'PrismaClientKnownRequestError') {
    // Código P2002 = Unique constraint violation
    if ((err as unknown as { code: string }).code === 'P2002') {
      res.status(409).json({
        success: false,
        error: {
          code: 'DUPLICATE_ENTRY',
          message: 'Registro já existe',
        },
      });
      return;
    }
    
    // Código P2025 = Record not found
    if ((err as unknown as { code: string }).code === 'P2025') {
      res.status(404).json({
        success: false,
        error: {
          code: 'NOT_FOUND',
          message: 'Registro não encontrado',
        },
      });
      return;
    }
  }
  
  // Erro genérico (não expor detalhes em produção)
  const isDev = process.env.NODE_ENV === 'development';
  
  res.status(500).json({
    success: false,
    error: {
      code: 'INTERNAL_ERROR',
      message: isDev ? err.message : 'Erro interno do servidor',
      ...(isDev && { stack: err.stack }),
    },
  });
}

/**
 * Middleware para rotas não encontradas
 */
export function notFoundHandler(
  req: Request,
  res: Response,
  _next: NextFunction
): void {
  res.status(404).json({
    success: false,
    error: {
      code: 'NOT_FOUND',
      message: `Rota ${req.method} ${req.url} não encontrada`,
    },
  });
}

/**
 * Wrapper para controllers async
 * Captura erros automaticamente
 */
export function asyncHandler(
  fn: (req: Request, res: Response, next: NextFunction) => Promise<void>
) {
  return (req: Request, res: Response, next: NextFunction): void => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}

export default {
  createError,
  errorHandler,
  notFoundHandler,
  asyncHandler,
};
