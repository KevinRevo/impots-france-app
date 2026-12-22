export interface GovUpdateItem {
  id: string;
  title: string;
  link: string;
  publishedAt: string;
  summary: string;
  source: 'service-public.gouv.fr' | 'economie.gouv.fr' | 'bofip.impots.gouv.fr';
  isTaxRelevant: boolean;
  isFinanceLawAlert?: boolean;
  tags: string[];
}

export interface GovUpdatesResponse {
  fetchedAt: string;
  liveSourcesOk: string[];
  liveSourcesFailed: string[];
  financeLawAlerts: { title: string; link: string; publishedAt: string; source: string }[];
  items: GovUpdateItem[];
}

const TAX_KEYWORDS = [
  'impôt',
  'impot',
  'impôts',
  'impots',
  'déclaration',
  'declaration',
  'fiscal',
  'fiscale',
  'fiscales',
  'barème',
  'bareme',
  'prélèvement à la source',
  'prelevement a la source',
  'crédit d\'impôt',
  'credit d\'impot',
  'réduction d\'impôt',
  'reduction d\'impot',
  'frais réels',
  'kilométrique',
  'revenu',
  'revenus',
  'loi de finances',
  'dgfip',
  'abattement',
  'quotient familial',
  'décote',
  '2042',
  'taxe',
  'don',
  'dons',
  'épargne retraite',
  'salaire',
  'bulletin de paie',
  'fiche de paie',
  'heures supplémentaires',
  'retraite',
];

const FINANCE_LAW_REGEX =
  /loi\s+de\s+finances|bar[èe]me\s+de\s+l['’]imp[ôo]t|revalorisation\s+du\s+bar[èe]me|tranches?\s+d['’]imposition|plafond\s+du\s+quotient\s+familial/i;

const OFFICIAL_FEEDS: {
  url: string;
  source: GovUpdateItem['source'];
}[] = [
  {
    url: 'https://www.service-public.gouv.fr/abonnements/rss/actu-actualites-particuliers.rss',
    source: 'service-public.gouv.fr',
  },
  {
    url: 'https://www.economie.gouv.fr/daj/rss',
    source: 'economie.gouv.fr',
  },
];

// Fiches de référence officielles vérifiées (HTTP 200) — utilisées en complément des flux RSS
const CURATED_REFERENCE_GUIDES: GovUpdateItem[] = [
  {
    id: 'ref-sp-f1419',
    title: 'Fiche officielle : Barème de l’impôt sur le revenu (Service-Public.fr)',
    link: 'https://www.service-public.gouv.fr/particuliers/vosdroits/F1419',
    publishedAt: '2026-01-01T00:00:00.000Z',
    summary:
      'Tranches du barème progressif, méthode de calcul par part de quotient familial et mises à jour annuelles de la loi de finances.',
    source: 'service-public.gouv.fr',
    isTaxRelevant: true,
    tags: ['Fiche officielle', 'Barème'],
  },
  {
    id: 'ref-sp-f34328',
    title: 'Fiche officielle : Calcul de l’impôt, décote et plafonnement du quotient familial',
    link: 'https://www.service-public.gouv.fr/particuliers/vosdroits/F34328',
    publishedAt: '2026-01-01T00:00:00.000Z',
    summary:
      'Étapes officielles de liquidation de l’impôt sur le revenu : quotient familial, plafonnement des demi-parts, décote et seuils de recouvrement.',
    source: 'service-public.gouv.fr',
    isTaxRelevant: true,
    tags: ['Fiche officielle', 'Calcul légal'],
  },
  {
    id: 'ref-sp-f1989',
    title: 'Fiche officielle : Frais professionnels (abattement 10 % ou frais réels)',
    link: 'https://www.service-public.gouv.fr/particuliers/vosdroits/F1989',
    publishedAt: '2026-01-01T00:00:00.000Z',
    summary:
      'Conditions de l’abattement forfaitaire de 10 %, barème kilométrique, majoration véhicule électrique (+20 %), frais de repas et télétravail.',
    source: 'service-public.gouv.fr',
    isTaxRelevant: true,
    tags: ['Fiche officielle', 'Frais réels'],
  },
  {
    id: 'ref-sp-f34009',
    title: 'Fiche officielle : Prélèvement à la source (taux individualisé, modulation)',
    link: 'https://www.service-public.gouv.fr/particuliers/vosdroits/F34009',
    publishedAt: '2026-01-01T00:00:00.000Z',
    summary:
      'Fonctionnement du taux personnalisé, taux individualisé des couples, modulation en cours d’année et avance de 60 % des crédits d’impôt en janvier.',
    source: 'service-public.gouv.fr',
    isTaxRelevant: true,
    tags: ['Fiche officielle', 'PAS'],
  },
  {
    id: 'ref-bofip-2491',
    title: 'Doctrine fiscale (BOFiP) : Détermination de l’impôt brut sur le revenu',
    link: 'https://bofip.impots.gouv.fr/bofip/2491-PGP.html',
    publishedAt: '2026-01-01T00:00:00.000Z',
    summary:
      'Bulletin officiel des Finances publiques — Impôts : commentaires juridiques de référence de la DGFiP sur l’article 197 du CGI.',
    source: 'bofip.impots.gouv.fr',
    isTaxRelevant: true,
    tags: ['BOFiP', 'Doctrine DGFiP'],
  },
];

let cache: { data: GovUpdatesResponse; expiresAt: number } | null = null;
const CACHE_TTL_MS = 30 * 60 * 1000;

function decodeXmlEntities(str: string): string {
  return str
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#039;|&#39;|&apos;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractTag(block: string, tagName: string): string {
  const regex = new RegExp(`<${tagName}[^>]*>([\\s\\S]*?)<\\/${tagName}>`, 'i');
  const match = block.match(regex);
  return match ? decodeXmlEntities(match[1]) : '';
}

function classifyTaxRelevance(title: string, summary: string): {
  isTaxRelevant: boolean;
  isFinanceLawAlert: boolean;
  tags: string[];
} {
  const haystack = `${title} ${summary}`.toLowerCase();
  const tags: string[] = [];

  if (/bar[èe]me|tranche|loi de finances|revalorisation/.test(haystack)) tags.push('Barème & LF');
  if (/d[ée]claration|2042|impots\.gouv|avis d'imp/.test(haystack)) tags.push('Déclaration 2042');
  if (/pr[ée]l[èe]vement [àa] la source|\bpas\b|taux/.test(haystack)) tags.push('PAS');
  if (/cr[ée]dit d'imp|r[ée]duction d'imp|don|emploi [àa] domicile|garde/.test(haystack))
    tags.push('Crédits & Réductions');
  if (/frais r[ée]els|kilom[ée]trique|abattement|salaire|paie/.test(haystack))
    tags.push('Salaires & Frais');

  const isTaxRelevant =
    tags.length > 0 || TAX_KEYWORDS.some((kw) => haystack.includes(kw));
  const isFinanceLawAlert = FINANCE_LAW_REGEX.test(`${title} ${summary}`);

  if (isTaxRelevant && tags.length === 0) {
    tags.push('Fiscalité');
  }

  return { isTaxRelevant, isFinanceLawAlert, tags };
}

function parseRssXml(xml: string, source: GovUpdateItem['source']): GovUpdateItem[] {
  const items: GovUpdateItem[] = [];
  const itemMatches = xml.match(/<item\b[\s\S]*?<\/item>/gi) ?? [];

  for (const block of itemMatches.slice(0, 40)) {
    const title = extractTag(block, 'title');
    const link = extractTag(block, 'link');
    const pubDateRaw =
      extractTag(block, 'pubDate') ||
      extractTag(block, 'dc:date') ||
      new Date().toISOString();
    const summary =
      extractTag(block, 'description') || extractTag(block, 'content:encoded') || '';

    if (!title || !link) continue;

    let publishedAt = new Date().toISOString();
    const parsedDate = Date.parse(pubDateRaw);
    if (!Number.isNaN(parsedDate)) {
      publishedAt = new Date(parsedDate).toISOString();
    }

    const { isTaxRelevant, isFinanceLawAlert, tags } = classifyTaxRelevance(title, summary);
    items.push({
      id: `${source}-${Buffer.from(link).toString('base64').slice(0, 16)}`,
      title,
      link,
      publishedAt,
      summary: summary.slice(0, 320),
      source,
      isTaxRelevant,
      isFinanceLawAlert,
      tags: tags.length > 0 ? tags : ['Actualité officielle'],
    });
  }

  return items;
}

export async function fetchOfficialGovUpdates(
  forceRefresh = false
): Promise<GovUpdatesResponse> {
  if (!forceRefresh && cache && Date.now() < cache.expiresAt) {
    return cache.data;
  }

  const liveSourcesOk: string[] = [];
  const liveSourcesFailed: string[] = [];
  const liveItems: GovUpdateItem[] = [];

  await Promise.all(
    OFFICIAL_FEEDS.map(async (feed) => {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 8000);
      try {
        const res = await fetch(feed.url, {
          signal: controller.signal,
          headers: {
            'User-Agent': 'Calculateur-IR-FR/1.1 (+https://service-public.gouv.fr)',
            Accept: 'application/rss+xml, application/xml, text/xml',
          },
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const xml = await res.text();
        const parsed = parseRssXml(xml, feed.source);
        if (parsed.length > 0) {
          liveSourcesOk.push(feed.source);
          liveItems.push(...parsed);
        } else {
          liveSourcesFailed.push(feed.source);
        }
      } catch {
        liveSourcesFailed.push(feed.source);
      } finally {
        clearTimeout(timeout);
      }
    })
  );

  const seenTitles = new Set<string>();
  const merged: GovUpdateItem[] = [];

  for (const item of [...liveItems, ...CURATED_REFERENCE_GUIDES]) {
    const key = item.title.toLowerCase().trim();
    if (!seenTitles.has(key)) {
      seenTitles.add(key);
      merged.push(item);
    }
  }

  merged.sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt));

  const financeLawAlerts = liveItems
    .filter((i) => i.isFinanceLawAlert)
    .map((i) => ({
      title: i.title,
      link: i.link,
      publishedAt: i.publishedAt,
      source: i.source,
    }));

  const data: GovUpdatesResponse = {
    fetchedAt: new Date().toISOString(),
    liveSourcesOk,
    liveSourcesFailed,
    financeLawAlerts,
    items: merged,
  };

  cache = { data, expiresAt: Date.now() + CACHE_TTL_MS };
  return data;
}
