import { Router } from 'express';
import multer from 'multer';
import path from 'path';
import fs from 'fs';

// Controllers
import AuthController from '../controllers/AuthController';
import LicenseController from '../controllers/LicenseController';
import CampaignController from '../controllers/CampaignController';
import ContactController from '../controllers/ContactController';
import WhatsappController from '../controllers/WhatsappController';
import ImportController from '../controllers/ImportController';

// Middleware
import { authenticateToken, requireSuperAdmin, requireLicenseOwner } from '../middleware/auth';

// ============================================
// Configuração de Upload
// ============================================

const uploadDir = path.join(__dirname, '../../uploads');
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, uploadDir);
  },
  filename: (req, file, cb) => {
    const uniqueSuffix = `${Date.now()}-${Math.round(Math.random() * 1E9)}`;
    cb(null, `${file.fieldname}-${uniqueSuffix}${path.extname(file.originalname)}`);
  },
});

const upload = multer({
  storage,
  limits: {
    fileSize: 10 * 1024 * 1024, // 10MB
  },
  fileFilter: (req, file, cb) => {
    const allowedMimes = [
      'application/vnd.ms-excel',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'text/csv',
      'application/csv',
    ];
    const allowedExts = ['.xlsx', '.xls', '.csv'];
    
    const ext = path.extname(file.originalname).toLowerCase();
    
    if (allowedMimes.includes(file.mimetype) || allowedExts.includes(ext)) {
      cb(null, true);
    } else {
      cb(new Error('Formato de arquivo não suportado. Use .xlsx, .xls ou .csv'));
    }
  },
});

// ============================================
// Rotas
// ============================================

const router = Router();

// Health Check
router.get('/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// ============================================
// Autenticação (Público)
// ============================================
router.get('/auth/google', AuthController.googleAuth);
router.get('/auth/google/callback', AuthController.googleCallback);
router.post('/auth/verify', AuthController.verifyToken);

// ============================================
// Autenticação (Protegido)
// ============================================
router.use(authenticateToken);

router.post('/auth/logout', AuthController.logout);
router.get('/auth/me', AuthController.getMe);

// ============================================
// Licenças
// ============================================

// Rotas de SUPER_ADMIN
router.post('/licenses', requireSuperAdmin, LicenseController.create);
router.get('/licenses', requireSuperAdmin, LicenseController.list);
router.post('/licenses/:id/suspend', requireSuperAdmin, LicenseController.suspend);
router.post('/licenses/:id/reactivate', requireSuperAdmin, LicenseController.reactivate);
router.post('/licenses/:id/credits', requireSuperAdmin, LicenseController.addCredits);

// Rotas de qualquer usuário autenticado (com verificação de licença)
router.get('/licenses/my', LicenseController.getMyLicense);
router.get('/licenses/my/dashboard', LicenseController.getMyDashboard);
router.get('/licenses/:id', LicenseController.getById);
router.put('/licenses/:id', requireLicenseOwner, LicenseController.update);
router.get('/licenses/:id/limits', LicenseController.checkLimits);
router.get('/licenses/:id/dashboard', LicenseController.getDashboard);

// ============================================
// Campanhas
// ============================================
router.post('/campaigns', CampaignController.create);
router.get('/campaigns', CampaignController.list);
router.get('/campaigns/:id', CampaignController.getById);
router.put('/campaigns/:id', CampaignController.update);
router.delete('/campaigns/:id', CampaignController.delete);

// Ações de campanha
router.post('/campaigns/:id/contacts', CampaignController.addContacts);
router.post('/campaigns/:id/start', CampaignController.start);
router.post('/campaigns/:id/pause', CampaignController.pause);
router.post('/campaigns/:id/resume', CampaignController.resume);
router.post('/campaigns/:id/cancel', CampaignController.cancel);

// Estatísticas e logs
router.get('/campaigns/:id/stats', CampaignController.getStats);
router.get('/campaigns/:id/messages', CampaignController.getMessages);
router.get('/campaigns/:id/logs', CampaignController.getLogs);

// ============================================
// Contatos
// ============================================
router.post('/contacts', ContactController.create);
router.get('/contacts', ContactController.list);
router.get('/contacts/stats', ContactController.getStats);
router.get('/contacts/:id', ContactController.getById);
router.put('/contacts/:id', ContactController.update);
router.delete('/contacts/:id', ContactController.delete);

// Importação de contatos
router.post('/contacts/import', ContactController.import);
router.post('/contacts/import/preview', ContactController.importPreview);

// ============================================
// WhatsApp
// ============================================
router.post('/whatsapp/sessions', WhatsappController.createSession);
router.get('/whatsapp/sessions', WhatsappController.listSessions);
router.get('/whatsapp/sessions/:id', WhatsappController.getSession);
router.post('/whatsapp/sessions/:id/disconnect', WhatsappController.disconnectSession);
router.delete('/whatsapp/sessions/:id', WhatsappController.deleteSession);

// Envio de mensagens
router.post('/whatsapp/send-message', WhatsappController.sendMessage);
router.post('/whatsapp/check-number', WhatsappController.checkNumber);

// ============================================
// Importação de Arquivos
// ============================================
router.post('/import/preview', upload.single('file'), ImportController.preview);
router.post('/import/contacts', upload.single('file'), ImportController.importContacts);
router.post('/import/campaign/:id', upload.single('file'), ImportController.importToCampaign);
router.get('/import/template', ImportController.downloadTemplate);

// ============================================
// API Externa (CNPJ/CEP)
// ============================================
router.get('/external/cnpj/:cnpj', async (req, res) => {
  const { consultarCNPJComCache } = await import('../utils/api');
  const data = await consultarCNPJComCache(req.params.cnpj);
  res.json({ success: true, data });
});

router.get('/external/cep/:cep', async (req, res) => {
  const { consultarCEPComCache } = await import('../utils/api');
  const data = await consultarCEPComCache(req.params.cep);
  res.json({ success: true, data });
});

export default router;
