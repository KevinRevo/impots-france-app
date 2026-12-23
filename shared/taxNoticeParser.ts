import { parseFrenchNumber } from './payslipParser.js';

export interface ParsedTaxNotice {
  incomeYear: number | null;
  rfr: number | null; // Revenu fiscal de référence
  revenuImposable: number | null; // Revenu imposable
  parts: number | null;
  pasRate: number | null; // Taux PAS personnalisé (%)
  perCeilingD1: number | null; // Plafond épargne retraite disponible (Déclarant 1)
  perCeilingD2: number | null; // Plafond épargne retraite disponible (Déclarant 2)
  impotNetReel: number | null; // Impôt sur le revenu net total
  pasPreleveReel: number | null; // Retenue à la source déjà prélevée
  soldeReel: number | null; // > 0 : reste à payer, < 0 : remboursement
  detectedFields: string[];
  warnings: string[];
}

function extractAmounts(line: string): number[] {
  const matches = line.match(/-?\d{1,3}(?:[\s\u00A0\u202F]\d{3})+|-?\d+(?:[,.]\d{1,2})?/g) ?? [];
  const nums: number[] = [];
  for (const m of matches) {
    const n = parseFrenchNumber(m);
    if (n !== null) nums.push(n);
  }
  return nums;
}

function extractLineOrNextAmounts(line: string, next: string, minVal = -Infinity): number[] {
  const onLine = extractAmounts(line).filter((n) => n >= minVal);
  if (onLine.length > 0) return onLine;
  return extractAmounts(next).filter((n) => n >= minVal);
}

/**
 * Analyse le texte d'un avis d'impôt sur le revenu français (PDF DGFiP)
 * pour en extraire : année, RFR, revenu imposable, parts, taux PAS, plafond PER,
 * impôt net réel, PAS déjà prélevé et solde réel (à payer ou remboursé).
 */
export function parseFrenchTaxNoticeText(rawText: string): ParsedTaxNotice {
  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.replace(/\s+/g, ' ').trim())
    .filter(Boolean);

  let incomeYear: number | null = null;
  let rfr: number | null = null;
  let revenuImposable: number | null = null;
  let parts: number | null = null;
  let pasRate: number | null = null;
  let perCeilingD1: number | null = null;
  let perCeilingD2: number | null = null;
  let impotNetReel: number | null = null;
  let pasPreleveReel: number | null = null;
  let soldeReel: number | null = null;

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
      const nums = extractLineOrNextAmounts(line, next, 100);
      if (nums.length > 0) {
        rfr = Math.round(nums[nums.length - 1]);
        detectedFields.push('Revenu fiscal de référence');
      }
    }

    if (
      revenuImposable === null &&
      /revenu\s+(?:net\s+)?imposable/i.test(line) &&
      !/fiscal\s+de\s+r[ée]f[ée]rence/i.test(line)
    ) {
      const nums = extractLineOrNextAmounts(line, next, 100);
      if (nums.length > 0) {
        revenuImposable = Math.round(nums[nums.length - 1]);
        detectedFields.push('Revenu imposable');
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
      impotNetReel === null &&
      /(?:total\s+de\s+l['’]imp[ôo]t\s+sur\s+le\s+revenu\s+net|imp[ôo]t\s+sur\s+le\s+revenu\s+net\s+total|imp[ôo]t\s+net\s+total|montant\s+de\s+votre\s+imp[ôo]t\s+net)/i.test(
        line
      )
    ) {
      const cleanLine = line.replace(/\b(?:en|pour|de)\s+20\d{2}\b/gi, '');
      const cleanNext = next.replace(/\b(?:en|pour|de)\s+20\d{2}\b/gi, '');
      const nums = extractLineOrNextAmounts(cleanLine, cleanNext).filter(
        (n) => Math.abs(n) < 5000000
      );
      if (nums.length > 0) {
        impotNetReel = Math.round(nums[nums.length - 1]);
        detectedFields.push('Impôt net réel');
      }
    }

    if (
      pasPreleveReel === null &&
      /(?:retenue\s+[àa]\s+la\s+source\s+(?:d[ée]j[àa]\s+)?pr[ée]lev[ée]e|pr[ée]l[èe]vement\s+[àa]\s+la\s+source\s+d[ée]j[àa]\s+pay[ée]|imp[ôo]t\s+d[ée]j[àa]\s+pr[ée]lev[ée])/i.test(
        line
      )
    ) {
      const cleanLine = line.replace(/\b(?:en|pour|de)\s+20\d{2}\b/gi, '');
      const cleanNext = next.replace(/\b(?:en|pour|de)\s+20\d{2}\b/gi, '');
      const nums = extractLineOrNextAmounts(cleanLine, cleanNext).filter(
        (n) => Math.abs(n) < 5000000
      );
      if (nums.length > 0) {
        pasPreleveReel = Math.abs(Math.round(nums[nums.length - 1]));
        detectedFields.push('PAS déjà prélevé');
      }
    }

    if (
      soldeReel === null &&
      /(?:somme\s+(?:qu['’]il\s+vous\s+)?reste\s+[àa]\s+payer|solde\s+d['’]imp[ôo]t\s+sur\s+le\s+revenu|montant\s+(?:de\s+votre\s+)?remboursement|somme\s+qui\s+vous\s+est\s+rembours[ée]e)/i.test(
        line
      )
    ) {
      const isRefundLine = /remboursement|rembours[ée]e/i.test(line);
      const cleanLine = line.replace(/\b(?:en|pour|de)\s+20\d{2}\b/gi, '');
      const cleanNext = next.replace(/\b(?:en|pour|de)\s+20\d{2}\b/gi, '');
      const nums = extractLineOrNextAmounts(cleanLine, cleanNext).filter(
        (n) => Math.abs(n) < 5000000
      );
      if (nums.length > 0) {
        const rawVal = Math.abs(Math.round(nums[nums.length - 1]));
        soldeReel = isRefundLine ? -rawVal : rawVal;
        detectedFields.push('Solde réel');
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

  // Si impôt net réel et PAS réel trouvés mais pas solde, on peut le déduire
  if (soldeReel === null && impotNetReel !== null && pasPreleveReel !== null) {
    soldeReel = impotNetReel - pasPreleveReel;
  }

  if (detectedFields.length === 0) {
    warnings.push(
      'Aucune donnée standard n’a pu être extraite de cet avis d’impôt (PDF scanné ou format inhabituel).'
    );
  }

  return {
    incomeYear,
    rfr,
    revenuImposable,
    parts,
    pasRate,
    perCeilingD1,
    perCeilingD2,
    impotNetReel,
    pasPreleveReel,
    soldeReel,
    detectedFields,
    warnings,
  };
}
