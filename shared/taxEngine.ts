import { FiscalRules, OFFICIAL_FISCAL_RULES_2026 } from './fiscalRules.js';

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
  mealUnitCost: number; // partie déductible (ex: coût repas - valeur forfaitaire 5,35 €)
  teleworkDays: number; // 2,70 € / jour (plafond 59,40 €/mois ou 622,20 €/an)
  otherExpenses: number; // péages, parking, matériel pro...
}

export interface TaxHouseholdInput {
  maritalStatus: MaritalStatus;
  childrenFullCustody: number;
  childrenSharedCustody: number;
  singleParent: boolean; // Case T
  disabilityHalfParts: number; // Nombre de demi-parts invalidité / ancien combattant
  declarant1ExpenseMode: ExpenseMode;
  declarant2ExpenseMode: ExpenseMode;
  declarant1RealExpenses: RealExpensesConfig;
  declarant2RealExpenses: RealExpensesConfig;
  // Déductions revenu global
  perContributions: number; // Case 6NS
  alimonyPaid: number; // Case 6EL / 6GU
  // Réductions d'impôt
  donationsColuche: number; // Case 7UD
  donationsGeneral: number; // Case 7UF
  childrenCollege: number; // Case 7EA
  childrenLycee: number; // Case 7EC
  childrenSuperieur: number; // Case 7EF
  // Crédits d'impôt
  homeEmploymentExpenses: number; // Case 7DB
  childcareExpenses: number; // Case 7GA
  childcareChildrenCount: number;
  unionDues: number; // Case 7AC
  // Projection & options
  projectionMode: 'cumul_or_sum' | 'annualize_12_months';
  inflationProjectionPercent: number;
}

export interface DeclarantSummary {
  declarant: 1 | 2;
  payslipsCount: number;
  annualNetImposable: number;
  annualPasWithheld: number;
  annualExemptOvertime: number;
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

export interface TaxCalculationResult {
  rulesUsed: FiscalRules;
  declarant1: DeclarantSummary;
  declarant2: DeclarantSummary | null;
  parts: number;
  baseParts: number;
  revenuBrutGlobal: number;
  deductionsRevenuGlobal: number;
  revenuNetImposable: number;
  revenuFiscalDeReference: number;
  quotientFamilial: number;
  bracketBreakdown: BracketBreakdownItem[];
  tmi: number; // Taux marginal d'imposition (ex: 30)
  impotSansPlafonnement: number;
  impotAvecBaseParts: number;
  plafonnementQfApplied: boolean;
  plafonnementQfGainCappedBy: number;
  impotBrut: number;
  decote: number;
  impotApresDecote: number;
  reductionsDetail: {
    donationsColuche: number;
    donationsGeneral: number;
    schoolFees: number;
    total: number;
  };
  creditsDetail: {
    homeEmployment: number;
    childcare: number;
    unionDues: number;
    totalBeforeCap: number;
    totalAfterCap: number;
    nichesCapApplied: boolean;
  };
  impotAvantCehr: number;
  cehr: number;
  cdhr: number;
  collectionThresholdApplied: boolean;
  impotNetTotal: number;
  totalPasAlreadyPaid: number;
  soldeAPayer: number; // > 0 = à payer en N+1, < 0 = remboursement par la DGFiP
  tauxMoyenImposition: number; // %
  recommendedPasRate: number; // %
  paymentSchedule: {
    type: 'refund' | 'zero' | 'single' | 'four_installments';
    summary: string;
    installments: { month: string; amount: number }[];
  };
  declarationBoxes: DeclarationBoxItem[];
}

export function calculateMileageCost(
  km: number,
  cv: 3 | 4 | 5 | 6 | 7,
  isElectric: boolean,
  rules: FiscalRules = OFFICIAL_FISCAL_RULES_2026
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
  rules: FiscalRules = OFFICIAL_FISCAL_RULES_2026
): number {
  const mileage = calculateMileageCost(
    config.annualKm,
    config.fiscalHorsepower,
    config.isElectric,
    rules
  );
  const meals = Math.max(0, config.mealsCount) * Math.max(0, config.mealUnitCost);
  const telework = Math.min(622.2, Math.max(0, config.teleworkDays) * 2.7);
  const other = Math.max(0, config.otherExpenses);
  return Math.round(mileage + meals + telework + other);
}

export function calculateFiscalParts(input: TaxHouseholdInput): {
  baseParts: number;
  parts: number;
} {
  const isCouple = input.maritalStatus === 'married_pacs';
  const baseParts = isCouple ? 2 : 1;
  let extra = 0;

  const full = Math.max(0, Math.floor(input.childrenFullCustody));
  const shared = Math.max(0, Math.floor(input.childrenSharedCustody));

  // Enfants en garde exclusive (CGI art. 194)
  for (let i = 1; i <= full; i++) {
    extra += i <= 2 ? 0.5 : 1.0;
  }

  // Enfants en garde alternée
  for (let j = 1; j <= shared; j++) {
    const rank = full + j;
    extra += rank <= 2 ? 0.25 : 0.5;
  }

  // Case T : parent isolé
  if (!isCouple && input.singleParent && full + shared > 0) {
    if (full >= 1 || shared >= 2) {
      extra += 0.5;
    } else if (shared === 1) {
      extra += 0.25;
    }
  }

  // Demi-parts supplémentaires (invalidité, carte mobilité inclusion, ancien combattant)
  extra += Math.max(0, input.disabilityHalfParts) * 0.5;

  return {
    baseParts,
    parts: baseParts + extra,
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
  payslips: PayslipEntry[],
  expenseMode: ExpenseMode,
  realExpensesConfig: RealExpensesConfig,
  projectionMode: 'cumul_or_sum' | 'annualize_12_months',
  rules: FiscalRules
): DeclarantSummary {
  const mine = payslips
    .filter((p) => p.declarant === declarant)
    .sort((a, b) => a.year - b.year || a.month - b.month);

  let annualNetImposable = 0;
  let annualPasWithheld = 0;
  let annualExemptOvertime = 0;
  let usedProjection = false;
  let projectionMethod = 'Aucune fiche de paie';

  if (mine.length > 0) {
    const latest = mine[mine.length - 1];
    const sumNet = mine.reduce((acc, p) => acc + (p.netImposable || 0), 0);
    const sumPas = mine.reduce((acc, p) => acc + (p.pasWithheld || 0), 0);
    const sumOt = mine.reduce((acc, p) => acc + (p.exemptOvertime || 0), 0);

    const hasDecCumul = latest.month === 12 && (latest.cumulNetImposable ?? 0) > 0;
    const hasLatestCumul = (latest.cumulNetImposable ?? 0) > 0;

    if (hasDecCumul) {
      annualNetImposable = latest.cumulNetImposable!;
      annualPasWithheld =
        (latest.cumulPasWithheld ?? 0) > 0 ? latest.cumulPasWithheld! : sumPas;
      annualExemptOvertime = sumOt;
      projectionMethod = 'Cumul annuel officiel de décembre';
    } else if (projectionMode === 'annualize_12_months' && mine.length < 12) {
      if (hasLatestCumul && latest.month >= 1) {
        const factor = 12 / latest.month;
        annualNetImposable = latest.cumulNetImposable! * factor;
        annualPasWithheld =
          (latest.cumulPasWithheld ?? 0) > 0
            ? latest.cumulPasWithheld! * factor
            : (sumPas / mine.length) * 12;
        annualExemptOvertime = (sumOt / mine.length) * 12;
        usedProjection = true;
        projectionMethod = `Projection sur 12 mois depuis le cumul de fin de mois ${latest.month}`;
      } else {
        const avgNet = sumNet / mine.length;
        const avgPas = sumPas / mine.length;
        const avgOt = sumOt / mine.length;
        annualNetImposable = avgNet * 12;
        annualPasWithheld = avgPas * 12;
        annualExemptOvertime = avgOt * 12;
        usedProjection = true;
        projectionMethod = `Projection sur 12 mois (moyenne de ${mine.length} fiche${mine.length > 1 ? 's' : ''})`;
      }
    } else {
      if (hasLatestCumul && mine.length === 1 && latest.month > 1) {
        annualNetImposable = latest.cumulNetImposable!;
        annualPasWithheld =
          (latest.cumulPasWithheld ?? 0) > 0 ? latest.cumulPasWithheld! : sumPas;
        annualExemptOvertime = sumOt;
        projectionMethod = `Cumul annuel lu sur la fiche du mois ${latest.month}`;
      } else {
        annualNetImposable = sumNet;
        annualPasWithheld = sumPas;
        annualExemptOvertime = sumOt;
        projectionMethod = `Somme exacte de ${mine.length} fiche${mine.length > 1 ? 's' : ''}`;
      }
    }
  }

  annualNetImposable = Math.round(annualNetImposable);
  annualPasWithheld = Math.round(annualPasWithheld);
  annualExemptOvertime = Math.round(annualExemptOvertime);

  // Heures sup exonérées au-delà du plafond légal de 7 500 € réintégrées dans le net imposable
  // (en pratique l'employeur les réintègre déjà, mais on plafonne la case 1GH à 7 500 €)
  const cappedExemptOvertime = Math.min(rules.exemptOvertimeCap, annualExemptOvertime);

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
    annualPasWithheld,
    annualExemptOvertime: cappedExemptOvertime,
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

export function calculateFrenchIncomeTax(
  payslips: PayslipEntry[],
  input: TaxHouseholdInput,
  rules: FiscalRules = OFFICIAL_FISCAL_RULES_2026
): TaxCalculationResult {
  const isCouple = input.maritalStatus === 'married_pacs';
  const { baseParts, parts } = calculateFiscalParts(input);

  const declarant1 = summarizeDeclarantPayslips(
    1,
    payslips,
    input.declarant1ExpenseMode,
    input.declarant1RealExpenses,
    input.projectionMode,
    rules
  );

  const declarant2 = isCouple
    ? summarizeDeclarantPayslips(
        2,
        payslips,
        input.declarant2ExpenseMode,
        input.declarant2RealExpenses,
        input.projectionMode,
        rules
      )
    : null;

  const revenuBrutGlobal =
    declarant1.taxableSalary + (declarant2 ? declarant2.taxableSalary : 0);

  const deductionsRevenuGlobal = Math.round(
    Math.max(0, input.perContributions) + Math.max(0, input.alimonyPaid)
  );

  const revenuNetImposable = Math.max(0, revenuBrutGlobal - deductionsRevenuGlobal);

  // RFR (approximation fidèle pour salariés : RNI + cotisations PER déduites + heures sup exonérées)
  const revenuFiscalDeReference =
    revenuNetImposable +
    Math.round(Math.max(0, input.perContributions)) +
    declarant1.annualExemptOvertime +
    (declarant2 ? declarant2.annualExemptOvertime : 0);

  const rawWithParts = computeRawTaxForParts(revenuNetImposable, parts, rules);
  const rawWithBaseParts = computeRawTaxForParts(revenuNetImposable, baseParts, rules);

  // Plafonnement du quotient familial
  let impotBrut = rawWithParts.tax;
  let plafonnementQfApplied = false;
  let plafonnementQfGainCappedBy = 0;

  const extraParts = parts - baseParts;
  if (extraParts > 0) {
    let maxAdvantage = 0;
    const isSingleParentWithFullChild =
      !isCouple && input.singleParent && input.childrenFullCustody >= 1;

    if (isSingleParentWithFullChild && extraParts >= 1) {
      // Première part entière (enfant + case T) plafonnée à 4 262 €, le reste à 1 807 € par demi-part
      const remainingHalfParts = (extraParts - 1) / 0.5;
      maxAdvantage =
        rules.quotientFamilial.singleParentFirstFullPartCap +
        remainingHalfParts * rules.quotientFamilial.capPerHalfPart;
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
    }
  }

  // Décote (CGI art. 197 I-4)
  let decote = 0;
  const decoteThreshold = isCouple
    ? rules.decote.coupleThreshold
    : rules.decote.singleThreshold;
  const decoteBase = isCouple ? rules.decote.coupleBase : rules.decote.singleBase;

  if (impotBrut > 0 && impotBrut < decoteThreshold) {
    decote = Math.round(decoteBase - rules.decote.rate * impotBrut);
    decote = Math.max(0, Math.min(impotBrut, decote));
  }

  const impotApresDecote = Math.max(0, impotBrut - decote);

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
  const impotApresReductions = Math.max(0, impotApresDecote - totalReductions);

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

  const childcareCap = Math.max(0, input.childcareChildrenCount) * c.childcareCapPerChild;
  const childcare = Math.round(
    Math.min(Math.max(0, input.childcareExpenses), childcareCap) * c.childcareRate
  );

  // Cotisations syndicales : non cumulables si tous les déclarants sont aux frais réels
  const canClaimUnionDues =
    declarant1.chosenExpenseMode === 'abattement10' ||
    (declarant2 !== null && declarant2.chosenExpenseMode === 'abattement10');
  const unionDues = canClaimUnionDues
    ? Math.round(Math.max(0, input.unionDues) * c.unionDuesRate)
    : 0;

  // Plafonnement global des niches fiscales (10 000 €) sur emploi à domicile + garde d'enfants
  const nichesEligible = homeEmployment + childcare;
  const nichesCapApplied = nichesEligible > c.globalNichesCap;
  const cappedNiches = Math.min(nichesEligible, c.globalNichesCap);
  const totalCreditsBeforeCap = homeEmployment + childcare + unionDues;
  const totalCreditsAfterCap = cappedNiches + unionDues;

  const impotAvantCehr = impotApresReductions - totalCreditsAfterCap;

  // CEHR (Contribution Exceptionnelle sur les Hauts Revenus)
  let cehr = 0;
  const band1 = isCouple ? rules.cehr.coupleBand1 : rules.cehr.singleBand1;
  const band2 = isCouple ? rules.cehr.coupleBand2 : rules.cehr.singleBand2;
  if (revenuFiscalDeReference > band1) {
    const part1 = Math.min(revenuFiscalDeReference, band2) - band1;
    const part2 = Math.max(0, revenuFiscalDeReference - band2);
    cehr = Math.round(part1 * rules.cehr.rate1 + part2 * rules.cehr.rate2);
  }

  // CDHR (Contribution Différentielle sur les Hauts Revenus - LF 2026)
  let cdhr = 0;
  if (rules.cdhr.enabled) {
    const cdhrThreshold = isCouple
      ? rules.cdhr.coupleThreshold
      : rules.cdhr.singleThreshold;
    if (revenuFiscalDeReference > cdhrThreshold) {
      const targetMinTax = Math.round(
        revenuFiscalDeReference * rules.cdhr.minEffectiveRate
      );
      const currentTaxWithCehr = Math.max(0, impotAvantCehr) + cehr;
      if (currentTaxWithCehr < targetMinTax) {
        cdhr = targetMinTax - currentTaxWithCehr;
      }
    }
  }

  let impotNetTotal = impotAvantCehr + cehr + cdhr;
  let collectionThresholdApplied = false;
  if (impotNetTotal > 0 && impotNetTotal < rules.collectionThreshold) {
    impotNetTotal = 0;
    collectionThresholdApplied = true;
  }

  const totalPasAlreadyPaid =
    declarant1.annualPasWithheld + (declarant2 ? declarant2.annualPasWithheld : 0);

  const soldeAPayer = Math.round(impotNetTotal - totalPasAlreadyPaid);

  const totalNetImposableSalaires =
    declarant1.annualNetImposable + (declarant2 ? declarant2.annualNetImposable : 0);

  const tauxMoyenImposition =
    revenuNetImposable > 0
      ? Math.round((Math.max(0, impotNetTotal) / revenuNetImposable) * 1000) / 10
      : 0;

  const recommendedPasRate =
    totalNetImposableSalaires > 0
      ? Math.round((Math.max(0, impotNetTotal) / totalNetImposableSalaires) * 1000) / 10
      : 0;

  // Échéancier légal DGFiP (CGI : étalement en 4 mensualités si solde > 300 €)
  let paymentSchedule: TaxCalculationResult['paymentSchedule'];
  if (soldeAPayer < 0) {
    paymentSchedule = {
      type: 'refund',
      summary: `Remboursement par virement de la DGFiP de ${Math.abs(soldeAPayer).toLocaleString('fr-FR')} € fin juillet / début août N+1.`,
      installments: [{ month: 'Fin juillet / Août N+1', amount: soldeAPayer }],
    };
  } else if (soldeAPayer === 0) {
    paymentSchedule = {
      type: 'zero',
      summary: 'Aucun solde à régler : votre prélèvement à la source couvre exactement votre impôt.',
      installments: [],
    };
  } else if (soldeAPayer <= rules.installmentThreshold) {
    paymentSchedule = {
      type: 'single',
      summary: `Solde ≤ ${rules.installmentThreshold} € : prélèvement unique fin septembre N+1.`,
      installments: [{ month: 'Fin septembre N+1', amount: soldeAPayer }],
    };
  } else {
    const basePart = Math.floor(soldeAPayer / 4);
    const remainder = soldeAPayer - basePart * 4;
    paymentSchedule = {
      type: 'four_installments',
      summary: `Solde > ${rules.installmentThreshold} € : étalement automatique en 4 prélèvements mensuels (septembre à décembre N+1).`,
      installments: [
        { month: 'Septembre N+1', amount: basePart + remainder },
        { month: 'Octobre N+1', amount: basePart },
        { month: 'Novembre N+1', amount: basePart },
        { month: 'Décembre N+1', amount: basePart },
      ],
    };
  }

  // Génération des cases 2042 pré-remplies
  const declarationBoxes: DeclarationBoxItem[] = [
    {
      code: '1AJ',
      section: 'Traitements et salaires',
      label: 'Salaires nets imposables — Déclarant 1',
      value: declarant1.annualNetImposable,
      note: 'Vérifiez le montant pré-rempli avec le cumul « Net imposable » de votre fiche de paie de décembre.',
      priority: 'obligatoire',
    },
  ];

  if (declarant1.chosenExpenseMode === 'reels' && declarant1.realExpensesAmount > 0) {
    declarationBoxes.push({
      code: '1AK',
      section: 'Frais professionnels',
      label: 'Frais réels — Déclarant 1',
      value: declarant1.realExpensesAmount,
      note: 'Remplace l’abattement automatique de 10 %. Conservez vos justificatifs pendant 3 ans.',
      priority: 'verifier',
    });
  }

  if (declarant1.annualExemptOvertime > 0) {
    declarationBoxes.push({
      code: '1GH',
      section: 'Heures supplémentaires',
      label: 'Heures supplémentaires exonérées — Déclarant 1',
      value: declarant1.annualExemptOvertime,
      note: `Exonérées d'IR jusqu'à ${rules.exemptOvertimeCap.toLocaleString('fr-FR')} € / an, mais incluses dans le RFR.`,
      priority: 'verifier',
    });
  }

  if (declarant2) {
    declarationBoxes.push({
      code: '1BJ',
      section: 'Traitements et salaires',
      label: 'Salaires nets imposables — Déclarant 2',
      value: declarant2.annualNetImposable,
      note: 'Vérifiez le cumul « Net imposable » de décembre du conjoint / partenaire PACS.',
      priority: 'obligatoire',
    });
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

  if (!isCouple && input.singleParent && totalChildren > 0) {
    declarationBoxes.push({
      code: 'Case T',
      section: 'Situation du foyer',
      label: 'Parent isolé (vous vivez seul avec vos enfants)',
      value: 'Cocher la case T',
      note: 'Ouvre droit à une demi-part supplémentaire (plafond spécifique 4 262 €).',
      priority: 'verifier',
    });
  }

  if (input.perContributions > 0) {
    declarationBoxes.push({
      code: '6NS',
      section: 'Épargne retraite',
      label: 'Cotisations versées sur un PER individuel',
      value: Math.round(input.perContributions),
      note: 'Déductible du revenu global dans la limite du plafond figurant sur votre avis précédent.',
      priority: 'verifier',
    });
  }

  if (input.alimonyPaid > 0) {
    declarationBoxes.push({
      code: '6EL / 6GU',
      section: 'Charges déductibles',
      label: 'Pensions alimentaires versées',
      value: Math.round(input.alimonyPaid),
      note: '6EL pour enfants majeurs (plafonné), 6GU pour autres pensions alimentaires.',
      priority: 'verifier',
    });
  }

  if (input.donationsColuche > 0) {
    declarationBoxes.push({
      code: '7UD',
      section: 'Réductions d’impôt (2042 RICI)',
      label: 'Dons aux organismes d’aide aux personnes en difficulté',
      value: Math.round(input.donationsColuche),
      note: `Réduction de 75 % jusqu’à ${rules.creditsAndReductions.colucheCap.toLocaleString('fr-FR')} € (Loi de Finances 2026).`,
      priority: 'verifier',
    });
  }

  if (input.donationsGeneral > 0) {
    declarationBoxes.push({
      code: '7UF',
      section: 'Réductions d’impôt (2042 RICI)',
      label: 'Dons à d’autres organismes d’intérêt général',
      value: Math.round(input.donationsGeneral),
      note: 'Réduction de 66 % dans la limite de 20 % du revenu imposable.',
      priority: 'verifier',
    });
  }

  if (input.homeEmploymentExpenses > 0) {
    declarationBoxes.push({
      code: '7DB',
      section: 'Crédits d’impôt (2042 RICI)',
      label: 'Emploi d’un salarié à domicile',
      value: Math.round(input.homeEmploymentExpenses),
      note: 'Crédit d’impôt de 50 %. Pensez à remplir le détail des prestations (case BDA/BDC) demandé par la DGFiP.',
      priority: 'verifier',
    });
  }

  if (input.childcareExpenses > 0) {
    declarationBoxes.push({
      code: '7GA',
      section: 'Crédits d’impôt (2042 RICI)',
      label: 'Frais de garde des enfants de moins de 6 ans',
      value: Math.round(input.childcareExpenses),
      note: 'Crédit d’impôt de 50 % plafonné à 3 500 € par enfant (hors frais de nourriture).',
      priority: 'verifier',
    });
  }

  if (input.unionDues > 0 && canClaimUnionDues) {
    declarationBoxes.push({
      code: '7AC',
      section: 'Crédits d’impôt (2042 RICI)',
      label: 'Cotisations syndicales',
      value: Math.round(input.unionDues),
      note: 'Crédit d’impôt de 66 % (uniquement si vous n’optez pas pour les frais réels).',
      priority: 'optionnel',
    });
  }

  if (input.childrenCollege > 0) {
    declarationBoxes.push({
      code: '7EA',
      section: 'Frais de scolarité (2042 RICI)',
      label: 'Nombre d’enfants au collège',
      value: input.childrenCollege,
      note: 'Réduction forfaitaire de 61 € par enfant.',
      priority: 'optionnel',
    });
  }

  if (input.childrenLycee > 0) {
    declarationBoxes.push({
      code: '7EC',
      section: 'Frais de scolarité (2042 RICI)',
      label: 'Nombre d’enfants au lycée',
      value: input.childrenLycee,
      note: 'Réduction forfaitaire de 153 € par enfant.',
      priority: 'optionnel',
    });
  }

  if (input.childrenSuperieur > 0) {
    declarationBoxes.push({
      code: '7EF',
      section: 'Frais de scolarité (2042 RICI)',
      label: 'Nombre d’enfants dans l’enseignement supérieur',
      value: input.childrenSuperieur,
      note: 'Réduction forfaitaire de 183 € par enfant.',
      priority: 'optionnel',
    });
  }

  declarationBoxes.push({
    code: '8HV',
    section: 'Prélèvement à la source',
    label: 'Retenue à la source déjà prélevée (Déclarant 1)',
    value: declarant1.annualPasWithheld,
    note: 'Pré-rempli par l’administration : comparez avec le cumul PAS de vos fiches de paie.',
    priority: 'obligatoire',
  });

  if (declarant2) {
    declarationBoxes.push({
      code: '8IV',
      section: 'Prélèvement à la source',
      label: 'Retenue à la source déjà prélevée (Déclarant 2)',
      value: declarant2.annualPasWithheld,
      note: 'Pré-rempli par l’administration : vérifiez avec le cumul PAS du déclarant 2.',
      priority: 'obligatoire',
    });
  }

  return {
    rulesUsed: rules,
    declarant1,
    declarant2,
    parts,
    baseParts,
    revenuBrutGlobal,
    deductionsRevenuGlobal,
    revenuNetImposable,
    revenuFiscalDeReference,
    quotientFamilial: Math.round(revenuNetImposable / parts),
    bracketBreakdown: rawWithParts.breakdown,
    tmi: rawWithParts.tmi,
    impotSansPlafonnement: rawWithParts.tax,
    impotAvecBaseParts: rawWithBaseParts.tax,
    plafonnementQfApplied,
    plafonnementQfGainCappedBy,
    impotBrut,
    decote,
    impotApresDecote,
    reductionsDetail: {
      donationsColuche,
      donationsGeneral,
      schoolFees,
      total: totalReductions,
    },
    creditsDetail: {
      homeEmployment,
      childcare,
      unionDues,
      totalBeforeCap: totalCreditsBeforeCap,
      totalAfterCap: totalCreditsAfterCap,
      nichesCapApplied,
    },
    impotAvantCehr,
    cehr,
    cdhr,
    collectionThresholdApplied,
    impotNetTotal,
    totalPasAlreadyPaid,
    soldeAPayer,
    tauxMoyenImposition,
    recommendedPasRate,
    paymentSchedule,
    declarationBoxes,
  };
}
