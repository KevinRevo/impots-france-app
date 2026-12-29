import React, { useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  Briefcase,
  Building2,
  Coins,
  ReceiptText,
  Send,
  Sliders,
  Wallet,
} from 'lucide-react';
import type { FiscalRules } from '../../shared/fiscalRules';
import type { PayslipEntry, TaxHouseholdInput } from '../../shared/taxEngine';
import {
  DEFAULT_SALARY_INPUT,
  PAYROLL_2026,
  simulateFrenchSalary,
  solveGrossFromTargetNet,
  type EmploymentStatus,
  type SalarySimulationInput,
} from '../../shared/salaryEngine';
import { formatEur, formatEurExact, MONTH_LABELS_FR } from '../utils/format';
import { DecimalInput } from './DecimalInput';

interface SalarySimulatorProps {
  household: TaxHouseholdInput;
  rules: FiscalRules;
  activeIncomeYear: number;
  onInjectIntoPayslips: (entries: PayslipEntry[]) => void;
}

const PRESET_GROSS_ANNUAL = [
  { label: 'SMIC 2026', value: Math.round(PAYROLL_2026.SMIC_MONTHLY * 12) },
  { label: '35 k€', value: 35000 },
  { label: '45 k€', value: 45000 },
  { label: '60 k€', value: 60000 },
  { label: '80 k€', value: 80000 },
  { label: '100 k€', value: 100000 },
];

export const SalarySimulator: React.FC<SalarySimulatorProps> = ({
  household,
  rules,
  activeIncomeYear,
  onInjectIntoPayslips,
}) => {
  const [input, setInput] = useState<SalarySimulationInput>(DEFAULT_SALARY_INPUT);

  const res = useMemo(
    () => simulateFrenchSalary(input, household, rules),
    [input, household, rules]
  );

  function update(patch: Partial<SalarySimulationInput>) {
    setInput((prev) => ({ ...prev, ...patch }));
  }

  function handleSetMonthlyGross(val: number) {
    const ratio = Math.max(0.1, input.workTimePercent / 100);
    update({ annualGross: Math.round((Math.max(0, val) * input.monthsCount) / ratio) });
  }

  function handleSetHourlyGross(val: number) {
    const monthly = Math.max(0, val) * PAYROLL_2026.FULL_TIME_MONTHLY_HOURS;
    update({ annualGross: Math.round(monthly * 12) });
  }

  function handleSetTargetNetBeforeTaxMonthly(val: number) {
    const solved = solveGrossFromTargetNet(
      Math.max(0, val),
      'before_tax',
      input,
      household,
      rules
    );
    update({ annualGross: solved });
  }

  function handleSetTargetNetAfterTaxMonthly(val: number) {
    const solved = solveGrossFromTargetNet(
      Math.max(0, val),
      'after_tax',
      input,
      household,
      rules
    );
    update({ annualGross: solved });
  }

  function handleInjectSimulation() {
    let cumulNet = 0;
    let cumulPas = 0;
    const entries: PayslipEntry[] = [];

    for (let m = 1; m <= 12; m++) {
      const monthlyNetImp = res.netImposableMonthly;
      const monthlyPas = res.pasMonthly;
      const monthlyOt = Math.round((res.exemptOvertimeAnnual / 12) * 100) / 100;
      cumulNet = Math.round((cumulNet + monthlyNetImp) * 100) / 100;
      cumulPas = Math.round((cumulPas + monthlyPas) * 100) / 100;

      entries.push({
        id: `sim-brut-net-${activeIncomeYear}-${m}`,
        declarant: 1,
        month: m,
        year: activeIncomeYear,
        label: `${MONTH_LABELS_FR[m - 1]} ${activeIncomeYear}`,
        grossSalary: Math.round((res.annualGrossTotal / 12) * 100) / 100,
        netImposable: monthlyNetImp,
        cumulNetImposable: cumulNet,
        pasWithheld: monthlyPas,
        cumulPasWithheld: cumulPas,
        pasRate: res.appliedPasRatePercent,
        netPaid: res.netAfterTaxBankMonthly,
        exemptOvertime: monthlyOt,
        source: 'manual',
      });
    }
    onInjectIntoPayslips(entries);
  }

  const isSalaried =
    input.status === 'cadre' ||
    input.status === 'non_cadre' ||
    input.status === 'fonction_publique';

  const grossMonthlySmoothed = res.annualGrossTotal / 12;
  const pctContrib =
    grossMonthlySmoothed > 0
      ? Math.min(100, Math.round((res.totalEmployeeContributionsMonthly / grossMonthlySmoothed) * 100))
      : 0;
  const pctPas =
    grossMonthlySmoothed > 0
      ? Math.min(100 - pctContrib, Math.round((res.pasMonthly / grossMonthlySmoothed) * 100))
      : 0;
  const pctNet = Math.max(0, 100 - pctContrib - pctPas);

  return (
    <div className="stack">
      {/* Bandeau résultat principal */}
      <section className="hero-verdict refund" aria-label="Résultat salaire brut en net">
        <div>
          <p className="hero-label">
            Net réellement viré en banque (après impôt, titres-restaurant &amp; transport)
          </p>
          <p className="hero-amount refund">
            {formatEurExact(res.netAfterTaxBankMonthly)} <span style={{ fontSize: '0.5em', fontWeight: 600 }}>/ mois</span>
          </p>
          <p className="hero-meta">
            Soit <strong>{formatEur(res.netAfterTaxBankAnnual)} / an</strong> • Net avant
            impôt : <strong>{formatEurExact(res.netBeforeTaxMonthly)} / mois</strong> • Net
            imposable (fiscal) : <strong>{formatEurExact(res.netImposableMonthly)} / mois</strong>
          </p>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem', alignItems: 'flex-end' }}>
          <span className="pill pill-success">
            <Wallet size={14} /> Cotisations : {res.effectiveContributionRatePercent} % (PASS 2026 : 4 005 €)
          </span>
          <span className="pill">
            <Coins size={14} /> PAS : {res.appliedPasRatePercent} % ({formatEurExact(res.pasMonthly)} / mois)
            {res.tmi > 0 ? ` • TMI ${res.tmi} %` : ''}
          </span>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={handleInjectSimulation}
          >
            <Send size={14} /> Simuler mes impôts {activeIncomeYear} avec ce salaire
          </button>
        </div>
      </section>

      {/* Conversion bidirectionnelle instantanée */}
      <section className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title">
              <ArrowLeftRight size={18} /> Convertisseur Brut ↔ Net instantané (2026)
            </h2>
            <p className="card-subtitle">
              Modifiez n’importe quel champ (brut, net avant impôt ou net après impôt) : tous
              les autres montants se recalculent automatiquement selon les taux URSSAF /
              AGIRC-ARRCO 2026.
            </p>
          </div>
          <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap' }}>
            {PRESET_GROSS_ANNUAL.map((p) => (
              <button
                key={p.label}
                type="button"
                className={`btn btn-sm ${input.annualGross === p.value ? 'btn-primary' : ''}`}
                onClick={() => update({ annualGross: p.value, workTimePercent: 100 })}
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid-3" style={{ marginBottom: '1rem' }}>
          {/* Colonne Brut */}
          <div className="news-card">
            <div style={{ fontWeight: 700, fontSize: '0.9rem', color: 'var(--primary)' }}>
              Salaire BRUT
            </div>
            <div className="field">
              <label htmlFor="sal-gross-ann">Brut annuel (€ / an)</label>
              <DecimalInput
                id="sal-gross-ann"
                className="input"
                value={input.annualGross}
                onValueChange={(v) => update({ annualGross: Math.max(0, v ?? 0) })}
              />
            </div>
            <div className="field">
              <label htmlFor="sal-gross-mon">
                Brut mensuel (sur {input.monthsCount} mois) (€)
              </label>
              <DecimalInput
                id="sal-gross-mon"
                className="input"
                value={res.monthlyGross}
                onValueChange={(v) => handleSetMonthlyGross(v ?? 0)}
              />
            </div>
            <div className="field">
              <label htmlFor="sal-gross-hr">Brut horaire (€ / h)</label>
              <DecimalInput
                id="sal-gross-hr"
                className="input"
                value={res.hourlyGross}
                onValueChange={(v) => handleSetHourlyGross(v ?? 0)}
              />
            </div>
          </div>

          {/* Colonne Net avant impôt */}
          <div className="news-card">
            <div style={{ fontWeight: 700, fontSize: '0.9rem', color: 'var(--success)' }}>
              Salaire NET avant impôt (lissé 12 mois)
            </div>
            <div className="field">
              <label htmlFor="sal-netb-ann">Net annuel avant impôt (€ / an)</label>
              <DecimalInput
                id="sal-netb-ann"
                className="input"
                value={Math.round(res.netBeforeTaxAnnual)}
                onValueChange={(v) => handleSetTargetNetBeforeTaxMonthly((v ?? 0) / 12)}
              />
            </div>
            <div className="field">
              <label htmlFor="sal-netb-mon">Net mensuel avant impôt (€ / mois)</label>
              <DecimalInput
                id="sal-netb-mon"
                className="input"
                value={res.netBeforeTaxMonthly}
                onValueChange={(v) => handleSetTargetNetBeforeTaxMonthly(v ?? 0)}
              />
            </div>
            <div className="field">
              <label htmlFor="sal-netb-hr">Net horaire avant impôt (€ / h)</label>
              <input
                id="sal-netb-hr"
                type="text"
                className="input"
                readOnly
                value={`${res.netBeforeTaxHourly.toFixed(2).replace('.', ',')} €`}
              />
            </div>
          </div>

          {/* Colonne Net après impôt (en banque) */}
          <div className="news-card" style={{ borderColor: 'var(--primary)' }}>
            <div style={{ fontWeight: 700, fontSize: '0.9rem', color: 'var(--primary)' }}>
              NET après impôt (viré en banque)
            </div>
            <div className="field">
              <label htmlFor="sal-neta-ann">Net annuel après impôt (€ / an)</label>
              <DecimalInput
                id="sal-neta-ann"
                className="input"
                value={Math.round(res.netAfterTaxBankAnnual)}
                onValueChange={(v) => handleSetTargetNetAfterTaxMonthly((v ?? 0) / 12)}
              />
            </div>
            <div className="field">
              <label htmlFor="sal-neta-mon">Net mensuel viré en banque (€ / mois)</label>
              <DecimalInput
                id="sal-neta-mon"
                className="input"
                value={res.netAfterTaxBankMonthly}
                onValueChange={(v) => handleSetTargetNetAfterTaxMonthly(v ?? 0)}
              />
            </div>
            <div className="field">
              <label htmlFor="sal-neta-hr">Net horaire après impôt (€ / h)</label>
              <input
                id="sal-neta-hr"
                type="text"
                className="input"
                readOnly
                value={`${res.netAfterTaxBankHourly.toFixed(2).replace('.', ',')} €`}
              />
            </div>
          </div>
        </div>

        {/* Barre de répartition visuelle du salaire brut */}
        <div>
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              fontSize: '0.78rem',
              marginBottom: '0.35rem',
              flexWrap: 'wrap',
              gap: '0.5rem',
            }}
          >
            <span>
              <strong>Net en poche :</strong> {pctNet} %
            </span>
            <span>
              <strong>Cotisations salariales :</strong> {pctContrib} % (
              {formatEurExact(res.totalEmployeeContributionsMonthly)} / mois)
            </span>
            <span>
              <strong>Impôt (PAS) :</strong> {pctPas} % ({formatEurExact(res.pasMonthly)} / mois)
            </span>
          </div>
          <div
            style={{
              display: 'flex',
              height: 14,
              borderRadius: 999,
              overflow: 'hidden',
              background: 'var(--surface-subtle)',
            }}
            aria-label="Répartition du salaire brut"
          >
            <div style={{ width: `${pctNet}%`, background: 'var(--success)' }} />
            <div style={{ width: `${pctPas}%`, background: 'var(--warning)' }} />
            <div style={{ width: `${pctContrib}%`, background: 'var(--danger)' }} />
          </div>
        </div>
      </section>

      {/* Paramètres personnalisés : Statut, temps, primes, avantages, PAS */}
      <div className="grid-2">
        <section className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">
                <Briefcase size={18} /> Statut, temps de travail &amp; primes
              </h2>
              <p className="card-subtitle">
                Base légale : 35 h / semaine (151,67 h / mois) • PMSS 2026 = 4 005 €.
              </p>
            </div>
          </div>

          <div className="stack" style={{ gap: '0.85rem' }}>
            <div className="grid-2">
              <div className="field">
                <label htmlFor="sal-status">Statut professionnel</label>
                <select
                  id="sal-status"
                  className="select"
                  value={input.status}
                  onChange={(e) => update({ status: e.target.value as EmploymentStatus })}
                >
                  <option value="cadre">Salarié Cadre (secteur privé)</option>
                  <option value="non_cadre">Salarié Non-cadre (secteur privé)</option>
                  <option value="fonction_publique">Fonction publique</option>
                  <option value="independant_bnc">Micro-entreprise BNC (24,6 %)</option>
                  <option value="independant_bic_services">Micro-entreprise BIC Services (21,2 %)</option>
                  <option value="independant_bic_vente">Micro-entreprise BIC Vente (12,3 %)</option>
                </select>
              </div>

              <div className="field">
                <label htmlFor="sal-months">Versement sur</label>
                <select
                  id="sal-months"
                  className="select"
                  value={input.monthsCount}
                  onChange={(e) =>
                    update({ monthsCount: Number(e.target.value) as 12 | 13 | 14 | 15 })
                  }
                >
                  <option value={12}>12 mois</option>
                  <option value={13}>13 mois</option>
                  <option value={14}>14 mois</option>
                  <option value={15}>15 mois</option>
                </select>
              </div>
            </div>

            <div className="grid-2">
              <div className="field">
                <label htmlFor="sal-bonus">Prime / Variable annuel brut (€)</label>
                <DecimalInput
                  id="sal-bonus"
                  className="input"
                  value={input.annualBonusGross}
                  onValueChange={(v) => update({ annualBonusGross: Math.max(0, v ?? 0) })}
                />
              </div>

              <div className="field">
                <label htmlFor="sal-ot">Heures sup. / semaine (+25 %, exo IR)</label>
                <DecimalInput
                  id="sal-ot"
                  className="input"
                  value={input.weeklyOvertimeHours}
                  onValueChange={(v) =>
                    update({ weeklyOvertimeHours: Math.min(15, Math.max(0, v ?? 0)) })
                  }
                />
                <span className="field-hint">Ex. 4 pour un contrat 39 h</span>
              </div>
            </div>

            <div className="field">
              <label htmlFor="sal-worktime">
                Temps de travail : <strong>{input.workTimePercent} %</strong> (
                {res.effectiveMonthlyHours} h / mois)
              </label>
              <input
                id="sal-worktime"
                type="range"
                min={20}
                max={100}
                step={5}
                value={input.workTimePercent}
                onChange={(e) => update({ workTimePercent: Number(e.target.value) })}
              />
            </div>

            {/* Mode de calcul de l'impôt à la source */}
            <div style={{ paddingTop: '0.75rem', borderTop: '1px solid var(--border)' }}>
              <div className="field" style={{ marginBottom: '0.6rem' }}>
                <label htmlFor="sal-pas-mode">
                  <Sliders size={14} style={{ verticalAlign: 'middle' }} /> Calcul du prélèvement à
                  la source (PAS)
                </label>
                <select
                  id="sal-pas-mode"
                  className="select"
                  value={input.pasMode}
                  onChange={(e) =>
                    update({
                      pasMode: e.target.value as SalarySimulationInput['pasMode'],
                    })
                  }
                >
                  <option value="auto_household">
                    Automatique — selon mon foyer CalculIR (barème {rules.declarationYear})
                  </option>
                  <option value="auto_single">
                    Automatique — célibataire 1 part (barème {rules.declarationYear})
                  </option>
                  <option value="custom_rate">Taux personnalisé manuel (%)</option>
                </select>
              </div>
              {input.pasMode === 'custom_rate' && (
                <div className="field">
                  <label htmlFor="sal-pas-rate">
                    Taux PAS personnalisé : <strong>{input.customPasRate} %</strong>
                  </label>
                  <input
                    id="sal-pas-rate"
                    type="range"
                    min={0}
                    max={43}
                    step={0.1}
                    value={input.customPasRate}
                    onChange={(e) => update({ customPasRate: Number(e.target.value) })}
                  />
                </div>
              )}
            </div>
          </div>
        </section>

        {/* Avantages & Retenues réels (mutuelle, titres-restaurant, transport, télétravail) */}
        <section className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">
                <Building2 size={18} /> Mutuelle, Titres-restaurant &amp; Transport
              </h2>
              <p className="card-subtitle">
                Ce qui fait la vraie différence sur votre virement bancaire et votre net
                imposable (la part employeur mutuelle est imposable !).
              </p>
            </div>
          </div>

          {!isSalaried ? (
            <p style={{ margin: 0, fontSize: '0.86rem', color: 'var(--text-muted)' }}>
              Les avantages salariés (mutuelle obligatoire, titres-restaurant, remboursement
              transport 50 %) ne s’appliquent pas au statut micro-entreprise.
            </p>
          ) : (
            <div className="stack" style={{ gap: '0.85rem' }}>
              <div className="grid-2">
                <div className="field">
                  <label htmlFor="sal-mut-emp">Mutuelle — part salarié (€/mois)</label>
                  <DecimalInput
                    id="sal-mut-emp"
                    className="input"
                    value={input.mutuelleEmployeeMonthly}
                    onValueChange={(v) => update({ mutuelleEmployeeMonthly: Math.max(0, v ?? 0) })}
                  />
                </div>
                <div className="field">
                  <label htmlFor="sal-mut-pat">Mutuelle — part employeur (€/mois)</label>
                  <DecimalInput
                    id="sal-mut-pat"
                    className="input"
                    value={input.mutuelleEmployerMonthly}
                    onValueChange={(v) => update({ mutuelleEmployerMonthly: Math.max(0, v ?? 0) })}
                  />
                  <span className="field-hint">Réintégrée au Net imposable</span>
                </div>
              </div>

              <div className="grid-3">
                <div className="field">
                  <label htmlFor="sal-tr-days">Titres-resto (j/mois)</label>
                  <input
                    id="sal-tr-days"
                    type="number"
                    min={0}
                    max={25}
                    className="input"
                    value={input.mealVoucherDaysPerMonth}
                    onChange={(e) =>
                      update({ mealVoucherDaysPerMonth: Math.max(0, Number(e.target.value) || 0) })
                    }
                  />
                </div>
                <div className="field">
                  <label htmlFor="sal-tr-val">Valeur faciale (€)</label>
                  <DecimalInput
                    id="sal-tr-val"
                    className="input"
                    value={input.mealVoucherFaceValue}
                    onValueChange={(v) => update({ mealVoucherFaceValue: Math.max(0, v ?? 0) })}
                  />
                </div>
                <div className="field">
                  <label htmlFor="sal-tr-share">Part employeur (%)</label>
                  <input
                    id="sal-tr-share"
                    type="number"
                    min={50}
                    max={60}
                    className="input"
                    value={input.mealVoucherEmployerSharePercent}
                    onChange={(e) =>
                      update({
                        mealVoucherEmployerSharePercent: Math.min(
                          60,
                          Math.max(50, Number(e.target.value) || 50)
                        ),
                      })
                    }
                  />
                </div>
              </div>

              <div className="grid-2">
                <div className="field">
                  <label htmlFor="sal-transp">Remboursement transport (€/mois)</label>
                  <DecimalInput
                    id="sal-transp"
                    className="input"
                    value={input.transportRefundMonthly}
                    onValueChange={(v) => update({ transportRefundMonthly: Math.max(0, v ?? 0) })}
                  />
                  <span className="field-hint">Ex. 44,40 € (50 % Navigo), exonéré</span>
                </div>
                <div className="field">
                  <label htmlFor="sal-tw">Indemnité télétravail (€/mois)</label>
                  <DecimalInput
                    id="sal-tw"
                    className="input"
                    value={input.teleworkAllowanceMonthly}
                    onValueChange={(v) => update({ teleworkAllowanceMonthly: Math.max(0, v ?? 0) })}
                  />
                  <span className="field-hint">Exonérée jusqu’à 59,40 €/mois</span>
                </div>
              </div>
            </div>
          )}
        </section>
      </div>

      {/* KPIs complémentaires : Net imposable, Net social, Coût employeur */}
      <section className="grid-4" aria-label="Indicateurs complémentaires de paie">
        <div className="kpi-card">
          <p className="kpi-label">Net imposable (Net fiscal)</p>
          <p className="kpi-value">{formatEurExact(res.netImposableMonthly)}</p>
          <p className="kpi-sub">{formatEur(res.netImposableAnnual)} / an (case 1AJ)</p>
        </div>
        <div className="kpi-card">
          <p className="kpi-label">Montant Net Social (CAF)</p>
          <p className="kpi-value">{formatEurExact(res.netSocialMonthly)}</p>
          <p className="kpi-sub">Référence RSA / Prime d’activité</p>
        </div>
        <div className="kpi-card">
          <p className="kpi-label">Avantage titres-restaurant</p>
          <p className="kpi-value">+{formatEurExact(res.mealVoucherEmployerMonthly)}</p>
          <p className="kpi-sub">
            Retenue salarié : −{formatEurExact(res.mealVoucherEmployeeMonthly)} / mois
          </p>
        </div>
        <div className="kpi-card">
          <p className="kpi-label">Coût total employeur (est.)</p>
          <p className="kpi-value">{formatEur(res.employerCostMonthly)}</p>
          <p className="kpi-sub">{formatEur(res.employerCostAnnual)} / an (super-brut)</p>
        </div>
      </section>

      {/* Simulation de bulletin de paie ligne par ligne */}
      <section className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title">
              <ReceiptText size={18} /> Aperçu détaillé de votre bulletin mensuel (lissé 12 mois)
            </h2>
            <p className="card-subtitle">
              Calcul conforme aux taux 2026 (PMSS = {formatEur(res.pmss2026)}). Les cotisations
              prévoyance d’entreprise peuvent légèrement varier selon votre convention collective.
            </p>
          </div>
        </div>

        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Rubrique</th>
                <th className="num">Base (€)</th>
                <th className="num">Taux salarié</th>
                <th className="num">Montant mensuel (€)</th>
              </tr>
            </thead>
            <tbody>
              <tr style={{ background: 'var(--surface-subtle)', fontWeight: 700 }}>
                <td>Salaire brut mensuel (lissé sur 12 mois)</td>
                <td className="num">—</td>
                <td className="num">—</td>
                <td className="num">{formatEurExact(res.annualGrossTotal / 12)}</td>
              </tr>
              {res.lines.map((line) => (
                <tr key={line.label}>
                  <td>{line.label}</td>
                  <td className="num">{formatEurExact(line.base)}</td>
                  <td className="num">
                    {line.ratePercent !== null ? `${line.ratePercent} %` : 'Forfait'}
                  </td>
                  <td className="num" style={{ color: 'var(--danger)' }}>
                    {formatEurExact(line.employeeAmount)}
                  </td>
                </tr>
              ))}
              <tr style={{ background: 'var(--surface-subtle)', fontWeight: 700 }}>
                <td>= Net à payer avant impôt sur le revenu</td>
                <td className="num">—</td>
                <td className="num">−{res.effectiveContributionRatePercent} %</td>
                <td className="num">{formatEurExact(res.netBeforeTaxMonthly)}</td>
              </tr>
              <tr>
                <td>Impôt sur le revenu prélevé à la source (PAS)</td>
                <td className="num">{formatEurExact(res.netImposableMonthly)}</td>
                <td className="num">{res.appliedPasRatePercent} %</td>
                <td className="num" style={{ color: 'var(--warning)' }}>
                  −{formatEurExact(res.pasMonthly)}
                </td>
              </tr>
              {res.mealVoucherEmployeeMonthly > 0 && (
                <tr>
                  <td>Retenue titres-restaurant (part salarié)</td>
                  <td className="num">—</td>
                  <td className="num">—</td>
                  <td className="num">−{formatEurExact(res.mealVoucherEmployeeMonthly)}</td>
                </tr>
              )}
              {res.transportRefundMonthly > 0 && (
                <tr>
                  <td>Remboursement abonnement transport (exonéré)</td>
                  <td className="num">—</td>
                  <td className="num">—</td>
                  <td className="num" style={{ color: 'var(--success)' }}>
                    +{formatEurExact(res.transportRefundMonthly)}
                  </td>
                </tr>
              )}
              {res.teleworkAllowanceMonthly > 0 && (
                <tr>
                  <td>Indemnité télétravail (exonérée)</td>
                  <td className="num">—</td>
                  <td className="num">—</td>
                  <td className="num" style={{ color: 'var(--success)' }}>
                    +{formatEurExact(res.teleworkAllowanceMonthly)}
                  </td>
                </tr>
              )}
              <tr style={{ fontWeight: 800, fontSize: '0.96rem' }}>
                <td>= Net payé viré en banque</td>
                <td className="num">—</td>
                <td className="num">—</td>
                <td className="num" style={{ color: 'var(--success)' }}>
                  {formatEurExact(res.netAfterTaxBankMonthly)}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
