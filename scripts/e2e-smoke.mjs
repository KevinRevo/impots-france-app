import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DIST_DIR = path.resolve(__dirname, '../dist');
const PORT = 4173;
const URL = `http://127.0.0.1:${PORT}/`;

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.png': 'image/png',
};

function startStaticDistServer() {
  return new Promise((resolve, reject) => {
    const server = http.createServer(async (req, res) => {
      try {
        const reqPath = (req.url || '/').split('?')[0];
        const rel = reqPath === '/' ? 'index.html' : reqPath.replace(/^\/+/, '');
        const full = path.resolve(DIST_DIR, rel);
        if (!full.startsWith(DIST_DIR)) {
          res.writeHead(403);
          res.end('Forbidden');
          return;
        }
        const data = await fs.readFile(full);
        const ext = path.extname(full).toLowerCase();
        res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
        res.end(data);
      } catch {
        res.writeHead(404);
        res.end('Not Found');
      }
    });
    server.on('error', reject);
    server.listen(PORT, '127.0.0.1', () => resolve(server));
  });
}

async function main() {
  // Garde-fou : impossible de bloquer plus de 90 secondes
  const watchdog = setTimeout(() => {
    console.error('[e2e-smoke] Timeout de sécurité atteint (90s).');
    process.exit(1);
  }, 90_000);
  watchdog.unref();

  const server = await startStaticDistServer();
  let browser;
  try {
    browser = await chromium.launch();
    const page = await browser.newPage();
    const pageErrors = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.goto(URL, { waitUntil: 'networkidle', timeout: 30_000 });
    const title = await page.title();
    if (!title.includes('CalculIR')) {
      throw new Error(`Titre inattendu : ${title}`);
    }

    // Charger l'exemple 12 mois
    await page.getByRole('button', { name: /Charger un exemple réaliste/i }).click();
    await page.waitForTimeout(250);

    // Vérifier la présence des 12 fiches et la frise dans Fiches de paie
    await page.getByRole('tab', { name: /Fiches de paie \(12\)/i }).click();
    await page.waitForSelector('text=Calendrier 2026', { timeout: 10_000 });

    // Vérifier l'onglet Brut ↔ Net
    await page.getByRole('tab', { name: /Brut/i }).click();
    await page.waitForSelector('text=Convertisseur Brut', { timeout: 10_000 });

    // Vérifier l'onglet Aide Déclaration 2042
    await page.getByRole('tab', { name: /Aide Déclaration 2042/i }).click();
    await page.waitForSelector('text=1AJ', { timeout: 10_000 });
    await page.waitForSelector('text=Exporter agenda (.ics)', { timeout: 10_000 });

    // Vérifier l'onglet Actualités & Barèmes
    await page.getByRole('tab', { name: /Actualités & Barèmes/i }).click();
    await page.waitForSelector('text=OpenFisca-France', { timeout: 10_000 });

    if (pageErrors.length > 0) {
      throw new Error(`Erreurs JS détectées : ${pageErrors.join(' | ')}`);
    }
    console.log('[e2e-smoke] Tous les contrôles Playwright ont réussi.');
  } finally {
    if (browser) await browser.close();
    await new Promise((resolve) => server.close(() => resolve()));
  }
  process.exit(0);
}

main().catch((err) => {
  console.error('[e2e-smoke] Échec :', err);
  process.exit(1);
});
