import { describe, it, expect } from 'vitest';
import {
  calculateFrenchIncomeTax,
  calculateMileageCost,
  calculateFiscalParts,
  type PayslipEntry,
  type TaxHouseholdInput,
} from '../shared/taxEngine.js';
import { OFFICIAL_FISCAL_RULES_2026 } from '../shared/fiscalRules.js';

function makeBaseHousehold(overrides: Partial<TaxHouseholdInput> = {}): TaxHouseholdInput {
  return {
    maritalStatus: 'single',
    childrenFullCustody: 0,
    childrenSharedCustody: 0,
    singleParent: false,
    disabilityHalfParts: 0,
    declarant1ExpenseMode: 'abattement10',
    declarant2ExpenseMode: 'abattement10',
    declarant1RealExpenses: {
      annualKm: 0,
      fiscalHorsepower: 5,
      isElectric: false,
      mealsCount: 0,
      mealUnitCost: 0,
      teleworkDays: 0,
      otherExpenses: 0,
    },
    declarant2RealExpenses: {
      annualKm: 0,
      fiscalHorsepower: 5,
      isElectric: false,
      mealsCount: 0,
      mealUnitCost: 0,
      teleworkDays: 0,
      otherExpenses: 0,
    },
    perContributions: 0,
    alimonyPaid: 0,
    donationsColuche: 0,
    donationsGeneral: 0,
    childrenCollege: 0,
    childrenLycee: 0,
    childrenSuperieur: 0,
    homeEmploymentExpenses: 0,
    childcareExpenses: 0,
    childcareChildrenCount: 0,
    unionDues: 0,
    projectionMode: 'cumul_or_sum',
    inflationProjectionPercent: 0,
    ...overrides,
  };
}

function makeDecemberPayslip(
  declarant: 1 | 2,
  cumulNetImposable: number,
  cumulPasWithheld: number
): PayslipEntry {
  return {
    id: `dec-${declarant}`,
    declarant,
    month: 12,
    year: 2025,
    label: 'Décembre 2025',
    grossSalary: Math.round((cumulNetImposable / 12) * 1.25),
    netImposable: Math.round(cumulNetImposable / 12),
    cumulNetImposable,
    pasWithheld: Math.round(cumulPasWithheld / 12),
    cumulPasWithheld,
    pasRate: null,
    netPaid: Math.round((cumulNetImposable - cumulPasWithheld) / 12),
    exemptOvertime: 0,
    source: 'manual',
  };
}

describe('Moteur fiscal français (Loi de Finances 2026)', () => {
  it('calcule correctement le nombre de parts fiscales (quotient familial)', () => {
    expect(calculateFiscalParts(makeBaseHousehold()).parts).toBe(1);
    expect(
      calculateFiscalParts(makeBaseHousehold({ maritalStatus: 'married_pacs' })).parts
    ).toBe(2);
    expect(
      calculateFiscalParts(
        makeBaseHousehold({ maritalStatus: 'married_pacs', childrenFullCustody: 3 })
      ).parts
    ).toBe(4); // 2 + 0.5 + 0.5 + 1
    expect(
      calculateFiscalParts(
        makeBaseHousehold({
          maritalStatus: 'single',
          childrenFullCustody: 1,
          singleParent: true,
        })
      ).parts
    ).toBe(2); // 1 + 0.5 + 0.5 (case T)
  });

  it('applique exactement le barème progressif 2026 et l’abattement de 10 % pour un célibataire', () => {
    // Net imposable annuel = 40 000 € -> abattement 10% = 4 000 € -> RNI = 36 000 €
    // Tranche 0% : 0 à 11 600 -> 0
    // Tranche 11% : (29 579 - 11 600) * 0.11 = 17 979 * 0.11 = 1 977,69
    // Tranche 30% : (36 000 - 29 579) * 0.30 = 6 421 * 0.30 = 1 926,30
    // Total impôt brut = round(3 903,99) = 3 904 € (> 1 982 € donc pas de décote)
    const payslips = [makeDecemberPayslip(1, 40000, 3500)];
    const res = calculateFrenchIncomeTax(payslips, makeBaseHousehold(), OFFICIAL_FISCAL_RULES_2026);

    expect(res.declarant1.abattement10Amount).toBe(4000);
    expect(res.revenuNetImposable).toBe(36000);
    expect(res.impotBrut).toBe(3904);
    expect(res.decote).toBe(0);
    expect(res.impotNetTotal).toBe(3904);
    expect(res.soldeAPayer).toBe(404); // 3 904 - 3 500
    expect(res.paymentSchedule.type).toBe('four_installments'); // > 300 € -> 4 mensualités
    expect(res.tmi).toBe(30);
  });

  it('applique la décote 2026 pour un revenu modeste célibataire', () => {
    // Net imposable = 22 000 € -> abattement 10% = 2 200 € -> RNI = 19 800 €
    // Impôt brut = (19 800 - 11 600) * 0.11 = 902 € (< 1 982 €)
    // Décote = round(897 - 0.4525 * 902) = round(897 - 408.155) = 489 €
    // Impôt net = 902 - 489 = 413 €
    const payslips = [makeDecemberPayslip(1, 22000, 500)];
    const res = calculateFrenchIncomeTax(payslips, makeBaseHousehold(), OFFICIAL_FISCAL_RULES_2026);

    expect(res.impotBrut).toBe(902);
    expect(res.decote).toBe(489);
    expect(res.impotNetTotal).toBe(413);
    expect(res.soldeAPayer).toBe(-87); // Remboursement de 87 € !
    expect(res.paymentSchedule.type).toBe('refund');
  });

  it('applique le plafonnement du quotient familial (1 807 € par demi-part) sur haut revenu', () => {
    // Couple marié avec 2 enfants (3 parts = +1 part supplémentaire -> plafond 3 614 €)
    // Net imposable D1 = 120 000 €, D2 = 80 000 € -> abattements : 12 000 € + 8 000 € -> RNI = 180 000 €
    const payslips = [
      makeDecemberPayslip(1, 120000, 20000),
      makeDecemberPayslip(2, 80000, 10000),
    ];
    const res = calculateFrenchIncomeTax(
      payslips,
      makeBaseHousehold({ maritalStatus: 'married_pacs', childrenFullCustody: 2 }),
      OFFICIAL_FISCAL_RULES_2026
    );

    expect(res.parts).toBe(3);
    expect(res.plafonnementQfApplied).toBe(true);
    expect(res.impotBrut).toBe(res.impotAvecBaseParts - 3614);
  });

  it('calcule correctement le barème kilométrique 2026 et la majoration +20 % électrique', () => {
    // 5 CV, 10 000 km -> 10000 * 0.357 + 1395 = 4 965 €
    expect(calculateMileageCost(10000, 5, false, OFFICIAL_FISCAL_RULES_2026)).toBe(4965);
    // Véhicule 100% électrique -> 4 965 * 1.2 = 5 958 €
    expect(calculateMileageCost(10000, 5, true, OFFICIAL_FISCAL_RULES_2026)).toBe(5958);
  });

  it('applique le plafond doublé des dons Coluche 2026 (75 % jusqu’à 2 000 €)', () => {
    const payslips = [makeDecemberPayslip(1, 50000, 4000)];
    const res = calculateFrenchIncomeTax(
      payslips,
      makeBaseHousehold({ donationsColuche: 2000 }),
      OFFICIAL_FISCAL_RULES_2026
    );
    expect(res.reductionsDetail.donationsColuche).toBe(1500); // 75% de 2000 €
  });

  it('projette automatiquement sur 12 mois lorsque seules quelques fiches de paie sont fournies', () => {
    const payslips: PayslipEntry[] = [
      {
        id: 'jan',
        declarant: 1,
        month: 1,
        year: 2026,
        label: 'Janvier 2026',
        grossSalary: 3500,
        netImposable: 2800,
        cumulNetImposable: 2800,
        pasWithheld: 200,
        cumulPasWithheld: 200,
        pasRate: 7.1,
        netPaid: 2500,
        exemptOvertime: 0,
        source: 'manual',
      },
      {
        id: 'feb',
        declarant: 1,
        month: 2,
        year: 2026,
        label: 'Février 2026',
        grossSalary: 3500,
        netImposable: 2800,
        cumulNetImposable: 5600,
        pasWithheld: 200,
        cumulPasWithheld: 400,
        pasRate: 7.1,
        netPaid: 2500,
        exemptOvertime: 0,
        source: 'manual',
      },
    ];
    const res = calculateFrenchIncomeTax(
      payslips,
      makeBaseHousehold({ projectionMode: 'annualize_12_months' }),
      OFFICIAL_FISCAL_RULES_2026
    );

    expect(res.declarant1.usedProjection).toBe(true);
    expect(res.declarant1.annualNetImposable).toBe(33600);
    expect(res.declarant1.annualPasWithheld).toBe(2400);
  });
});
