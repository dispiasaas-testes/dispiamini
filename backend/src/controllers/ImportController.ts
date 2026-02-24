import { Request, Response } from 'express';
import ImportService from '../services/ImportService';
import { asyncHandler } from '../middleware/errorHandler';
import { AuthenticatedRequest } from '../types';
import path from 'path';
import fs from 'fs';

// ============================================
// Controller de Importação
// ============================================

class ImportController {
  /**
   * POST /import/preview - Preview de arquivo
   */
  preview = asyncHandler(async (req: Request, res: Response) => {
    const { user } = req as unknown as AuthenticatedRequest;
    
    if (!req.file) {
      res.status(400).json({
        success: false,
        error: {
          code: 'FILE_REQUIRED',
          message: 'Arquivo é obrigatório',
        },
      });
      return;
    }
    
    try {
      const result = await ImportService.processFile(req.file.path, {
        maxPreviewRows: 10,
      });
      
      res.json({
        success: true,
        data: result,
      });
    } catch (error) {
      // Limpar arquivo em caso de erro
      try {
        fs.unlinkSync(req.file.path);
      } catch {}
      
      throw error;
    }
  });

  /**
   * POST /import/contacts - Importar contatos
   */
  importContacts = asyncHandler(async (req: Request, res: Response) => {
    const { user } = req as unknown as AuthenticatedRequest;
    
    if (!req.file) {
      res.status(400).json({
        success: false,
        error: {
          code: 'FILE_REQUIRED',
          message: 'Arquivo é obrigatório',
        },
      });
      return;
    }
    
    const { columnMapping, defaultType, tags } = req.body;
    
    try {
      const result = await ImportService.importData(user.licenseId, req.file.path, {
        columnMapping: columnMapping ? JSON.parse(columnMapping) : {},
        defaultType: defaultType || 'INDIVIDUAL',
        tags: tags ? JSON.parse(tags) : [],
      });
      
      res.json({
        success: true,
        data: result,
      });
    } catch (error) {
      // Limpar arquivo em caso de erro
      try {
        fs.unlinkSync(req.file.path);
      } catch {}
      
      throw error;
    }
  });

  /**
   * POST /import/campaign/:id - Importar contatos para campanha
   */
  importToCampaign = asyncHandler(async (req: Request, res: Response) => {
    const { user } = req as unknown as AuthenticatedRequest;
    const { id: campaignId } = req.params;
    
    if (!req.file) {
      res.status(400).json({
        success: false,
        error: {
          code: 'FILE_REQUIRED',
          message: 'Arquivo é obrigatório',
        },
      });
      return;
    }
    
    const { columnMapping } = req.body;
    
    try {
      // Primeiro importar contatos
      const importResult = await ImportService.importData(user.licenseId, req.file.path, {
        columnMapping: columnMapping ? JSON.parse(columnMapping) : {},
        defaultType: 'INDIVIDUAL',
        tags: [`campanha-${campaignId}`],
      });
      
      // TODO: Adicionar contatos importados à campanha
      
      res.json({
        success: true,
        data: importResult,
      });
    } catch (error) {
      // Limpar arquivo em caso de erro
      try {
        fs.unlinkSync(req.file.path);
      } catch {}
      
      throw error;
    }
  });

  /**
   * GET /import/template - Download de template
   */
  downloadTemplate = asyncHandler(async (req: Request, res: Response) => {
    const templatePath = path.join(__dirname, '../../templates/contacts-template.xlsx');
    
    if (!fs.existsSync(templatePath)) {
      // Criar template se não existir
      const templateData = [
        {
          nome: 'João Silva',
          telefone: '11999999999',
          email: 'joao@exemplo.com',
          cpf: '12345678900',
          cep: '01310100',
          logradouro: 'Av. Paulista',
          numero: '1000',
          bairro: 'Bela Vista',
          cidade: 'São Paulo',
          uf: 'SP',
        },
        {
          nome: 'Maria Santos',
          telefone: '21988888888',
          email: 'maria@exemplo.com',
          cpf: '98765432100',
          cep: '20040002',
          logradouro: 'Av. Rio Branco',
          numero: '500',
          bairro: 'Centro',
          cidade: 'Rio de Janeiro',
          uf: 'RJ',
        },
      ];
      
      const xlsx = await import('xlsx');
      const worksheet = xlsx.utils.json_to_sheet(templateData);
      const workbook = xlsx.utils.book_new();
      xlsx.utils.book_append_sheet(workbook, worksheet, 'Contatos');
      
      // Criar diretório se não existir
      const dir = path.dirname(templatePath);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
      
      xlsx.writeFile(workbook, templatePath);
    }
    
    res.download(templatePath, 'template-contatos.xlsx');
  });
}

export default new ImportController();
