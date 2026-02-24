import xlsx from 'xlsx';
import fs from 'fs';
import path from 'path';
import logger from '../config/logger';
import ContactService from './ContactService';
import { ContactImportData, ContactType } from '../types';

// ============================================
// Serviço de Importação de Arquivos
// ============================================

export interface FileImportResult {
  totalRows: number;
  validRows: number;
  invalidRows: number;
  imported: number;
  updated: number;
  failed: number;
  errors: Array<{
    row: number;
    column?: string;
    error: string;
    value?: unknown;
  }>;
  preview: Array<Record<string, unknown>>;
  columnMapping: Record<string, string>;
}

export interface ImportPreviewOptions {
  maxPreviewRows?: number;
  columnMapping?: Record<string, string>;
  defaultType?: ContactType;
}

class ImportService {
  /**
   * Processar arquivo e retornar preview
   */
  async processFile(
    filePath: string,
    options: ImportPreviewOptions = {}
  ): Promise<FileImportResult> {
    const { maxPreviewRows = 10 } = options;
    
    // Detectar tipo de arquivo
    const ext = path.extname(filePath).toLowerCase();
    
    let data: Array<Record<string, unknown>> = [];
    
    if (ext === '.csv') {
      data = this.parseCSV(filePath);
    } else if (ext === '.xlsx' || ext === '.xls') {
      data = this.parseExcel(filePath);
    } else {
      throw new Error('Formato de arquivo não suportado. Use CSV ou Excel (.xlsx)');
    }
    
    if (data.length === 0) {
      throw new Error('Arquivo vazio ou sem dados válidos');
    }
    
    // Gerar mapeamento automático de colunas
    const columnMapping = this.detectColumnMapping(Object.keys(data[0]));
    
    // Validar dados
    const validation = this.validateData(data, columnMapping);
    
    // Gerar preview
    const preview = data.slice(0, maxPreviewRows).map(row => {
      const mappedRow: Record<string, unknown> = {};
      for (const [source, target] of Object.entries(columnMapping)) {
        mappedRow[target] = row[source];
      }
      return mappedRow;
    });
    
    return {
      totalRows: data.length,
      validRows: validation.validRows,
      invalidRows: validation.invalidRows,
      imported: 0,
      updated: 0,
      failed: 0,
      errors: validation.errors,
      preview,
      columnMapping,
    };
  }

  /**
   * Importar dados processados
   */
  async importData(
    licenseId: string,
    filePath: string,
    options: {
      columnMapping: Record<string, string>;
      defaultType?: ContactType;
      tags?: string[];
    }
  ): Promise<FileImportResult> {
    const { columnMapping, defaultType = 'INDIVIDUAL', tags = [] } = options;
    
    // Detectar tipo de arquivo
    const ext = path.extname(filePath).toLowerCase();
    
    let data: Array<Record<string, unknown>> = [];
    
    if (ext === '.csv') {
      data = this.parseCSV(filePath);
    } else {
      data = this.parseExcel(filePath);
    }
    
    // Mapear dados para o formato de importação
    const contacts: ContactImportData[] = data.map(row => {
      const contact: ContactImportData = {
        type: defaultType,
        telefone: '',
      };
      
      for (const [source, target] of Object.entries(columnMapping)) {
        const value = row[source];
        if (value !== undefined && value !== null && value !== '') {
          (contact as Record<string, unknown>)[target] = String(value).trim();
        }
      }
      
      return contact;
    });
    
    // Importar contatos
    const result = await ContactService.importContacts(licenseId, contacts, {
      columnMapping,
      defaultType,
      tags,
    });
    
    // Deletar arquivo temporário
    try {
      fs.unlinkSync(filePath);
    } catch (error) {
      logger.warn('Erro ao deletar arquivo temporário', { filePath, error });
    }
    
    return {
      totalRows: data.length,
      validRows: result.total - result.failed,
      invalidRows: result.failed,
      imported: result.imported,
      updated: result.updated,
      failed: result.failed,
      errors: result.errors.map(e => ({
        row: e.row,
        error: e.error,
      })),
      preview: [],
      columnMapping,
    };
  }

  /**
   * Parse de arquivo CSV
   */
  private parseCSV(filePath: string): Array<Record<string, unknown>> {
    try {
      const content = fs.readFileSync(filePath, 'utf-8');
      
      // Detectar delimitador (vírgula ou ponto-e-vírgula)
      const firstLine = content.split('\n')[0];
      const delimiter = firstLine.includes(';') ? ';' : ',';
      
      const workbook = xlsx.read(content, {
        type: 'string',
        delimiter,
        codepage: 65001, // UTF-8
      });
      
      const sheetName = workbook.SheetNames[0];
      const worksheet = workbook.Sheets[sheetName];
      
      return xlsx.utils.sheet_to_json(worksheet);
    } catch (error) {
      logger.error('Erro ao parsear CSV', { filePath, error });
      throw new Error('Erro ao ler arquivo CSV');
    }
  }

  /**
   * Parse de arquivo Excel
   */
  private parseExcel(filePath: string): Array<Record<string, unknown>> {
    try {
      const workbook = xlsx.readFile(filePath);
      const sheetName = workbook.SheetNames[0];
      const worksheet = workbook.Sheets[sheetName];
      
      return xlsx.utils.sheet_to_json(worksheet);
    } catch (error) {
      logger.error('Erro ao parsear Excel', { filePath, error });
      throw new Error('Erro ao ler arquivo Excel');
    }
  }

  /**
   * Detectar mapeamento automático de colunas
   */
  private detectColumnMapping(columns: string[]): Record<string, string> {
    const mapping: Record<string, string> = {};
    
    // Padrões de mapeamento (fuzzy matching)
    const patterns: Record<string, RegExp[]> = {
      telefone: [/telefone/i, /cel/i, /celular/i, /whatsapp/i, /fone/i, /tel/i, /phone/i, /numero/i, /número/i],
      nome: [/nome/i, /name/i, /contato/i, /cliente/i, /pessoa/i],
      email: [/email/i, /e-mail/i, /mail/i],
      cpf: [/cpf/i, /documento.*pf/i],
      cnpj: [/cnpj/i, /documento.*pj/i],
      razaoSocial: [/razao.*social/i, /razaosocial/i, /empresa/i, /company/i],
      nomeFantasia: [/nome.*fantasia/i, /fantasia/i],
      cep: [/cep/i, /zip/i],
      logradouro: [/logradouro/i, /endereco/i, /endereço/i, /rua/i, /av$/i, /avenida/i],
      numero: [/numero/i, /número/i, /num$/i, /n$/i],
      complemento: [/complemento/i, /compl/i, /apto/i, /apartamento/i, /sala/i],
      bairro: [/bairro/i, /neighborhood/i],
      cidade: [/cidade/i, /cidade/i, /municipio/i, /município/i, /city/i],
      uf: [/uf/i, /estado/i, /state/i],
    };
    
    for (const column of columns) {
      const normalizedColumn = column.toLowerCase().trim();
      
      for (const [field, regexes] of Object.entries(patterns)) {
        for (const regex of regexes) {
          if (regex.test(normalizedColumn)) {
            mapping[column] = field;
            break;
          }
        }
      }
      
      // Se não encontrou padrão, mantém o nome original
      if (!mapping[column]) {
        mapping[column] = column;
      }
    }
    
    return mapping;
  }

  /**
   * Validar dados do arquivo
   */
  private validateData(
    data: Array<Record<string, unknown>>,
    columnMapping: Record<string, string>
  ): {
    validRows: number;
    invalidRows: number;
    errors: Array<{ row: number; column?: string; error: string; value?: unknown }>;
  } {
    let validRows = 0;
    let invalidRows = 0;
    const errors: Array<{ row: number; column?: string; error: string; value?: unknown }> = [];
    
    // Encontrar coluna de telefone
    const telefoneColumn = Object.entries(columnMapping).find(
      ([_, target]) => target === 'telefone'
    )?.[0];
    
    for (let i = 0; i < data.length; i++) {
      const row = data[i];
      let isValid = true;
      
      // Validar telefone (obrigatório)
      if (telefoneColumn) {
        const telefone = row[telefoneColumn];
        if (!telefone || String(telefone).trim() === '') {
          errors.push({
            row: i + 2, // +2 porque linha 1 é cabeçalho
            column: telefoneColumn,
            error: 'Telefone é obrigatório',
            value: telefone,
          });
          isValid = false;
        }
      } else {
        errors.push({
          row: i + 2,
          error: 'Coluna de telefone não identificada',
        });
        isValid = false;
      }
      
      if (isValid) {
        validRows++;
      } else {
        invalidRows++;
      }
    }
    
    return { validRows, invalidRows, errors };
  }

  /**
   * Exportar contatos para Excel
   */
  async exportToExcel(
    data: Array<Record<string, unknown>>,
    filename: string
  ): Promise<string> {
    const worksheet = xlsx.utils.json_to_sheet(data);
    const workbook = xlsx.utils.book_new();
    xlsx.utils.book_append_sheet(workbook, worksheet, 'Contatos');
    
    const filePath = path.join('./exports', filename);
    
    // Criar diretório se não existir
    if (!fs.existsSync('./exports')) {
      fs.mkdirSync('./exports', { recursive: true });
    }
    
    xlsx.writeFile(workbook, filePath);
    
    return filePath;
  }

  /**
   * Exportar relatório de campanha
   */
  async exportCampaignReport(
    campaignId: string,
    messages: Array<{
      contact: {
        nome: string | null;
        telefone: string;
        email: string | null;
      };
      status: string;
      sentAt: Date | null;
      errorMessage: string | null;
    }>
  ): Promise<string> {
    const data = messages.map((msg, index) => ({
      'Nº': index + 1,
      'Nome': msg.contact.nome || '',
      'Telefone': msg.contact.telefone,
      'E-mail': msg.contact.email || '',
      'Status': this.translateStatus(msg.status),
      'Data Envio': msg.sentAt ? msg.sentAt.toLocaleString('pt-BR') : '',
      'Erro': msg.errorMessage || '',
    }));
    
    const filename = `relatorio-campanha-${campaignId}-${Date.now()}.xlsx`;
    return this.exportToExcel(data, filename);
  }

  /**
   * Traduzir status para português
   */
  private translateStatus(status: string): string {
    const translations: Record<string, string> = {
      PENDING: 'Pendente',
      QUEUED: 'Na Fila',
      SENT: 'Enviado',
      DELIVERED: 'Entregue',
      READ: 'Lido',
      FAILED: 'Falhou',
    };
    
    return translations[status] || status;
  }
}

export default new ImportService();
