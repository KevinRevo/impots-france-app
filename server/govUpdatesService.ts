export interface GovUpdateItem {
  id: string;
  title: string;
  link: string;
  publishedAt: string;
  summary: string;
  source: 'service-public.gouv.fr' | 'economie.gouv.fr' | 'impots.gouv.fr';
  isTaxRelevant: boolean;
  tags: string[];
}

export interface GovUpdatesResponse {
  fetchedAt: string;
  liveSourcesOk: string[];
  liveSourcesFailed: string[];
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

// Notices officielles de référence 2026 (toujours disponibles même hors ligne)
const CURATED_OFFICIAL_2026_UPDATES: GovUpdateItem[] = [
  {
    id: 'official-lf2026-bareme',
    title: 'Loi de Finances 2026 : revalorisation de +0,9 % du barème de l’impôt sur le revenu',
    link: 'https://www.service-public.gouv.fr/particuliers/vosdroits/F1419',
    publishedAt: '2026-02-15T09:00:00.000Z',
    summary:
      'Les tranches du barème progressif sont relevées de 0,9 % (11 600 €, 29 579 €, 84 577 €, 181 917 €), ainsi que les plafonds du quotient familial (1 807 € par demi-part) et de la décote.',
    source: 'service-public.gouv.fr',
    isTaxRelevant: true,
    tags: ['Barème 2026', 'Loi de Finances'],
  },
  {
    id: 'official-lf2026-coluche',
    title: 'Dons « Coluche » (case 7UD) : plafond de réduction à 75 % porté à 2 000 €',
    link: 'https://www.economie.gouv.fr/particuliers/impot-sur-le-revenu',
    publishedAt: '2026-02-18T10:00:00.000Z',
    summary:
      'La loi de finances 2026 double le plafond des dons aux organismes venant en aide aux personnes en difficulté (75 % jusqu’à 2 000 €, puis 66 % au-delà).',
    source: 'economie.gouv.fr',
    isTaxRelevant: true,
    tags: ['Réduction d’impôt', 'Case 7UD'],
  },
  {
    id: 'official-lf2026-pas-couple',
    title: 'Prélèvement à la source : taux individualisé par défaut pour les couples mariés ou pacsés',
    link: 'https://www.impots.gouv.fr/particulier/le-prelevement-la-source',
    publishedAt: '2026-01-10T08:30:00.000Z',
    summary:
      'Le taux individualisé s’applique par défaut aux couples afin de mieux répartir le prélèvement selon les revenus de chaque conjoint. L’option pour le taux du foyer reste accessible sur impots.gouv.fr.',
    source: 'impots.gouv.fr',
    isTaxRelevant: true,
    tags: ['Prélèvement à la source', 'Couples'],
  },
  {
    id: 'official-lf2026-abattement10',
    title: 'Abattement forfaitaire de 10 % : plancher à 509 € et plafond à 14 555 € pour les salariés',
    link: 'https://www.service-public.gouv.fr/particuliers/vosdroits/F1989',
    publishedAt: '2026-03-01T08:00:00.000Z',
    summary:
      'Les salariés bénéficient automatiquement de la déduction de 10 % (509 € min / 14 555 € max) sauf option pour les frais réels (case 1AK / 1BK). L’abattement de 10 % des retraités est maintenu.',
    source: 'service-public.gouv.fr',
    isTaxRelevant: true,
    tags: ['Frais professionnels', '10 % / Frais réels'],
  },
  {
    id: 'official-lf2026-cdhr',
    title: 'Reconduction de la Contribution Différentielle sur les Hauts Revenus (CDHR)',
    link: 'https://www.economie.gouv.fr/particuliers',
    publishedAt: '2026-02-20T11:00:00.000Z',
    summary:
      'Les foyers dont le RFR dépasse 250 000 € (célibataire) ou 500 000 € (couple) restent soumis à un taux minimal d’imposition de 20 %.',
    source: 'economie.gouv.fr',
    isTaxRelevant: true,
    tags: ['Hauts revenus', 'CDHR'],
  },
];

let cache: { data: GovUpdatesResponse; expiresAt: number } | null = null;
const CACHE_TTL_MS = 30 * 60 * 1000; // 30 minutes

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

  if (isTaxRelevant && tags.length === 0) {
    tags.push('Fiscalité');
  }

  return { isTaxRelevant, tags };
}

function parseRssXml(xml: string, source: GovUpdateItem['source']): GovUpdateItem[] {
  const items: GovUpdateItem[] = [];
  const itemMatches = xml.match(/<item\b[\s\S]*?<\/item>/gi) ?? [];

  for (const block of itemMatches.slice(0, 35)) {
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

    const { isTaxRelevant, tags } = classifyTaxRelevance(title, summary);
    items.push({
      id: `${source}-${Buffer.from(link).toString('base64').slice(0, 16)}`,
      title,
      link,
      publishedAt,
      summary: summary.slice(0, 320),
      source,
      isTaxRelevant,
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
      const timeout = setTimeout(() => controller.abort(), 7000);
      try {
        const res = await fetch(feed.url, {
          signal: controller.signal,
          headers: {
            'User-Agent': 'ImpotsFrance-App/1.0 (+https://service-public.gouv.fr)',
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

  // Combiner flux temps réel + notices de référence LF 2026 (sans doublon par titre)
  const seenTitles = new Set<string>();
  const merged: GovUpdateItem[] = [];

  for (const item of [...liveItems, ...CURATED_OFFICIAL_2026_UPDATES]) {
    const key = item.title.toLowerCase().trim();
    if (!seenTitles.has(key)) {
      seenTitles.add(key);
      merged.push(item);
    }
  }

  merged.sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt));

  const data: GovUpdatesResponse = {
    fetchedAt: new Date().toISOString(),
    liveSourcesOk,
    liveSourcesFailed,
    items: merged,
  };

  cache = { data, expiresAt: Date.now() + CACHE_TTL_MS };
  return data;
}
