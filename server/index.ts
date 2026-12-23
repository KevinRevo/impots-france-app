import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import cors from 'cors';
import multer from 'multer';
import {
  EMBEDDED_RULES,
  RULES_INCOME_2026,
  mergeRules,
  type FiscalRules,
} from '../shared/fiscalRules.js';
import { calculateFrenchIncomeTax, type PayslipEntry, type TaxHouseholdInput } from '../shared/taxEngine.js';
import { parseFrenchPayslipText } from './payslipParser.js';
import { fetchOfficialGovUpdates } from './govUpdatesService.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.resolve(__dirname, '../data');
const CUSTOM_RULES_PATH = path.join(DATA_DIR, 'custom-fiscal-rules.json');

const app = express();
const PORT = Number(process.env.PORT) || 3001;

app.use(cors());
app.use(express.json({ limit: '5mb' }));

// Stockage uniquement en mémoire : aucune fiche de paie n'est écrite sur disque
const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 15 * 1024 * 1024, // 15 Mo par PDF
    files: 24,
  },
  fileFilter: (_req, file, cb) => {
    if (
      file.mimetype === 'application/pdf' ||
      file.originalname.toLowerCase().endsWith('.pdf')
    ) {
      cb(null, true);
    } else {
      cb(new Error('Seuls les fichiers PDF sont acceptés pour les fiches de paie.'));
    }
  },
});

async function loadActiveFiscalRules(): Promise<{ rules: FiscalRules; isCustom: boolean }> {
  try {
    const raw = await fs.readFile(CUSTOM_RULES_PATH, 'utf-8');
    const parsed = JSON.parse(raw) as FiscalRules;
    if (parsed && Array.isArray(parsed.brackets) && parsed.brackets.length >= 2) {
      return { rules: parsed, isCustom: true };
    }
  } catch {
    // Pas de fichier personnalisé -> barème officiel 2026
  }
  return { rules: RULES_INCOME_2026, isCustom: false };
}

async function extractPdfText(buffer: Buffer): Promise<string> {
  // Import dynamique de pdf-parse (lib/pdf-parse.js évite le bug du fichier test interne de pdf-parse 1.1.1)
  const mod = await import('pdf-parse/lib/pdf-parse.js');
  const pdfParse = (mod.default ?? mod) as (buf: Buffer) => Promise<{ text: string }>;
  const data = await pdfParse(buffer);
  return data.text ?? '';
}

app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', version: '1.0.0', timestamp: new Date().toISOString() });
});

app.get('/api/fiscal-rules', async (_req, res) => {
  const data = await loadActiveFiscalRules();
  res.json(data);
});

app.put('/api/fiscal-rules', async (req, res) => {
  try {
    const incoming = req.body as FiscalRules;
    if (!incoming || !Array.isArray(incoming.brackets) || incoming.brackets.length < 2) {
      res.status(400).json({ error: 'Format de barème fiscal invalide.' });
      return;
    }
    await fs.mkdir(DATA_DIR, { recursive: true });
    await fs.writeFile(CUSTOM_RULES_PATH, JSON.stringify(incoming, null, 2), 'utf-8');
    res.json({ rules: incoming, isCustom: true });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Erreur lors de la sauvegarde du barème.',
    });
  }
});

app.delete('/api/fiscal-rules', async (_req, res) => {
  try {
    await fs.unlink(CUSTOM_RULES_PATH).catch(() => undefined);
    res.json({ rules: RULES_INCOME_2026, isCustom: false });
  } catch {
    res.json({ rules: RULES_INCOME_2026, isCustom: false });
  }
});

app.get('/api/gov-updates', async (req, res) => {
  try {
    const forceRefresh = req.query.refresh === 'true';
    const updates = await fetchOfficialGovUpdates(forceRefresh);
    res.json(updates);
  } catch (err) {
    res.status(500).json({
      error:
        err instanceof Error
          ? err.message
          : 'Impossible de récupérer les actualités officielles.',
    });
  }
});

app.post('/api/payslips/parse', upload.array('files', 24), async (req, res) => {
  try {
    const files = (req.files as Express.Multer.File[] | undefined) ?? [];
    if (files.length === 0) {
      res.status(400).json({ error: 'Aucun fichier PDF reçu.' });
      return;
    }

    const declarantRaw = Number(req.body?.declarant);
    const declarant: 1 | 2 = declarantRaw === 2 ? 2 : 1;

    const results = await Promise.all(
      files.map(async (file) => {
        try {
          const text = await extractPdfText(file.buffer);
          return parseFrenchPayslipText(text, {
            declarant,
            fileName: file.originalname,
          });
        } catch (err) {
          return {
            entry: {
              id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
              declarant,
              month: new Date().getMonth() + 1,
              year: new Date().getFullYear(),
              label: file.originalname,
              grossSalary: 0,
              netImposable: 0,
              cumulNetImposable: null,
              pasWithheld: 0,
              cumulPasWithheld: null,
              pasRate: null,
              netPaid: 0,
              exemptOvertime: 0,
              source: 'pdf' as const,
              fileName: file.originalname,
            },
            confidence: 'low' as const,
            warnings: [
              `Impossible de lire le PDF (${file.originalname}) : ${
                err instanceof Error ? err.message : 'PDF protégé ou scanné'
              }. Saisissez les montants manuellement.`,
            ],
            detectedFields: [],
          };
        }
      })
    );

    res.json({ results });
  } catch (err) {
    res.status(400).json({
      error: err instanceof Error ? err.message : 'Erreur lors de l’analyse des PDF.',
    });
  }
});

app.post('/api/calculate', async (req, res) => {
  try {
    const { payslips, household } = req.body as {
      payslips: PayslipEntry[];
      household: TaxHouseholdInput;
    };
    const { rules, isCustom } = await loadActiveFiscalRules();
    const available = isCustom ? mergeRules(EMBEDDED_RULES, [rules]) : EMBEDDED_RULES;
    const result = calculateFrenchIncomeTax(payslips ?? [], household, undefined, available);
    res.json(result);
  } catch (err) {
    res.status(400).json({
      error: err instanceof Error ? err.message : 'Erreur lors du calcul fiscal.',
    });
  }
});

// En production, servir le build Vite
const distPath = path.resolve(__dirname, '../dist');
app.use(express.static(distPath));

app.listen(PORT, () => {
  console.log(`[ImpôtsFrance API] Serveur démarré sur http://localhost:${PORT}`);
});
