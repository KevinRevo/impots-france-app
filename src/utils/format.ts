import {
  DEFAULT_OTHER_INCOMES,
  type PayslipEntry,
  type TaxHouseholdInput,
} from '../../shared/taxEngine';

export function formatEur(value: number): string {
  return new Intl.NumberFormat('fr-FR', {
    style: 'currency',
    currency: 'EUR',
    maximumFractionDigits: 0,
  }).format(Math.round(value));
}

export function formatEurExact(value: number): string {
  return new Intl.NumberFormat('fr-FR', {
    style: 'currency',
    currency: 'EUR',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);
}

export function formatDateFr(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat('fr-FR', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  }).format(d);
}

/** Accepte la saisie française avec virgule ou espace (ex. "2 950,40") */
export function parseDecimalInput(raw: string): number {
  const normalized = raw.replace(/[\s\u00A0\u202F€]/g, '').replace(',', '.');
  const num = Number(normalized);
  return Number.isFinite(num) ? num : 0;
}

export const MONTH_LABELS_FR = [
  'Janvier',
  'Février',
  'Mars',
  'Avril',
  'Mai',
  'Juin',
  'Juillet',
  'Août',
  'Septembre',
  'Octobre',
  'Novembre',
  'Décembre',
];

export const DEFAULT_HOUSEHOLD: TaxHouseholdInput = {
  incomeYearMode: 'auto',
  maritalStatus: 'single',
  childrenFullCustody: 0,
  childrenSharedCustody: 0,
  singleParent: false,
  raisedChildAloneCaseL: false,
  disabilityHalfParts: 0,
  declarant1ExpenseMode: 'auto',
  declarant2ExpenseMode: 'auto',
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
  projectionMode: 'cumul_plus_remaining',
  inflationProjectionPercent: 0,
};

export function createDemoPayslips(year = 2026): PayslipEntry[] {
  const entries: PayslipEntry[] = [];
  let cumulNet = 0;
  let cumulPas = 0;

  for (let m = 1; m <= 12; m++) {
    const bonus = m === 12 ? 1500 : m === 6 ? 500 : 0;
    const grossSalary = 3650 + bonus;
    const netImposable = Math.round((2940 + bonus * 0.8) * 100) / 100;
    const pasRate = m <= 8 ? 7.2 : 7.8;
    const pasWithheld = Math.round(netImposable * (pasRate / 100) * 100) / 100;
    const exemptOvertime = m % 3 === 0 ? 120 : 0;
    const netPaid = Math.round((netImposable - pasWithheld - 85 + exemptOvertime) * 100) / 100;

    cumulNet = Math.round((cumulNet + netImposable) * 100) / 100;
    cumulPas = Math.round((cumulPas + pasWithheld) * 100) / 100;

    entries.push({
      id: `demo-1-${year}-${m}`,
      declarant: 1,
      month: m,
      year,
      label: `${MONTH_LABELS_FR[m - 1]} ${year}`,
      grossSalary,
      netImposable,
      cumulNetImposable: cumulNet,
      pasWithheld,
      cumulPasWithheld: cumulPas,
      pasRate,
      netPaid,
      exemptOvertime,
      source: 'demo',
    });
  }

  return entries;
}
