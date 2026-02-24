import { Request, Response } from 'express';
import ContactService from '../services/ContactService';
import { asyncHandler } from '../middleware/errorHandler';
import { AuthenticatedRequest } from '../types';

// ============================================
// Controller de Contatos
// ============================================

class ContactController {
  /**
   * POST /contacts - Criar novo contato
   */
  create = asyncHandler(async (req: Request, res: Response) => {
    const { user } = req as unknown as AuthenticatedRequest;
    const {
      type,
      cpf,
      cnpj,
      nome,
      razaoSocial,
      nomeFantasia,
      telefone,
      email,
      cep,
      logradouro,
      numero,
      complemento,
      bairro,
      cidade,
      uf,
      tags,
    } = req.body;
    
    const contact = await ContactService.createContact(user.licenseId, {
      type,
      cpf,
      cnpj,
      nome,
      razaoSocial,
      nomeFantasia,
      telefone,
      email,
      cep,
      logradouro,
      numero,
      complemento,
      bairro,
      cidade,
      uf,
      tags,
    });
    
    res.status(201).json({
      success: true,
      data: contact,
    });
  });

  /**
   * GET /contacts - Listar contatos
   */
  list = asyncHandler(async (req: Request, res: Response) => {
    const { user } = req as unknown as AuthenticatedRequest;
    const { search, type, uf, tags, page, limit } = req.query;
    
    const result = await ContactService.listContacts(user.licenseId, {
      search: search as string,
      type: type as any,
      uf: uf as string,
      tags: tags ? (tags as string).split(',') : undefined,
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
   * GET /contacts/:id - Obter contato por ID
   */
  getById = asyncHandler(async (req: Request, res: Response) => {
    const { user } = req as unknown as AuthenticatedRequest;
    const { id } = req.params;
    
    const contact = await ContactService.getContactById(id, user.licenseId);
    
    res.json({
      success: true,
      data: contact,
    });
  });

  /**
   * PUT /contacts/:id - Atualizar contato
   */
  update = asyncHandler(async (req: Request, res: Response) => {
    const { user } = req as unknown as AuthenticatedRequest;
    const { id } = req.params;
    const data = req.body;
    
    const contact = await ContactService.updateContact(id, user.licenseId, data);
    
    res.json({
      success: true,
      data: contact,
    });
  });

  /**
   * DELETE /contacts/:id - Deletar contato
   */
  delete = asyncHandler(async (req: Request, res: Response) => {
    const { user } = req as unknown as AuthenticatedRequest;
    const { id } = req.params;
    
    await ContactService.deleteContact(id, user.licenseId);
    
    res.json({
      success: true,
      message: 'Contato deletado com sucesso',
    });
  });

  /**
   * GET /contacts/stats - Estatísticas de contatos
   */
  getStats = asyncHandler(async (req: Request, res: Response) => {
    const { user } = req as unknown as AuthenticatedRequest;
    
    const stats = await ContactService.getStats(user.licenseId);
    
    res.json({
      success: true,
      data: stats,
    });
  });

  /**
   * POST /contacts/import - Importar contatos
   */
  import = asyncHandler(async (req: Request, res: Response) => {
    const { user } = req as unknown as AuthenticatedRequest;
    const { contacts, columnMapping, defaultType, tags } = req.body;
    
    const result = await ContactService.importContacts(user.licenseId, contacts, {
      columnMapping,
      defaultType,
      tags,
    });
    
    res.json({
      success: true,
      data: result,
    });
  });

  /**
   * POST /contacts/import/preview - Preview de importação
   */
  importPreview = asyncHandler(async (req: Request, res: Response) => {
    const { contacts } = req.body;
    
    // Retornar preview dos primeiros 5 contatos
    const preview = contacts.slice(0, 5);
    
    res.json({
      success: true,
      data: {
        total: contacts.length,
        preview,
      },
    });
  });
}

export default new ContactController();
