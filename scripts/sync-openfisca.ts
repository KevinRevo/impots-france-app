import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  EMBEDDED_RULES,
  type FiscalRules,
  type RuleVerification,
  type TaxBracket,
} from '../shared/fiscalRules.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const RULES_DIR = path.resolve(__dirname, '../public/rules');
const OPENFISCA_BASE = 'https://api.fr.openfisca.org/latest/parameter';

interface OpenFiscaParam {
  values?: Record<string, number | null>;
  brackets?: Record<string, Record<string, number>>;
}

async function fetchParam(id: string): Promise<OpenFiscaParam | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10000);
  try {
    const res = await fetch(`${OPENFISCA_BASE}/${id}`, {
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) return null;
    return (await res.json()) as OpenFiscaParam;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function getValueAtYear(
  values: Record<string, number | null> | undefined,
  incomeYear: number
): { date: string; value: number } | null {
  if (!values) return null;
  const target = `${incomeYear}-01-01`;
  const dates = Object.keys(values)
    .filter((d) => d <= target && values[d] !== null && values[d] !== undefined)
    .sort();
  if (dates.length === 0) return null;
  const best = dates[dates.length - 1];
  const val = values[best];
  return typeof val === 'number' ? { date: best, value: val } : null;
}

function getBracketsAtYear(
  brackets: Record<string, Record<string, number>> | undefined,
  incomeYear: number
): { date: string; brackets: TaxBracket[] } | null {
  if (!brackets) return null;
  const target = `${incomeYear}-01-01`;
  const dates = Object.keys(brackets)
    .filter((d) => d <= target)
    .sort();
  if (dates.length === 0) return null;
  const best = dates[dates.length - 1];
  const raw = brackets[best];
  const sortedThresholds = Object.entries(raw)
    .map(([k, v]) => [Number(k), Number(v)] as [number, number])
    .sort((a, b) => a[0] - b[0]);

  const parsed: TaxBracket[] = sortedThresholds.map(([min, rate], idx) => ({
    min,
    max: idx < sortedThresholds.length - 1 ? sortedThresholds[idx + 1][0] : null,
    rate,
  }));
  return { date: best, brackets: parsed };
}

async function verifyRuleWithOpenFisca(rule: FiscalRules): Promise<FiscalRules> {
  const [
    baremeP,
    decoteCelibP,
    decoteCoupleP,
    decoteTauxP,
    plafGenP,
    plafIsoP,
    plafCaseLP,
    reducInvP,
    reducVeufP,
    colucheCapP,
    recouvAvantP,
    recouvApresP,
  ] = await Promise.all([
    fetchParam('impot_revenu.bareme_ir_depuis_1945.bareme'),
    fetchParam('impot_revenu.calcul_impot_revenu.plaf_qf.decote.seuil_celib'),
    fetchParam('impot_revenu.calcul_impot_revenu.plaf_qf.decote.seuil_couple'),
    fetchParam('impot_revenu.calcul_impot_revenu.plaf_qf.decote.taux'),
    fetchParam(
      'impot_revenu.calcul_impot_revenu.plaf_qf.plafond_avantages_procures_par_demi_part.general'
    ),
    fetchParam(
      'impot_revenu.calcul_impot_revenu.plaf_qf.plafond_avantages_procures_par_demi_part.celib_enf'
    ),
    fetchParam(
      'impot_revenu.calcul_impot_revenu.plaf_qf.plafond_avantages_procures_par_demi_part.celib'
    ),
    fetchParam(
      'impot_revenu.calcul_impot_revenu.plaf_qf.plafond_avantages_procures_par_demi_part.reduc_postplafond'
    ),
    fetchParam(
      'impot_revenu.calcul_impot_revenu.plaf_qf.plafond_avantages_procures_par_demi_part.reduc_postplafond_veuf'
    ),
    fetchParam('impot_revenu.calcul_reductions_impots.dons.dons_coluche.plafond'),
    fetchParam('impot_revenu.calcul_impot_revenu.recouvrement.min_avant_credits_impots'),
    fetchParam('impot_revenu.calcul_impot_revenu.recouvrement.min_apres_credits_impots'),
  ]);

  const matched: string[] = [];
  const differences: RuleVerification['differences'] = [];
  const notCovered: string[] = [];

  const y = rule.incomeYear;
  const ofBareme = getBracketsAtYear(baremeP?.brackets, y);
  const openfiscaPeriod = ofBareme?.date ?? 'indisponible';

  // Ne vérifie que si OpenFisca a réellement les paramètres de cette année
  const hasYearData = ofBareme !== null && ofBareme.date.startsWith(`${y}-`);

  if (!hasYearData) {
    notCovered.push(`Barème et plafonds ${y} pas encore publiés dans OpenFisca-France`);
  } else {
    const sameBrackets =
      ofBareme.brackets.length === rule.brackets.length &&
      ofBareme.brackets.every(
        (b, i) =>
          b.min === rule.brackets[i].min &&
          b.max === rule.brackets[i].max &&
          Math.abs(b.rate - rule.brackets[i].rate) < 1e-6
      );
    if (sameBrackets) {
      matched.push('Barème progressif');
    } else {
      differences.push({
        field: 'Barème tranche 1',
        embedded: rule.brackets[0].max ?? 0,
        openfisca: ofBareme.brackets[0].max ?? 0,
      });
    }

    const checkScalar = (
      label: string,
      embedded: number,
      param: OpenFiscaParam | null
    ) => {
      const val = getValueAtYear(param?.values, y);
      if (!val) {
        notCovered.push(label);
        return;
      }
      if (Math.abs(val.value - embedded) < 1e-6) {
        matched.push(label);
      } else {
        differences.push({ field: label, embedded, openfisca: val.value });
      }
    };

    checkScalar('Décote personne seule', rule.decote.singleBase, decoteCelibP);
    checkScalar('Décote couple', rule.decote.coupleBase, decoteCoupleP);
    checkScalar('Taux de décote', rule.decote.rate, decoteTauxP);
    checkScalar('Plafond demi-part', rule.quotientFamilial.capPerHalfPart, plafGenP);
    checkScalar(
      'Plafond parent isolé (case T)',
      rule.quotientFamilial.singleParentFirstFullPartCap,
      plafIsoP
    );
    checkScalar('Plafond case L', rule.quotientFamilial.caseLCap, plafCaseLP);
    checkScalar(
      'Réduction complémentaire invalidité',
      rule.quotientFamilial.invalidityComplementaryReduction,
      reducInvP
    );
    checkScalar(
      'Réduction complémentaire veuf',
      rule.quotientFamilial.widowComplementaryReduction,
      reducVeufP
    );
    checkScalar('Plafond dons Coluche', rule.creditsAndReductions.colucheCap, colucheCapP);
    checkScalar('Seuil 61 €', rule.recovery.minBeforeCredits, recouvAvantP);
    checkScalar('Seuil 12 €', rule.recovery.minAfterCredits, recouvApresP);
  }

  return {
    ...rule,
    verification: {
      provider: 'OpenFisca-France',
      checkedAt: new Date().toISOString(),
      openfiscaPeriod,
      matched,
      differences,
      notCovered,
    },
  };
}

async function main() {
  await fs.mkdir(RULES_DIR, { recursive: true });
  const verifiedRules: FiscalRules[] = [];

  for (const rule of EMBEDDED_RULES) {
    const verified = await verifyRuleWithOpenFisca(rule);
    verifiedRules.push(verified);
    const filePath = path.join(RULES_DIR, `${rule.incomeYear}.json`);
    await fs.writeFile(filePath, JSON.stringify(verified, null, 2), 'utf-8');
    const v = verified.verification;
    console.log(
      `[sync-openfisca] ${rule.incomeYear}.json — vérifiés: ${v?.matched.length ?? 0}, écarts: ${v?.differences.length ?? 0}, non couverts: ${v?.notCovered.length ?? 0}`
    );
  }

  const indexPayload = {
    syncedAt: new Date().toISOString(),
    provider: 'OpenFisca-France',
    years: verifiedRules.map((r) => r.incomeYear),
    rules: verifiedRules,
  };
  await fs.writeFile(
    path.join(RULES_DIR, 'index.json'),
    JSON.stringify(indexPayload, null, 2),
    'utf-8'
  );
  console.log('[sync-openfisca] public/rules/index.json mis à jour.');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
