import { type FiscalRules, RULES_INCOME_2026 } from './fiscalRules.js';
import {
  calculateFrenchIncomeTax,
  DEFAULT_OTHER_INCOMES,
  type PayslipEntry,
  type TaxHouseholdInput,
} from './taxEngine.js';

export type EmploymentStatus =
  | 'cadre'
  | 'non_cadre'
  | 'fonction_publique'
  | 'independant_bnc'
  | 'independant_bic_services'
  | 'independant_bic_vente';

export interface SalarySimulationInput {
  /** Salaire brut annuel (hors variable si séparé, ou total) */
  annualGross: number;
  /** Prime / variable annuel brut supplémentaire */
  annualBonusGross: number;
  /** Statut professionnel */
  status: EmploymentStatus;
  /** Nombre de mois de versement (12, 13, 14, 15) */
  monthsCount: 12 | 13 | 14 | 15;
  /** Temps de travail en % (100 = temps plein 35h / 151,67h) */
  workTimePercent: number;
  /** Heures supplémentaires hebdomadaires (ex. 0, 4h pour 39h) */
  weeklyOvertimeHours: number;
  /** Mutuelle obligatoire : part salarié mensuelle (€) */
  mutuelleEmployeeMonthly: number;
  /** Mutuelle obligatoire : part employeur mensuelle (€, réintégrée dans le net imposable !) */
  mutuelleEmployerMonthly: number;
  /** Titres-restaurant : nombre de jours / mois */
  mealVoucherDaysPerMonth: number;
  /** Titres-restaurant : valeur faciale (€) */
  mealVoucherFaceValue: number;
  /** Titres-restaurant : % financé par l'employeur (50 à 60 %) */
  mealVoucherEmployerSharePercent: number;
  /** Remboursement transport mensuel (part employeur 50 %, exonérée, ex. 44,40 € Navigo) */
  transportRefundMonthly: number;
  /** Indemnité télétravail mensuelle exonérée (€) */
  teleworkAllowanceMonthly: number;
  /** Mode de calcul de l'impôt à la source */
  pasMode: 'auto_household' | 'auto_single' | 'custom_rate';
  /** Taux PAS personnalisé (%) si pasMode === 'custom_rate' */
  customPasRate: number;
}

export interface PayslipLineItem {
  label: string;
  base: number;
  ratePercent: number | null;
  employeeAmount: number; // négatif = retenue, positif = gain
  isDeductibleFromTaxable: boolean;
}

export interface SalarySimulationResult {
  // Paramètres de référence 2026
  pmss2026: number;
  smicMonthly2026: number;
  effectiveMonthlyHours: number;
  // Brut
  annualGrossTotal: number;
  monthlyGross: number;
  hourlyGross: number;
  overtimeMonthlyGross: number;
  // Cotisations
  totalEmployeeContributionsMonthly: number;
  totalEmployeeContributionsAnnual: number;
  effectiveContributionRatePercent: number;
  employerCostAnnual: number;
  employerCostMonthly: number;
  // Nets (mensuel sur 12 mois lissés & par mois de paie)
  netBeforeTaxMonthly: number;
  netBeforeTaxAnnual: number;
  netBeforeTaxHourly: number;
  netImposableMonthly: number;
  netImposableAnnual: number;
  netSocialMonthly: number;
  exemptOvertimeAnnual: number;
  // Avantages / retenues hors cotisations
  mealVoucherEmployeeMonthly: number;
  mealVoucherEmployerMonthly: number;
  transportRefundMonthly: number;
  teleworkAllowanceMonthly: number;
  // Impôt sur le revenu (PAS)
  appliedPasRatePercent: number;
  pasMonthly: number;
  pasAnnual: number;
  tmi: number;
  // Net réellement viré sur le compte bancaire
  netAfterTaxBankMonthly: number;
  netAfterTaxBankAnnual: number;
  netAfterTaxBankHourly: number;
  // Détail fiche de paie mensuelle
  lines: PayslipLineItem[];
}

/** Paramètres officiels URSSAF / AGIRC-ARRCO 2026 */
export const PAYROLL_2026 = {
  PASS: 48060,
  PMSS: 4005, // Plafond mensuel Sécurité sociale 2026
  SMIC_HOURLY: 12.51, // Au 1er décembre 2026
  SMIC_MONTHLY: 1897.35, // 151,67 h
  FULL_TIME_MONTHLY_HOURS: 151.67,
  // Taux salariaux secteur privé 2026
  VIEILLESSE_PLAFONNEE: 0.069, // ≤ 1 PMSS
  VIEILLESSE_DEPLAFONNEE: 0.004, // 100 % brut
  AGIRC_T1_WITH_CEG: 0.0401, // 3,15 % retraite + 0,86 % CEG (≤ 1 PMSS)
  AGIRC_T2_WITH_CEG: 0.0972, // 8,64 % retraite + 1,08 % CEG (1 à 8 PMSS)
  CET: 0.0014, // Si brut > PMSS, sur T1 + T2 (≤ 8 PMSS)
  APEC: 0.00024, // Cadre uniquement, ≤ 4 PMSS
  CSG_DEDUCTIBLE: 0.068, // sur 98,25 % (≤ 4 PMSS) + 100 % au-delà + part patronale mutuelle
  CSG_CRDS_NON_DEDUCTIBLE: 0.029, // 2,40 % CSG + 0,50 % CRDS
  CSG_ABATTEMENT_BASE: 0.9825,
  // Fonction publique (taux moyens de référence)
  FP_PENSION_CIVILE: 0.111,
  // Micro-entreprise (cotisations URSSAF 2026)
  MICRO_BNC: 0.246,
  MICRO_BIC_SERVICES: 0.212,
  MICRO_BIC_VENTE: 0.123,
};

export const DEFAULT_SALARY_INPUT: SalarySimulationInput = {
  annualGross: 48000,
  annualBonusGross: 0,
  status: 'cadre',
  monthsCount: 12,
  workTimePercent: 100,
  weeklyOvertimeHours: 0,
  mutuelleEmployeeMonthly: 35,
  mutuelleEmployerMonthly: 55,
  mealVoucherDaysPerMonth: 18,
  mealVoucherFaceValue: 10,
  mealVoucherEmployerSharePercent: 60,
  transportRefundMonthly: 44.4,
  teleworkAllowanceMonthly: 0,
  pasMode: 'auto_household',
  customPasRate: 10,
};

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

/**
 * Calcule un bulletin mensuel français détaillé (cotisations 2026, net imposable,
 * net social, PAS via le vrai barème fiscal, et net viré en banque).
 */
export function simulateFrenchSalary(
  input: SalarySimulationInput,
  household?: TaxHouseholdInput,
  rules: FiscalRules = RULES_INCOME_2026
): SalarySimulationResult {
  const workRatio = Math.min(1, Math.max(0.1, input.workTimePercent / 100));
  const baseAnnualGross = Math.max(0, input.annualGross) * workRatio;
  const bonusGross = Math.max(0, input.annualBonusGross);

  const baseMonthlyHours = PAYROLL_2026.FULL_TIME_MONTHLY_HOURS * workRatio;
  const overtimeMonthlyHours = Math.max(0, input.weeklyOvertimeHours) * (52 / 12);
  const effectiveMonthlyHours = round2(baseMonthlyHours + overtimeMonthlyHours);

  const baseHourlyGross =
    baseMonthlyHours > 0 ? baseAnnualGross / 12 / baseMonthlyHours : 0;
  // Heures sup majorées à +25 % (et exonérées d'IR dans la limite de 7 500 € nets/an)
  const overtimeMonthlyGross = round2(overtimeMonthlyHours * baseHourlyGross * 1.25);
  const annualOvertimeGross = overtimeMonthlyGross * 12;

  const annualGrossTotal = round2(baseAnnualGross + bonusGross + annualOvertimeGross);
  const monthlyGross = round2(annualGrossTotal / input.monthsCount);
  const smoothedMonthlyGross = round2(annualGrossTotal / 12);
  const hourlyGross =
    effectiveMonthlyHours > 0 ? round2(smoothedMonthlyGross / effectiveMonthlyHours) : 0;

  const lines: PayslipLineItem[] = [];
  let totalDeductibleContrib = 0;
  let totalNonDeductibleContrib = 0;
  let employerRateApprox = 0.42;

  const pmss = PAYROLL_2026.PMSS;
  const grossForCalc = smoothedMonthlyGross;

  if (input.status === 'cadre' || input.status === 'non_cadre') {
    const t1 = Math.min(grossForCalc, pmss);
    const t2 = Math.max(0, Math.min(grossForCalc, pmss * 8) - pmss);
    const base4Pmss = Math.min(grossForCalc, pmss * 4);
    const above4Pmss = Math.max(0, grossForCalc - pmss * 4);

    // 1. Retraite Sécurité sociale plafonnée (6,90 %)
    const vieillessePlaf = round2(t1 * PAYROLL_2026.VIEILLESSE_PLAFONNEE);
    lines.push({
      label: 'Assurance vieillesse plafonnée (≤ PMSS)',
      base: round2(t1),
      ratePercent: 6.9,
      employeeAmount: -vieillessePlaf,
      isDeductibleFromTaxable: true,
    });
    totalDeductibleContrib += vieillessePlaf;

    // 2. Retraite Sécurité sociale déplafonnée (0,40 %)
    const vieillesseDeplaf = round2(grossForCalc * PAYROLL_2026.VIEILLESSE_DEPLAFONNEE);
    lines.push({
      label: 'Assurance vieillesse déplafonnée',
      base: round2(grossForCalc),
      ratePercent: 0.4,
      employeeAmount: -vieillesseDeplaf,
      isDeductibleFromTaxable: true,
    });
    totalDeductibleContrib += vieillesseDeplaf;

    // 3. AGIRC-ARRCO Tranche 1 + CEG (4,01 %)
    const agircT1 = round2(t1 * PAYROLL_2026.AGIRC_T1_WITH_CEG);
    lines.push({
      label: 'Retraite complémentaire AGIRC-ARRCO + CEG (Tranche 1)',
      base: round2(t1),
      ratePercent: 4.01,
      employeeAmount: -agircT1,
      isDeductibleFromTaxable: true,
    });
    totalDeductibleContrib += agircT1;

    // 4. AGIRC-ARRCO Tranche 2 + CEG (9,72 %) si brut > PMSS
    if (t2 > 0) {
      const agircT2 = round2(t2 * PAYROLL_2026.AGIRC_T2_WITH_CEG);
      lines.push({
        label: 'Retraite complémentaire AGIRC-ARRCO + CEG (Tranche 2)',
        base: round2(t2),
        ratePercent: 9.72,
        employeeAmount: -agircT2,
        isDeductibleFromTaxable: true,
      });
      totalDeductibleContrib += agircT2;

      // 5. CET (0,14 %) dès que le salaire dépasse le PMSS (appliqué sur T1 + T2)
      const cetBase = Math.min(grossForCalc, pmss * 8);
      const cet = round2(cetBase * PAYROLL_2026.CET);
      lines.push({
        label: 'Contribution d’équilibre technique (CET)',
        base: round2(cetBase),
        ratePercent: 0.14,
        employeeAmount: -cet,
        isDeductibleFromTaxable: true,
      });
      totalDeductibleContrib += cet;
    }

    // 6. APEC (0,024 %) pour les cadres uniquement
    if (input.status === 'cadre') {
      const apec = round2(base4Pmss * PAYROLL_2026.APEC);
      lines.push({
        label: 'APEC (statut Cadre)',
        base: round2(base4Pmss),
        ratePercent: 0.024,
        employeeAmount: -apec,
        isDeductibleFromTaxable: true,
      });
      totalDeductibleContrib += apec;
      employerRateApprox = 0.44;
    } else {
      employerRateApprox = 0.38;
    }

    // 7. Mutuelle obligatoire (part salarié déductible du net imposable ; part employeur réintégrée !)
    const mutEmp = Math.max(0, input.mutuelleEmployeeMonthly);
    const mutPat = Math.max(0, input.mutuelleEmployerMonthly);
    if (mutEmp > 0) {
      lines.push({
        label: 'Complémentaire santé obligatoire (part salarié)',
        base: round2(mutEmp),
        ratePercent: null,
        employeeAmount: -round2(mutEmp),
        isDeductibleFromTaxable: true,
      });
      totalDeductibleContrib += mutEmp;
    }

    // 8. CSG déductible (6,80 %) & CSG/CRDS non déductible (2,90 %)
    // Assiette CSG = 98,25 % du brut (≤ 4 PMSS) + 100 % au-delà + part employeur mutuelle
    const csgBase = round2(
      base4Pmss * PAYROLL_2026.CSG_ABATTEMENT_BASE + above4Pmss + mutPat
    );
    const csgDed = round2(csgBase * PAYROLL_2026.CSG_DEDUCTIBLE);
    const csgCrdsNonDed = round2(csgBase * PAYROLL_2026.CSG_CRDS_NON_DEDUCTIBLE);

    lines.push({
      label: 'CSG déductible de l’impôt sur le revenu',
      base: csgBase,
      ratePercent: 6.8,
      employeeAmount: -csgDed,
      isDeductibleFromTaxable: true,
    });
    lines.push({
      label: 'CSG non déductible (2,40 %) + CRDS (0,50 %)',
      base: csgBase,
      ratePercent: 2.9,
      employeeAmount: -csgCrdsNonDed,
      isDeductibleFromTaxable: false,
    });

    totalDeductibleContrib += csgDed;
    totalNonDeductibleContrib += csgCrdsNonDed;
  } else if (input.status === 'fonction_publique') {
    const pensionCivile = round2(grossForCalc * PAYROLL_2026.FP_PENSION_CIVILE);
    const csgBase = round2(grossForCalc * PAYROLL_2026.CSG_ABATTEMENT_BASE);
    const csgDed = round2(csgBase * PAYROLL_2026.CSG_DEDUCTIBLE);
    const csgCrdsNonDed = round2(csgBase * PAYROLL_2026.CSG_CRDS_NON_DEDUCTIBLE);

    lines.push(
      {
        label: 'Retenue pour pension civile (Fonction publique)',
        base: round2(grossForCalc),
        ratePercent: 11.1,
        employeeAmount: -pensionCivile,
        isDeductibleFromTaxable: true,
      },
      {
        label: 'CSG déductible de l’impôt sur le revenu',
        base: csgBase,
        ratePercent: 6.8,
        employeeAmount: -csgDed,
        isDeductibleFromTaxable: true,
      },
      {
        label: 'CSG non déductible + CRDS',
        base: csgBase,
        ratePercent: 2.9,
        employeeAmount: -csgCrdsNonDed,
        isDeductibleFromTaxable: false,
      }
    );
    totalDeductibleContrib = pensionCivile + csgDed;
    totalNonDeductibleContrib = csgCrdsNonDed;
    employerRateApprox = 0.55;
  } else {
    // Micro-entreprise / Indépendant (cotisations sociales URSSAF sur CA)
    const rate =
      input.status === 'independant_bnc'
        ? PAYROLL_2026.MICRO_BNC
        : input.status === 'independant_bic_services'
        ? PAYROLL_2026.MICRO_BIC_SERVICES
        : PAYROLL_2026.MICRO_BIC_VENTE;
    const urssaf = round2(grossForCalc * rate);
    lines.push({
      label: 'Cotisations sociales URSSAF (Micro-entreprise)',
      base: round2(grossForCalc),
      ratePercent: round2(rate * 100),
      employeeAmount: -urssaf,
      isDeductibleFromTaxable: true,
    });
    totalDeductibleContrib = urssaf;
    employerRateApprox = 0;
  }

  const totalEmployeeContributionsMonthly = round2(
    totalDeductibleContrib + totalNonDeductibleContrib
  );
  const totalEmployeeContributionsAnnual = round2(totalEmployeeContributionsMonthly * 12);
  const effectiveContributionRatePercent =
    grossForCalc > 0
      ? round2((totalEmployeeContributionsMonthly / grossForCalc) * 100)
      : 0;

  // Titres-restaurant, transport et télétravail (uniquement salariés)
  const isSalaried =
    input.status === 'cadre' ||
    input.status === 'non_cadre' ||
    input.status === 'fonction_publique';

  const employerShareRatio =
    Math.min(60, Math.max(50, input.mealVoucherEmployerSharePercent)) / 100;
  const mealVoucherTotal = isSalaried
    ? Math.max(0, input.mealVoucherDaysPerMonth) * Math.max(0, input.mealVoucherFaceValue)
    : 0;
  const mealVoucherEmployerMonthly = round2(mealVoucherTotal * employerShareRatio);
  const mealVoucherEmployeeMonthly = round2(mealVoucherTotal - mealVoucherEmployerMonthly);
  const transportRefundMonthly = isSalaried ? round2(Math.max(0, input.transportRefundMonthly)) : 0;
  const teleworkAllowanceMonthly = isSalaried
    ? round2(Math.max(0, input.teleworkAllowanceMonthly))
    : 0;

  // Net avant impôt (hors titres-restaurant qui sont une retenue sur net à payer)
  const netBeforeTaxMonthly = round2(
    Math.max(0, grossForCalc - totalEmployeeContributionsMonthly)
  );
  const netBeforeTaxAnnual = round2(netBeforeTaxMonthly * 12);
  const netBeforeTaxHourly =
    effectiveMonthlyHours > 0 ? round2(netBeforeTaxMonthly / effectiveMonthlyHours) : 0;

  // Heures sup exonérées d'IR (plafonnées à 7 500 € nets / an)
  const overtimeNetRatio =
    grossForCalc > 0 ? netBeforeTaxMonthly / grossForCalc : 0.78;
  const exemptOvertimeAnnual = Math.min(
    rules.exemptOvertimeCap,
    Math.round(annualOvertimeGross * overtimeNetRatio)
  );

  // Net imposable (Net fiscal) :
  // = Brut − cotisations déductibles + part employeur mutuelle − heures sup exonérées
  const mutPatReintegration = isSalaried ? Math.max(0, input.mutuelleEmployerMonthly) : 0;
  const netImposableMonthly = round2(
    Math.max(
      0,
      grossForCalc - totalDeductibleContrib + mutPatReintegration - exemptOvertimeAnnual / 12
    )
  );
  const netImposableAnnual = Math.round(netImposableMonthly * 12);

  // Montant net social (CAF/MSA) ≈ Net avant impôt + part salariale mutuelle obligatoire non déduite ? Non,
  // en pratique Net Social ≈ Brut − cotisations sociales obligatoires (y compris CSG/CRDS) + avantages soumis.
  const netSocialMonthly = round2(
    Math.max(0, grossForCalc - totalEmployeeContributionsMonthly + (isSalaried ? input.mutuelleEmployeeMonthly * 0 : 0))
  );

  // Calcul du Prélèvement à la source (PAS) via le vrai moteur fiscal CalculIR !
  let appliedPasRatePercent = 0;
  let pasAnnual = 0;
  let tmi = 0;

  if (input.pasMode === 'custom_rate') {
    appliedPasRatePercent = Math.min(45, Math.max(0, input.customPasRate));
    pasAnnual = Math.round((netImposableAnnual * appliedPasRatePercent) / 100);
  } else {
    const simPayslip: PayslipEntry = {
      id: 'sim-salary',
      declarant: 1,
      month: 12,
      year: rules.incomeYear,
      label: `Simulation ${rules.incomeYear}`,
      grossSalary: smoothedMonthlyGross,
      netImposable: netImposableMonthly,
      cumulNetImposable: netImposableAnnual,
      pasWithheld: 0,
      cumulPasWithheld: 0,
      pasRate: null,
      netPaid: netBeforeTaxMonthly,
      exemptOvertime: Math.round(exemptOvertimeAnnual / 12),
      source: 'manual',
    };

    const soloHousehold: TaxHouseholdInput = {
      incomeYearMode: rules.incomeYear,
      maritalStatus: 'single',
      childrenFullCustody: 0,
      childrenSharedCustody: 0,
      singleParent: false,
      raisedChildAloneCaseL: false,
      disabilityHalfParts: 0,
      declarant1ExpenseMode: 'abattement10',
      declarant2ExpenseMode: 'abattement10',
      declarant1RealExpenses: {
        annualKm: 0,
        fiscalHorsepower: 5,
        isElectric: false,
        mealsCount: 0,
        mealUnitCost: 5.35,
        teleworkDays: 0,
        otherExpenses: 0,
      },
      declarant2RealExpenses: {
        annualKm: 0,
        fiscalHorsepower: 5,
        isElectric: false,
        mealsCount: 0,
        mealUnitCost: 5.35,
        teleworkDays: 0,
        otherExpenses: 0,
      },
      otherIncomes: { ...DEFAULT_OTHER_INCOMES },
      perContributions: 0,
      perAvailableCeiling: null,
      alimonyPaid: 0,
      donationsColuche: 0,
      donationsGeneral: 0,
      childrenCollege: 0,
      childrenLycee: 0,
      childrenSuperieur: 0,
      homeEmploymentExpenses: 0,
      childcareExpenses: 0,
      childcareChildrenCount: 0,
      childcareSharedExpenses: 0,
      childcareSharedChildrenCount: 0,
      unionDues: 0,
      januaryAdvanceMode: 'none',
      januaryAdvanceManual: 0,
      projectionMode: 'cumul_or_sum',
      inflationProjectionPercent: 0,
    };

    const targetHousehold =
      input.pasMode === 'auto_household' && household
        ? { ...household, incomeYearMode: rules.incomeYear, otherIncomes: { ...DEFAULT_OTHER_INCOMES } }
        : soloHousehold;

    // Micro-entreprise : appliquer les abattements micro (5KO/5KP/5HQ) au lieu des salaires
    const taxRes =
      input.status === 'independant_bnc' ||
      input.status === 'independant_bic_services' ||
      input.status === 'independant_bic_vente'
        ? calculateFrenchIncomeTax(
            [],
            {
              ...targetHousehold,
              otherIncomes: {
                ...DEFAULT_OTHER_INCOMES,
                microBnc: input.status === 'independant_bnc' ? annualGrossTotal : 0,
                microBicServices:
                  input.status === 'independant_bic_services' ? annualGrossTotal : 0,
                microBicVente: input.status === 'independant_bic_vente' ? annualGrossTotal : 0,
              },
            },
            rules
          )
        : calculateFrenchIncomeTax([simPayslip], targetHousehold, rules);

    pasAnnual = Math.max(0, taxRes.impotApresDecote);
    appliedPasRatePercent =
      netImposableAnnual > 0
        ? Math.round((pasAnnual / netImposableAnnual) * 1000) / 10
        : 0;
    tmi = taxRes.tmi;
  }

  const pasMonthly = round2(pasAnnual / 12);

  // Net réellement viré en banque par mois (lissé sur 12 mois)
  const netAfterTaxBankMonthly = round2(
    Math.max(
      0,
      netBeforeTaxMonthly -
        pasMonthly -
        mealVoucherEmployeeMonthly +
        transportRefundMonthly +
        teleworkAllowanceMonthly
    )
  );
  const netAfterTaxBankAnnual = round2(netAfterTaxBankMonthly * 12);
  const netAfterTaxBankHourly =
    effectiveMonthlyHours > 0
      ? round2(netAfterTaxBankMonthly / effectiveMonthlyHours)
      : 0;

  const employerCostAnnual = round2(
    annualGrossTotal * (1 + employerRateApprox) +
      (mutPatReintegration + mealVoucherEmployerMonthly + transportRefundMonthly + teleworkAllowanceMonthly) * 12
  );
  const employerCostMonthly = round2(employerCostAnnual / 12);

  return {
    pmss2026: PAYROLL_2026.PMSS,
    smicMonthly2026: PAYROLL_2026.SMIC_MONTHLY,
    effectiveMonthlyHours,
    annualGrossTotal,
    monthlyGross,
    hourlyGross,
    overtimeMonthlyGross,
    totalEmployeeContributionsMonthly,
    totalEmployeeContributionsAnnual,
    effectiveContributionRatePercent,
    employerCostAnnual,
    employerCostMonthly,
    netBeforeTaxMonthly,
    netBeforeTaxAnnual,
    netBeforeTaxHourly,
    netImposableMonthly,
    netImposableAnnual,
    netSocialMonthly,
    exemptOvertimeAnnual,
    mealVoucherEmployeeMonthly,
    mealVoucherEmployerMonthly,
    transportRefundMonthly,
    teleworkAllowanceMonthly,
    appliedPasRatePercent,
    pasMonthly,
    pasAnnual,
    tmi,
    netAfterTaxBankMonthly,
    netAfterTaxBankAnnual,
    netAfterTaxBankHourly,
    lines,
  };
}

/**
 * Conversion inverse (Net → Brut) par dichotomie exacte sur simulateFrenchSalary :
 * trouve le salaire brut annuel correspondant à un net avant impôt OU un net après impôt souhaité.
 */
export function solveGrossFromTargetNet(
  targetMonthlyNet: number,
  targetType: 'before_tax' | 'after_tax',
  baseInput: SalarySimulationInput,
  household?: TaxHouseholdInput,
  rules: FiscalRules = RULES_INCOME_2026
): number {
  if (targetMonthlyNet <= 0) return 0;
  let low = 0;
  let high = Math.max(targetMonthlyNet * 24, 50000);

  // Étend la borne haute si nécessaire (très hauts salaires)
  for (let i = 0; i < 6; i++) {
    const check = simulateFrenchSalary({ ...baseInput, annualGross: high }, household, rules);
    const val =
      targetType === 'before_tax'
        ? check.netBeforeTaxMonthly
        : check.netAfterTaxBankMonthly;
    if (val >= targetMonthlyNet) break;
    high *= 2;
  }

  for (let iter = 0; iter < 32; iter++) {
    const mid = (low + high) / 2;
    const sim = simulateFrenchSalary({ ...baseInput, annualGross: mid }, household, rules);
    const val =
      targetType === 'before_tax'
        ? sim.netBeforeTaxMonthly
        : sim.netAfterTaxBankMonthly;
    if (val < targetMonthlyNet) {
      low = mid;
    } else {
      high = mid;
    }
  }

  return Math.round((low + high) / 2);
}
