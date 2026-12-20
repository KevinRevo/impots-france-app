export interface TaxBracket {
  min: number;
  max: number | null; // null = infinity
  rate: number; // e.g., 0.11 for 11%
}

export interface MileageBracket {
  maxKm: number | null;
  factor: number;
  fixed: number;
}

export interface FiscalRules {
  id: string;
  label: string;
  incomeYear: number;
  declarationYear: number;
  legalSource: string;
  lastUpdated: string;
  brackets: TaxBracket[];
  abattement10: {
    rate: number;
    minPerPerson: number;
    maxPerPerson: number;
  };
  quotientFamilial: {
    capPerHalfPart: number;
    singleParentFirstFullPartCap: number;
  };
  decote: {
    singleThreshold: number;
    singleBase: number;
    coupleThreshold: number;
    coupleBase: number;
    rate: number;
  };
  creditsAndReductions: {
    colucheRate: number;
    colucheCap: number;
    generalDonationRate: number;
    generalDonationIncomeCapRate: number;
    homeEmploymentRate: number;
    homeEmploymentBaseCap: number;
    homeEmploymentExtraPerChild: number;
    homeEmploymentMaxCap: number;
    childcareRate: number;
    childcareCapPerChild: number;
    unionDuesRate: number;
    schoolCollege: number;
    schoolLycee: number;
    schoolSuperieur: number;
    globalNichesCap: number;
  };
  exemptOvertimeCap: number;
  collectionThreshold: number; // Seuil de mise en recouvrement (61 €)
  installmentThreshold: number; // Seuil d'étalement en 4 fois (300 €)
  cehr: {
    singleBand1: number;
    singleBand2: number;
    coupleBand1: number;
    coupleBand2: number;
    rate1: number;
    rate2: number;
  };
  cdhr: {
    enabled: boolean;
    singleThreshold: number;
    coupleThreshold: number;
    minEffectiveRate: number;
  };
  mileageScaleCar: Record<number, MileageBracket[]>; // keys: 3, 4, 5, 6, 7
  electricVehicleBonusRate: number;
  keyChanges: {
    title: string;
    detail: string;
    impactCase?: string;
    category: 'bareme' | 'abattement' | 'reduction' | 'hauts-revenus' | 'declaration';
  }[];
}

/**
 * Paramètres fiscaux officiels — Loi de Finances 2026
 * Barème applicable aux revenus 2025 déclarés en 2026 (et base de projection 2026 -> 2027)
 * Sources : service-public.gouv.fr, economie.gouv.fr, impots.gouv.fr (CGI)
 */
export const OFFICIAL_FISCAL_RULES_2026: FiscalRules = {
  id: 'lf-2026-fr',
  label: 'Loi de Finances 2026 (Barème 2026 — Revenus 2025 / Projection 2026)',
  incomeYear: 2025,
  declarationYear: 2026,
  legalSource: 'Code Général des Impôts — Loi de Finances 2026 (revalorisation +0,9 %)',
  lastUpdated: '2026-02-15',
  brackets: [
    { min: 0, max: 11600, rate: 0 },
    { min: 11600, max: 29579, rate: 0.11 },
    { min: 29579, max: 84577, rate: 0.30 },
    { min: 84577, max: 181917, rate: 0.41 },
    { min: 181917, max: null, rate: 0.45 },
  ],
  abattement10: {
    rate: 0.10,
    minPerPerson: 509,
    maxPerPerson: 14555,
  },
  quotientFamilial: {
    capPerHalfPart: 1807,
    singleParentFirstFullPartCap: 4262,
  },
  decote: {
    singleThreshold: 1982,
    singleBase: 897,
    coupleThreshold: 3277,
    coupleBase: 1483,
    rate: 0.4525,
  },
  creditsAndReductions: {
    colucheRate: 0.75,
    colucheCap: 2000, // Doublé par la Loi de Finances 2026
    generalDonationRate: 0.66,
    generalDonationIncomeCapRate: 0.20,
    homeEmploymentRate: 0.50,
    homeEmploymentBaseCap: 12000,
    homeEmploymentExtraPerChild: 1500,
    homeEmploymentMaxCap: 15000,
    childcareRate: 0.50,
    childcareCapPerChild: 3500,
    unionDuesRate: 0.66,
    schoolCollege: 61,
    schoolLycee: 153,
    schoolSuperieur: 183,
    globalNichesCap: 10000,
  },
  exemptOvertimeCap: 7500,
  collectionThreshold: 61,
  installmentThreshold: 300,
  cehr: {
    singleBand1: 250000,
    singleBand2: 500000,
    coupleBand1: 500000,
    coupleBand2: 1000000,
    rate1: 0.03,
    rate2: 0.04,
  },
  cdhr: {
    enabled: true,
    singleThreshold: 250000,
    coupleThreshold: 500000,
    minEffectiveRate: 0.20,
  },
  mileageScaleCar: {
    3: [
      { maxKm: 5000, factor: 0.529, fixed: 0 },
      { maxKm: 20000, factor: 0.316, fixed: 1065 },
      { maxKm: null, factor: 0.370, fixed: 0 },
    ],
    4: [
      { maxKm: 5000, factor: 0.606, fixed: 0 },
      { maxKm: 20000, factor: 0.340, fixed: 1330 },
      { maxKm: null, factor: 0.407, fixed: 0 },
    ],
    5: [
      { maxKm: 5000, factor: 0.636, fixed: 0 },
      { maxKm: 20000, factor: 0.357, fixed: 1395 },
      { maxKm: null, factor: 0.427, fixed: 0 },
    ],
    6: [
      { maxKm: 5000, factor: 0.665, fixed: 0 },
      { maxKm: 20000, factor: 0.374, fixed: 1457 },
      { maxKm: null, factor: 0.447, fixed: 0 },
    ],
    7: [
      { maxKm: 5000, factor: 0.697, fixed: 0 },
      { maxKm: 20000, factor: 0.394, fixed: 1515 },
      { maxKm: null, factor: 0.470, fixed: 0 },
    ],
  },
  electricVehicleBonusRate: 0.20,
  keyChanges: [
    {
      title: 'Revalorisation du barème progressif (+0,9 %)',
      detail:
        "Toutes les tranches du barème sont relevées de 0,9 % : seuil d'entrée à 11 600 € (11 %), 29 579 € (30 %), 84 577 € (41 %) et 181 917 € (45 %).",
      impactCase: 'Calcul automatique',
      category: 'bareme',
    },
    {
      title: 'Plafonds de la décote et du quotient familial actualisés',
      detail:
        'Plafond par demi-part porté à 1 807 € (4 262 € pour parent isolé case T). Décote applicable sous 1 982 € d’impôt brut (célibataire) ou 3 277 € (couple).',
      impactCase: 'Case T / Parts',
      category: 'bareme',
    },
    {
      title: 'Maintien de l’abattement de 10 % (salaires & retraites)',
      detail:
        'Pour les salariés, la déduction forfaitaire de 10 % est comprise entre 509 € (plancher) et 14 555 € (plafond) par déclarant. L’abattement de 10 % des retraités est maintenu.',
      impactCase: '1AJ / 1BJ (ou 1AK / 1BK)',
      category: 'abattement',
    },
    {
      title: 'Doublement du plafond des dons « Coluche » (75 %)',
      detail:
        'Les dons aux organismes d’aide aux personnes en difficulté (case 7UD) ouvrent droit à une réduction de 75 % jusqu’à 2 000 € de versements.',
      impactCase: 'Case 7UD',
      category: 'reduction',
    },
    {
      title: 'Reconduction de la CDHR (taux minimal de 20 %)',
      detail:
        'La Contribution Différentielle sur les Hauts Revenus s’applique aux foyers dont le RFR dépasse 250 000 € (célibataire) ou 500 000 € (couple).',
      impactCase: 'RFR > 250 k€ / 500 k€',
      category: 'hauts-revenus',
    },
    {
      title: 'Taux individualisé par défaut pour les couples',
      detail:
        'Pour les couples mariés ou pacsés, le taux individualisé de prélèvement à la source s’applique par défaut afin de refléter les écarts de revenus entre conjoints (option taux commun toujours disponible).',
      impactCase: 'Espace PAS impots.gouv.fr',
      category: 'declaration',
    },
  ],
};

/**
 * Crée une projection du barème indexée sur une hypothèse d'inflation pour l'année N+1
 */
export function projectFiscalRulesForInflation(
  base: FiscalRules,
  inflationPercent: number
): FiscalRules {
  if (!inflationPercent || inflationPercent === 0) return base;
  const factor = 1 + inflationPercent / 100;
  const round = (v: number) => Math.round(v * factor);

  return {
    ...base,
    id: `${base.id}-proj-${inflationPercent}`,
    label: `${base.label} (Projection +${inflationPercent.toFixed(1)} %)`,
    brackets: base.brackets.map((b) => ({
      min: round(b.min),
      max: b.max === null ? null : round(b.max),
      rate: b.rate,
    })),
    abattement10: {
      ...base.abattement10,
      minPerPerson: round(base.abattement10.minPerPerson),
      maxPerPerson: round(base.abattement10.maxPerPerson),
    },
    quotientFamilial: {
      capPerHalfPart: round(base.quotientFamilial.capPerHalfPart),
      singleParentFirstFullPartCap: round(base.quotientFamilial.singleParentFirstFullPartCap),
    },
    decote: {
      ...base.decote,
      singleThreshold: round(base.decote.singleThreshold),
      singleBase: round(base.decote.singleBase),
      coupleThreshold: round(base.decote.coupleThreshold),
      coupleBase: round(base.decote.coupleBase),
    },
  };
}
