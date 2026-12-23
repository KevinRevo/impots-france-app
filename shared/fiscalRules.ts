export interface TaxBracket {
  min: number;
  max: number | null; // null = infini
  rate: number; // ex. 0.11 pour 11 %
}

export interface MileageBracket {
  maxKm: number | null;
  factor: number;
  fixed: number;
}

export interface RuleSource {
  label: string;
  url: string;
}

export interface RuleVerification {
  provider: 'OpenFisca-France';
  checkedAt: string;
  openfiscaPeriod: string; // ex. "2025-01-01"
  matched: string[];
  differences: { field: string; embedded: number; openfisca: number }[];
  notCovered: string[];
}

export interface KeyChange {
  title: string;
  detail: string;
  impactCase?: string;
  category: 'bareme' | 'abattement' | 'reduction' | 'hauts-revenus' | 'declaration';
  source?: RuleSource;
}

export interface FiscalRules {
  id: string;
  label: string;
  /** Année des revenus imposés (ex. 2025 = revenus 2025 déclarés au printemps 2026) */
  incomeYear: number;
  declarationYear: number;
  /** officiel = valeurs publiées et contrôlées ; provisoire = en attente de confirmation au Journal officiel */
  status: 'officiel' | 'provisoire';
  statusNote: string;
  legalSource: string;
  lastUpdated: string;
  sources: RuleSource[];
  verification?: RuleVerification;
  brackets: TaxBracket[];
  abattement10: {
    rate: number;
    minPerPerson: number;
    maxPerPerson: number;
  };
  pensionAbattement: {
    rate: number;
    minPerPensioner: number;
    maxPerHousehold: number;
  };
  quotientFamilial: {
    capPerHalfPart: number;
    singleParentFirstFullPartCap: number;
    caseLCap: number;
    invalidityComplementaryReduction: number;
    widowComplementaryReduction: number;
  };
  decote: {
    /** La décote vaut base − taux × impôt brut, si ce résultat est positif */
    singleBase: number;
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
    unionDuesIncomeCapRate: number;
    schoolCollege: number;
    schoolLycee: number;
    schoolSuperieur: number;
    globalNichesCap: number;
    advanceRate: number; // Avance de janvier (60 %)
  };
  exemptOvertimeCap: number;
  recovery: {
    minBeforeCredits: number; // 61 € : impôt non mis en recouvrement
    minAfterCredits: number; // 12 € : impôt après crédits non recouvré
    minRefund: number; // 8 € : restitution non effectuée
  };
  installmentThreshold: number; // étalement en 4 fois au-delà de 300 €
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
    rate: number;
    decoteSingleCeiling: number;
    decoteCoupleCeiling: number;
    decoteRate: number;
    coupleMajoration: number;
    dependentMajoration: number;
  };
  microFoncier: { ceiling: number; abattementRate: number };
  capitalIncome: {
    pfuIrRate: number;
    socialContributionsRate: number; // 17,2 % (CSG 9,2 % + CRDS 0,5 % + prélèvement solidarité 7,5 %)
    deductibleCsgRate: number; // 6,8 % déductible en option barème (2OP) et revenus fonciers
    dividendAbattementRate: number;
    rsuAbattementRate: number; // 50 % jusqu'à 300 000 € (AGA / RSU loi Macron)
    rsuAbattementCap: number;
  };
  microEnterprise: {
    bicVenteRate: number;
    bicServicesRate: number;
    bncRate: number;
    minAbattement: number;
  };
  telework: { dailyAllowance: number; annualCap: number };
  perDefaultCeilingMin: number;
  mileageScaleCar: Record<number, MileageBracket[]>; // clés : 3, 4, 5, 6, 7
  electricVehicleBonusRate: number;
  keyChanges: KeyChange[];
}

export const OFFICIAL_SOURCES = {
  bareme: {
    label: 'Service-public.fr — Barème de l’impôt sur le revenu',
    url: 'https://www.service-public.gouv.fr/particuliers/vosdroits/F1419',
  },
  calcul: {
    label: 'Service-public.fr — Calcul de l’impôt (décote, plafonnement)',
    url: 'https://www.service-public.gouv.fr/particuliers/vosdroits/F34328',
  },
  fraisPro: {
    label: 'Service-public.fr — Frais professionnels : forfait 10 % ou frais réels',
    url: 'https://www.service-public.gouv.fr/particuliers/vosdroits/F1989',
  },
  qfCouple: {
    label: 'Service-public.fr — Quotient familial d’un couple',
    url: 'https://www.service-public.gouv.fr/particuliers/vosdroits/F2705',
  },
  qfSeul: {
    label: 'Service-public.fr — Quotient familial d’une personne seule',
    url: 'https://www.service-public.gouv.fr/particuliers/vosdroits/F2702',
  },
  dons: {
    label: 'Service-public.fr — Dons aux associations (réduction d’impôt)',
    url: 'https://www.service-public.gouv.fr/particuliers/vosdroits/F426',
  },
  emploiDomicile: {
    label: 'Service-public.fr — Crédit d’impôt emploi à domicile',
    url: 'https://www.service-public.gouv.fr/particuliers/vosdroits/F12',
  },
  garde: {
    label: 'Service-public.fr — Crédit d’impôt frais de garde',
    url: 'https://www.service-public.gouv.fr/particuliers/vosdroits/F8',
  },
  pas: {
    label: 'Service-public.fr — Prélèvement à la source',
    url: 'https://www.service-public.gouv.fr/particuliers/vosdroits/F34009',
  },
  per: {
    label: 'Service-public.fr — Plan d’épargne retraite (PER)',
    url: 'https://www.service-public.gouv.fr/particuliers/vosdroits/F34982',
  },
  epargne: {
    label: 'Service-public.fr — Revenus d’épargne et de placement',
    url: 'https://www.service-public.gouv.fr/particuliers/vosdroits/F2613',
  },
  bofipBareme: {
    label: 'BOFiP — IR, détermination de l’impôt brut',
    url: 'https://bofip.impots.gouv.fr/bofip/2491-PGP.html',
  },
  openfisca: {
    label: 'OpenFisca-France — moteur open source de la législation (API publique)',
    url: 'https://api.fr.openfisca.org/latest/parameters',
  },
  dates: {
    label: 'Service-public.fr — Dates limites de déclaration',
    url: 'https://www.service-public.gouv.fr/particuliers/vosdroits/F359',
  },
} satisfies Record<string, RuleSource>;

const MILEAGE_SCALE_2025: Record<number, MileageBracket[]> = {
  3: [
    { maxKm: 5000, factor: 0.529, fixed: 0 },
    { maxKm: 20000, factor: 0.316, fixed: 1065 },
    { maxKm: null, factor: 0.37, fixed: 0 },
  ],
  4: [
    { maxKm: 5000, factor: 0.606, fixed: 0 },
    { maxKm: 20000, factor: 0.34, fixed: 1330 },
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
    { maxKm: null, factor: 0.47, fixed: 0 },
  ],
};

const COMMON_STABLE = {
  creditsAndReductions: {
    colucheRate: 0.75,
    colucheCap: 2000,
    generalDonationRate: 0.66,
    generalDonationIncomeCapRate: 0.2,
    homeEmploymentRate: 0.5,
    homeEmploymentBaseCap: 12000,
    homeEmploymentExtraPerChild: 1500,
    homeEmploymentMaxCap: 15000,
    childcareRate: 0.5,
    childcareCapPerChild: 3500,
    unionDuesRate: 0.66,
    unionDuesIncomeCapRate: 0.01,
    schoolCollege: 61,
    schoolLycee: 153,
    schoolSuperieur: 183,
    globalNichesCap: 10000,
    advanceRate: 0.6,
  },
  exemptOvertimeCap: 7500,
  recovery: { minBeforeCredits: 61, minAfterCredits: 12, minRefund: 8 },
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
    rate: 0.2,
    decoteSingleCeiling: 330000,
    decoteCoupleCeiling: 660000,
    decoteRate: 0.825,
    coupleMajoration: 12500,
    dependentMajoration: 1500,
  },
  microFoncier: { ceiling: 15000, abattementRate: 0.3 },
  capitalIncome: {
    pfuIrRate: 0.128,
    socialContributionsRate: 0.172,
    deductibleCsgRate: 0.068,
    dividendAbattementRate: 0.4,
    rsuAbattementRate: 0.5,
    rsuAbattementCap: 300000,
  },
  microEnterprise: { bicVenteRate: 0.71, bicServicesRate: 0.5, bncRate: 0.34, minAbattement: 305 },
  electricVehicleBonusRate: 0.2,
};

/**
 * Revenus 2024 (déclaration au printemps 2025) — Loi de finances pour 2025.
 * Valeurs officielles contrôlées avec OpenFisca-France (revalorisation +1,8 %).
 */
export const RULES_INCOME_2024: FiscalRules = {
  id: 'revenus-2024',
  label: 'Revenus 2024 — déclaration 2025 (Loi de finances pour 2025)',
  incomeYear: 2024,
  declarationYear: 2025,
  status: 'officiel',
  statusNote:
    'Barème historique officiel (revenus 2024, déclaration 2025) contrôlé avec OpenFisca-France, utile pour vérifier vos calculs sur votre avis d’impôt 2025.',
  legalSource: 'Code général des impôts — Loi de finances pour 2025 (revalorisation +1,8 %)',
  lastUpdated: '2026-12-23',
  sources: [
    OFFICIAL_SOURCES.bareme,
    OFFICIAL_SOURCES.calcul,
    OFFICIAL_SOURCES.fraisPro,
    OFFICIAL_SOURCES.openfisca,
  ],
  brackets: [
    { min: 0, max: 11497, rate: 0 },
    { min: 11497, max: 29315, rate: 0.11 },
    { min: 29315, max: 83823, rate: 0.3 },
    { min: 83823, max: 180294, rate: 0.41 },
    { min: 180294, max: null, rate: 0.45 },
  ],
  abattement10: { rate: 0.1, minPerPerson: 504, maxPerPerson: 14426 },
  pensionAbattement: { rate: 0.1, minPerPensioner: 450, maxPerHousehold: 4399 },
  quotientFamilial: {
    capPerHalfPart: 1791,
    singleParentFirstFullPartCap: 4224,
    caseLCap: 1069,
    invalidityComplementaryReduction: 1785,
    widowComplementaryReduction: 1993,
  },
  decote: { singleBase: 889, coupleBase: 1470, rate: 0.4525 },
  ...COMMON_STABLE,
  creditsAndReductions: {
    ...COMMON_STABLE.creditsAndReductions,
    colucheCap: 1000, // En 2024 le plafond Coluche était à 1 000 € (doublé à 2 000 € en 2025)
  },
  cdhr: {
    ...COMMON_STABLE.cdhr,
    enabled: false, // La CDHR n'existait pas sur les revenus 2024
  },
  telework: { dailyAllowance: 2.7, annualCap: 626.4 },
  perDefaultCeilingMin: 4399, // 10 % du PASS 2023 (43 992 €)
  mileageScaleCar: MILEAGE_SCALE_2025,
  keyChanges: [
    {
      title: 'Barème historique revenus 2024 (déclaration 2025)',
      detail:
        'Tranches : 0 % jusqu’à 11 497 €, 11 % jusqu’à 29 315 €, 30 % jusqu’à 83 823 €, 41 % jusqu’à 180 294 €, 45 % au-delà.',
      impactCase: 'Référence historique',
      category: 'bareme',
      source: OFFICIAL_SOURCES.bareme,
    },
    {
      title: 'Décote et quotient familial 2024',
      detail:
        'Décote : 889 € (personne seule) / 1 470 € (couple). Plafond par demi-part : 1 791 € (4 224 € parent isolé case T).',
      impactCase: 'Parts / Case T',
      category: 'bareme',
      source: OFFICIAL_SOURCES.calcul,
    },
  ],
};

/**
 * Revenus 2025 (déclaration au printemps 2026) — Loi de finances pour 2026.
 * Valeurs contrôlées avec OpenFisca-France (API publique) le 22/12/2026 :
 * barème, décote, plafonds du quotient familial, dons, crédits d'impôt, CEHR, CDHR, seuils de recouvrement.
 * L'abattement de 10 % (509 € / 14 555 €) et l'abattement retraites (454 € / 4 439 €) proviennent
 * des publications 2026 (OpenFisca ne contenait que les valeurs 2024 au moment du contrôle).
 */
export const RULES_INCOME_2025: FiscalRules = {
  id: 'revenus-2025',
  label: 'Revenus 2025 — déclaration 2026 (Loi de finances pour 2026)',
  incomeYear: 2025,
  declarationYear: 2026,
  status: 'officiel',
  statusNote:
    'Paramètres contrôlés avec OpenFisca-France, le moteur open source de la législation socio-fiscale publié par l’État.',
  legalSource: 'Code général des impôts, art. 193 à 200 — Loi de finances pour 2026',
  lastUpdated: '2026-12-22',
  sources: [
    OFFICIAL_SOURCES.bareme,
    OFFICIAL_SOURCES.calcul,
    OFFICIAL_SOURCES.fraisPro,
    OFFICIAL_SOURCES.bofipBareme,
    OFFICIAL_SOURCES.openfisca,
  ],
  brackets: [
    { min: 0, max: 11600, rate: 0 },
    { min: 11600, max: 29579, rate: 0.11 },
    { min: 29579, max: 84577, rate: 0.3 },
    { min: 84577, max: 181917, rate: 0.41 },
    { min: 181917, max: null, rate: 0.45 },
  ],
  abattement10: { rate: 0.1, minPerPerson: 509, maxPerPerson: 14555 },
  pensionAbattement: { rate: 0.1, minPerPensioner: 454, maxPerHousehold: 4439 },
  quotientFamilial: {
    capPerHalfPart: 1807,
    singleParentFirstFullPartCap: 4262,
    caseLCap: 1079,
    invalidityComplementaryReduction: 1801,
    widowComplementaryReduction: 2011,
  },
  decote: { singleBase: 897, coupleBase: 1483, rate: 0.4525 },
  ...COMMON_STABLE,
  telework: { dailyAllowance: 2.7, annualCap: 626.4 },
  perDefaultCeilingMin: 4637, // 10 % du PASS 2024 (46 368 €)
  mileageScaleCar: MILEAGE_SCALE_2025,
  keyChanges: [
    {
      title: 'Barème revalorisé de 0,9 %',
      detail:
        'Tranches : 0 % jusqu’à 11 600 €, 11 % jusqu’à 29 579 €, 30 % jusqu’à 84 577 €, 41 % jusqu’à 181 917 €, 45 % au-delà (pour une part).',
      impactCase: 'Calcul automatique',
      category: 'bareme',
      source: OFFICIAL_SOURCES.bareme,
    },
    {
      title: 'Décote et quotient familial',
      detail:
        'Décote : 897 € − 45,25 % de l’impôt (personne seule) ou 1 483 € − 45,25 % (couple). Plafond de 1 807 € par demi-part (4 262 € pour la première part d’un parent isolé, 1 079 € pour la case L).',
      impactCase: 'Parts / Case T / Case L',
      category: 'bareme',
      source: OFFICIAL_SOURCES.calcul,
    },
    {
      title: 'Abattement de 10 % maintenu',
      detail:
        'Salaires : minimum 509 €, maximum 14 555 € par personne. Retraites : minimum 454 € par retraité, maximum 4 439 € par foyer.',
      impactCase: '1AJ / 1AK / 1AS',
      category: 'abattement',
      source: OFFICIAL_SOURCES.fraisPro,
    },
    {
      title: 'Dons « Coluche » : 75 % jusqu’à 2 000 €',
      detail:
        'Les dons aux organismes d’aide aux personnes en difficulté ouvrent droit à 75 % de réduction jusqu’à 2 000 € versés, puis 66 % au-delà (limite de 20 % du revenu imposable).',
      impactCase: '7UD / 7UF',
      category: 'reduction',
      source: OFFICIAL_SOURCES.dons,
    },
    {
      title: 'CDHR : impôt minimal de 20 % pour les très hauts revenus',
      detail:
        'Concerne les revenus de référence supérieurs à 250 000 € (personne seule) ou 500 000 € (couple), avec une décote jusqu’à 330 000 € / 660 000 €.',
      impactCase: 'Revenu > 250 k€ / 500 k€',
      category: 'hauts-revenus',
      source: OFFICIAL_SOURCES.openfisca,
    },
  ],
};

/**
 * Revenus 2026 (déclaration au printemps 2027) — Loi de finances pour 2027.
 * PROVISOIRE : chiffres repris de sources de presse et parlementaires (adoption annoncée le 18/12/2026),
 * à confirmer au Journal officiel. L'abattement de 10 % est une estimation indexée (+2,2 %).
 * Le barème kilométrique 2026 n'étant pas encore publié, celui de 2025 est conservé.
 */
export const RULES_INCOME_2026: FiscalRules = {
  ...RULES_INCOME_2025,
  id: 'revenus-2026',
  label: 'Revenus 2026 — déclaration 2027 (Loi de finances pour 2027)',
  incomeYear: 2026,
  declarationYear: 2027,
  status: 'provisoire',
  statusNote:
    'Chiffres annoncés lors de l’adoption de la loi de finances pour 2027, pas encore confirmés au Journal officiel. Abattement de 10 % et barème kilométrique estimés.',
  legalSource: 'Loi de finances pour 2027 (adoption annoncée le 18/12/2026, publication au JO attendue)',
  lastUpdated: '2026-12-22',
  sources: [OFFICIAL_SOURCES.bareme, OFFICIAL_SOURCES.calcul, OFFICIAL_SOURCES.openfisca],
  brackets: [
    { min: 0, max: 11855, rate: 0 },
    { min: 11855, max: 30230, rate: 0.11 },
    { min: 30230, max: 86438, rate: 0.3 },
    { min: 86438, max: 185919, rate: 0.41 },
    { min: 185919, max: null, rate: 0.45 },
  ],
  abattement10: { rate: 0.1, minPerPerson: 520, maxPerPerson: 14875 },
  pensionAbattement: { rate: 0.1, minPerPensioner: 464, maxPerHousehold: 4537 },
  quotientFamilial: {
    capPerHalfPart: 1847,
    singleParentFirstFullPartCap: 4356,
    caseLCap: 1103,
    invalidityComplementaryReduction: 1841,
    widowComplementaryReduction: 2055,
  },
  decote: { singleBase: 915, coupleBase: 1513, rate: 0.4525 },
  perDefaultCeilingMin: 4710, // 10 % du PASS 2025 (47 100 €)
  keyChanges: [
    {
      title: 'Barème revalorisé d’environ 2,2 % (provisoire)',
      detail:
        'Tranches annoncées : 0 % jusqu’à 11 855 €, 11 % jusqu’à 30 230 €, 30 % jusqu’à 86 438 €, 41 % jusqu’à 185 919 €, 45 % au-delà.',
      impactCase: 'Calcul automatique',
      category: 'bareme',
      source: OFFICIAL_SOURCES.bareme,
    },
    {
      title: 'Décote et quotient familial relevés (provisoire)',
      detail:
        'Décote : 915 € (personne seule) / 1 513 € (couple). Plafond par demi-part : 1 847 € ; première part d’un parent isolé : 4 356 €.',
      impactCase: 'Parts / Case T',
      category: 'bareme',
      source: OFFICIAL_SOURCES.calcul,
    },
    {
      title: 'Abattement de 10 % : montants estimés',
      detail:
        'En attendant la publication officielle, les limites sont estimées par indexation (+2,2 %) : 520 € minimum et 14 875 € maximum par salarié.',
      impactCase: '1AJ / 1AK',
      category: 'abattement',
      source: OFFICIAL_SOURCES.fraisPro,
    },
  ],
};

export const EMBEDDED_RULES: FiscalRules[] = [
  RULES_INCOME_2024,
  RULES_INCOME_2025,
  RULES_INCOME_2026,
];

/** Compatibilité : ancien nom utilisé par le reste du code */
export const OFFICIAL_FISCAL_RULES_2026 = RULES_INCOME_2025;

export function isValidFiscalRules(value: unknown): value is FiscalRules {
  const r = value as FiscalRules;
  return (
    !!r &&
    typeof r.incomeYear === 'number' &&
    Array.isArray(r.brackets) &&
    r.brackets.length >= 2 &&
    !!r.abattement10 &&
    !!r.quotientFamilial &&
    !!r.decote
  );
}

/**
 * Choisit les règles d'une année de revenus. Si l'année demandée n'est pas encore connue,
 * on reprend la plus récente en la signalant comme projection.
 */
export function getRulesForIncomeYear(
  incomeYear: number,
  available: FiscalRules[] = EMBEDDED_RULES
): FiscalRules {
  const sorted = [...available].sort((a, b) => a.incomeYear - b.incomeYear);
  const exact = sorted.find((r) => r.incomeYear === incomeYear);
  if (exact) return exact;
  const older = sorted.filter((r) => r.incomeYear < incomeYear);
  const base = older.length > 0 ? older[older.length - 1] : sorted[0];
  return {
    ...base,
    id: `${base.id}-pour-${incomeYear}`,
    label: `${base.label} — utilisé faute de barème ${incomeYear} publié`,
    status: 'provisoire',
    statusNote: `Aucun barème n’est encore disponible pour les revenus ${incomeYear} : le barème des revenus ${base.incomeYear} est utilisé à titre d’estimation.`,
  };
}

/** Fusionne les règles distantes (fichier synchronisé quotidiennement) avec celles intégrées */
export function mergeRules(embedded: FiscalRules[], remote: FiscalRules[]): FiscalRules[] {
  const byYear = new Map<number, FiscalRules>();
  for (const r of embedded) byYear.set(r.incomeYear, r);
  for (const r of remote) {
    if (isValidFiscalRules(r)) byYear.set(r.incomeYear, r);
  }
  return [...byYear.values()].sort((a, b) => a.incomeYear - b.incomeYear);
}

/**
 * Projection du barème indexée sur une hypothèse d'inflation (simulation « année suivante »)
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
    label: `${base.label} (projection +${inflationPercent.toFixed(1)} %)`,
    status: 'provisoire',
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
    pensionAbattement: {
      ...base.pensionAbattement,
      minPerPensioner: round(base.pensionAbattement.minPerPensioner),
      maxPerHousehold: round(base.pensionAbattement.maxPerHousehold),
    },
    quotientFamilial: {
      capPerHalfPart: round(base.quotientFamilial.capPerHalfPart),
      singleParentFirstFullPartCap: round(base.quotientFamilial.singleParentFirstFullPartCap),
      caseLCap: round(base.quotientFamilial.caseLCap),
      invalidityComplementaryReduction: round(
        base.quotientFamilial.invalidityComplementaryReduction
      ),
      widowComplementaryReduction: round(base.quotientFamilial.widowComplementaryReduction),
    },
    decote: {
      ...base.decote,
      singleBase: round(base.decote.singleBase),
      coupleBase: round(base.decote.coupleBase),
    },
  };
}
