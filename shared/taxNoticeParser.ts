import { parseFrenchNumber } from './payslipParser.js';

export interface ParsedTaxNotice {
  incomeYear: number | null;
  rfr: number | null; // Revenu fiscal de référence
  parts: number | null;
  pasRate: number | null; // Taux PAS personnalisé (%)
  perCeilingD1: number | null; // Plafond épargne retraite disponible (Déclarant 1)
  perCeilingD2: number | null; // Plafond épargne retraite disponible (Déclarant 2)
  detectedFields: string[];
  warnings: string[];
}

function extractAmounts(line: string): number[] {
  const matches = line.match(/\d{1,3}(?:[\s\u00A0\u202F]\d{3})+|\d+(?:[,.]\d{1,2})?/g) ?? [];
  const nums: number[] = [];
  for (const m of matches) {
    const n = parseFrenchNumber(m);
    if (n !== null) nums.push(n);
  }
  return nums;
}

/**
 * Analyse le texte d'un avis d'impôt sur le revenu français (PDF DGFiP)
 * pour en extraire : RFR, nombre de parts, taux PAS et plafond PER disponible.
 */
export function parseFrenchTaxNoticeText(rawText: string): ParsedTaxNotice {
  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.replace(/\s+/g, ' ').trim())
    .filter(Boolean);

  let incomeYear: number | null = null;
  let rfr: number | null = null;
  let parts: number | null = null;
  let pasRate: number | null = null;
  let perCeilingD1: number | null = null;
  let perCeilingD2: number | null = null;

  const detectedFields: string[] = [];
  const warnings: string[] = [];

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const next = lines[i + 1] ?? '';

    if (incomeYear === null) {
      const m = line.match(/revenus\s+(?:de\s+l'ann[ée]e\s+)?(20\d{2})/i);
      if (m) {
        incomeYear = Number(m[1]);
        detectedFields.push(`Année des revenus (${incomeYear})`);
      }
    }

    if (rfr === null && /revenu\s+fiscal\s+de\s+r[ée]f[ée]rence/i.test(line)) {
      const nums = extractAmounts(`${line} ${next}`).filter((n) => n >= 100);
      if (nums.length > 0) {
        rfr = Math.round(nums[nums.length - 1]);
        detectedFields.push('Revenu fiscal de référence');
      }
    }

    if (parts === null && /nombre\s+de\s+parts/i.test(line)) {
      const m = `${line} ${next}`.match(/\b(\d(?:[,.]\d{1,2})?)\b/);
      if (m) {
        const val = parseFrenchNumber(m[1]);
        if (val !== null && val >= 1 && val <= 15) {
          parts = val;
          detectedFields.push('Nombre de parts');
        }
      }
    }

    if (
      pasRate === null &&
      /taux\s+(?:de\s+pr[ée]l[èe]vement\s+[àa]\s+la\s+source|personnalis[ée]|du\s+foyer)/i.test(
        line
      )
    ) {
      const m = `${line} ${next}`.match(/(\d{1,2}[,.]\d{1,2})\s*%/);
      if (m) {
        const val = parseFrenchNumber(m[1]);
        if (val !== null && val >= 0 && val <= 45) {
          pasRate = val;
          detectedFields.push('Taux PAS');
        }
      }
    }

    if (
      perCeilingD1 === null &&
      /plafond\s+(?:total\s+)?(?:pour\s+les\s+cotisations\s+vers[ée]es|disponible|d['’][ée]pargne\s+retraite)/i.test(
        line
      )
    ) {
      const cleanedLine = `${line} ${next}`.replace(/\b(?:en|pour|au\s+titre\s+de)\s+20\d{2}\b/gi, '');
      const nums = extractAmounts(cleanedLine).filter((n) => n >= 500 && n <= 150000);
      if (nums.length >= 2) {
        perCeilingD1 = Math.round(nums[0]);
        perCeilingD2 = Math.round(nums[1]);
        detectedFields.push('Plafonds PER (D1 & D2)');
      } else if (nums.length === 1) {
        perCeilingD1 = Math.round(nums[0]);
        detectedFields.push('Plafond PER');
      }
    }
  }

  if (detectedFields.length === 0) {
    warnings.push(
      'Aucune donnée standard n’a pu être extraite de cet avis d’impôt (PDF scanné ou format inhabituel).'
    );
  }

  return {
    incomeYear,
    rfr,
    parts,
    pasRate,
    perCeilingD1,
    perCeilingD2,
    detectedFields,
    warnings,
  };
}
