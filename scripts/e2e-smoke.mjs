import { spawn } from 'node:child_process';
import { chromium } from 'playwright';

const PORT = 4173;
const URL = `http://127.0.0.1:${PORT}/`;

function waitForServer(url, timeoutMs = 15000) {
  const start = Date.now();
  return new Promise((resolve, reject) => {
    const attempt = async () => {
      try {
        const res = await fetch(url);
        if (res.ok) return resolve();
      } catch {
        // pas encore prêt
      }
      if (Date.now() - start > timeoutMs) {
        return reject(new Error(`Serveur preview injoignable sur ${url}`));
      }
      setTimeout(attempt, 300);
    };
    attempt();
  });
}

async function main() {
  const server = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--host', '127.0.0.1'], {
    stdio: 'pipe',
    shell: true,
  });

  try {
    await waitForServer(URL);
    const browser = await chromium.launch();
    const page = await browser.newPage();
    const pageErrors = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.goto(URL, { waitUntil: 'networkidle' });
    const title = await page.title();
    if (!title.includes('CalculIR')) {
      throw new Error(`Titre inattendu : ${title}`);
    }

    // Charger l'exemple 12 mois
    await page.getByRole('button', { name: /Charger un exemple réaliste/i }).click();
    await page.waitForTimeout(300);

    // Vérifier la présence des 12 fiches dans l'onglet Fiches de paie
    const payslipsTab = page.getByRole('tab', { name: /Fiches de paie \(12\)/i });
    await payslipsTab.click();
    await page.waitForSelector('text=Calendrier 2026');

    // Vérifier l'onglet Aide Déclaration 2042
    await page.getByRole('tab', { name: /Aide Déclaration 2042/i }).click();
    await page.waitForSelector('text=1AJ');
    await page.waitForSelector('text=Exporter agenda (.ics)');

    // Vérifier l'onglet Actualités & Barèmes
    await page.getByRole('tab', { name: /Actualités & Barèmes/i }).click();
    await page.waitForSelector('text=OpenFisca-France');

    await browser.close();

    if (pageErrors.length > 0) {
      throw new Error(`Erreurs JS détectées : ${pageErrors.join(' | ')}`);
    }
    console.log('[e2e-smoke] Tous les contrôles Playwright ont réussi.');
  } finally {
    server.kill();
  }
}

main().catch((err) => {
  console.error('[e2e-smoke] Échec :', err);
  process.exit(1);
});
