import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { fetchOfficialGovUpdates } from '../server/govUpdatesService.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const outPath = path.resolve(__dirname, '../public/gov-updates.json');

async function main() {
  const data = await fetchOfficialGovUpdates(true);
  await fs.mkdir(path.dirname(outPath), { recursive: true });
  await fs.writeFile(outPath, JSON.stringify(data, null, 2), 'utf-8');
  console.log(
    `[fetch-gov-updates] ${data.items.length} actualités écrites dans public/gov-updates.json (sources live : ${data.liveSourcesOk.join(', ') || 'aucune'})`
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
