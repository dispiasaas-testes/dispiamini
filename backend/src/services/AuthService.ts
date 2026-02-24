import { OAuth2Client } from 'google-auth-library';
import prisma from '../config/database';
import env from '../config/env';
import logger from '../config/logger';
import { generateToken } from '../middleware/auth';
import { UserRole, UserStatus } from '../types';

// ============================================
// Serviço de Autenticação
// ============================================

const googleClient = new OAuth2Client(
  env.GOOGLE_CLIENT_ID,
  env.GOOGLE_CLIENT_SECRET,
  env.GOOGLE_CALLBACK_URL
);

export interface GoogleUserData {
  email: string;
  name: string;
  picture: string;
  googleId: string;
}

export interface AuthResponse {
  user: {
    id: string;
    email: string;
    name: string;
    role: UserRole;
    status: UserStatus;
    licenseId: string;
    avatar?: string;
  };
  token: string;
}

class AuthService {
  /**
   * Gerar URL de autenticação do Google
   */
  getGoogleAuthUrl(): string {
    const scopes = [
      'https://www.googleapis.com/auth/userinfo.profile',
      'https://www.googleapis.com/auth/userinfo.email',
    ];
    
    return googleClient.generateAuthUrl({
      access_type: 'offline',
      scope: scopes,
      prompt: 'consent',
    });
  }

  /**
   * Processar callback do Google OAuth
   */
  async handleGoogleCallback(code: string): Promise<AuthResponse> {
    try {
      // Trocar código por tokens
      const { tokens } = await googleClient.getToken(code);
      
      if (!tokens.access_token) {
        throw new Error('Token de acesso não recebido');
      }
      
      // Obter informações do usuário
      const ticket = await googleClient.verifyIdToken({
        idToken: tokens.id_token!,
        audience: env.GOOGLE_CLIENT_ID,
      });
      
      const payload = ticket.getPayload();
      
      if (!payload) {
        throw new Error('Payload do Google não recebido');
      }
      
      const googleData: GoogleUserData = {
        email: payload.email!,
        name: payload.name!,
        picture: payload.picture!,
        googleId: payload.sub!,
      };
      
      // Verificar/criar usuário
      return this.findOrCreateUser(googleData);
    } catch (error) {
      logger.error('Erro no callback do Google', { error });
      throw error;
    }
  }

  /**
   * Buscar ou criar usuário baseado nos dados do Google
   */
  private async findOrCreateUser(googleData: GoogleUserData): Promise<AuthResponse> {
    // Buscar usuário pelo e-mail
    let user = await prisma.user.findUnique({
      where: { email: googleData.email },
      include: { license: true },
    });
    
    // Se não existe, verificar se é SUPER_ADMIN (primeiro usuário)
    if (!user) {
      const isFirstUser = await this.isFirstUser();
      
      if (isFirstUser) {
        // Criar licença e usuário SUPER_ADMIN
        user = await this.createSuperAdmin(googleData);
      } else {
        // Usuário não autorizado
        throw new Error('Acesso Negado: Usuário não autorizado');
      }
    }
    
    // Verificar status do usuário
    if (user.status === 'INACTIVE' || user.status === 'SUSPENDED') {
      throw new Error('Acesso Negado: Usuário inativo ou suspenso');
    }
    
    // Verificar status da licença
    if (user.license.status !== 'ACTIVE') {
      throw new Error('Acesso Negado: Licença inativa ou suspensa');
    }
    
    // Atualizar último login
    await prisma.user.update({
      where: { id: user.id },
      data: {
        lastLoginAt: new Date(),
        googleAvatar: googleData.picture,
      },
    });
    
    // Gerar token JWT
    const token = generateToken({
      userId: user.id,
      email: user.email,
      name: user.name,
      role: user.role as UserRole,
      licenseId: user.licenseId,
    });
    
    logger.info('Usuário autenticado', {
      userId: user.id,
      email: user.email,
      role: user.role,
    });
    
    return {
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        role: user.role as UserRole,
        status: user.status as UserStatus,
        licenseId: user.licenseId,
        avatar: user.googleAvatar || undefined,
      },
      token,
    };
  }

  /**
   * Verificar se é o primeiro usuário do sistema
   */
  private async isFirstUser(): Promise<boolean> {
    const count = await prisma.user.count();
    return count === 0;
  }

  /**
   * Criar SUPER_ADMIN (primeiro usuário)
   */
  private async createSuperAdmin(googleData: GoogleUserData) {
    // Criar licença para o SUPER_ADMIN
    const license = await prisma.license.create({
      data: {
        licenseKey: `SAAS-${Date.now()}`,
        status: 'ACTIVE',
        cnpj: '00000000000000',
        razaoSocial: 'DispIA Mini - Administração',
        situacaoCadastral: 'ATIVA',
        cep: '00000000',
        logradouro: 'N/A',
        numero: '0',
        bairro: 'N/A',
        cidade: 'N/A',
        uf: 'SP',
        maxUsers: 999,
        maxWhatsappSessions: 10,
        messageCredits: 999999,
      },
    });
    
    // Criar usuário SUPER_ADMIN
    const user = await prisma.user.create({
      data: {
        email: googleData.email,
        name: googleData.name,
        googleId: googleData.googleId,
        googleAvatar: googleData.picture,
        role: 'SUPER_ADMIN',
        status: 'ACTIVE',
        licenseId: license.id,
        cpf: '00000000000',
      },
      include: { license: true },
    });
    
    logger.info('SUPER_ADMIN criado', {
      userId: user.id,
      email: user.email,
      licenseId: license.id,
    });
    
    return user;
  }

  /**
   * Validar token e retornar usuário
   */
  async validateToken(token: string): Promise<AuthResponse['user'] | null> {
    try {
      const { verifyToken } = await import('../middleware/auth');
      const decoded = verifyToken(token);
      
      if (!decoded) {
        return null;
      }
      
      const user = await prisma.user.findUnique({
        where: { id: decoded.userId },
        include: { license: true },
      });
      
      if (!user || user.status !== 'ACTIVE' || user.license.status !== 'ACTIVE') {
        return null;
      }
      
      return {
        id: user.id,
        email: user.email,
        name: user.name,
        role: user.role as UserRole,
        status: user.status as UserStatus,
        licenseId: user.licenseId,
        avatar: user.googleAvatar || undefined,
      };
    } catch (error) {
      return null;
    }
  }

  /**
   * Logout (revogar token - opcional com blacklist)
   */
  async logout(token: string): Promise<void> {
    // Implementar blacklist de tokens se necessário
    logger.info('Logout realizado', { token: token.substring(0, 20) + '...' });
  }
}

export default new AuthService();
