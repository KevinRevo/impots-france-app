import type { PayslipEntry } from './taxEngine.js';

export interface ParsedPayslipResult {
  entry: PayslipEntry;
  confidence: 'high' | 'medium' | 'low';
  warnings: string[];
  detectedFields: string[];
  rawTextPreview?: string;
}

const FRENCH_MONTHS: Record<string, number> = {
  janvier: 1,
  janv: 1,
  fevrier: 2,
  février: 2,
  fev: 2,
  fév: 2,
  mars: 3,
  avril: 4,
  avr: 4,
  mai: 5,
  juin: 6,
  juillet: 7,
  juil: 7,
  aout: 8,
  août: 8,
  septembre: 9,
  sept: 9,
  octobre: 10,
  oct: 10,
  novembre: 11,
  nov: 11,
  decembre: 12,
  décembre: 12,
  dec: 12,
  déc: 12,
};

const MONTH_NAMES_FR = [
  'Janvier',
  'Février',
  'Mars',
  'Avril',
  'Mai',
  'Juin',
  'Juillet',
  'Août',
  'Septembre',
  'Octobre',
  'Novembre',
  'Décembre',
];

function generateId(): string {
  if (typeof globalThis.crypto?.randomUUID === 'function') {
    return globalThis.crypto.randomUUID();
  }
  return `ps-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

/**
 * Parse un montant au format français (ex: "3 245,67", "3.245,67", "-189,50", "3245.67")
 */
export function parseFrenchNumber(raw: string): number | null {
  if (!raw) return null;
  let cleaned = raw.replace(/[\u00A0\u202F\s€]/g, '').trim();
  if (!cleaned) return null;

  if (cleaned.includes(',')) {
    cleaned = cleaned.replace(/\./g, '').replace(',', '.');
  }

  const num = Number(cleaned);
  if (!Number.isFinite(num)) return null;
  return Math.round(num * 100) / 100;
}

function extractAmountsFromLine(line: string): number[] {
  // 1. Format décimal classique avec virgule ou point (ex: "3 245,67", "341,21-")
  const standardRegex = /-?(?:\d{1,3}(?:[\s\u00A0\u202F]\d{3})+|\d+)[,.]\d{2}-?/g;
  const standardMatches = line.match(standardRegex) ?? [];
  if (standardMatches.length > 0) {
    const results: number[] = [];
    for (const m of standardMatches) {
      const isTrailingNeg = m.endsWith('-');
      const val = parseFrenchNumber(isTrailingNeg ? `-${m.slice(0, -1)}` : m);
      if (val !== null) results.push(val);
    }
    return results;
  }

  // 2. Format à colonnes séparées euros / centimes sans virgule (ex: ADP "3312 72  50838 04" ou "341 21  5236 31")
  // Les milliers français ont toujours 3 chiffres ; une paire "entier + espace + 2 chiffres" représente des euros et centimes.
  const splitColRegex = /(?<!\d)(-?\d{1,7})[\s\u00A0\u202F]+(\d{2})(-?)(?!\d)/g;
  const splitResults: number[] = [];
  let match: RegExpExecArray | null;
  while ((match = splitColRegex.exec(line)) !== null) {
    const euros = match[1];
    const cents = match[2];
    const trailingNeg = match[3] === '-';
    const combined = `${trailingNeg && !euros.startsWith('-') ? '-' : ''}${euros}.${cents}`;
    const num = Number(combined);
    if (Number.isFinite(num)) {
      splitResults.push(Math.round(num * 100) / 100);
    }
  }
  return splitResults;
}

function detectPeriod(text: string, fileName?: string): { month: number; year: number } {
  const head = text.slice(0, 2000);
  const monthNamesPattern = Object.keys(FRENCH_MONTHS).join('|');

  // 1. Priorité absolue : "PERIODE D'EMPLOI" ou "DATE DE PAIEMENT" avec nom de mois (évite la grille de présence du mois précédent sur ADP)
  const priorityMonthRegex = new RegExp(
    `(?:p[ée]riode\\s+d['’]emploi|date\\s+de\\s+paiement|mois\\s+de\\s+paie)[^\\n]{0,40}?\\b(${monthNamesPattern})\\.?\\s*(20\\d{2})\\b`,
    'i'
  );
  const priorityMatch = head.match(priorityMonthRegex);
  if (priorityMatch) {
    const m = FRENCH_MONTHS[priorityMatch[1].toLowerCase()];
    const y = Number(priorityMatch[2]);
    if (m) return { month: m, year: y };
  }

  // 2. Nom du mois en français + année (ex: "01 AVRIL 2026", "Décembre 2025")
  const monthNameRegex = new RegExp(`\\b(${monthNamesPattern})\\.?\\s*(20\\d{2})\\b`, 'i');
  const monthNameMatch = head.match(monthNameRegex);
  if (monthNameMatch) {
    const m = FRENCH_MONTHS[monthNameMatch[1].toLowerCase()];
    const y = Number(monthNameMatch[2]);
    if (m) return { month: m, year: y };
  }

  // 3. Plage de dates explicite de paie (en ignorant "INFORMATIONS JOURNALIERES")
  const dateRangeMatch = head.match(
    /(?:p[ée]riode|mois|paie)[^\n]{0,40}?\b\d{2}[/-](\d{2})[/-](20\d{2})\b/i
  );
  if (dateRangeMatch) {
    const m = Number(dateRangeMatch[1]);
    const y = Number(dateRangeMatch[2]);
    if (m >= 1 && m <= 12) return { month: m, year: y };
  }

  // 4. Nom de fichier type "Payslip_2026-04-29.pdf" ou "2026-03" ou "03-2026"
  if (fileName) {
    const isoFile = fileName.match(/(20\d{2})[_-]?(\d{2})/);
    if (isoFile) {
      const y = Number(isoFile[1]);
      const m = Number(isoFile[2]);
      if (m >= 1 && m <= 12) return { month: m, year: y };
    }
    const frFile = fileName.match(/(\d{2})[_-](20\d{2})/);
    if (frFile) {
      const m = Number(frFile[1]);
      const y = Number(frFile[2]);
      if (m >= 1 && m <= 12) return { month: m, year: y };
    }
  }

  const now = new Date();
  return { month: now.getMonth() + 1, year: now.getFullYear() };
}

/**
 * Analyse le texte brut d'une fiche de paie française (bulletin clarifié)
 */
export function parseFrenchPayslipText(
  rawText: string,
  options: { declarant?: 1 | 2; fileName?: string } = {}
): ParsedPayslipResult {
  const declarant = options.declarant ?? 1;
  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.replace(/\s+/g, ' ').trim())
    .filter(Boolean);

  const { month, year } = detectPeriod(rawText, options.fileName);

  let grossSalary = 0;
  let netImposable = 0;
  let cumulNetImposable: number | null = null;
  let pasWithheld = 0;
  let cumulPasWithheld: number | null = null;
  let pasRate: number | null = null;
  let netPaid = 0;
  let exemptOvertime = 0;

  const detectedFields: string[] = [];
  const warnings: string[] = [];

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const nextLine = lines[i + 1] ?? '';
    const amounts = extractAmountsFromLine(line);
    const combinedAmounts = amounts.length > 0 ? amounts : extractAmountsFromLine(nextLine);

    if (
      grossSalary === 0 &&
      /(?:total\s+brut|salaire\s+brut|r[ée]mun[ée]ration\s+brute|brut\s+mensuel)/i.test(line) &&
      !/cumul/i.test(line)
    ) {
      if (combinedAmounts.length > 0) {
        grossSalary = Math.abs(combinedAmounts[0]);
        detectedFields.push('Salaire brut');
      }
    }

    if (
      cumulNetImposable === null &&
      /cumul[^\n]{0,25}net\s+(?:imposable|fiscal)/i.test(line)
    ) {
      if (combinedAmounts.length > 0) {
        cumulNetImposable = Math.abs(combinedAmounts[combinedAmounts.length - 1]);
        detectedFields.push('Cumul net imposable');
      }
    }

    if (
      netImposable === 0 &&
      /(?:montant\s+)?net\s+(?:imposable|fiscal)|revenu\s+net\s+imposable|base\s+net(?:te)?\s+imposable/i.test(
        line
      ) &&
      !/net\s+social/i.test(line) &&
      !/cumul/i.test(line)
    ) {
      if (combinedAmounts.length >= 2) {
        const first = Math.abs(combinedAmounts[0]);
        const second = Math.abs(combinedAmounts[1]);
        if (second >= first) {
          netImposable = first;
          if (cumulNetImposable === null && second > first * 1.1) {
            cumulNetImposable = second;
            detectedFields.push('Cumul net imposable');
          }
        } else {
          netImposable = first;
        }
        detectedFields.push('Net imposable');
      } else if (combinedAmounts.length === 1) {
        netImposable = Math.abs(combinedAmounts[0]);
        detectedFields.push('Net imposable');
      }
    }

    if (
      cumulPasWithheld === null &&
      /cumul[^\n]{0,30}(?:imp[ôo]t\s+sur\s+le\s+revenu|pr[ée]l[èe]vement\s+[àa]\s+la\s+source|\bPAS\b)/i.test(
        line
      )
    ) {
      if (combinedAmounts.length > 0) {
        cumulPasWithheld = Math.abs(combinedAmounts[combinedAmounts.length - 1]);
        detectedFields.push('Cumul PAS');
      }
    }

    if (
      /(?:imp[ôo]t\s+sur\s+le\s+revenu\s+pr[ée]lev[ée]|pr[ée]l[èe]vement\s+[àa]\s+la\s+source|retenue\s+PAS|imp[ôo]t\s+sur\s+le\s+revenu\s+PAS|montant\s+PAS)/i.test(
        line
      ) &&
      !/avant\s+imp[ôo]t/i.test(line) &&
      !/cumul/i.test(line)
    ) {
      const rateMatch = line.match(/(\d{1,2}[,.]\d{1,2})\s*%/);
      if (rateMatch && pasRate === null) {
        pasRate = parseFrenchNumber(rateMatch[1]);
        if (pasRate !== null) detectedFields.push('Taux PAS');
      }

      // Format compact ADP sans virgule : "IMPOT SUR LE REVENU PRELEVE 331272 10300 34121-"
      // Ici 331272 = base en centimes (3312,72 €), 10300 = taux en millièmes de % (10,300 %), 34121- = montant (-341,21 €)
      if (combinedAmounts.length === 0) {
        const adpCompact = line.match(/(\d{4,8})\s+(\d{3,5})\s+(\d{2,7})-?\b/);
        if (adpCompact) {
          const baseCents = Number(adpCompact[1]) / 100;
          const rateMilli = Number(adpCompact[2]) / 1000;
          const amountCents = Number(adpCompact[3]) / 100;
          if (rateMilli >= 0 && rateMilli <= 45 && pasRate === null) {
            pasRate = Math.round(rateMilli * 100) / 100;
            detectedFields.push('Taux PAS');
          }
          if (pasWithheld === 0 && amountCents > 0) {
            pasWithheld = Math.round(amountCents * 100) / 100;
            detectedFields.push('PAS prélevé');
          }
          if (netImposable === 0 && baseCents > 100) {
            netImposable = Math.round(baseCents * 100) / 100;
            detectedFields.push('Net imposable');
          }
        }
      }

      if (pasWithheld === 0 && combinedAmounts.length > 0) {
        if (combinedAmounts.length >= 3) {
          const candidateRate = combinedAmounts[1];
          if (pasRate === null && candidateRate >= 0 && candidateRate <= 45) {
            pasRate = candidateRate;
            detectedFields.push('Taux PAS');
          }
          pasWithheld = Math.abs(combinedAmounts[2]);
          if (combinedAmounts.length >= 4 && cumulPasWithheld === null) {
            const fourth = Math.abs(combinedAmounts[3]);
            if (fourth >= pasWithheld) {
              cumulPasWithheld = fourth;
              detectedFields.push('Cumul PAS');
            }
          }
        } else if (combinedAmounts.length === 2) {
          const a = Math.abs(combinedAmounts[0]);
          const b = Math.abs(combinedAmounts[1]);
          if (pasRate !== null && Math.abs(a - pasRate) < 0.01) {
            pasWithheld = b;
          } else if (netImposable > 0 && Math.abs(a - netImposable) < 5) {
            pasWithheld = b;
          } else if (a <= 45 && b > a && pasRate === null) {
            pasRate = a;
            pasWithheld = b;
          } else if (b > a * 1.15 && cumulPasWithheld === null) {
            pasWithheld = a;
            cumulPasWithheld = b;
            detectedFields.push('Cumul PAS');
          } else {
            pasWithheld = b;
          }
        } else {
          pasWithheld = Math.abs(combinedAmounts[0]);
        }
        detectedFields.push('PAS prélevé');
      }
    }

    if (
      pasRate === null &&
      /taux\s+(?:personnalis[ée]|non\s+personnalis[ée]|neutre|PAS)/i.test(line)
    ) {
      const rateMatch = line.match(/(\d{1,2}[,.]\d{1,2})\s*%?/);
      if (rateMatch) {
        const parsedRate = parseFrenchNumber(rateMatch[1]);
        if (parsedRate !== null && parsedRate >= 0 && parsedRate <= 45) {
          pasRate = parsedRate;
          detectedFields.push('Taux PAS');
        }
      }
    }

    if (
      netPaid === 0 &&
      /(?:net\s+pay[ée]\s+en\s+euros|net\s+[àa]\s+payer\s+au\s+salari[ée]|net\s+[àa]\s+payer\s+en\s+euros|montant\s+net\s+vers[ée])/i.test(
        line
      ) &&
      !/avant\s+imp[ôo]t/i.test(line)
    ) {
      if (combinedAmounts.length > 0) {
        netPaid = Math.abs(combinedAmounts[combinedAmounts.length - 1]);
        detectedFields.push('Net payé');
      }
    }

    if (
      exemptOvertime === 0 &&
      /(?:heures?\s+supp?(?:l[ée]mentaires?)?\s+exon[ée]r[ée]es?|HS\s+exon[ée]r[ée]es?)/i.test(
        line
      )
    ) {
      if (combinedAmounts.length > 0) {
        exemptOvertime = Math.abs(combinedAmounts[combinedAmounts.length - 1]);
        detectedFields.push('Heures sup exonérées');
      }
    }
  }

  if (pasWithheld === 0 && pasRate !== null && pasRate > 0 && netImposable > 0) {
    pasWithheld = Math.round(netImposable * (pasRate / 100) * 100) / 100;
    warnings.push(
      `Le montant du prélèvement à la source a été estimé à partir du taux PAS (${pasRate} %) et du net imposable.`
    );
  }

  if (netImposable === 0) {
    warnings.push(
      'Le « Net imposable » n’a pas pu être détecté automatiquement (PDF scanné ou mise en page atypique). Veuillez le saisir ou le vérifier dans le tableau.'
    );
  }

  if (pasWithheld === 0 && netImposable > 1500) {
    warnings.push(
      'Aucun montant de prélèvement à la source (PAS) détecté : vérifiez si votre taux était à 0 % ou renseignez-le manuellement.'
    );
  }

  const confidence: 'high' | 'medium' | 'low' =
    netImposable > 0 && (pasWithheld > 0 || pasRate !== null)
      ? 'high'
      : netImposable > 0
      ? 'medium'
      : 'low';

  const label = `${MONTH_NAMES_FR[month - 1] ?? `Mois ${month}`} ${year}`;

  return {
    entry: {
      id: generateId(),
      declarant,
      month,
      year,
      label,
      grossSalary,
      netImposable,
      cumulNetImposable,
      pasWithheld,
      cumulPasWithheld,
      pasRate,
      netPaid,
      exemptOvertime,
      source: 'pdf',
      fileName: options.fileName,
    },
    confidence,
    warnings,
    detectedFields: Array.from(new Set(detectedFields)),
    rawTextPreview: rawText.slice(0, 3500),
  };
}
