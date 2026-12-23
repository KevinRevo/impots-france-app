import {
  FiscalRules,
  RULES_INCOME_2025,
  getRulesForIncomeYear,
  EMBEDDED_RULES,
} from './fiscalRules.js';

export type MaritalStatus = 'single' | 'married_pacs' | 'divorced' | 'widowed';
export type ExpenseMode = 'auto' | 'abattement10' | 'reels';

export interface PayslipEntry {
  id: string;
  declarant: 1 | 2;
  month: number; // 1..12
  year: number;
  label: string;
  grossSalary: number;
  netImposable: number;
  cumulNetImposable?: number | null;
  pasWithheld: number; // Prélèvement à la source du mois
  cumulPasWithheld?: number | null;
  pasRate?: number | null; // % ex: 7.5
  netPaid: number;
  exemptOvertime: number; // Heures sup exonérées d'IR
  source: 'pdf' | 'manual' | 'demo';
  fileName?: string;
}

export interface RealExpensesConfig {
  annualKm: number;
  fiscalHorsepower: 3 | 4 | 5 | 6 | 7;
  isElectric: boolean;
  mealsCount: number;
  mealUnitCost: number;
  teleworkDays: number;
  otherExpenses: number;
}

export interface OtherIncomesConfig {
  /** Allocations chômage (France Travail) + indemnités journalières imposables — D1 & D2 */
  unemploymentAndIjD1: number;
  unemploymentAndIjD2: number;
  /** Pensions de retraite imposables (cases 1AS / 1BS) */
  pensionsD1: number;
  pensionsD2: number;
  /** Revenus fonciers : micro-foncier (4BE, <= 15 000 €) ou réel (4BA) */
  microFoncierGross: number;
  realFoncierNet: number;
  /** Revenus financiers : dividendes (2DC) et intérêts (2TR) */
  dividends: number;
  interests: number;
  /** Plus-values mobilières (3VG) et moins-values imputables (3VH) */
  capitalGains: number;
  capitalLosses: number;
  /** Actions gratuites / RSU (gain d'acquisition — 1TZ/1TT) et BSPCE (3SJ) */
  rsuGain: number;
  bspceGain: number;
  /** Option barème progressif (case 2OP) au lieu du PFU 12,8 % */
  capitalTaxMode: 'auto' | 'pfu' | 'bareme';
  /** Comptes bancaires ou courtiers détenus à l'étranger (Formulaire 3916 / case 8UU) */
  hasForeignAccounts: boolean;
  foreignAccountsCount: number;
  /** Micro-entreprise : chiffre d'affaires annuel */
  microBicVente: number; // 5KO (-71 %)
  microBicServices: number; // 5KP (-50 %)
  microBnc: number; // 5HQ (-34 %)
}

export interface TaxHouseholdInput {
  /** Année de revenus sélectionnée (auto = déduite des fiches de paie) */
  incomeYearMode: 'auto' | number;
  maritalStatus: MaritalStatus;
  childrenFullCustody: number;
  childrenSharedCustody: number;
  singleParent: boolean; // Case T
  raisedChildAloneCaseL: boolean; // Case L (personne seule ayant élevé un enfant ≥ 5 ans)
  disabilityHalfParts: number; // Demi-parts invalidité / ancien combattant (P/F/W)
  declarant1ExpenseMode: ExpenseMode;
  declarant2ExpenseMode: ExpenseMode;
  declarant1RealExpenses: RealExpensesConfig;
  declarant2RealExpenses: RealExpensesConfig;
  otherIncomes: OtherIncomesConfig;
  // Déductions revenu global
  perContributions: number; // Case 6NS
  perAvailableCeiling?: number | null; // Plafond issu de l'avis d'imposition précédent
  alimonyPaid: number; // Case 6EL / 6GU
  // Réductions d'impôt
  donationsColuche: number; // Case 7UD
  donationsGeneral: number; // Case 7UF
  childrenCollege: number; // Case 7EA
  childrenLycee: number; // Case 7EC
  childrenSuperieur: number; // Case 7EF
  // Crédits d'impôt
  homeEmploymentExpenses: number; // Case 7DB
  childcareExpenses: number; // Case 7GA (garde exclusive)
  childcareChildrenCount: number;
  childcareSharedExpenses: number; // Case 7GA (garde alternée — plafond divisé par 2)
  childcareSharedChildrenCount: number;
  unionDues: number; // Case 7AC
  /** Avance de 60 % des crédits/réductions versée en janvier N+1 */
  januaryAdvanceMode: 'none' | 'auto60' | 'manual';
  januaryAdvanceManual: number;
  // Projection & options
  projectionMode: 'cumul_or_sum' | 'annualize_12_months' | 'cumul_plus_remaining';
  inflationProjectionPercent: number;
}

export interface DeclarantSummary {
  declarant: 1 | 2;
  payslipsCount: number;
  annualNetImposable: number; // Salaires + chômage/IJ
  annualSalaryOnly: number;
  annualUnemploymentAndIj: number;
  annualPasWithheld: number;
  annualExemptOvertime: number;
  latestPasRate: number | null;
  usedProjection: boolean;
  projectionMethod: string;
  abattement10Amount: number;
  realExpensesAmount: number;
  chosenExpenseMode: 'abattement10' | 'reels';
  appliedDeduction: number;
  taxableSalary: number;
  recommendedBestMode: 'abattement10' | 'reels';
  potentialSavingsWithBestMode: number;
}

export interface BracketBreakdownItem {
  min: number;
  max: number | null;
  rate: number;
  taxableAmountPerPart: number;
  taxPerPart: number;
  totalTaxInBracket: number;
}

export interface DeclarationBoxItem {
  code: string;
  section: string;
  label: string;
  value: number | string;
  note: string;
  priority: 'obligatoire' | 'verifier' | 'optionnel';
}

export interface CouplePasComparison {
  commonRate: number;
  d1IndividualRate: number;
  d2IndividualRate: number;
  d1MonthlyCommon: number;
  d2MonthlyCommon: number;
  d1MonthlyIndividual: number;
  d2MonthlyIndividual: number;
}

export interface PasModulationAlert {
  level: 'ok' | 'already_aligned' | 'past_year_info' | 'too_low' | 'too_high';
  currentAvgRate: number | null; // Taux moyen sur l'année affichée
  latestRate: number | null; // Dernier taux de l'année affichée
  latestGlobalRate: number | null; // Dernier taux enregistré toutes années confondues
  latestGlobalLabel: string | null; // Ex. "Décembre 2026"
  recommendedRate: number;
  estimatedBalance: number;
  message: string;
}

export interface TaxCalculationResult {
  detectedIncomeYear: number;
  rulesUsed: FiscalRules;
  declarant1: DeclarantSummary;
  declarant2: DeclarantSummary | null;
  otherIncomesSummary: {
    pensionsGross: number;
    pensionsAbattement: number;
    pensionsTaxable: number;
    foncierTaxable: number;
    microEnterpriseTaxable: number;
    capitalGross: number;
    netCapitalGains: number;
    rsuGross: number;
    rsuTaxable: number;
    bspceGross: number;
    bspcePfuIr: number;
    capitalChosenMode: 'pfu' | 'bareme';
    capitalRecommendedMode: 'pfu' | 'bareme';
    capitalTaxableInBareme: number;
    capitalPfuIr: number;
    deductibleCsgAmount: number;
    socialContributions: number; // Total prélèvements sociaux 17,2 %
    socialContributionsDueDgfip: number; // Part appelée par la DGFiP (foncier + RSU)
    socialContributionsBankWithheld: number; // Part placements / PV / BSPCE
  };
  parts: number;
  baseParts: number;
  revenuBrutGlobal: number;
  deductionsRevenuGlobal: number;
  revenuNetImposable: number;
  revenuFiscalDeReference: number;
  quotientFamilial: number;
  bracketBreakdown: BracketBreakdownItem[];
  tmi: number;
  impotSansPlafonnement: number;
  impotAvecBaseParts: number;
  plafonnementQfApplied: boolean;
  plafonnementQfGainCappedBy: number;
  complementaryReductionAfterCap: number;
  impotBrut: number;
  decote: number;
  impotApresDecote: number;
  reductionsDetail: {
    donationsColuche: number;
    donationsGeneral: number;
    schoolFees: number;
    total: number;
  };
  collectionThresholdBeforeCreditsApplied: boolean;
  impotApresReductions: number;
  creditsDetail: {
    homeEmployment: number;
    childcare: number;
    unionDues: number;
    totalBeforeCap: number;
    totalAfterCap: number;
    nichesCapApplied: boolean;
  };
  collectionThresholdAfterCreditsApplied: boolean;
  impotAvantCehr: number;
  cehr: number;
  cdhr: number;
  cdhrDecote: number;
  impotNetTotal: number;
  totalPasAlreadyPaid: number;
  januaryAdvanceReceived: number;
  soldeBrutAvantSeuilRestitution: number;
  minRefundThresholdApplied: boolean;
  soldeAPayer: number; // > 0 = à payer en N+1, < 0 = remboursement d'été
  tauxMoyenImposition: number;
  recommendedPasRate: number;
  couplePasComparison: CouplePasComparison | null;
  pasAlert: PasModulationAlert;
  paymentSchedule: {
    type: 'refund' | 'zero' | 'single' | 'four_installments';
    summary: string;
    installments: { month: string; amount: number }[];
  };
  declarationBoxes: DeclarationBoxItem[];
}

export const DEFAULT_OTHER_INCOMES: OtherIncomesConfig = {
  unemploymentAndIjD1: 0,
  unemploymentAndIjD2: 0,
  pensionsD1: 0,
  pensionsD2: 0,
  microFoncierGross: 0,
  realFoncierNet: 0,
  dividends: 0,
  interests: 0,
  capitalGains: 0,
  capitalLosses: 0,
  rsuGain: 0,
  bspceGain: 0,
  capitalTaxMode: 'auto',
  hasForeignAccounts: false,
  foreignAccountsCount: 1,
  microBicVente: 0,
  microBicServices: 0,
  microBnc: 0,
};

export function detectIncomeYearFromPayslips(
  payslips: PayslipEntry[],
  fallbackYear = 2026
): number {
  if (payslips.length === 0) return fallbackYear;
  const counts = new Map<number, number>();
  for (const p of payslips) {
    if (p.year >= 2020 && p.year <= 2035) {
      counts.set(p.year, (counts.get(p.year) ?? 0) + 1);
    }
  }
  let bestYear = fallbackYear;
  let bestCount = -1;
  for (const [y, c] of counts.entries()) {
    if (c > bestCount || (c === bestCount && y > bestYear)) {
      bestYear = y;
      bestCount = c;
    }
  }
  return bestYear;
}

export function calculateMileageCost(
  km: number,
  cv: 3 | 4 | 5 | 6 | 7,
  isElectric: boolean,
  rules: FiscalRules = RULES_INCOME_2025
): number {
  if (km <= 0) return 0;
  const clampedCv = Math.min(7, Math.max(3, cv));
  const scale = rules.mileageScaleCar[clampedCv] ?? rules.mileageScaleCar[5];
  const bracket = scale.find((b) => b.maxKm === null || km <= b.maxKm) ?? scale[scale.length - 1];
  const raw = km * bracket.factor + bracket.fixed;
  const total = isElectric ? raw * (1 + rules.electricVehicleBonusRate) : raw;
  return Math.round(total);
}

export function calculateRealExpensesTotal(
  config: RealExpensesConfig,
  rules: FiscalRules = RULES_INCOME_2025
): number {
  const mileage = calculateMileageCost(
    config.annualKm,
    config.fiscalHorsepower,
    config.isElectric,
    rules
  );
  const meals = Math.max(0, config.mealsCount) * Math.max(0, config.mealUnitCost);
  const telework = Math.min(
    rules.telework.annualCap,
    Math.max(0, config.teleworkDays) * rules.telework.dailyAllowance
  );
  const other = Math.max(0, config.otherExpenses);
  return Math.round(mileage + meals + telework + other);
}

export function calculateFiscalParts(input: TaxHouseholdInput): {
  baseParts: number;
  parts: number;
  widowWithChildren: boolean;
  caseLApplied: boolean;
} {
  const isCouple = input.maritalStatus === 'married_pacs';
  const full = Math.max(0, Math.floor(input.childrenFullCustody));
  const shared = Math.max(0, Math.floor(input.childrenSharedCustody));
  const hasChildren = full + shared > 0;
  const widowWithChildren = input.maritalStatus === 'widowed' && hasChildren;

  // Veuf avec enfant(s) à charge : conserve le quotient d'un couple (2 parts de base)
  const baseParts = isCouple || widowWithChildren ? 2 : 1;
  let extra = 0;

  for (let i = 1; i <= full; i++) {
    extra += i <= 2 ? 0.5 : 1.0;
  }

  for (let j = 1; j <= shared; j++) {
    const rank = full + j;
    extra += rank <= 2 ? 0.25 : 0.5;
  }

  // Case T : parent isolé (non cumulable avec veuf avec enfants qui a déjà 2 parts de base)
  if (!isCouple && !widowWithChildren && input.singleParent && hasChildren) {
    if (full >= 1 || shared >= 2) {
      extra += 0.5;
    } else if (shared === 1) {
      extra += 0.25;
    }
  }

  // Case L : personne seule sans enfant à charge ayant élevé seul un enfant ≥ 5 ans
  const caseLApplied =
    !isCouple && !hasChildren && Boolean(input.raisedChildAloneCaseL);
  if (caseLApplied) {
    extra += 0.5;
  }

  // Demi-parts invalidité / ancien combattant (cases P / F / W)
  extra += Math.max(0, input.disabilityHalfParts) * 0.5;

  return {
    baseParts,
    parts: baseParts + extra,
    widowWithChildren,
    caseLApplied,
  };
}

function computeRawTaxForParts(
  revenuNetImposable: number,
  parts: number,
  rules: FiscalRules
): { tax: number; breakdown: BracketBreakdownItem[]; tmi: number } {
  if (revenuNetImposable <= 0 || parts <= 0) {
    return {
      tax: 0,
      breakdown: rules.brackets.map((b) => ({
        min: b.min,
        max: b.max,
        rate: b.rate,
        taxableAmountPerPart: 0,
        taxPerPart: 0,
        totalTaxInBracket: 0,
      })),
      tmi: 0,
    };
  }

  const qf = revenuNetImposable / parts;
  let taxPerPartTotal = 0;
  let tmi = 0;
  const breakdown: BracketBreakdownItem[] = [];

  for (const b of rules.brackets) {
    const upper = b.max === null ? Infinity : b.max;
    const taxable = Math.max(0, Math.min(qf, upper) - b.min);
    const taxInBracketPerPart = taxable * b.rate;
    taxPerPartTotal += taxInBracketPerPart;

    if (qf > b.min) {
      tmi = Math.round(b.rate * 100);
    }

    breakdown.push({
      min: b.min,
      max: b.max,
      rate: b.rate,
      taxableAmountPerPart: Math.round(taxable * 100) / 100,
      taxPerPart: Math.round(taxInBracketPerPart * 100) / 100,
      totalTaxInBracket: Math.round(taxInBracketPerPart * parts),
    });
  }

  return {
    tax: Math.round(taxPerPartTotal * parts),
    breakdown,
    tmi,
  };
}

function summarizeDeclarantPayslips(
  declarant: 1 | 2,
  targetIncomeYear: number,
  payslips: PayslipEntry[],
  unemploymentAndIj: number,
  expenseMode: ExpenseMode,
  realExpensesConfig: RealExpensesConfig,
  projectionMode: 'cumul_or_sum' | 'annualize_12_months' | 'cumul_plus_remaining',
  rules: FiscalRules
): DeclarantSummary {
  // B3 : filtre strict sur l'année de revenus active pour ne jamais mélanger 2025 et 2026
  const mine = payslips
    .filter((p) => p.declarant === declarant && p.year === targetIncomeYear)
    .sort((a, b) => a.year - b.year || a.month - b.month);

  let annualSalaryOnly = 0;
  let annualPasWithheld = 0;
  let annualExemptOvertime = 0;
  let latestPasRate: number | null = null;
  let usedProjection = false;
  let projectionMethod = 'Aucune fiche de paie';

  if (mine.length > 0) {
    const latest = mine[mine.length - 1];
    // Toujours privilégier le taux effectif réel (PAS / Net imposable) pour refléter toute édition manuelle
    latestPasRate =
      latest.netImposable > 0 && latest.pasWithheld > 0
        ? Math.round((latest.pasWithheld / latest.netImposable) * 1000) / 10
        : latest.pasRate !== null && latest.pasRate !== undefined
        ? latest.pasRate
        : null;
    const sumNet = mine.reduce((acc, p) => acc + (p.netImposable || 0), 0);
    const sumPas = mine.reduce((acc, p) => acc + (p.pasWithheld || 0), 0);
    const sumOt = mine.reduce((acc, p) => acc + (p.exemptOvertime || 0), 0);

    const hasDecCumul = latest.month === 12 && (latest.cumulNetImposable ?? 0) > 0;
    const hasLatestCumul = (latest.cumulNetImposable ?? 0) > 0;

    if (hasDecCumul) {
      annualSalaryOnly = latest.cumulNetImposable!;
      annualPasWithheld =
        (latest.cumulPasWithheld ?? 0) > 0 ? latest.cumulPasWithheld! : sumPas;
      annualExemptOvertime = sumOt;
      projectionMethod = 'Cumul annuel officiel de décembre';
    } else if (projectionMode === 'cumul_plus_remaining' && mine.length < 12) {
      if (hasLatestCumul && latest.month >= 1 && latest.month < 12) {
        const remainingMonths = 12 - latest.month;
        const basePasSoFar =
          (latest.cumulPasWithheld ?? 0) > 0 ? latest.cumulPasWithheld! : sumPas;
        annualSalaryOnly = latest.cumulNetImposable! + latest.netImposable * remainingMonths;
        annualPasWithheld = basePasSoFar + latest.pasWithheld * remainingMonths;
        annualExemptOvertime = sumOt + latest.exemptOvertime * remainingMonths;
        usedProjection = true;
        projectionMethod = `Cumul acquis (fin mois ${latest.month}) + ${remainingMonths} mois au salaire courant`;
      } else {
        // Même sans cumul sur la dernière fiche (ex. mois ajouté manuellement), on ne lisse pas les primes passées :
        // on garde la somme acquise + les mois restants au salaire du dernier mois.
        const remainingMonths = Math.max(0, 12 - mine.length);
        annualSalaryOnly = sumNet + latest.netImposable * remainingMonths;
        annualPasWithheld = sumPas + latest.pasWithheld * remainingMonths;
        annualExemptOvertime = sumOt + latest.exemptOvertime * remainingMonths;
        usedProjection = remainingMonths > 0;
        projectionMethod =
          remainingMonths > 0
            ? `Somme de ${mine.length} fiches + ${remainingMonths} mois au salaire courant`
            : `Somme exacte de ${mine.length} fiches`;
      }
    } else if (projectionMode === 'annualize_12_months' && mine.length < 12) {
      if (hasLatestCumul && latest.month >= 1) {
        const factor = 12 / latest.month;
        annualSalaryOnly = latest.cumulNetImposable! * factor;
        annualPasWithheld =
          (latest.cumulPasWithheld ?? 0) > 0
            ? latest.cumulPasWithheld! * factor
            : (sumPas / mine.length) * 12;
        annualExemptOvertime = (sumOt / mine.length) * 12;
        usedProjection = true;
        projectionMethod = `Projection sur 12 mois depuis le cumul du mois ${latest.month}`;
      } else {
        annualSalaryOnly = (sumNet / mine.length) * 12;
        annualPasWithheld = (sumPas / mine.length) * 12;
        annualExemptOvertime = (sumOt / mine.length) * 12;
        usedProjection = true;
        projectionMethod = `Projection sur 12 mois (moyenne de ${mine.length} fiche${mine.length > 1 ? 's' : ''})`;
      }
    } else if (hasLatestCumul && mine.length === 1 && latest.month > 1) {
      annualSalaryOnly = latest.cumulNetImposable!;
      annualPasWithheld =
        (latest.cumulPasWithheld ?? 0) > 0 ? latest.cumulPasWithheld! : sumPas;
      annualExemptOvertime = sumOt;
      projectionMethod = `Cumul annuel lu sur la fiche du mois ${latest.month}`;
    } else {
      annualSalaryOnly = sumNet;
      annualPasWithheld = sumPas;
      annualExemptOvertime = sumOt;
      projectionMethod = `Somme exacte de ${mine.length} fiche${mine.length > 1 ? 's' : ''}`;
    }
  }

  annualSalaryOnly = Math.round(annualSalaryOnly);
  const annualUnemploymentAndIj = Math.round(Math.max(0, unemploymentAndIj));
  const annualNetImposable = annualSalaryOnly + annualUnemploymentAndIj;
  annualPasWithheld = Math.round(annualPasWithheld);
  annualExemptOvertime = Math.min(rules.exemptOvertimeCap, Math.round(annualExemptOvertime));

  const abattement10Amount =
    annualNetImposable > 0
      ? Math.min(
          annualNetImposable,
          Math.max(
            rules.abattement10.minPerPerson,
            Math.min(
              rules.abattement10.maxPerPerson,
              Math.round(annualNetImposable * rules.abattement10.rate)
            )
          )
        )
      : 0;

  const realExpensesAmount = calculateRealExpensesTotal(realExpensesConfig, rules);

  const recommendedBestMode: 'abattement10' | 'reels' =
    realExpensesAmount > abattement10Amount ? 'reels' : 'abattement10';

  const chosenExpenseMode: 'abattement10' | 'reels' =
    expenseMode === 'auto' ? recommendedBestMode : expenseMode;

  const appliedDeduction =
    annualNetImposable > 0
      ? Math.min(
          annualNetImposable,
          chosenExpenseMode === 'reels' ? realExpensesAmount : abattement10Amount
        )
      : 0;

  const taxableSalary = Math.max(0, annualNetImposable - appliedDeduction);

  return {
    declarant,
    payslipsCount: mine.length,
    annualNetImposable,
    annualSalaryOnly,
    annualUnemploymentAndIj,
    annualPasWithheld,
    annualExemptOvertime,
    latestPasRate,
    usedProjection,
    projectionMethod,
    abattement10Amount,
    realExpensesAmount,
    chosenExpenseMode,
    appliedDeduction,
    taxableSalary,
    recommendedBestMode,
    potentialSavingsWithBestMode: Math.abs(realExpensesAmount - abattement10Amount),
  };
}

function computePensionsTaxable(
  p1: number,
  p2: number,
  rules: FiscalRules
): { gross: number; abattement: number; taxable: number } {
  const gross1 = Math.max(0, Math.round(p1));
  const gross2 = Math.max(0, Math.round(p2));
  const gross = gross1 + gross2;
  if (gross <= 0) return { gross: 0, abattement: 0, taxable: 0 };

  const raw1 =
    gross1 > 0
      ? Math.min(
          gross1,
          Math.max(rules.pensionAbattement.minPerPensioner, Math.round(gross1 * rules.pensionAbattement.rate))
        )
      : 0;
  const raw2 =
    gross2 > 0
      ? Math.min(
          gross2,
          Math.max(rules.pensionAbattement.minPerPensioner, Math.round(gross2 * rules.pensionAbattement.rate))
        )
      : 0;
  const abattement = Math.min(rules.pensionAbattement.maxPerHousehold, raw1 + raw2);
  return { gross, abattement, taxable: Math.max(0, gross - abattement) };
}

function computeMicroEnterpriseTaxable(o: OtherIncomesConfig, rules: FiscalRules): number {
  const apply = (ca: number, rate: number) => {
    const clean = Math.max(0, ca);
    if (clean <= 0) return 0;
    const abat = Math.min(clean, Math.max(rules.microEnterprise.minAbattement, Math.round(clean * rate)));
    return clean - abat;
  };
  return (
    apply(o.microBicVente, rules.microEnterprise.bicVenteRate) +
    apply(o.microBicServices, rules.microEnterprise.bicServicesRate) +
    apply(o.microBnc, rules.microEnterprise.bncRate)
  );
}

function computeBaremeAndDecote(
  revenuNetImposable: number,
  input: TaxHouseholdInput,
  partsInfo: ReturnType<typeof calculateFiscalParts>,
  rules: FiscalRules
) {
  const isCouple = input.maritalStatus === 'married_pacs';
  const { baseParts, parts, widowWithChildren, caseLApplied } = partsInfo;

  const rawWithParts = computeRawTaxForParts(revenuNetImposable, parts, rules);
  // Pour veuf avec enfants, le plafonnement compare d'abord aux 1 part de base (CGI art. 197 I-2)
  const capReferenceParts = widowWithChildren ? 1 : baseParts;
  const rawWithBaseParts = computeRawTaxForParts(revenuNetImposable, capReferenceParts, rules);

  let impotBrut = rawWithParts.tax;
  let plafonnementQfApplied = false;
  let plafonnementQfGainCappedBy = 0;
  let complementaryReductionAfterCap = 0;

  const extraParts = parts - capReferenceParts;
  if (extraParts > 0) {
    let maxAdvantage = 0;
    const isSingleParentWithFullChild =
      !isCouple && !widowWithChildren && input.singleParent && input.childrenFullCustody >= 1;

    if (caseLApplied) {
      const otherHalfParts = Math.max(0, (extraParts - 0.5) / 0.5);
      maxAdvantage =
        rules.quotientFamilial.caseLCap +
        otherHalfParts * rules.quotientFamilial.capPerHalfPart;
    } else if (isSingleParentWithFullChild && extraParts >= 1) {
      const remainingHalfParts = (extraParts - 1) / 0.5;
      maxAdvantage =
        rules.quotientFamilial.singleParentFirstFullPartCap +
        remainingHalfParts * rules.quotientFamilial.capPerHalfPart;
    } else if (widowWithChildren) {
      // 1 part entière de maintien du quotient conjugal + demi-parts enfants
      const childrenHalfParts = Math.max(0, (extraParts - 1) / 0.5);
      maxAdvantage =
        childrenHalfParts * rules.quotientFamilial.capPerHalfPart +
        2 * rules.quotientFamilial.capPerHalfPart;
    } else {
      const halfPartsCount = extraParts / 0.5;
      maxAdvantage = halfPartsCount * rules.quotientFamilial.capPerHalfPart;
    }

    maxAdvantage = Math.round(maxAdvantage);
    const actualGain = rawWithBaseParts.tax - rawWithParts.tax;
    if (actualGain > maxAdvantage) {
      plafonnementQfApplied = true;
      plafonnementQfGainCappedBy = actualGain - maxAdvantage;
      impotBrut = Math.max(0, rawWithBaseParts.tax - maxAdvantage);

      // Réduction complémentaire post-plafonnement (CGI art. 197 I-2) : invalidité / veuf avec enfants
      const invalidityBonus =
        Math.max(0, input.disabilityHalfParts) *
        rules.quotientFamilial.invalidityComplementaryReduction;
      const widowBonus = widowWithChildren
        ? rules.quotientFamilial.widowComplementaryReduction
        : 0;
      const rawBonus = Math.round(invalidityBonus + widowBonus);
      complementaryReductionAfterCap = Math.min(plafonnementQfGainCappedBy, rawBonus);
      impotBrut = Math.max(0, impotBrut - complementaryReductionAfterCap);
    }
  }

  // Décote (CGI art. 197 I-4) : formule exacte base - 45,25 % × impôt brut
  const decoteBase = isCouple ? rules.decote.coupleBase : rules.decote.singleBase;
  let decote = 0;
  if (impotBrut > 0) {
    const rawDecote = Math.round(decoteBase - rules.decote.rate * impotBrut);
    if (rawDecote > 0) {
      decote = Math.min(impotBrut, rawDecote);
    }
  }

  return {
    rawWithParts,
    rawWithBaseParts,
    plafonnementQfApplied,
    plafonnementQfGainCappedBy,
    complementaryReductionAfterCap,
    impotBrut,
    decote,
    impotApresDecote: Math.max(0, impotBrut - decote),
  };
}

export function calculateFrenchIncomeTax(
  payslips: PayslipEntry[],
  input: TaxHouseholdInput,
  rulesOverride?: FiscalRules,
  availableRules: FiscalRules[] = EMBEDDED_RULES
): TaxCalculationResult {
  const detectedIncomeYear =
    input.incomeYearMode === 'auto'
      ? detectIncomeYearFromPayslips(payslips, 2026)
      : input.incomeYearMode;

  const rules = rulesOverride ?? getRulesForIncomeYear(detectedIncomeYear, availableRules);
  const isCouple = input.maritalStatus === 'married_pacs';
  const partsInfo = calculateFiscalParts(input);
  const { baseParts, parts } = partsInfo;
  const other = { ...DEFAULT_OTHER_INCOMES, ...(input.otherIncomes ?? {}) };

  const declarant1 = summarizeDeclarantPayslips(
    1,
    detectedIncomeYear,
    payslips,
    other.unemploymentAndIjD1,
    input.declarant1ExpenseMode,
    input.declarant1RealExpenses,
    input.projectionMode,
    rules
  );

  const declarant2 = isCouple
    ? summarizeDeclarantPayslips(
        2,
        detectedIncomeYear,
        payslips,
        other.unemploymentAndIjD2,
        input.declarant2ExpenseMode,
        input.declarant2RealExpenses,
        input.projectionMode,
        rules
      )
    : null;

  const pensions = computePensionsTaxable(
    other.pensionsD1,
    isCouple ? other.pensionsD2 : 0,
    rules
  );

  const microFoncierNet =
    other.microFoncierGross > 0
      ? Math.round(
          Math.min(other.microFoncierGross, rules.microFoncier.ceiling) *
            (1 - rules.microFoncier.abattementRate)
        )
      : 0;
  const foncierTaxable = microFoncierNet + Math.max(0, Math.round(other.realFoncierNet));
  const microEnterpriseTaxable = computeMicroEnterpriseTaxable(other, rules);

  const dividendsGross = Math.max(0, Math.round(other.dividends));
  const interestsGross = Math.max(0, Math.round(other.interests));
  const capitalGainsGross = Math.max(0, Math.round(other.capitalGains ?? 0));
  const capitalLossesGross = Math.max(0, Math.round(other.capitalLosses ?? 0));
  const netCapitalGains = Math.max(0, capitalGainsGross - capitalLossesGross);
  const capitalGross = dividendsGross + interestsGross + netCapitalGains;

  // Actions gratuites / RSU (gain d'acquisition : abattement 50 % jusqu'à 300 000 €)
  const rsuGross = Math.max(0, Math.round(other.rsuGain ?? 0));
  const rsuAbattable = Math.min(rsuGross, rules.capitalIncome.rsuAbattementCap);
  const rsuExcess = Math.max(0, rsuGross - rules.capitalIncome.rsuAbattementCap);
  const rsuTaxable = Math.round(
    rsuAbattable * (1 - rules.capitalIncome.rsuAbattementRate) + rsuExcess
  );

  // BSPCE (≥ 3 ans d'ancienneté : PFU 12,8 % IR + 17,2 % PS)
  const bspceGross = Math.max(0, Math.round(other.bspceGain ?? 0));
  const bspcePfuIr = Math.round(bspceGross * rules.capitalIncome.pfuIrRate);

  const capitalBaremeBase =
    Math.round(dividendsGross * (1 - rules.capitalIncome.dividendAbattementRate)) +
    interestsGross +
    netCapitalGains;
  const pfuIrAmount = Math.round(capitalGross * rules.capitalIncome.pfuIrRate);

  // CSG déductible (6,8 %) : sur revenus fonciers nets, et sur revenus mobiliers / PV si option barème (2OP)
  const foncierDeductibleCsg = Math.round(
    foncierTaxable * rules.capitalIncome.deductibleCsgRate
  );
  const capitalDeductibleCsgIfBareme = Math.round(
    capitalGross * rules.capitalIncome.deductibleCsgRate
  );

  const baseRevenuBrutSansCapital =
    declarant1.taxableSalary +
    (declarant2 ? declarant2.taxableSalary : 0) +
    pensions.taxable +
    foncierTaxable +
    microEnterpriseTaxable +
    rsuTaxable;

  const baseDeductions = Math.round(
    Math.max(0, input.perContributions) + Math.max(0, input.alimonyPaid)
  );

  // Comparaison automatique PFU (12,8 % IR) vs Option barème progressif (case 2OP + CSG déductible 6,8 %)
  const rniPfu = Math.max(
    0,
    baseRevenuBrutSansCapital - baseDeductions - foncierDeductibleCsg
  );
  const rniBareme = Math.max(
    0,
    baseRevenuBrutSansCapital +
      capitalBaremeBase -
      baseDeductions -
      foncierDeductibleCsg -
      capitalDeductibleCsgIfBareme
  );

  const simPfu = computeBaremeAndDecote(rniPfu, input, partsInfo, rules);
  const simBareme = computeBaremeAndDecote(rniBareme, input, partsInfo, rules);

  const capitalRecommendedMode: 'pfu' | 'bareme' =
    capitalGross > 0 && simBareme.impotApresDecote < simPfu.impotApresDecote + pfuIrAmount
      ? 'bareme'
      : 'pfu';

  const capitalChosenMode: 'pfu' | 'bareme' =
    capitalGross === 0
      ? 'pfu'
      : other.capitalTaxMode === 'auto'
      ? capitalRecommendedMode
      : other.capitalTaxMode;

  const chosenSim = capitalChosenMode === 'bareme' ? simBareme : simPfu;
  const capitalTaxableInBareme = capitalChosenMode === 'bareme' ? capitalBaremeBase : 0;
  const capitalPfuIr = capitalChosenMode === 'pfu' ? pfuIrAmount : 0;
  const deductibleCsgAmount =
    foncierDeductibleCsg +
    (capitalChosenMode === 'bareme' ? capitalDeductibleCsgIfBareme : 0);
  const deductionsRevenuGlobal = baseDeductions + deductibleCsgAmount;

  // Prélèvements sociaux (17,2 %) : distinction entre part appelée par la DGFiP (foncier + RSU) et placements/PV/BSPCE
  const socialContributionsDueDgfip = Math.round(
    (foncierTaxable + rsuGross) * rules.capitalIncome.socialContributionsRate
  );
  const socialContributionsBankWithheld = Math.round(
    (capitalGross + bspceGross) * rules.capitalIncome.socialContributionsRate
  );
  const socialContributions = socialContributionsDueDgfip + socialContributionsBankWithheld;

  const revenuBrutGlobal = baseRevenuBrutSansCapital + capitalTaxableInBareme;
  const revenuNetImposable = Math.max(0, revenuBrutGlobal - deductionsRevenuGlobal);

  // RFR : RNI + PER déduit + heures sup exonérées + capitaux PFU + abattements dividendes/RSU + BSPCE
  const dividendAbatInBareme =
    capitalChosenMode === 'bareme'
      ? Math.round(dividendsGross * rules.capitalIncome.dividendAbattementRate)
      : 0;
  const rsuAbatAmount = rsuGross - rsuTaxable;
  const revenuFiscalDeReference =
    revenuNetImposable +
    Math.round(Math.max(0, input.perContributions)) +
    declarant1.annualExemptOvertime +
    (declarant2 ? declarant2.annualExemptOvertime : 0) +
    (capitalChosenMode === 'pfu' ? capitalGross : dividendAbatInBareme) +
    rsuAbatAmount +
    bspceGross;

  // Réductions d'impôt
  const c = rules.creditsAndReductions;
  const maxDonationBase = Math.round(revenuNetImposable * c.generalDonationIncomeCapRate);

  const colucheEligible = Math.min(Math.max(0, input.donationsColuche), c.colucheCap);
  const colucheOverflow = Math.max(0, input.donationsColuche - c.colucheCap);
  const donationsColuche = Math.round(colucheEligible * c.colucheRate);

  const generalDonationBase = Math.min(
    Math.max(0, input.donationsGeneral) + colucheOverflow,
    maxDonationBase
  );
  const donationsGeneral = Math.round(generalDonationBase * c.generalDonationRate);

  const schoolFees =
    Math.max(0, Math.floor(input.childrenCollege)) * c.schoolCollege +
    Math.max(0, Math.floor(input.childrenLycee)) * c.schoolLycee +
    Math.max(0, Math.floor(input.childrenSuperieur)) * c.schoolSuperieur;

  const totalReductions = donationsColuche + donationsGeneral + schoolFees;
  let impotApresReductions =
    Math.max(0, chosenSim.impotApresDecote - totalReductions) + capitalPfuIr + bspcePfuIr;

  // Seuil de mise en recouvrement AVANT crédits d'impôt (61 € — CGI art. 1657)
  let collectionThresholdBeforeCreditsApplied = false;
  if (impotApresReductions > 0 && impotApresReductions < rules.recovery.minBeforeCredits) {
    impotApresReductions = 0;
    collectionThresholdBeforeCreditsApplied = true;
  }

  // Crédits d'impôt
  const totalChildren =
    Math.max(0, input.childrenFullCustody) + Math.max(0, input.childrenSharedCustody);
  const homeCap = Math.min(
    c.homeEmploymentMaxCap,
    c.homeEmploymentBaseCap + totalChildren * c.homeEmploymentExtraPerChild
  );
  const homeEmployment = Math.round(
    Math.min(Math.max(0, input.homeEmploymentExpenses), homeCap) * c.homeEmploymentRate
  );

  // Frais de garde < 6 ans : 3 500 € par enfant en garde exclusive, 1 750 € en garde alternée
  const childcareFullCap = Math.max(0, input.childcareChildrenCount) * c.childcareCapPerChild;
  const childcareSharedCap =
    Math.max(0, input.childcareSharedChildrenCount ?? 0) * (c.childcareCapPerChild / 2);
  const childcare = Math.round(
    (Math.min(Math.max(0, input.childcareExpenses), childcareFullCap) +
      Math.min(Math.max(0, input.childcareSharedExpenses ?? 0), childcareSharedCap)) *
      c.childcareRate
  );

  // Cotisations syndicales : 66 %, plafonnées à 1 % du revenu brut salarial (non cumulable avec frais réels)
  const salaryBaseEligibleUnion =
    (declarant1.chosenExpenseMode === 'abattement10' ? declarant1.annualNetImposable : 0) +
    (declarant2 && declarant2.chosenExpenseMode === 'abattement10'
      ? declarant2.annualNetImposable
      : 0);
  const unionCap = Math.round(salaryBaseEligibleUnion * c.unionDuesIncomeCapRate);
  const unionDues =
    salaryBaseEligibleUnion > 0
      ? Math.round(Math.min(Math.max(0, input.unionDues), unionCap) * c.unionDuesRate)
      : 0;

  // Plafonnement global des niches fiscales (10 000 €)
  const nichesEligible = homeEmployment + childcare;
  const nichesCapApplied = nichesEligible > c.globalNichesCap;
  const cappedNiches = Math.min(nichesEligible, c.globalNichesCap);
  const totalCreditsBeforeCap = homeEmployment + childcare + unionDues;
  const totalCreditsAfterCap = cappedNiches + unionDues;

  let impotAvantCehr = impotApresReductions - totalCreditsAfterCap;

  // Seuil de non-recouvrement APRÈS crédits d'impôt (12 € — CGI art. 1657)
  let collectionThresholdAfterCreditsApplied = false;
  if (impotAvantCehr > 0 && impotAvantCehr < rules.recovery.minAfterCredits) {
    impotAvantCehr = 0;
    collectionThresholdAfterCreditsApplied = true;
  }

  // CEHR (CGI art. 223 sexies)
  let cehr = 0;
  const band1 = isCouple ? rules.cehr.coupleBand1 : rules.cehr.singleBand1;
  const band2 = isCouple ? rules.cehr.coupleBand2 : rules.cehr.singleBand2;
  if (revenuFiscalDeReference > band1) {
    const part1 = Math.min(revenuFiscalDeReference, band2) - band1;
    const part2 = Math.max(0, revenuFiscalDeReference - band2);
    cehr = Math.round(part1 * rules.cehr.rate1 + part2 * rules.cehr.rate2);
  }

  // CDHR (CGI art. 224 — formule complète avec décote de lissage et majorations, alignée sur OpenFisca)
  let cdhr = 0;
  let cdhrDecote = 0;
  if (rules.cdhr.enabled) {
    const cdhrThreshold = isCouple ? rules.cdhr.coupleThreshold : rules.cdhr.singleThreshold;
    const cdhrDecoteCeiling = isCouple
      ? rules.cdhr.decoteCoupleCeiling
      : rules.cdhr.decoteSingleCeiling;
    if (revenuFiscalDeReference > cdhrThreshold) {
      const targetRaw = revenuFiscalDeReference * rules.cdhr.rate;
      if (revenuFiscalDeReference <= cdhrDecoteCeiling) {
        cdhrDecote = Math.max(
          0,
          targetRaw - rules.cdhr.decoteRate * (revenuFiscalDeReference - cdhrThreshold)
        );
      }
      const targetAfterDecote = targetRaw - cdhrDecote;
      const majorationFoyer =
        (isCouple ? rules.cdhr.coupleMajoration : 0) +
        totalChildren * rules.cdhr.dependentMajoration;
      const impotReferenceCdhr =
        Math.max(0, impotAvantCehr) +
        cehr +
        majorationFoyer +
        donationsColuche +
        donationsGeneral;
      cdhr = Math.max(0, Math.round(targetAfterDecote - impotReferenceCdhr));
      cdhrDecote = Math.round(cdhrDecote);
    }
  }

  const impotNetTotal = Math.round(impotAvantCehr + cehr + cdhr);

  const totalPasAlreadyPaid =
    declarant1.annualPasWithheld + (declarant2 ? declarant2.annualPasWithheld : 0);

  // Avance de 60 % des crédits et réductions récurrents versée mi-janvier N+1
  const recurringEligibleForAdvance =
    homeEmployment + childcare + donationsColuche + donationsGeneral;
  const januaryAdvanceReceived =
    input.januaryAdvanceMode === 'auto60'
      ? Math.round(recurringEligibleForAdvance * c.advanceRate)
      : input.januaryAdvanceMode === 'manual'
      ? Math.round(Math.max(0, input.januaryAdvanceManual))
      : 0;

  const soldeBrutAvantSeuilRestitution = Math.round(
    impotNetTotal - totalPasAlreadyPaid + januaryAdvanceReceived
  );

  // Les restitutions strictement inférieures à 8 € ne sont pas versées (CGI art. 1965 L)
  let soldeAPayer = soldeBrutAvantSeuilRestitution;
  let minRefundThresholdApplied = false;
  if (soldeAPayer < 0 && Math.abs(soldeAPayer) < rules.recovery.minRefund) {
    soldeAPayer = 0;
    minRefundThresholdApplied = true;
  }

  const totalRevenusSoumisPas =
    declarant1.annualNetImposable +
    (declarant2 ? declarant2.annualNetImposable : 0) +
    pensions.gross;

  const tauxMoyenImposition =
    revenuNetImposable > 0
      ? Math.round((Math.max(0, impotNetTotal) / revenuNetImposable) * 1000) / 10
      : 0;

  // Taux PAS officiel : calculé sur l'impôt avant réductions et crédits d'impôt (CGI art. 204 H)
  const impotBasePas = Math.max(0, chosenSim.impotApresDecote);
  const recommendedPasRate =
    totalRevenusSoumisPas > 0
      ? Math.round((impotBasePas / totalRevenusSoumisPas) * 1000) / 10
      : 0;

  // Comparateur taux individualisé vs taux du foyer pour les couples (CGI art. 204 M)
  let couplePasComparison: CouplePasComparison | null = null;
  if (isCouple && declarant2) {
    const rev1 = declarant1.annualNetImposable + Math.round(Math.max(0, other.pensionsD1));
    const rev2 = declarant2.annualNetImposable + Math.round(Math.max(0, other.pensionsD2));
    const totalRev = rev1 + rev2;
    if (totalRev > 0) {
      const commonRate = recommendedPasRate;
      const lowerIsD1 = rev1 <= rev2;
      const lowerRev = lowerIsD1 ? rev1 : rev2;
      const higherRev = lowerIsD1 ? rev2 : rev1;

      // Méthode légale : taux du conjoint le moins rémunéré calculé seul (avec moitié des demi-parts enfants)
      const halfExtraParts = (parts - 2) / 2;
      const lowerTaxable =
        (lowerIsD1 ? declarant1.taxableSalary : declarant2.taxableSalary) +
        Math.round(
          (lowerIsD1 ? other.pensionsD1 : other.pensionsD2) *
            (1 - rules.pensionAbattement.rate)
        );
      const lowerSoloSim = computeBaremeAndDecote(
        Math.max(0, lowerTaxable),
        { ...input, maritalStatus: 'single' },
        { baseParts: 1, parts: 1 + halfExtraParts, widowWithChildren: false, caseLApplied: false },
        rules
      );
      const lowerTax = Math.min(impotBasePas, lowerSoloSim.impotApresDecote);
      const higherTax = Math.max(0, impotBasePas - lowerTax);

      const lowerRate = lowerRev > 0 ? Math.round((lowerTax / lowerRev) * 1000) / 10 : 0;
      const higherRate = higherRev > 0 ? Math.round((higherTax / higherRev) * 1000) / 10 : 0;

      const d1IndividualRate = lowerIsD1 ? lowerRate : higherRate;
      const d2IndividualRate = lowerIsD1 ? higherRate : lowerRate;

      couplePasComparison = {
        commonRate,
        d1IndividualRate,
        d2IndividualRate,
        d1MonthlyCommon: Math.round(((rev1 / 12) * commonRate) / 100),
        d2MonthlyCommon: Math.round(((rev2 / 12) * commonRate) / 100),
        d1MonthlyIndividual: Math.round(((rev1 / 12) * d1IndividualRate) / 100),
        d2MonthlyIndividual: Math.round(((rev2 / 12) * d2IndividualRate) / 100),
      };
    }
  }

  // Alerte sur le taux de prélèvement à la source :
  // distingue le taux moyen de l'année affichée, le dernier taux de l'année affichée,
  // et le dernier taux réellement enregistré toutes années confondues.
  const currentAvgRate =
    totalRevenusSoumisPas > 0 && totalPasAlreadyPaid > 0
      ? Math.round((totalPasAlreadyPaid / totalRevenusSoumisPas) * 1000) / 10
      : declarant1.latestPasRate;
  const latestRate = !isCouple ? declarant1.latestPasRate : null;

  const d1AllSorted = payslips
    .filter((p) => p.declarant === 1)
    .sort((a, b) => a.year - b.year || a.month - b.month);
  const newestGlobal = d1AllSorted.length > 0 ? d1AllSorted[d1AllSorted.length - 1] : null;
  const latestGlobalRate =
    !isCouple && newestGlobal
      ? newestGlobal.netImposable > 0 && newestGlobal.pasWithheld > 0
        ? Math.round((newestGlobal.pasWithheld / newestGlobal.netImposable) * 1000) / 10
        : newestGlobal.pasRate ?? null
      : null;
  const latestGlobalLabel = newestGlobal ? newestGlobal.label : null;

  const currentCalendarYear = new Date().getFullYear();
  const isPastYear = detectedIncomeYear < currentCalendarYear;

  let pasAlert: PasModulationAlert;
  if (isPastYear) {
    const recentNote =
      latestGlobalRate !== null && newestGlobal && newestGlobal.year > detectedIncomeYear
        ? ` Votre dernier taux enregistré (${latestGlobalLabel}) est déjà à ${latestGlobalRate} %.`
        : '';
    pasAlert = {
      level: 'past_year_info',
      currentAvgRate,
      latestRate,
      latestGlobalRate,
      latestGlobalLabel,
      recommendedRate: recommendedPasRate,
      estimatedBalance: soldeAPayer,
      message: `Année passée (${detectedIncomeYear}) : votre taux moyen sur l’année était de ${
        currentAvgRate ?? '—'
      } %${
        latestRate !== null ? ` (dernier mois ${detectedIncomeYear} : ${latestRate} %)` : ''
      } pour un taux d’équilibre de ${recommendedPasRate} %.${recentNote}`,
    };
  } else if (soldeAPayer > rules.installmentThreshold) {
    const effectiveRecentRate = latestGlobalRate ?? latestRate;
    const isLatestRateAlreadyAligned =
      effectiveRecentRate !== null && Math.abs(recommendedPasRate - effectiveRecentRate) <= 1.2;

    if (isLatestRateAlreadyAligned) {
      pasAlert = {
        level: 'already_aligned',
        currentAvgRate,
        latestRate,
        latestGlobalRate,
        latestGlobalLabel,
        recommendedRate: recommendedPasRate,
        estimatedBalance: soldeAPayer,
        message: `Votre dernier taux enregistré (${effectiveRecentRate} %${
          latestGlobalLabel ? ` — ${latestGlobalLabel}` : ''
        }) est déjà aligné avec le taux recommandé (${recommendedPasRate} %). Le solde estimé de ${soldeAPayer.toLocaleString('fr-FR')} € provient d’un taux moyen plus bas sur l’ensemble de l’année (${
          currentAvgRate ?? effectiveRecentRate
        } %) : inutile de modifier votre taux si vos revenus restent comparables.`,
      };
    } else {
      pasAlert = {
        level: 'too_low',
        currentAvgRate,
        latestRate,
        latestGlobalRate,
        latestGlobalLabel,
        recommendedRate: recommendedPasRate,
        estimatedBalance: soldeAPayer,
        message: `Votre dernier taux enregistré${
          effectiveRecentRate !== null
            ? ` (${effectiveRecentRate} %${latestGlobalLabel ? ` — ${latestGlobalLabel}` : ''})`
            : ''
        } (moyenne annuelle : ${
          currentAvgRate ?? '—'
        } %) semble inférieur au taux d’équilibre (${recommendedPasRate} %) : un solde d’environ ${soldeAPayer.toLocaleString('fr-FR')} € resterait à régler à l’automne. Vous pouvez actualiser votre taux vers ${recommendedPasRate} % sur impots.gouv.fr.`,
      };
    }
  } else if (soldeAPayer < -300 && januaryAdvanceReceived === 0) {
    pasAlert = {
      level: 'too_high',
      currentAvgRate,
      latestRate,
      latestGlobalRate,
      latestGlobalLabel,
      recommendedRate: recommendedPasRate,
      estimatedBalance: soldeAPayer,
      message: `Votre taux moyen de l’année (${
        currentAvgRate ?? '—'
      } %) prélève davantage que votre impôt final (trop-perçu estimé : ${Math.abs(
        soldeAPayer
      ).toLocaleString('fr-FR')} €, remboursé à l’été).`,
    };
  } else {
    pasAlert = {
      level: 'ok',
      currentAvgRate,
      latestRate,
      latestGlobalRate,
      latestGlobalLabel,
      recommendedRate: recommendedPasRate,
      estimatedBalance: soldeAPayer,
      message: 'Votre prélèvement à la source est globalement cohérent avec votre impôt estimé.',
    };
  }

  // Échéancier légal DGFiP
  let paymentSchedule: TaxCalculationResult['paymentSchedule'];
  if (soldeAPayer < 0) {
    paymentSchedule = {
      type: 'refund',
      summary: `Remboursement par virement de la DGFiP de ${Math.abs(soldeAPayer).toLocaleString('fr-FR')} € fin juillet / début août ${rules.declarationYear}.`,
      installments: [{ month: `Fin juillet / Août ${rules.declarationYear}`, amount: soldeAPayer }],
    };
  } else if (soldeAPayer === 0) {
    paymentSchedule = {
      type: 'zero',
      summary: 'Aucun solde à régler : votre prélèvement à la source couvre votre impôt.',
      installments: [],
    };
  } else if (soldeAPayer <= rules.installmentThreshold) {
    paymentSchedule = {
      type: 'single',
      summary: `Solde ≤ ${rules.installmentThreshold} € : prélèvement unique fin septembre ${rules.declarationYear}.`,
      installments: [{ month: `Fin septembre ${rules.declarationYear}`, amount: soldeAPayer }],
    };
  } else {
    const basePart = Math.floor(soldeAPayer / 4);
    const remainder = soldeAPayer - basePart * 4;
    paymentSchedule = {
      type: 'four_installments',
      summary: `Solde > ${rules.installmentThreshold} € : étalement automatique en 4 mensualités (septembre à décembre ${rules.declarationYear}).`,
      installments: [
        { month: `Septembre ${rules.declarationYear}`, amount: basePart + remainder },
        { month: `Octobre ${rules.declarationYear}`, amount: basePart },
        { month: `Novembre ${rules.declarationYear}`, amount: basePart },
        { month: `Décembre ${rules.declarationYear}`, amount: basePart },
      ],
    };
  }

  // Cases 2042
  const declarationBoxes: DeclarationBoxItem[] = [
    {
      code: '1AJ',
      section: 'Traitements et salaires',
      label: 'Salaires nets imposables — Déclarant 1',
      value: declarant1.annualSalaryOnly,
      note: 'Vérifiez avec le cumul « Net imposable » de la fiche de paie de décembre.',
      priority: 'obligatoire',
    },
  ];

  if (declarant1.annualUnemploymentAndIj > 0) {
    declarationBoxes.push({
      code: '1AP',
      section: 'Revenus de remplacement',
      label: 'Allocations chômage / IJ imposables — Déclarant 1',
      value: declarant1.annualUnemploymentAndIj,
      note: 'Vérifiez avec votre attestation fiscale France Travail / Ameli.',
      priority: 'verifier',
    });
  }

  if (declarant1.chosenExpenseMode === 'reels' && declarant1.realExpensesAmount > 0) {
    declarationBoxes.push({
      code: '1AK',
      section: 'Frais professionnels',
      label: 'Frais réels — Déclarant 1',
      value: declarant1.realExpensesAmount,
      note: 'Remplace l’abattement de 10 %. Conservez vos justificatifs 3 ans.',
      priority: 'verifier',
    });
  }

  if (declarant1.annualExemptOvertime > 0) {
    declarationBoxes.push({
      code: '1GH',
      section: 'Heures supplémentaires',
      label: 'Heures supplémentaires exonérées — Déclarant 1',
      value: declarant1.annualExemptOvertime,
      note: `Exonérées d'IR jusqu'à ${rules.exemptOvertimeCap.toLocaleString('fr-FR')} € / an, incluses dans le RFR.`,
      priority: 'verifier',
    });
  }

  if (declarant2) {
    declarationBoxes.push({
      code: '1BJ',
      section: 'Traitements et salaires',
      label: 'Salaires nets imposables — Déclarant 2',
      value: declarant2.annualSalaryOnly,
      note: 'Cumul « Net imposable » de décembre du conjoint / partenaire PACS.',
      priority: 'obligatoire',
    });
    if (declarant2.annualUnemploymentAndIj > 0) {
      declarationBoxes.push({
        code: '1BP',
        section: 'Revenus de remplacement',
        label: 'Allocations chômage / IJ imposables — Déclarant 2',
        value: declarant2.annualUnemploymentAndIj,
        note: 'Attestation fiscale France Travail / Ameli du déclarant 2.',
        priority: 'verifier',
      });
    }
    if (declarant2.chosenExpenseMode === 'reels' && declarant2.realExpensesAmount > 0) {
      declarationBoxes.push({
        code: '1BK',
        section: 'Frais professionnels',
        label: 'Frais réels — Déclarant 2',
        value: declarant2.realExpensesAmount,
        note: 'Option frais réels pour le déclarant 2.',
        priority: 'verifier',
      });
    }
    if (declarant2.annualExemptOvertime > 0) {
      declarationBoxes.push({
        code: '1HH',
        section: 'Heures supplémentaires',
        label: 'Heures supplémentaires exonérées — Déclarant 2',
        value: declarant2.annualExemptOvertime,
        note: `Exonérées d'IR jusqu'à ${rules.exemptOvertimeCap.toLocaleString('fr-FR')} € / an.`,
        priority: 'verifier',
      });
    }
  }

  if (other.pensionsD1 > 0) {
    declarationBoxes.push({
      code: '1AS',
      section: 'Pensions et retraites',
      label: 'Pensions de retraite — Déclarant 1',
      value: Math.round(other.pensionsD1),
      note: `Abattement automatique de 10 % (min ${rules.pensionAbattement.minPerPensioner} €, plafond ${rules.pensionAbattement.maxPerHousehold} € par foyer).`,
      priority: 'verifier',
    });
  }
  if (isCouple && other.pensionsD2 > 0) {
    declarationBoxes.push({
      code: '1BS',
      section: 'Pensions et retraites',
      label: 'Pensions de retraite — Déclarant 2',
      value: Math.round(other.pensionsD2),
      note: 'Pensions imposables du déclarant 2.',
      priority: 'verifier',
    });
  }
  if (other.microFoncierGross > 0) {
    declarationBoxes.push({
      code: '4BE',
      section: 'Revenus fonciers',
      label: 'Recettes brutes micro-foncier (abattement 30 %)',
      value: Math.round(other.microFoncierGross),
      note: `Applicable jusqu’à ${rules.microFoncier.ceiling.toLocaleString('fr-FR')} € de loyers bruts.`,
      priority: 'verifier',
    });
  }
  if (other.realFoncierNet > 0) {
    declarationBoxes.push({
      code: '4BA',
      section: 'Revenus fonciers',
      label: 'Revenus fonciers nets (régime réel — annexe 2044)',
      value: Math.round(other.realFoncierNet),
      note: 'Report du bénéfice foncier calculé sur le formulaire 2044.',
      priority: 'verifier',
    });
  }
  if (dividendsGross > 0) {
    declarationBoxes.push({
      code: '2DC',
      section: 'Revenus mobiliers',
      label: 'Dividendes éligibles à l’abattement de 40 %',
      value: dividendsGross,
      note:
        capitalChosenMode === 'bareme'
          ? 'Pensez à cocher la case 2OP pour appliquer le barème progressif.'
          : 'Imposés au PFU (12,8 % d’IR + prélèvements sociaux).',
      priority: 'verifier',
    });
  }
  if (interestsGross > 0) {
    declarationBoxes.push({
      code: '2TR',
      section: 'Revenus mobiliers',
      label: 'Intérêts et autres produits de placement',
      value: interestsGross,
      note: 'Comparez avec l’imprimé fiscal unique (IFU) de votre banque.',
      priority: 'verifier',
    });
  }
  if (capitalGross > 0 && capitalChosenMode === 'bareme') {
    declarationBoxes.push({
      code: '2OP',
      section: 'Revenus mobiliers',
      label: 'Option pour l’imposition au barème progressif',
      value: 'Cocher la case 2OP',
      note: 'Plus avantageuse que le PFU dans votre situation (inclut la CSG déductible de 6,8 %).',
      priority: 'verifier',
    });
  }
  if (capitalGainsGross > 0) {
    declarationBoxes.push({
      code: '3VG',
      section: 'Plus-values mobilières',
      label: 'Plus-values de cession de valeurs mobilières (2074)',
      value: capitalGainsGross,
      note: 'Report du gain net après imputation éventuelle des moins-values.',
      priority: 'verifier',
    });
  }
  if (capitalLossesGross > 0) {
    declarationBoxes.push({
      code: '3VH',
      section: 'Plus-values mobilières',
      label: 'Moins-values mobilières imputables',
      value: capitalLossesGross,
      note: 'Imputables sur les plus-values de même nature (reportables 10 ans).',
      priority: 'verifier',
    });
  }
  if (rsuGross > 0) {
    declarationBoxes.push({
      code: '1TZ / 1TT',
      section: 'Actions gratuites (RSU)',
      label: 'Gain d’acquisition d’actions gratuites (abattement 50 % sous 300 k€)',
      value: rsuGross,
      note: '1TZ pour la fraction ≤ 300 000 € (abattement 50 %), 1TT au-delà.',
      priority: 'verifier',
    });
  }
  if (bspceGross > 0) {
    declarationBoxes.push({
      code: '3SJ',
      section: 'BSPCE',
      label: 'Gain net de cession de BSPCE (≥ 3 ans d’ancienneté)',
      value: bspceGross,
      note: 'Imposé à 12,8 % d’IR + 17,2 % de prélèvements sociaux.',
      priority: 'verifier',
    });
  }
  if (other.hasForeignAccounts) {
    const cnt = Math.max(1, Math.floor(other.foreignAccountsCount || 1));
    declarationBoxes.push({
      code: '8UU / 3916',
      section: 'Comptes à l’étranger',
      label: `Déclaration de ${cnt} compte${cnt > 1 ? 's' : ''} bancaire${cnt > 1 ? 's' : ''} ou courtier${cnt > 1 ? 's' : ''} à l’étranger`,
      value: 'Cocher 8UU + Annexe 3916',
      note: 'Obligatoire chaque année pour tout compte ouvert/détenu/clos hors de France (banque en ligne étrangère, courtier, crypto).',
      priority: 'obligatoire',
    });
  }
  if (other.microBicVente > 0) {
    declarationBoxes.push({
      code: '5KO',
      section: 'Micro-entreprise (2042 C PRO)',
      label: 'CA micro-BIC ventes de marchandises (−71 %)',
      value: Math.round(other.microBicVente),
      note: 'Déclarez le chiffre d’affaires brut, l’abattement est calculé automatiquement.',
      priority: 'verifier',
    });
  }
  if (other.microBicServices > 0) {
    declarationBoxes.push({
      code: '5KP',
      section: 'Micro-entreprise (2042 C PRO)',
      label: 'CA micro-BIC prestations de services (−50 %)',
      value: Math.round(other.microBicServices),
      note: 'Déclarez le chiffre d’affaires brut.',
      priority: 'verifier',
    });
  }
  if (other.microBnc > 0) {
    declarationBoxes.push({
      code: '5HQ',
      section: 'Micro-entreprise (2042 C PRO)',
      label: 'Recettes micro-BNC professions libérales (−34 %)',
      value: Math.round(other.microBnc),
      note: 'Déclarez les recettes brutes encaissées.',
      priority: 'verifier',
    });
  }

  if (!isCouple && !partsInfo.widowWithChildren && input.singleParent && totalChildren > 0) {
    declarationBoxes.push({
      code: 'Case T',
      section: 'Situation du foyer',
      label: 'Parent isolé',
      value: 'Cocher la case T',
      note: `Plafond spécifique : ${rules.quotientFamilial.singleParentFirstFullPartCap.toLocaleString('fr-FR')} € pour la première part.`,
      priority: 'verifier',
    });
  }
  if (partsInfo.caseLApplied) {
    declarationBoxes.push({
      code: 'Case L',
      section: 'Situation du foyer',
      label: 'Parent ayant élevé seul un enfant au moins 5 ans',
      value: 'Cocher la case L',
      note: `Demi-part plafonnée à ${rules.quotientFamilial.caseLCap.toLocaleString('fr-FR')} €.`,
      priority: 'verifier',
    });
  }

  if (input.perContributions > 0) {
    declarationBoxes.push({
      code: '6NS',
      section: 'Épargne retraite',
      label: 'Cotisations versées sur un PER individuel',
      value: Math.round(input.perContributions),
      note: 'Déductible dans la limite du plafond indiqué sur votre dernier avis d’imposition.',
      priority: 'verifier',
    });
  }
  if (input.alimonyPaid > 0) {
    declarationBoxes.push({
      code: '6EL / 6GU',
      section: 'Charges déductibles',
      label: 'Pensions alimentaires versées',
      value: Math.round(input.alimonyPaid),
      note: '6EL pour enfants majeurs, 6GU pour autres pensions alimentaires.',
      priority: 'verifier',
    });
  }
  if (input.donationsColuche > 0) {
    declarationBoxes.push({
      code: '7UD',
      section: 'Réductions d’impôt (2042 RICI)',
      label: 'Dons aux organismes d’aide aux personnes en difficulté',
      value: Math.round(input.donationsColuche),
      note: `75 % jusqu’à ${c.colucheCap.toLocaleString('fr-FR')} €.`,
      priority: 'verifier',
    });
  }
  if (input.donationsGeneral > 0) {
    declarationBoxes.push({
      code: '7UF',
      section: 'Réductions d’impôt (2042 RICI)',
      label: 'Autres dons d’intérêt général',
      value: Math.round(input.donationsGeneral),
      note: '66 % dans la limite de 20 % du revenu imposable.',
      priority: 'verifier',
    });
  }
  if (input.homeEmploymentExpenses > 0) {
    declarationBoxes.push({
      code: '7DB',
      section: 'Crédits d’impôt (2042 RICI)',
      label: 'Emploi d’un salarié à domicile',
      value: Math.round(input.homeEmploymentExpenses),
      note: '50 % de crédit d’impôt. Renseignez aussi le détail des prestations (BDA/BDC).',
      priority: 'verifier',
    });
  }
  if (input.childcareExpenses > 0) {
    declarationBoxes.push({
      code: '7GA',
      section: 'Crédits d’impôt (2042 RICI)',
      label: 'Frais de garde < 6 ans (garde exclusive)',
      value: Math.round(input.childcareExpenses),
      note: '50 %, plafonné à 3 500 € par enfant.',
      priority: 'verifier',
    });
  }
  if ((input.childcareSharedExpenses ?? 0) > 0) {
    declarationBoxes.push({
      code: '7GE',
      section: 'Crédits d’impôt (2042 RICI)',
      label: 'Frais de garde < 6 ans (garde alternée)',
      value: Math.round(input.childcareSharedExpenses),
      note: '50 %, plafonné à 1 750 € par enfant en résidence alternée.',
      priority: 'verifier',
    });
  }
  if (input.unionDues > 0 && unionDues > 0) {
    declarationBoxes.push({
      code: '7AC',
      section: 'Crédits d’impôt (2042 RICI)',
      label: 'Cotisations syndicales',
      value: Math.round(input.unionDues),
      note: '66 %, plafonné à 1 % du revenu brut salarial (hors frais réels).',
      priority: 'optionnel',
    });
  }
  if (input.childrenCollege > 0) {
    declarationBoxes.push({
      code: '7EA',
      section: 'Frais de scolarité (2042 RICI)',
      label: 'Enfants au collège',
      value: input.childrenCollege,
      note: '61 € par enfant.',
      priority: 'optionnel',
    });
  }
  if (input.childrenLycee > 0) {
    declarationBoxes.push({
      code: '7EC',
      section: 'Frais de scolarité (2042 RICI)',
      label: 'Enfants au lycée',
      value: input.childrenLycee,
      note: '153 € par enfant.',
      priority: 'optionnel',
    });
  }
  if (input.childrenSuperieur > 0) {
    declarationBoxes.push({
      code: '7EF',
      section: 'Frais de scolarité (2042 RICI)',
      label: 'Enfants dans l’enseignement supérieur',
      value: input.childrenSuperieur,
      note: '183 € par enfant.',
      priority: 'optionnel',
    });
  }

  declarationBoxes.push({
    code: '8HV',
    section: 'Prélèvement à la source',
    label: 'Retenue à la source déjà prélevée (Déclarant 1)',
    value: declarant1.annualPasWithheld,
    note: 'Comparez avec le cumul PAS de votre fiche de paie de décembre.',
    priority: 'obligatoire',
  });
  if (declarant2) {
    declarationBoxes.push({
      code: '8IV',
      section: 'Prélèvement à la source',
      label: 'Retenue à la source déjà prélevée (Déclarant 2)',
      value: declarant2.annualPasWithheld,
      note: 'Comparez avec le cumul PAS du déclarant 2.',
      priority: 'obligatoire',
    });
  }

  return {
    detectedIncomeYear,
    rulesUsed: rules,
    declarant1,
    declarant2,
    otherIncomesSummary: {
      pensionsGross: pensions.gross,
      pensionsAbattement: pensions.abattement,
      pensionsTaxable: pensions.taxable,
      foncierTaxable,
      microEnterpriseTaxable,
      capitalGross,
      netCapitalGains,
      rsuGross,
      rsuTaxable,
      bspceGross,
      bspcePfuIr,
      capitalChosenMode,
      capitalRecommendedMode,
      capitalTaxableInBareme,
      capitalPfuIr,
      deductibleCsgAmount,
      socialContributions,
      socialContributionsDueDgfip,
      socialContributionsBankWithheld,
    },
    parts,
    baseParts,
    revenuBrutGlobal,
    deductionsRevenuGlobal,
    revenuNetImposable,
    revenuFiscalDeReference,
    quotientFamilial: Math.round(revenuNetImposable / parts),
    bracketBreakdown: chosenSim.rawWithParts.breakdown,
    tmi: chosenSim.rawWithParts.tmi,
    impotSansPlafonnement: chosenSim.rawWithParts.tax,
    impotAvecBaseParts: chosenSim.rawWithBaseParts.tax,
    plafonnementQfApplied: chosenSim.plafonnementQfApplied,
    plafonnementQfGainCappedBy: chosenSim.plafonnementQfGainCappedBy,
    complementaryReductionAfterCap: chosenSim.complementaryReductionAfterCap,
    impotBrut: chosenSim.impotBrut,
    decote: chosenSim.decote,
    impotApresDecote: chosenSim.impotApresDecote,
    reductionsDetail: {
      donationsColuche,
      donationsGeneral,
      schoolFees,
      total: totalReductions,
    },
    collectionThresholdBeforeCreditsApplied,
    impotApresReductions,
    creditsDetail: {
      homeEmployment,
      childcare,
      unionDues,
      totalBeforeCap: totalCreditsBeforeCap,
      totalAfterCap: totalCreditsAfterCap,
      nichesCapApplied,
    },
    collectionThresholdAfterCreditsApplied,
    impotAvantCehr,
    cehr,
    cdhr,
    cdhrDecote,
    impotNetTotal,
    totalPasAlreadyPaid,
    januaryAdvanceReceived,
    soldeBrutAvantSeuilRestitution,
    minRefundThresholdApplied,
    soldeAPayer,
    tauxMoyenImposition,
    recommendedPasRate,
    couplePasComparison,
    pasAlert,
    paymentSchedule,
    declarationBoxes,
  };
}

/**
 * Optimiseur PER : calcule l'économie réelle d'impôt pour un versement donné
 * et estime le plafond annuel de déduction (10 % des revenus pro ou 10 % PASS, ou plafond avis).
 */
export function computePerOptimization(
  payslips: PayslipEntry[],
  input: TaxHouseholdInput,
  proposedContribution: number,
  rules: FiscalRules
): {
  estimatedCeiling: number;
  baseTax: number;
  newTax: number;
  taxSavings: number;
  effectiveRate: number;
  netCostAfterTax: number;
} {
  const base = calculateFrenchIncomeTax(payslips, { ...input, perContributions: 0 }, rules);
  const salaryNet =
    base.declarant1.taxableSalary + (base.declarant2 ? base.declarant2.taxableSalary : 0);
  const defaultCeiling = Math.max(rules.perDefaultCeilingMin, Math.round(salaryNet * 0.1));
  const estimatedCeiling =
    input.perAvailableCeiling && input.perAvailableCeiling > 0
      ? Math.round(input.perAvailableCeiling)
      : defaultCeiling;

  const contrib = Math.min(Math.max(0, Math.round(proposedContribution)), estimatedCeiling);
  const withPer = calculateFrenchIncomeTax(
    payslips,
    { ...input, perContributions: contrib },
    rules
  );
  const taxSavings = Math.max(0, base.impotNetTotal - withPer.impotNetTotal);
  const effectiveRate = contrib > 0 ? Math.round((taxSavings / contrib) * 1000) / 10 : 0;

  return {
    estimatedCeiling,
    baseTax: base.impotNetTotal,
    newTax: withPer.impotNetTotal,
    taxSavings,
    effectiveRate,
    netCostAfterTax: Math.max(0, contrib - taxSavings),
  };
}

export interface WhatIfScenario {
  id: string;
  title: string;
  description: string;
  newTax: number;
  deltaTax: number;
  newSolde: number;
  newTmi: number;
}

/**
 * Simulateur « Et si… ? » : compare 4 scénarios de vie courants au calcul actuel
 */
export function computeWhatIfScenarios(
  payslips: PayslipEntry[],
  input: TaxHouseholdInput,
  rules: FiscalRules
): WhatIfScenario[] {
  const current = calculateFrenchIncomeTax(payslips, input, rules);
  const scenarios: WhatIfScenario[] = [];

  // 1. Naissance / enfant supplémentaire
  const withChild = calculateFrenchIncomeTax(
    payslips,
    { ...input, childrenFullCustody: input.childrenFullCustody + 1 },
    rules
  );
  scenarios.push({
    id: 'extra-child',
    title: '+ 1 enfant à charge',
    description: `Passage à ${withChild.parts} part${withChild.parts > 1 ? 's' : ''} fiscale${withChild.parts > 1 ? 's' : ''}.`,
    newTax: withChild.impotNetTotal,
    deltaTax: withChild.impotNetTotal - current.impotNetTotal,
    newSolde: withChild.soldeAPayer,
    newTmi: withChild.tmi,
  });

  // 2. Augmentation de salaire de +10 %
  const raisedPayslips = payslips.map((p) => ({
    ...p,
    netImposable: Math.round(p.netImposable * 1.1 * 100) / 100,
    cumulNetImposable: p.cumulNetImposable
      ? Math.round(p.cumulNetImposable * 1.1 * 100) / 100
      : null,
  }));
  const withRaise = calculateFrenchIncomeTax(raisedPayslips, input, rules);
  scenarios.push({
    id: 'raise-10',
    title: 'Augmentation de +10 % du salaire',
    description: 'À taux de prélèvement à la source inchangé.',
    newTax: withRaise.impotNetTotal,
    deltaTax: withRaise.impotNetTotal - current.impotNetTotal,
    newSolde: withRaise.soldeAPayer,
    newTmi: withRaise.tmi,
  });

  // 3. Mariage / PACS (si célibataire) ou déclaration séparée (si couple)
  if (input.maritalStatus !== 'married_pacs') {
    const asCouple = calculateFrenchIncomeTax(
      payslips,
      { ...input, maritalStatus: 'married_pacs', singleParent: false },
      rules
    );
    scenarios.push({
      id: 'marriage',
      title: 'Mariage ou PACS (conjoint sans revenu)',
      description: 'Imposition commune à 2 parts de base (hors revenus du conjoint).',
      newTax: asCouple.impotNetTotal,
      deltaTax: asCouple.impotNetTotal - current.impotNetTotal,
      newSolde: asCouple.soldeAPayer,
      newTmi: asCouple.tmi,
    });
  } else {
    const asSingleD1 = calculateFrenchIncomeTax(
      payslips.filter((p) => p.declarant === 1),
      { ...input, maritalStatus: 'single' },
      rules
    );
    scenarios.push({
      id: 'separate',
      title: 'Déclarant 1 seul (hors conjoint)',
      description: 'À titre indicatif pour mesurer l’effet du quotient conjugal.',
      newTax: asSingleD1.impotNetTotal,
      deltaTax: asSingleD1.impotNetTotal - current.impotNetTotal,
      newSolde: asSingleD1.soldeAPayer,
      newTmi: asSingleD1.tmi,
    });
  }

  // 4. Versement PER de 2 000 €
  const withPer = calculateFrenchIncomeTax(
    payslips,
    { ...input, perContributions: input.perContributions + 2000 },
    rules
  );
  scenarios.push({
    id: 'per-2000',
    title: '+ 2 000 € versés sur un PER',
    description: `Économie immédiate à votre TMI de ${current.tmi} %.`,
    newTax: withPer.impotNetTotal,
    deltaTax: withPer.impotNetTotal - current.impotNetTotal,
    newSolde: withPer.soldeAPayer,
    newTmi: withPer.tmi,
  });

  return scenarios;
}
