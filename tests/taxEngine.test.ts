import { describe, it, expect } from 'vitest';
import {
  calculateFrenchIncomeTax,
  calculateMileageCost,
  calculateFiscalParts,
  computePerOptimization,
  computeWhatIfScenarios,
  DEFAULT_OTHER_INCOMES,
  type PayslipEntry,
  type TaxHouseholdInput,
} from '../shared/taxEngine.js';
import { RULES_INCOME_2025, RULES_INCOME_2026 } from '../shared/fiscalRules.js';

function makeBaseHousehold(overrides: Partial<TaxHouseholdInput> = {}): TaxHouseholdInput {
  return {
    incomeYearMode: 'auto',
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
    ...overrides,
  };
}

function makeDecemberPayslip(
  declarant: 1 | 2,
  cumulNetImposable: number,
  cumulPasWithheld: number,
  year = 2025
): PayslipEntry {
  return {
    id: `dec-${declarant}-${year}`,
    declarant,
    month: 12,
    year,
    label: `Décembre ${year}`,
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

describe('Moteur fiscal français — cas de référence (vérifiés OpenFisca / CGI)', () => {
  it('sélectionne automatiquement le barème 2025 ou 2026 selon l’année des fiches de paie', () => {
    const res2025 = calculateFrenchIncomeTax(
      [makeDecemberPayslip(1, 40000, 3500, 2025)],
      makeBaseHousehold()
    );
    const res2026 = calculateFrenchIncomeTax(
      [makeDecemberPayslip(1, 40000, 3500, 2026)],
      makeBaseHousehold()
    );

    expect(res2025.detectedIncomeYear).toBe(2025);
    expect(res2025.rulesUsed.id).toBe('revenus-2025');
    expect(res2025.impotNetTotal).toBe(3904); // Validé à l'euro près sur OpenFisca /calculate

    expect(res2026.detectedIncomeYear).toBe(2026);
    expect(res2026.rulesUsed.id).toBe('revenus-2026');
    expect(res2026.impotNetTotal).toBeLessThan(res2025.impotNetTotal);
  });

  it('calcule correctement le quotient familial (couple, enfants, parent isolé, case L, veuf avec enfants)', () => {
    expect(calculateFiscalParts(makeBaseHousehold()).parts).toBe(1);
    expect(
      calculateFiscalParts(makeBaseHousehold({ maritalStatus: 'married_pacs', childrenFullCustody: 3 }))
        .parts
    ).toBe(4);
    expect(
      calculateFiscalParts(
        makeBaseHousehold({ maritalStatus: 'single', childrenFullCustody: 1, singleParent: true })
      ).parts
    ).toBe(2);
    expect(
      calculateFiscalParts(
        makeBaseHousehold({ maritalStatus: 'single', raisedChildAloneCaseL: true })
      ).parts
    ).toBe(1.5);
    expect(
      calculateFiscalParts(
        makeBaseHousehold({ maritalStatus: 'widowed', childrenFullCustody: 1 })
      ).parts
    ).toBe(2.5); // Veuf avec 1 enfant : 2 parts de base + 0,5 enfant
  });

  it('applique la décote exacte (revenus 2025) pour célibataire et pour couple', () => {
    // Célibataire 22 000 € net imp. -> RNI 19 800 € -> impôt brut 902 € -> décote 489 € -> net 413 €
    const solo = calculateFrenchIncomeTax(
      [makeDecemberPayslip(1, 22000, 500, 2025)],
      makeBaseHousehold(),
      RULES_INCOME_2025
    );
    expect(solo.impotBrut).toBe(902);
    expect(solo.decote).toBe(489);
    expect(solo.impotNetTotal).toBe(413);
    expect(solo.soldeAPayer).toBe(-87);

    // Couple 42 000 € net imp. -> RNI 37 800 € -> QF 18 900 € -> impôt brut 1 606 €
    // Décote couple : round(1483 - 0.4525 * 1606) = round(756.285) = 756 € -> net 850 €
    const couple = calculateFrenchIncomeTax(
      [
        makeDecemberPayslip(1, 22000, 400, 2025),
        makeDecemberPayslip(2, 20000, 400, 2025),
      ],
      makeBaseHousehold({ maritalStatus: 'married_pacs' }),
      RULES_INCOME_2025
    );
    expect(couple.impotBrut).toBe(1606);
    expect(couple.decote).toBe(756);
    expect(couple.impotNetTotal).toBe(850);
  });

  it('applique le plafonnement du quotient familial (couple 2 enfants, case L, invalidité)', () => {
    const couple = calculateFrenchIncomeTax(
      [
        makeDecemberPayslip(1, 120000, 20000, 2025),
        makeDecemberPayslip(2, 80000, 10000, 2025),
      ],
      makeBaseHousehold({ maritalStatus: 'married_pacs', childrenFullCustody: 2 }),
      RULES_INCOME_2025
    );
    expect(couple.plafonnementQfApplied).toBe(true);
    expect(couple.impotBrut).toBe(couple.impotAvecBaseParts - 3614);

    // Case L plafonnée à 1 079 € (2025)
    const caseL = calculateFrenchIncomeTax(
      [makeDecemberPayslip(1, 90000, 15000, 2025)],
      makeBaseHousehold({ raisedChildAloneCaseL: true }),
      RULES_INCOME_2025
    );
    expect(caseL.plafonnementQfApplied).toBe(true);
    expect(caseL.impotBrut).toBe(caseL.impotAvecBaseParts - 1079);

    // Invalidité : bénéficie de la réduction complémentaire post-plafonnement (1 801 €)
    const invalidite = calculateFrenchIncomeTax(
      [makeDecemberPayslip(1, 120000, 25000, 2025)],
      makeBaseHousehold({ disabilityHalfParts: 1 }),
      RULES_INCOME_2025
    );
    expect(invalidite.plafonnementQfApplied).toBe(true);
    expect(invalidite.complementaryReductionAfterCap).toBeGreaterThan(0);
  });

  it('applique le seuil de 61 € AVANT les crédits d’impôt et le seuil de restitution de 8 €', () => {
    // Revenu générant 44 € d'impôt après décote -> ramené à 0 € avant crédit d'impôt,
    // puis crédit emploi à domicile 500 € intégralement remboursé !
    const res = calculateFrenchIncomeTax(
      [makeDecemberPayslip(1, 19430, 0, 2025)],
      makeBaseHousehold({ homeEmploymentExpenses: 1000 }),
      RULES_INCOME_2025
    );
    expect(res.collectionThresholdBeforeCreditsApplied).toBe(true);
    expect(res.impotApresReductions).toBe(0);
    expect(res.impotNetTotal).toBe(-500);
    expect(res.soldeAPayer).toBe(-500);

    // Restitution de 5 € (< 8 €) non versée
    const smallRefund = calculateFrenchIncomeTax(
      [makeDecemberPayslip(1, 40000, 3909, 2025)],
      makeBaseHousehold(),
      RULES_INCOME_2025
    );
    expect(smallRefund.soldeBrutAvantSeuilRestitution).toBe(-5);
    expect(smallRefund.minRefundThresholdApplied).toBe(true);
    expect(smallRefund.soldeAPayer).toBe(0);
  });

  it('intègre l’avance de 60 % des crédits d’impôt versée en janvier', () => {
    const sansAvance = calculateFrenchIncomeTax(
      [makeDecemberPayslip(1, 40000, 3904, 2025)],
      makeBaseHousehold({ homeEmploymentExpenses: 2000, januaryAdvanceMode: 'none' }),
      RULES_INCOME_2025
    );
    const avecAvance = calculateFrenchIncomeTax(
      [makeDecemberPayslip(1, 40000, 3904, 2025)],
      makeBaseHousehold({ homeEmploymentExpenses: 2000, januaryAdvanceMode: 'auto60' }),
      RULES_INCOME_2025
    );

    expect(sansAvance.creditsDetail.homeEmployment).toBe(1000);
    expect(sansAvance.soldeAPayer).toBe(-1000);
    expect(avecAvance.januaryAdvanceReceived).toBe(600);
    expect(avecAvance.soldeAPayer).toBe(-400); // Il ne reste que les 40 % à l'été
  });

  it('divise par deux le plafond des frais de garde en garde alternée (1 750 €)', () => {
    const res = calculateFrenchIncomeTax(
      [makeDecemberPayslip(1, 45000, 4000, 2025)],
      makeBaseHousehold({
        childrenSharedCustody: 1,
        childcareSharedExpenses: 3000,
        childcareSharedChildrenCount: 1,
      }),
      RULES_INCOME_2025
    );
    expect(res.creditsDetail.childcare).toBe(875); // 50% de 1 750 €
  });

  it('calcule correctement les autres revenus (pensions, micro-foncier, dividendes PFU vs 2OP, micro-entreprise)', () => {
    // Retraité avec 25 000 € de pension -> abattement 10 % = 2 500 € -> taxable 22 500 €
    const pension = calculateFrenchIncomeTax(
      [],
      makeBaseHousehold({
        otherIncomes: { ...DEFAULT_OTHER_INCOMES, pensionsD1: 25000 },
      }),
      RULES_INCOME_2025
    );
    expect(pension.otherIncomesSummary.pensionsAbattement).toBe(2500);
    expect(pension.otherIncomesSummary.pensionsTaxable).toBe(22500);

    // Contribuable dans la tranche 11 % avec 5 000 € de dividendes :
    // Option barème 2OP (abattement 40 % -> 3 000 € × 11 % = 330 €) < PFU (5 000 € × 12,8 % = 640 €)
    const divLow = calculateFrenchIncomeTax(
      [makeDecemberPayslip(1, 20000, 0, 2025)],
      makeBaseHousehold({
        otherIncomes: { ...DEFAULT_OTHER_INCOMES, dividends: 5000, capitalTaxMode: 'auto' },
      }),
      RULES_INCOME_2025
    );
    expect(divLow.otherIncomesSummary.capitalRecommendedMode).toBe('bareme');
    expect(divLow.otherIncomesSummary.capitalChosenMode).toBe('bareme');

    // Micro-foncier 10 000 € (-30 % = 7 000 €) + Micro-BNC 10 000 € (-34 % = 6 600 €)
    const mix = calculateFrenchIncomeTax(
      [],
      makeBaseHousehold({
        otherIncomes: {
          ...DEFAULT_OTHER_INCOMES,
          microFoncierGross: 10000,
          microBnc: 10000,
        },
      }),
      RULES_INCOME_2025
    );
    expect(mix.otherIncomesSummary.foncierTaxable).toBe(7000);
    expect(mix.otherIncomesSummary.microEnterpriseTaxable).toBe(6600);
  });

  it('applique la CDHR avec décote de lissage entre 250 k€ et 330 k€ (formule OpenFisca)', () => {
    // Célibataire avec 280 000 € de dividendes au PFU (12,8 % IR -> sous le seuil de 20 % CDHR)
    const res = calculateFrenchIncomeTax(
      [],
      makeBaseHousehold({
        otherIncomes: { ...DEFAULT_OTHER_INCOMES, dividends: 280000, capitalTaxMode: 'pfu' },
      }),
      RULES_INCOME_2025
    );
    expect(res.revenuFiscalDeReference).toBe(280000);
    expect(res.cdhrDecote).toBeGreaterThan(0); // Décote de lissage active sous 330 k€
    expect(res.cehr).toBe(900); // 3 % de (280 000 - 250 000)
  });

  it('calcule le comparateur taux individualisé/foyer, l’optimiseur PER et les scénarios « Et si… ? »', () => {
    const couplePayslips = [
      makeDecemberPayslip(1, 60000, 6000, 2025),
      makeDecemberPayslip(2, 24000, 1200, 2025),
    ];
    const hh = makeBaseHousehold({ maritalStatus: 'married_pacs' });
    const res = calculateFrenchIncomeTax(couplePayslips, hh, RULES_INCOME_2025);

    expect(res.couplePasComparison).not.toBeNull();
    expect(res.couplePasComparison!.d1IndividualRate).toBeGreaterThan(
      res.couplePasComparison!.d2IndividualRate
    );

    const perOpt = computePerOptimization(couplePayslips, hh, 3000, RULES_INCOME_2025);
    expect(perOpt.taxSavings).toBe(900); // TMI 30 % × 3 000 €
    expect(perOpt.effectiveRate).toBe(30);

    const whatIf = computeWhatIfScenarios(couplePayslips, hh, RULES_INCOME_2025);
    expect(whatIf.length).toBe(4);
    expect(whatIf[0].deltaTax).toBeLessThan(0); // +1 enfant réduit l'impôt
  });

  it('calcule le barème kilométrique 2025/2026 et la majoration +20 % électrique', () => {
    expect(calculateMileageCost(10000, 5, false, RULES_INCOME_2025)).toBe(4965);
    expect(calculateMileageCost(10000, 5, true, RULES_INCOME_2026)).toBe(5958);
  });

  it('projette sans surestimer une prime de début d’année en mode cumul_plus_remaining', () => {
    // Cas réel : avril avec prime Q1 déjà dans le cumul (50 838,04 €) et mois habituel à 3 312,72 €
    const aprilSlip: PayslipEntry = {
      id: 'apr-2026',
      declarant: 1,
      month: 4,
      year: 2026,
      label: 'Avril 2026',
      grossSalary: 4000,
      netImposable: 3312.72,
      cumulNetImposable: 50838.04,
      pasWithheld: 341.21,
      cumulPasWithheld: 5236.31,
      pasRate: 10.3,
      netPaid: 2730.86,
      exemptOvertime: 0,
      source: 'pdf',
    };

    const smart = calculateFrenchIncomeTax(
      [aprilSlip],
      makeBaseHousehold({ projectionMode: 'cumul_plus_remaining' }),
      RULES_INCOME_2026
    );
    const linear = calculateFrenchIncomeTax(
      [aprilSlip],
      makeBaseHousehold({ projectionMode: 'annualize_12_months' }),
      RULES_INCOME_2026
    );

    // 50 838,04 + 3 312,72 * 8 = 77 339,80 -> 77 340 €
    expect(smart.declarant1.annualNetImposable).toBe(77340);
    // 5 236,31 + 341,21 * 8 = 7 965,99 -> 7 966 €
    expect(smart.declarant1.annualPasWithheld).toBe(7966);
    expect(linear.declarant1.annualNetImposable).toBe(152514);
  });

  it('calcule les prélèvements sociaux (17,2 %), la CSG déductible (6,8 %), PV/MV, RSU, BSPCE et la case 8UU/3916', () => {
    const res = calculateFrenchIncomeTax(
      [makeDecemberPayslip(1, 50000, 4500, 2025)],
      makeBaseHousehold({
        otherIncomes: {
          ...DEFAULT_OTHER_INCOMES,
          microFoncierGross: 10000, // net 7 000 € -> CSG déd. 476 €
          capitalGains: 10000,
          capitalLosses: 2000, // net PV = 8 000 €
          rsuGain: 20000, // abattement 50 % -> 10 000 € au barème
          bspceGain: 10000, // 12,8 % IR = 1 280 €
          capitalTaxMode: 'pfu',
          hasForeignAccounts: true,
          foreignAccountsCount: 2,
        },
      }),
      RULES_INCOME_2025
    );

    expect(res.otherIncomesSummary.netCapitalGains).toBe(8000);
    expect(res.otherIncomesSummary.rsuTaxable).toBe(10000);
    expect(res.otherIncomesSummary.bspcePfuIr).toBe(1280);
    expect(res.otherIncomesSummary.deductibleCsgAmount).toBe(476); // 6,8 % de 7 000 €
    // PS 17,2 % sur 7 000 (foncier) + 20 000 (RSU) = 27 000 -> 4 644 € appelés par la DGFiP
    // PS 17,2 % sur 8 000 (PV) + 10 000 (BSPCE) = 18 000 -> 3 096 € côté placements/banque
    expect(res.otherIncomesSummary.socialContributionsDueDgfip).toBe(4644);
    expect(res.otherIncomesSummary.socialContributionsBankWithheld).toBe(3096);
    expect(res.otherIncomesSummary.socialContributions).toBe(7740);
    expect(res.declarationBoxes.some((b) => b.code === '8UU / 3916')).toBe(true);
    expect(res.declarationBoxes.some((b) => b.code === '3VG')).toBe(true);
    expect(res.declarationBoxes.some((b) => b.code === '1TZ / 1TT')).toBe(true);
    expect(res.declarationBoxes.some((b) => b.code === '3SJ')).toBe(true);
  });

  it('ne mélange jamais les fiches de paie de deux années fiscales différentes (B3)', () => {
    const mixed = [
      makeDecemberPayslip(1, 30000, 2000, 2025),
      makeDecemberPayslip(1, 50000, 5000, 2026),
    ];

    const res2025 = calculateFrenchIncomeTax(
      mixed,
      makeBaseHousehold({ incomeYearMode: 2025 })
    );
    const res2026 = calculateFrenchIncomeTax(
      mixed,
      makeBaseHousehold({ incomeYearMode: 2026 })
    );

    expect(res2025.declarant1.annualNetImposable).toBe(30000);
    expect(res2026.declarant1.annualNetImposable).toBe(50000);
  });

  it('ne lisse pas une prime passée lorsqu’un mois manuel sans cumul (ex. novembre) est ajouté après 10 PDF', () => {
    const tenMonthsWithBonus: PayslipEntry[] = [
      {
        id: 'm1',
        declarant: 1,
        month: 1,
        year: 2026,
        label: 'Janvier 2026',
        grossSalary: 50000,
        netImposable: 43403.44,
        cumulNetImposable: null,
        pasWithheld: 4470.55,
        cumulPasWithheld: null,
        pasRate: 10.3,
        netPaid: 38000,
        exemptOvertime: 0,
        source: 'pdf',
      },
      ...Array.from({ length: 9 }, (_, i) => ({
        id: `m${i + 2}`,
        declarant: 1 as const,
        month: i + 2,
        year: 2026,
        label: `Mois ${i + 2} 2026`,
        grossSalary: 4000,
        netImposable: 3320,
        cumulNetImposable: 43403.44 + (i + 1) * 3320,
        pasWithheld: 617,
        cumulPasWithheld: 4470.55 + (i + 1) * 617,
        pasRate: 18.6,
        netPaid: 2700,
        exemptOvertime: 0,
        source: 'pdf' as const,
      })),
    ];

    const manualNov: PayslipEntry = {
      id: 'm11',
      declarant: 1,
      month: 11,
      year: 2026,
      label: 'Novembre 2026',
      grossSalary: 4000,
      netImposable: 3318.26,
      cumulNetImposable: null,
      pasWithheld: 617.2,
      cumulPasWithheld: null,
      pasRate: 18.6,
      netPaid: 2701,
      exemptOvertime: 0,
      source: 'manual',
    };

    const res11 = calculateFrenchIncomeTax(
      [...tenMonthsWithBonus, manualNov],
      makeBaseHousehold({ projectionMode: 'cumul_plus_remaining' }),
      RULES_INCOME_2026
    );

    // Somme 11 mois (43403.44 + 9*3320 + 3318.26 = 76601.70) + 1 mois restant à 3318.26 = 79919.96 -> 79920 €
    expect(res11.declarant1.annualNetImposable).toBe(79920);
    expect(res11.declarant1.usedProjection).toBe(true);
    // Le dernier taux PAS (18,6 %) est déjà proche du taux recommandé (~18 %) -> pas d'alerte redondante "trop bas"
    expect(res11.pasAlert.level).toBe('already_aligned');
  });

  it('applique le barème historique officiel 2024 (déclaration 2025) pour vérifier un avis passé', () => {
    const res2024 = calculateFrenchIncomeTax(
      [makeDecemberPayslip(1, 40000, 3800, 2024)],
      makeBaseHousehold()
    );
    expect(res2024.detectedIncomeYear).toBe(2024);
    expect(res2024.rulesUsed.id).toBe('revenus-2024');
    // RNI = 36 000 € -> (29315 - 11497)*0.11 + (36000 - 29315)*0.30 = 1959.98 + 2005.50 = 3965 €
    expect(res2024.impotNetTotal).toBe(3965);
    // Pour une année passée (2024), pas d'alerte "modulez votre taux actuel"
    expect(res2024.pasAlert.level).toBe('past_year_info');
  });
});
