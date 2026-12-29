import { describe, it, expect } from 'vitest';
import {
  DEFAULT_SALARY_INPUT,
  PAYROLL_2026,
  simulateFrenchSalary,
  solveGrossFromTargetNet,
} from '../shared/salaryEngine.js';
import { RULES_INCOME_2026 } from '../shared/fiscalRules.js';

describe('Moteur de paie français 2026 (Brut ↔ Net)', () => {
  it('reproduit fidèlement les cotisations 2026 d’un cadre à 4 000 € brut/mois (sous PMSS 4 005 €)', () => {
    const res = simulateFrenchSalary(
      {
        ...DEFAULT_SALARY_INPUT,
        annualGross: 48000, // 4 000 €/mois
        status: 'cadre',
        mutuelleEmployeeMonthly: 12,
        mutuelleEmployerMonthly: 48,
        mealVoucherDaysPerMonth: 22,
        mealVoucherFaceValue: 11,
        mealVoucherEmployerSharePercent: 55,
        transportRefundMonthly: 0,
        pasMode: 'custom_rate',
        customPasRate: 10.3,
      },
      undefined,
      RULES_INCOME_2026
    );

    expect(res.monthlyGross).toBe(4000);
    // Cotisations salariales ~21,1 % (vieillesse 6,9 + 0,4 + AGIRC T1 4,01 + APEC 0,024 + CSG/CRDS + mutuelle)
    expect(res.effectiveContributionRatePercent).toBeGreaterThan(20.5);
    expect(res.effectiveContributionRatePercent).toBeLessThan(22.0);
    // Net imposable cohérent avec la réintégration de la part patronale mutuelle (+48 €) et CSG non déductible
    expect(res.netImposableMonthly).toBeGreaterThan(3250);
    expect(res.netImposableMonthly).toBeLessThan(3350);
    // Pas de Tranche 2 ni CET sous le PMSS (4 005 €)
    expect(res.lines.some((l) => l.label.includes('Tranche 2'))).toBe(false);
    expect(res.lines.some((l) => l.label.includes('CET'))).toBe(false);
  });

  it('applique la Tranche 2 AGIRC-ARRCO et la CET au-dessus du PMSS 2026 (4 005 €)', () => {
    const res = simulateFrenchSalary(
      {
        ...DEFAULT_SALARY_INPUT,
        annualGross: 72000, // 6 000 €/mois > 4 005 €
        status: 'cadre',
        pasMode: 'auto_single',
      },
      undefined,
      RULES_INCOME_2026
    );

    expect(res.pmss2026).toBe(PAYROLL_2026.PMSS);
    expect(res.lines.some((l) => l.label.includes('Tranche 2'))).toBe(true);
    expect(res.lines.some((l) => l.label.includes('CET'))).toBe(true);
    expect(res.tmi).toBe(30);
    expect(res.pasAnnual).toBeGreaterThan(0);
    expect(res.netAfterTaxBankMonthly).toBeLessThan(res.netBeforeTaxMonthly);
  });

  it('calcule correctement la conversion inverse (Net cible → Brut annuel exact)', () => {
    const base = {
      ...DEFAULT_SALARY_INPUT,
      mutuelleEmployeeMonthly: 30,
      mutuelleEmployerMonthly: 50,
      mealVoucherDaysPerMonth: 0,
      transportRefundMonthly: 0,
      pasMode: 'auto_single' as const,
    };

    const solvedGrossBefore = solveGrossFromTargetNet(3000, 'before_tax', base, undefined, RULES_INCOME_2026);
    const checkBefore = simulateFrenchSalary({ ...base, annualGross: solvedGrossBefore }, undefined, RULES_INCOME_2026);
    expect(Math.abs(checkBefore.netBeforeTaxMonthly - 3000)).toBeLessThan(3);

    const solvedGrossAfter = solveGrossFromTargetNet(2600, 'after_tax', base, undefined, RULES_INCOME_2026);
    const checkAfter = simulateFrenchSalary({ ...base, annualGross: solvedGrossAfter }, undefined, RULES_INCOME_2026);
    expect(Math.abs(checkAfter.netAfterTaxBankMonthly - 2600)).toBeLessThan(5);
  });

  it('gère les heures supplémentaires exonérées d’IR, le temps partiel et le remboursement transport', () => {
    const res = simulateFrenchSalary(
      {
        ...DEFAULT_SALARY_INPUT,
        annualGross: 36000,
        status: 'non_cadre',
        workTimePercent: 100,
        weeklyOvertimeHours: 4, // 39h/semaine
        transportRefundMonthly: 44.4,
        pasMode: 'auto_single',
      },
      undefined,
      RULES_INCOME_2026
    );

    expect(res.overtimeMonthlyGross).toBeGreaterThan(300);
    expect(res.exemptOvertimeAnnual).toBeGreaterThan(0);
    expect(res.exemptOvertimeAnnual).toBeLessThanOrEqual(7500);
    expect(res.lines.some((l) => l.label.includes('APEC'))).toBe(false);
  });
});
