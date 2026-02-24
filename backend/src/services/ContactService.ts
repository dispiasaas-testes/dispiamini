import prisma from '../config/database';
import logger from '../config/logger';
import { normalizePhoneNumber, getStateFromPhone } from '../utils/phone';
import { consultarCNPJComCache, formatarDadosCNPJ } from '../utils/api';
import { ContactType, ContactImportData } from '../types';

// ============================================
// Serviço de Gestão de Contatos
// ============================================

export interface CreateContactData {
  type?: ContactType;
  cpf?: string;
  cnpj?: string;
  nome?: string;
  razaoSocial?: string;
  nomeFantasia?: string;
  telefone: string;
  email?: string;
  cep?: string;
  logradouro?: string;
  numero?: string;
  complemento?: string;
  bairro?: string;
  cidade?: string;
  uf?: string;
  tags?: string[];
}

export interface ImportResult {
  total: number;
  imported: number;
  updated: number;
  failed: number;
  errors: Array<{ row: number; error: string }>;
}

class ContactService {
  /**
   * Criar novo contato
   */
  async createContact(licenseId: string, data: CreateContactData) {
    // Normalizar telefone
    const telefoneNormalizado = normalizePhoneNumber(data.telefone);
    
    // Verificar se já existe
    const existing = await prisma.contact.findUnique({
      where: {
        licenseId_telefone: {
          licenseId,
          telefone: data.telefone,
        },
      },
    });
    
    if (existing) {
      throw new Error('Contato com este telefone já existe');
    }
    
    // Extrair UF do telefone se não informada
    const uf = data.uf || getStateFromPhone(telefoneNormalizado);
    
    // Extrair DDD
    const ddd = telefoneNormalizado.substring(2, 4);
    
    // Se tiver CNPJ, enriquecer dados
    let enrichedData: Partial<CreateContactData> = {};
    if (data.cnpj) {
      try {
        enrichedData = await this.enrichCorporateData(data.cnpj);
      } catch (error) {
        logger.warn('Erro ao enriquecer dados do CNPJ', {
          cnpj: data.cnpj,
          error: (error as Error).message,
        });
      }
    }
    
    const contact = await prisma.contact.create({
      data: {
        licenseId,
        type: data.type || 'INDIVIDUAL',
        cpf: data.cpf?.replace(/\D/g, ''),
        cnpj: data.cnpj?.replace(/\D/g, ''),
        nome: data.nome,
        razaoSocial: data.razaoSocial || enrichedData.razaoSocial,
        nomeFantasia: data.nomeFantasia || enrichedData.nomeFantasia,
        telefone: data.telefone,
        telefoneNormalizado,
        email: data.email,
        emailDominio: data.email ? data.email.split('@')[1] : null,
        cep: data.cep?.replace(/\D/g, ''),
        logradouro: data.logradouro || enrichedData.logradouro,
        numero: data.numero || enrichedData.numero,
        complemento: data.complemento || enrichedData.complemento,
        bairro: data.bairro || enrichedData.bairro,
        cidade: data.cidade || enrichedData.cidade,
        uf: uf || enrichedData.uf,
        ddd,
        tags: data.tags || [],
        origem: 'MANUAL',
      },
    });
    
    logger.info('Contato criado', {
      contactId: contact.id,
      licenseId,
      telefone: data.telefone,
    });
    
    return contact;
  }

  /**
   * Buscar contato por ID
   */
  async getContactById(id: string, licenseId: string) {
    const contact = await prisma.contact.findFirst({
      where: { id, licenseId },
    });
    
    if (!contact) {
      throw new Error('Contato não encontrado');
    }
    
    return contact;
  }

  /**
   * Listar contatos
   */
  async listContacts(licenseId: string, filters?: {
    search?: string;
    type?: ContactType;
    uf?: string;
    tags?: string[];
    page?: number;
    limit?: number;
  }) {
    const { search, type, uf, tags, page = 1, limit = 20 } = filters || {};
    
    const where: any = { licenseId };
    
    if (type) {
      where.type = type;
    }
    
    if (uf) {
      where.uf = uf.toUpperCase();
    }
    
    if (tags && tags.length > 0) {
      where.tags = { hasEvery: tags };
    }
    
    if (search) {
      where.OR = [
        { nome: { contains: search, mode: 'insensitive' } },
        { razaoSocial: { contains: search, mode: 'insensitive' } },
        { telefone: { contains: search } },
        { email: { contains: search, mode: 'insensitive' } },
        { cpf: { contains: search } },
        { cnpj: { contains: search } },
      ];
    }
    
    const [contacts, total] = await Promise.all([
      prisma.contact.findMany({
        where,
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { createdAt: 'desc' },
      }),
      prisma.contact.count({ where }),
    ]);
    
    return {
      data: contacts,
      meta: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  /**
   * Atualizar contato
   */
  async updateContact(id: string, licenseId: string, data: Partial<CreateContactData>) {
    const contact = await prisma.contact.findFirst({
      where: { id, licenseId },
    });
    
    if (!contact) {
      throw new Error('Contato não encontrado');
    }
    
    const updateData: any = { ...data };
    
    // Normalizar telefone se informado
    if (data.telefone) {
      updateData.telefoneNormalizado = normalizePhoneNumber(data.telefone);
      updateData.ddd = updateData.telefoneNormalizado.substring(2, 4);
      updateData.uf = data.uf || getStateFromPhone(updateData.telefoneNormalizado);
    }
    
    // Extrair domínio do e-mail
    if (data.email) {
      updateData.emailDominio = data.email.split('@')[1];
    }
    
    // Limpar CPF/CNPJ
    if (data.cpf) {
      updateData.cpf = data.cpf.replace(/\D/g, '');
    }
    if (data.cnpj) {
      updateData.cnpj = data.cnpj.replace(/\D/g, '');
    }
    if (data.cep) {
      updateData.cep = data.cep.replace(/\D/g, '');
    }
    
    const updated = await prisma.contact.update({
      where: { id },
      data: updateData,
    });
    
    logger.info('Contato atualizado', { contactId: id, licenseId });
    
    return updated;
  }

  /**
   * Deletar contato
   */
  async deleteContact(id: string, licenseId: string) {
    const contact = await prisma.contact.findFirst({
      where: { id, licenseId },
    });
    
    if (!contact) {
      throw new Error('Contato não encontrado');
    }
    
    await prisma.contact.delete({
      where: { id },
    });
    
    logger.info('Contato deletado', { contactId: id, licenseId });
    
    return { success: true };
  }

  /**
   * Importar contatos em lote
   */
  async importContacts(
    licenseId: string,
    contacts: ContactImportData[],
    options?: {
      columnMapping?: Record<string, string>;
      defaultType?: ContactType;
      tags?: string[];
    }
  ): Promise<ImportResult> {
    const result: ImportResult = {
      total: contacts.length,
      imported: 0,
      updated: 0,
      failed: 0,
      errors: [],
    };
    
    const { columnMapping = {}, defaultType = 'INDIVIDUAL', tags = [] } = options || {};
    
    for (let i = 0; i < contacts.length; i++) {
      const contact = contacts[i];
      
      try {
        // Mapear colunas
        const mappedContact = this.mapColumns(contact, columnMapping);
        
        // Validar telefone
        if (!mappedContact.telefone) {
          throw new Error('Telefone é obrigatório');
        }
        
        // Normalizar telefone
        const telefoneNormalizado = normalizePhoneNumber(mappedContact.telefone);
        
        // Verificar se contato já existe
        const existing = await prisma.contact.findUnique({
          where: {
            licenseId_telefone: {
              licenseId,
              telefone: mappedContact.telefone,
            },
          },
        });
        
        // Enriquecer dados se tiver CNPJ
        let enrichedData: Partial<CreateContactData> = {};
        if (mappedContact.cnpj) {
          try {
            enrichedData = await this.enrichCorporateData(mappedContact.cnpj);
          } catch (error) {
            logger.warn('Erro ao enriquecer CNPJ na importação', {
              cnpj: mappedContact.cnpj,
              error: (error as Error).message,
            });
          }
        }
        
        const contactData = {
          licenseId,
          type: mappedContact.type || defaultType,
          cpf: mappedContact.cpf?.replace(/\D/g, ''),
          cnpj: mappedContact.cnpj?.replace(/\D/g, ''),
          nome: mappedContact.nome,
          razaoSocial: mappedContact.razaoSocial || enrichedData.razaoSocial,
          nomeFantasia: mappedContact.nomeFantasia || enrichedData.nomeFantasia,
          telefone: mappedContact.telefone,
          telefoneNormalizado,
          email: mappedContact.email,
          emailDominio: mappedContact.email ? mappedContact.email.split('@')[1] : null,
          cep: mappedContact.cep?.replace(/\D/g, ''),
          logradouro: mappedContact.logradouro || enrichedData.logradouro,
          numero: mappedContact.numero || enrichedData.numero,
          complemento: mappedContact.complemento || enrichedData.complemento,
          bairro: mappedContact.bairro || enrichedData.bairro,
          cidade: mappedContact.cidade || enrichedData.cidade,
          uf: mappedContact.uf || enrichedData.uf || getStateFromPhone(telefoneNormalizado),
          ddd: telefoneNormalizado.substring(2, 4),
          tags: [...tags, ...(mappedContact.tags || [])],
          origem: 'IMPORT',
        };
        
        if (existing) {
          // Atualizar contato existente
          await prisma.contact.update({
            where: { id: existing.id },
            data: contactData,
          });
          result.updated++;
        } else {
          // Criar novo contato
          await prisma.contact.create({
            data: contactData,
          });
          result.imported++;
        }
      } catch (error) {
        result.failed++;
        result.errors.push({
          row: i + 1,
          error: (error as Error).message,
        });
        
        logger.error('Erro ao importar contato', {
          row: i + 1,
          contact,
          error: (error as Error).message,
        });
      }
    }
    
    logger.info('Importação de contatos concluída', {
      licenseId,
      total: result.total,
      imported: result.imported,
      updated: result.updated,
      failed: result.failed,
    });
    
    return result;
  }

  /**
   * Mapear colunas da planilha para campos do banco
   */
  private mapColumns(
    contact: ContactImportData,
    columnMapping: Record<string, string>
  ): ContactImportData {
    const mapped: ContactImportData = { ...contact };
    
    // Mapeamentos padrão (fuzzy matching)
    const defaultMappings: Record<string, string[]> = {
      telefone: ['telefone', 'cel', 'celular', 'phone', 'whatsapp', 'numero', 'tel'],
      nome: ['nome', 'name', 'contato', 'cliente', 'pessoa'],
      email: ['email', 'e-mail', 'mail'],
      cpf: ['cpf', 'documento'],
      cnpj: ['cnpj', 'documento_empresa'],
      razaoSocial: ['razao_social', 'razaosocial', 'empresa', 'company'],
      cep: ['cep', 'zip', 'zipcode'],
      logradouro: ['logradouro', 'endereco', 'rua', 'address'],
      numero: ['numero', 'num', 'n'],
      bairro: ['bairro', 'neighborhood'],
      cidade: ['cidade', 'cidade', 'city'],
      uf: ['uf', 'estado', 'state'],
    };
    
    for (const [field, possibleNames] of Object.entries(defaultMappings)) {
      for (const name of possibleNames) {
        if (contact[name] !== undefined && mapped[field as keyof ContactImportData] === undefined) {
          mapped[field as keyof ContactImportData] = contact[name] as any;
          break;
        }
      }
    }
    
    // Aplicar mapeamentos customizados
    for (const [source, target] of Object.entries(columnMapping)) {
      if (contact[source] !== undefined) {
        mapped[target as keyof ContactImportData] = contact[source] as any;
      }
    }
    
    return mapped;
  }

  /**
   * Enriquecer dados corporativos com CNPJ
   */
  private async enrichCorporateData(cnpj: string): Promise<Partial<CreateContactData>> {
    const cnpjData = await consultarCNPJComCache(cnpj);
    const formatted = formatarDadosCNPJ(cnpjData);
    
    return {
      razaoSocial: formatted.razaoSocial,
      nomeFantasia: formatted.nomeFantasia || undefined,
      logradouro: formatted.endereco.logradouro,
      numero: formatted.endereco.numero,
      complemento: formatted.endereco.complemento || undefined,
      bairro: formatted.endereco.bairro,
      cidade: formatted.endereco.cidade,
      uf: formatted.endereco.uf,
      cep: formatted.endereco.cep,
    };
  }

  /**
   * Obter estatísticas de contatos
   */
  async getStats(licenseId: string) {
    const [total, byType, byState] = await Promise.all([
      prisma.contact.count({ where: { licenseId } }),
      prisma.contact.groupBy({
        by: ['type'],
        where: { licenseId },
        _count: { type: true },
      }),
      prisma.contact.groupBy({
        by: ['uf'],
        where: { licenseId },
        _count: { uf: true },
      }),
    ]);
    
    return {
      total,
      byType: byType.reduce((acc, curr) => ({
        ...acc,
        [curr.type]: curr._count.type,
      }), {}),
      byState: byState.reduce((acc, curr) => ({
        ...acc,
        [curr.uf || 'N/A']: curr._count.uf,
      }), {}),
    };
  }
}

export default new ContactService();
