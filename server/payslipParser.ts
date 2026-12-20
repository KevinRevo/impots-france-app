import crypto from 'node:crypto';
import type { PayslipEntry } from '../shared/taxEngine.js';

export interface ParsedPayslipResult {
  entry: PayslipEntry;
  confidence: 'high' | 'medium' | 'low';
  warnings: string[];
  detectedFields: string[];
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

/**
 * Parse un montant au format français (ex: "3 245,67", "3.245,67", "-189,50", "3245.67")
 */
export function parseFrenchNumber(raw: string): number | null {
  if (!raw) return null;
  let cleaned = raw.replace(/[\u00A0\u202F\s€]/g, '').trim();
  if (!cleaned) return null;

  // Format français avec virgule décimale : "3.245,67" ou "3245,67"
  if (cleaned.includes(',')) {
    cleaned = cleaned.replace(/\./g, '').replace(',', '.');
  }

  const num = Number(cleaned);
  if (!Number.isFinite(num)) return null;
  return Math.round(num * 100) / 100;
}

/**
 * Extrait tous les montants plausibles d'une ligne de bulletin de paie
 */
function extractAmountsFromLine(line: string): number[] {
  const regex = /-?(?:\d{1,3}(?:[\s\u00A0\u202F]\d{3})+|\d+)[,.]\d{2}/g;
  const matches = line.match(regex) ?? [];
  const results: number[] = [];
  for (const m of matches) {
    const val = parseFrenchNumber(m);
    if (val !== null) results.push(val);
  }
  return results;
}

function detectPeriod(text: string, fileName?: string): { month: number; year: number } {
  const combined = `${text.slice(0, 1500)}\n${fileName ?? ''}`;

  // 1. "Période : 01/12/2025 au 31/12/2025" ou "Du 01/03/2026 au 31/03/2026"
  const dateRangeMatch = combined.match(
    /(?:p[ée]riode|du|mois|paie)[^\n]{0,40}?\b\d{2}[/-](\d{2})[/-](20\d{2})\b/i
  );
  if (dateRangeMatch) {
    const m = Number(dateRangeMatch[1]);
    const y = Number(dateRangeMatch[2]);
    if (m >= 1 && m <= 12) return { month: m, year: y };
  }

  // 2. Nom du mois en français + année (ex: "Décembre 2025", "mars 2026")
  const monthNamesPattern = Object.keys(FRENCH_MONTHS).join('|');
  const monthNameRegex = new RegExp(`\\b(${monthNamesPattern})\\.?\\s*(20\\d{2})\\b`, 'i');
  const monthNameMatch = combined.match(monthNameRegex);
  if (monthNameMatch) {
    const key = monthNameMatch[1].toLowerCase();
    const m = FRENCH_MONTHS[key];
    const y = Number(monthNameMatch[2]);
    if (m) return { month: m, year: y };
  }

  // 3. Nom de fichier type "2026-03" ou "03-2026" ou "202603"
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

    // 1. Salaire brut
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

    // 2. Cumul net imposable explicite
    if (
      cumulNetImposable === null &&
      /cumul[^\n]{0,25}net\s+(?:imposable|fiscal)/i.test(line)
    ) {
      if (combinedAmounts.length > 0) {
        cumulNetImposable = Math.abs(combinedAmounts[combinedAmounts.length - 1]);
        detectedFields.push('Cumul net imposable');
      }
    }

    // 3. Net imposable (ligne mensuelle ou ligne "Mois | Cumul")
    if (
      netImposable === 0 &&
      /(?:montant\s+)?net\s+(?:imposable|fiscal)|revenu\s+net\s+imposable/i.test(line) &&
      !/cumul/i.test(line)
    ) {
      if (combinedAmounts.length >= 2) {
        // Souvent sur les bulletins français : [Net imposable du mois, Cumul annuel]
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

    // 4. Cumul PAS explicite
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

    // 5. Prélèvement à la source (PAS) + taux PAS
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

      if (pasWithheld === 0 && combinedAmounts.length > 0) {
        // Sur une ligne PAS clarifiée : "Base (ex 2800,00) | Taux (ex 7,50) | Montant (ex 210,00)"
        // Si 3 nombres et le premier est proche du net imposable, le montant est le dernier !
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
          // Soit [Base, Montant], soit [Taux, Montant], soit [Montant, Cumul]
          const a = Math.abs(combinedAmounts[0]);
          const b = Math.abs(combinedAmounts[1]);
          if (netImposable > 0 && Math.abs(a - netImposable) < 5) {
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

    // 6. Taux PAS seul sur une ligne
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

    // 7. Net payé au salarié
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

    // 8. Heures supplémentaires exonérées d'IR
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

  // Cohérence : si PAS prélevé non trouvé mais taux PAS + net imposable trouvés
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
      id: crypto.randomUUID(),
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
  };
}
