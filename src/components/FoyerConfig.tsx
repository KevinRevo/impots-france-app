import React from 'react';
import { Briefcase, Car, HeartHandshake, Home, Sliders, Users } from 'lucide-react';
import type {
  ExpenseMode,
  OtherIncomesConfig,
  RealExpensesConfig,
  TaxCalculationResult,
  TaxHouseholdInput,
} from '../../shared/taxEngine';
import { calculateMileageCost } from '../../shared/taxEngine';
import { formatEur, parseDecimalInput } from '../utils/format';

interface FoyerConfigProps {
  household: TaxHouseholdInput;
  result: TaxCalculationResult;
  availableYears: number[];
  onChange: (patch: Partial<TaxHouseholdInput>) => void;
}

export const FoyerConfig: React.FC<FoyerConfigProps> = ({
  household,
  result,
  availableYears,
  onChange,
}) => {
  const isCouple = household.maritalStatus === 'married_pacs';
  const hasChildren =
    household.childrenFullCustody > 0 || household.childrenSharedCustody > 0;
  const other = household.otherIncomes;

  function updateRealExpenses(declarant: 1 | 2, patch: Partial<RealExpensesConfig>) {
    if (declarant === 1) {
      onChange({
        declarant1RealExpenses: { ...household.declarant1RealExpenses, ...patch },
      });
    } else {
      onChange({
        declarant2RealExpenses: { ...household.declarant2RealExpenses, ...patch },
      });
    }
  }

  function updateOtherIncomes(patch: Partial<OtherIncomesConfig>) {
    onChange({
      otherIncomes: { ...other, ...patch },
    });
  }

  const mileageD1 = calculateMileageCost(
    household.declarant1RealExpenses.annualKm,
    household.declarant1RealExpenses.fiscalHorsepower,
    household.declarant1RealExpenses.isElectric,
    result.rulesUsed
  );

  const mileageD2 = calculateMileageCost(
    household.declarant2RealExpenses.annualKm,
    household.declarant2RealExpenses.fiscalHorsepower,
    household.declarant2RealExpenses.isElectric,
    result.rulesUsed
  );

  return (
    <div className="stack">
      {/* Année de revenus & Situation familiale */}
      <section className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title">
              <Users size={18} /> Année de revenus, foyer &amp; quotient familial
            </h2>
            <p className="card-subtitle">
              Barème appliqué : <strong>{result.rulesUsed.label}</strong> •{' '}
              <strong>
                {result.parts} part{result.parts > 1 ? 's' : ''}
              </strong>{' '}
              fiscale{result.parts > 1 ? 's' : ''}
            </p>
          </div>
          <div className="field" style={{ minWidth: 230 }}>
            <label htmlFor="income-year-select">Année des revenus imposés</label>
            <select
              id="income-year-select"
              className="select"
              value={String(household.incomeYearMode)}
              onChange={(e) =>
                onChange({
                  incomeYearMode:
                    e.target.value === 'auto' ? 'auto' : Number(e.target.value),
                })
              }
            >
              <option value="auto">
                Automatique (détecté : {result.detectedIncomeYear})
              </option>
              {availableYears.map((y) => (
                <option key={y} value={y}>
                  Revenus {y} (déclaration {y + 1})
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid-4">
          <div className="field">
            <label htmlFor="marital-status">Statut marital</label>
            <select
              id="marital-status"
              className="select"
              value={household.maritalStatus}
              onChange={(e) =>
                onChange({
                  maritalStatus: e.target.value as TaxHouseholdInput['maritalStatus'],
                })
              }
            >
              <option value="single">Célibataire (1 part)</option>
              <option value="married_pacs">Marié(e) ou Pacsé(e) (2 parts)</option>
              <option value="divorced">Divorcé(e) / Séparé(e) (1 part)</option>
              <option value="widowed">Veuf / Veuve (1 part, ou 2 avec enfant)</option>
            </select>
          </div>

          <div className="field">
            <label htmlFor="children-full">Enfants à charge (garde exclusive)</label>
            <input
              id="children-full"
              type="number"
              min={0}
              max={15}
              className="input"
              value={household.childrenFullCustody}
              onChange={(e) =>
                onChange({ childrenFullCustody: Math.max(0, Number(e.target.value) || 0) })
              }
            />
            <span className="field-hint">+0,5 part (1er &amp; 2e), +1 part dès le 3e</span>
          </div>

          <div className="field">
            <label htmlFor="children-shared">Enfants en garde alternée</label>
            <input
              id="children-shared"
              type="number"
              min={0}
              max={15}
              className="input"
              value={household.childrenSharedCustody}
              onChange={(e) =>
                onChange({
                  childrenSharedCustody: Math.max(0, Number(e.target.value) || 0),
                })
              }
            />
            <span className="field-hint">+0,25 part (1er &amp; 2e), +0,5 part dès le 3e</span>
          </div>

          <div className="field">
            <label htmlFor="disability-parts">Demi-parts invalidité / ancien combattant</label>
            <input
              id="disability-parts"
              type="number"
              min={0}
              max={4}
              className="input"
              value={household.disabilityHalfParts}
              onChange={(e) =>
                onChange({ disabilityHalfParts: Math.max(0, Number(e.target.value) || 0) })
              }
            />
            <span className="field-hint">Cases P / F / W (+0,5 part + réduction post-plafond)</span>
          </div>
        </div>

        <div className="stack" style={{ marginTop: '0.9rem', gap: '0.5rem' }}>
          {!isCouple && household.maritalStatus !== 'widowed' && hasChildren && (
            <label className="checkbox-row">
              <input
                type="checkbox"
                checked={household.singleParent}
                onChange={(e) => onChange({ singleParent: e.target.checked })}
              />
              <span>
                <strong>Parent isolé (Case T)</strong> — Vous vivez seul(e) avec vos enfants
                (+0,5 part, plafond{' '}
                {formatEur(result.rulesUsed.quotientFamilial.singleParentFirstFullPartCap)})
              </span>
            </label>
          )}
          {!isCouple && !hasChildren && (
            <label className="checkbox-row">
              <input
                type="checkbox"
                checked={household.raisedChildAloneCaseL}
                onChange={(e) => onChange({ raisedChildAloneCaseL: e.target.checked })}
              />
              <span>
                <strong>Case L</strong> — Vous vivez seul(e) et avez élevé seul(e) un enfant
                pendant au moins 5 ans (+0,5 part, plafonnée à{' '}
                {formatEur(result.rulesUsed.quotientFamilial.caseLCap)})
              </span>
            </label>
          )}
        </div>
      </section>

      {/* Autres revenus (#10) */}
      <section className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title">
              <Briefcase size={18} /> Autres revenus imposables (hors salaires)
            </h2>
            <p className="card-subtitle">
              Chômage / IJ, pensions de retraite, revenus fonciers, placements financiers et
              micro-entreprise.
            </p>
          </div>
          {result.otherIncomesSummary.capitalGross > 0 && (
            <span className="pill pill-success">
              Placements : option recommandée ={' '}
              {result.otherIncomesSummary.capitalRecommendedMode === 'bareme'
                ? 'Barème progressif (case 2OP)'
                : 'PFU 12,8 %'}
            </span>
          )}
        </div>

        <div className="grid-4" style={{ marginBottom: '0.9rem' }}>
          <div className="field">
            <label htmlFor="oi-unemp1">Chômage / IJ imposables D1 (€)</label>
            <input
              id="oi-unemp1"
              type="text"
              inputMode="decimal"
              className="input"
              value={other.unemploymentAndIjD1}
              onChange={(e) =>
                updateOtherIncomes({ unemploymentAndIjD1: parseDecimalInput(e.target.value) })
              }
            />
            <span className="field-hint">France Travail / Ameli (1AP)</span>
          </div>

          {isCouple && (
            <div className="field">
              <label htmlFor="oi-unemp2">Chômage / IJ imposables D2 (€)</label>
              <input
                id="oi-unemp2"
                type="text"
                inputMode="decimal"
                className="input"
                value={other.unemploymentAndIjD2}
                onChange={(e) =>
                  updateOtherIncomes({ unemploymentAndIjD2: parseDecimalInput(e.target.value) })
                }
              />
            </div>
          )}

          <div className="field">
            <label htmlFor="oi-pens1">Pensions de retraite D1 (1AS) (€)</label>
            <input
              id="oi-pens1"
              type="text"
              inputMode="decimal"
              className="input"
              value={other.pensionsD1}
              onChange={(e) =>
                updateOtherIncomes({ pensionsD1: parseDecimalInput(e.target.value) })
              }
            />
            <span className="field-hint">Abattement 10 % spécifique</span>
          </div>

          {isCouple && (
            <div className="field">
              <label htmlFor="oi-pens2">Pensions de retraite D2 (1BS) (€)</label>
              <input
                id="oi-pens2"
                type="text"
                inputMode="decimal"
                className="input"
                value={other.pensionsD2}
                onChange={(e) =>
                  updateOtherIncomes({ pensionsD2: parseDecimalInput(e.target.value) })
                }
              />
            </div>
          )}

          <div className="field">
            <label htmlFor="oi-mfonc">Micro-foncier brut (4BE, ≤ 15 k€) (€)</label>
            <input
              id="oi-mfonc"
              type="text"
              inputMode="decimal"
              className="input"
              value={other.microFoncierGross}
              onChange={(e) =>
                updateOtherIncomes({ microFoncierGross: parseDecimalInput(e.target.value) })
              }
            />
            <span className="field-hint">Abattement automatique de 30 %</span>
          </div>

          <div className="field">
            <label htmlFor="oi-rfonc">Foncier réel net (4BA) (€)</label>
            <input
              id="oi-rfonc"
              type="text"
              inputMode="decimal"
              className="input"
              value={other.realFoncierNet}
              onChange={(e) =>
                updateOtherIncomes({ realFoncierNet: parseDecimalInput(e.target.value) })
              }
            />
          </div>
        </div>

        <div className="grid-3" style={{ marginBottom: '0.9rem' }}>
          <div className="field">
            <label htmlFor="oi-div">Dividendes bruts (2DC) (€)</label>
            <input
              id="oi-div"
              type="text"
              inputMode="decimal"
              className="input"
              value={other.dividends}
              onChange={(e) =>
                updateOtherIncomes({ dividends: parseDecimalInput(e.target.value) })
              }
            />
          </div>

          <div className="field">
            <label htmlFor="oi-int">Intérêts imposables (2TR) (€)</label>
            <input
              id="oi-int"
              type="text"
              inputMode="decimal"
              className="input"
              value={other.interests}
              onChange={(e) =>
                updateOtherIncomes({ interests: parseDecimalInput(e.target.value) })
              }
            />
          </div>

          <div className="field">
            <label htmlFor="oi-capmode">Imposition des placements</label>
            <select
              id="oi-capmode"
              className="select"
              value={other.capitalTaxMode}
              onChange={(e) =>
                updateOtherIncomes({
                  capitalTaxMode: e.target.value as OtherIncomesConfig['capitalTaxMode'],
                })
              }
            >
              <option value="auto">Automatique (PFU ou barème 2OP + CSG déd.)</option>
              <option value="pfu">PFU (12,8 % IR + 17,2 % PS)</option>
              <option value="bareme">Barème progressif (case 2OP + CSG 6,8 %)</option>
            </select>
          </div>
        </div>

        <div className="grid-4" style={{ marginBottom: '0.9rem' }}>
          <div className="field">
            <label htmlFor="oi-pv">Plus-values mobilières (3VG) (€)</label>
            <input
              id="oi-pv"
              type="text"
              inputMode="decimal"
              className="input"
              value={other.capitalGains ?? 0}
              onChange={(e) =>
                updateOtherIncomes({ capitalGains: parseDecimalInput(e.target.value) })
              }
            />
          </div>

          <div className="field">
            <label htmlFor="oi-mv">Moins-values imputables (3VH) (€)</label>
            <input
              id="oi-mv"
              type="text"
              inputMode="decimal"
              className="input"
              value={other.capitalLosses ?? 0}
              onChange={(e) =>
                updateOtherIncomes({ capitalLosses: parseDecimalInput(e.target.value) })
              }
            />
          </div>

          <div className="field">
            <label htmlFor="oi-rsu">Actions gratuites / RSU (1TZ) (€)</label>
            <input
              id="oi-rsu"
              type="text"
              inputMode="decimal"
              className="input"
              value={other.rsuGain ?? 0}
              onChange={(e) =>
                updateOtherIncomes({ rsuGain: parseDecimalInput(e.target.value) })
              }
            />
            <span className="field-hint">Abattement 50 % jusqu’à 300 k€</span>
          </div>

          <div className="field">
            <label htmlFor="oi-bspce">Gain BSPCE ≥ 3 ans (3SJ) (€)</label>
            <input
              id="oi-bspce"
              type="text"
              inputMode="decimal"
              className="input"
              value={other.bspceGain ?? 0}
              onChange={(e) =>
                updateOtherIncomes({ bspceGain: parseDecimalInput(e.target.value) })
              }
            />
            <span className="field-hint">PFU 12,8 % IR + 17,2 % PS</span>
          </div>
        </div>

        <div className="grid-3" style={{ marginBottom: '0.9rem' }}>
          <div className="field">
            <label htmlFor="oi-bicv">Micro-BIC ventes CA (5KO, −71 %) (€)</label>
            <input
              id="oi-bicv"
              type="text"
              inputMode="decimal"
              className="input"
              value={other.microBicVente}
              onChange={(e) =>
                updateOtherIncomes({ microBicVente: parseDecimalInput(e.target.value) })
              }
            />
          </div>
          <div className="field">
            <label htmlFor="oi-bics">Micro-BIC services CA (5KP, −50 %) (€)</label>
            <input
              id="oi-bics"
              type="text"
              inputMode="decimal"
              className="input"
              value={other.microBicServices}
              onChange={(e) =>
                updateOtherIncomes({ microBicServices: parseDecimalInput(e.target.value) })
              }
            />
          </div>
          <div className="field">
            <label htmlFor="oi-bnc">Micro-BNC recettes (5HQ, −34 %) (€)</label>
            <input
              id="oi-bnc"
              type="text"
              inputMode="decimal"
              className="input"
              value={other.microBnc}
              onChange={(e) =>
                updateOtherIncomes({ microBnc: parseDecimalInput(e.target.value) })
              }
            />
          </div>
        </div>

        {/* Comptes bancaires ou courtiers à l'étranger (Formulaire 3916 / 8UU) */}
        <div
          style={{
            paddingTop: '0.8rem',
            borderTop: '1px solid var(--border)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '1rem',
            flexWrap: 'wrap',
          }}
        >
          <label className="checkbox-row">
            <input
              type="checkbox"
              checked={Boolean(other.hasForeignAccounts)}
              onChange={(e) => updateOtherIncomes({ hasForeignAccounts: e.target.checked })}
            />
            <span>
              <strong>Compte(s) bancaire(s), courtier ou crypto détenus à l’étranger</strong>{' '}
              (case 8UU + Formulaire 3916 obligatoire)
            </span>
          </label>
          {other.hasForeignAccounts && (
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <label htmlFor="oi-foreign-cnt" style={{ fontSize: '0.82rem', fontWeight: 600 }}>
                Nombre de comptes :
              </label>
              <input
                id="oi-foreign-cnt"
                type="number"
                min={1}
                max={30}
                className="input"
                style={{ width: 80 }}
                value={other.foreignAccountsCount ?? 1}
                onChange={(e) =>
                  updateOtherIncomes({
                    foreignAccountsCount: Math.max(1, Number(e.target.value) || 1),
                  })
                }
              />
            </div>
          )}
        </div>
      </section>

      {/* Frais professionnels */}
      <section className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title">
              <Car size={18} /> Frais professionnels : Abattement 10 % vs Frais réels
            </h2>
            <p className="card-subtitle">
              Abattement 10 % ({formatEur(result.declarant1.abattement10Amount)}) vs Frais
              réels ({formatEur(result.declarant1.realExpensesAmount)}) pour le Déclarant 1.
            </p>
          </div>
          <span
            className={`pill ${
              result.declarant1.recommendedBestMode === 'reels' ? 'pill-success' : ''
            }`}
          >
            Option la plus avantageuse :{' '}
            {result.declarant1.recommendedBestMode === 'reels'
              ? `Frais réels (+${formatEur(result.declarant1.potentialSavingsWithBestMode)} déduits)`
              : `Abattement 10 % (+${formatEur(result.declarant1.potentialSavingsWithBestMode)} déduits)`}
          </span>
        </div>

        <div className="grid-3" style={{ marginBottom: '1rem' }}>
          <div className="field">
            <label htmlFor="d1-expense-mode">Mode de déduction (Déclarant 1)</label>
            <select
              id="d1-expense-mode"
              className="select"
              value={household.declarant1ExpenseMode}
              onChange={(e) =>
                onChange({ declarant1ExpenseMode: e.target.value as ExpenseMode })
              }
            >
              <option value="auto">Automatique (meilleure option fiscale)</option>
              <option value="abattement10">Forcer l’abattement 10 %</option>
              <option value="reels">Forcer les frais réels (case 1AK)</option>
            </select>
          </div>

          <div className="field">
            <label htmlFor="d1-km">Kilomètres domicile-travail / an</label>
            <input
              id="d1-km"
              type="text"
              inputMode="decimal"
              className="input"
              value={household.declarant1RealExpenses.annualKm}
              onChange={(e) =>
                updateRealExpenses(1, { annualKm: Math.max(0, parseDecimalInput(e.target.value)) })
              }
            />
            <span className="field-hint">
              Indemnité kilométrique : <strong>{formatEur(mileageD1)}</strong>
            </span>
          </div>

          <div className="field">
            <label htmlFor="d1-cv">Puissance fiscale (CV)</label>
            <select
              id="d1-cv"
              className="select"
              value={household.declarant1RealExpenses.fiscalHorsepower}
              onChange={(e) =>
                updateRealExpenses(1, {
                  fiscalHorsepower: Number(e.target.value) as 3 | 4 | 5 | 6 | 7,
                })
              }
            >
              <option value={3}>3 CV et moins</option>
              <option value={4}>4 CV</option>
              <option value={5}>5 CV</option>
              <option value={6}>6 CV</option>
              <option value={7}>7 CV et plus</option>
            </select>
          </div>
        </div>

        <div className="grid-4" style={{ alignItems: 'end' }}>
          <div className="field">
            <label htmlFor="d1-meals">Nombre de repas / an</label>
            <input
              id="d1-meals"
              type="number"
              min={0}
              className="input"
              value={household.declarant1RealExpenses.mealsCount}
              onChange={(e) =>
                updateRealExpenses(1, { mealsCount: Math.max(0, Number(e.target.value) || 0) })
              }
            />
          </div>
          <div className="field">
            <label htmlFor="d1-meal-cost">Surcoût repas déductible (€)</label>
            <input
              id="d1-meal-cost"
              type="text"
              inputMode="decimal"
              className="input"
              value={household.declarant1RealExpenses.mealUnitCost}
              onChange={(e) =>
                updateRealExpenses(1, {
                  mealUnitCost: Math.max(0, parseDecimalInput(e.target.value)),
                })
              }
            />
          </div>
          <div className="field">
            <label htmlFor="d1-telework">Jours de télétravail (2,70 €/j)</label>
            <input
              id="d1-telework"
              type="number"
              min={0}
              max={250}
              className="input"
              value={household.declarant1RealExpenses.teleworkDays}
              onChange={(e) =>
                updateRealExpenses(1, {
                  teleworkDays: Math.max(0, Number(e.target.value) || 0),
                })
              }
            />
            <span className="field-hint">Plafond annuel : {result.rulesUsed.telework.annualCap} €</span>
          </div>
          <div className="field">
            <label htmlFor="d1-other">Autres frais (péages, parking €)</label>
            <input
              id="d1-other"
              type="text"
              inputMode="decimal"
              className="input"
              value={household.declarant1RealExpenses.otherExpenses}
              onChange={(e) =>
                updateRealExpenses(1, {
                  otherExpenses: Math.max(0, parseDecimalInput(e.target.value)),
                })
              }
            />
          </div>
        </div>

        <div style={{ marginTop: '0.85rem' }}>
          <label className="checkbox-row">
            <input
              type="checkbox"
              checked={household.declarant1RealExpenses.isElectric}
              onChange={(e) => updateRealExpenses(1, { isElectric: e.target.checked })}
            />
            <span>Véhicule 100 % électrique (majoration de +20 % sur le barème kilométrique)</span>
          </label>
        </div>

        {/* Frais professionnels du Déclarant 2 (pour les couples) */}
        {isCouple && result.declarant2 && (
          <div style={{ marginTop: '1.35rem', paddingTop: '1.2rem', borderTop: '1px solid var(--border)' }}>
            <div className="card-header" style={{ marginBottom: '0.85rem' }}>
              <div>
                <h3 className="card-title" style={{ fontSize: '0.96rem' }}>
                  Déclarant 2 : Abattement 10 % ({formatEur(result.declarant2.abattement10Amount)}) vs
                  Frais réels ({formatEur(result.declarant2.realExpensesAmount)})
                </h3>
              </div>
              <span
                className={`pill ${
                  result.declarant2.recommendedBestMode === 'reels' ? 'pill-success' : ''
                }`}
              >
                Meilleure option D2 :{' '}
                {result.declarant2.recommendedBestMode === 'reels'
                  ? `Frais réels (+${formatEur(result.declarant2.potentialSavingsWithBestMode)})`
                  : `Abattement 10 % (+${formatEur(result.declarant2.potentialSavingsWithBestMode)})`}
              </span>
            </div>

            <div className="grid-3" style={{ marginBottom: '1rem' }}>
              <div className="field">
                <label htmlFor="d2-expense-mode">Mode de déduction (Déclarant 2)</label>
                <select
                  id="d2-expense-mode"
                  className="select"
                  value={household.declarant2ExpenseMode}
                  onChange={(e) =>
                    onChange({ declarant2ExpenseMode: e.target.value as ExpenseMode })
                  }
                >
                  <option value="auto">Automatique (meilleure option fiscale)</option>
                  <option value="abattement10">Forcer l’abattement 10 %</option>
                  <option value="reels">Forcer les frais réels (case 1BK)</option>
                </select>
              </div>

              <div className="field">
                <label htmlFor="d2-km">Kilomètres domicile-travail / an (D2)</label>
                <input
                  id="d2-km"
                  type="text"
                  inputMode="decimal"
                  className="input"
                  value={household.declarant2RealExpenses.annualKm}
                  onChange={(e) =>
                    updateRealExpenses(2, {
                      annualKm: Math.max(0, parseDecimalInput(e.target.value)),
                    })
                  }
                />
                <span className="field-hint">
                  Indemnité kilométrique : <strong>{formatEur(mileageD2)}</strong>
                </span>
              </div>

              <div className="field">
                <label htmlFor="d2-cv">Puissance fiscale (CV) (D2)</label>
                <select
                  id="d2-cv"
                  className="select"
                  value={household.declarant2RealExpenses.fiscalHorsepower}
                  onChange={(e) =>
                    updateRealExpenses(2, {
                      fiscalHorsepower: Number(e.target.value) as 3 | 4 | 5 | 6 | 7,
                    })
                  }
                >
                  <option value={3}>3 CV et moins</option>
                  <option value={4}>4 CV</option>
                  <option value={5}>5 CV</option>
                  <option value={6}>6 CV</option>
                  <option value={7}>7 CV et plus</option>
                </select>
              </div>
            </div>

            <div className="grid-4" style={{ alignItems: 'end' }}>
              <div className="field">
                <label htmlFor="d2-meals">Repas / an (D2)</label>
                <input
                  id="d2-meals"
                  type="number"
                  min={0}
                  className="input"
                  value={household.declarant2RealExpenses.mealsCount}
                  onChange={(e) =>
                    updateRealExpenses(2, {
                      mealsCount: Math.max(0, Number(e.target.value) || 0),
                    })
                  }
                />
              </div>
              <div className="field">
                <label htmlFor="d2-meal-cost">Surcoût repas (€) (D2)</label>
                <input
                  id="d2-meal-cost"
                  type="text"
                  inputMode="decimal"
                  className="input"
                  value={household.declarant2RealExpenses.mealUnitCost}
                  onChange={(e) =>
                    updateRealExpenses(2, {
                      mealUnitCost: Math.max(0, parseDecimalInput(e.target.value)),
                    })
                  }
                />
              </div>
              <div className="field">
                <label htmlFor="d2-telework">Jours télétravail (D2)</label>
                <input
                  id="d2-telework"
                  type="number"
                  min={0}
                  max={250}
                  className="input"
                  value={household.declarant2RealExpenses.teleworkDays}
                  onChange={(e) =>
                    updateRealExpenses(2, {
                      teleworkDays: Math.max(0, Number(e.target.value) || 0),
                    })
                  }
                />
              </div>
              <div className="field">
                <label htmlFor="d2-other">Autres frais (€) (D2)</label>
                <input
                  id="d2-other"
                  type="text"
                  inputMode="decimal"
                  className="input"
                  value={household.declarant2RealExpenses.otherExpenses}
                  onChange={(e) =>
                    updateRealExpenses(2, {
                      otherExpenses: Math.max(0, parseDecimalInput(e.target.value)),
                    })
                  }
                />
              </div>
            </div>

            <div style={{ marginTop: '0.85rem' }}>
              <label className="checkbox-row">
                <input
                  type="checkbox"
                  checked={household.declarant2RealExpenses.isElectric}
                  onChange={(e) => updateRealExpenses(2, { isElectric: e.target.checked })}
                />
                <span>Véhicule 100 % électrique (D2 — majoration +20 %)</span>
              </label>
            </div>
          </div>
        )}
      </section>

      {/* Déductions, Réductions, Crédits & Avance de janvier */}
      <div className="grid-2">
        <section className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">
                <HeartHandshake size={18} /> Déductions &amp; Réductions d’impôt
              </h2>
              <p className="card-subtitle">
                PER, pensions alimentaires, dons et frais de scolarité.
              </p>
            </div>
          </div>

          <div className="stack" style={{ gap: '0.85rem' }}>
            <div className="grid-2">
              <div className="field">
                <label htmlFor="per-contrib">Versements PER (Case 6NS) (€)</label>
                <input
                  id="per-contrib"
                  type="text"
                  inputMode="decimal"
                  className="input"
                  value={household.perContributions}
                  onChange={(e) =>
                    onChange({ perContributions: Math.max(0, parseDecimalInput(e.target.value)) })
                  }
                />
              </div>
              <div className="field">
                <label htmlFor="per-ceil">Plafond PER disponible (avis précédent) (€)</label>
                <input
                  id="per-ceil"
                  type="text"
                  inputMode="decimal"
                  className="input"
                  placeholder="Auto (10 % salaires)"
                  value={household.perAvailableCeiling ?? ''}
                  onChange={(e) =>
                    onChange({
                      perAvailableCeiling: e.target.value.trim()
                        ? parseDecimalInput(e.target.value)
                        : null,
                    })
                  }
                />
              </div>
            </div>

            <div className="field">
              <label htmlFor="alimony">Pensions alimentaires versées (6EL/6GU) (€)</label>
              <input
                id="alimony"
                type="text"
                inputMode="decimal"
                className="input"
                value={household.alimonyPaid}
                onChange={(e) =>
                  onChange({ alimonyPaid: Math.max(0, parseDecimalInput(e.target.value)) })
                }
              />
            </div>

            <div className="grid-2">
              <div className="field">
                <label htmlFor="don-coluche">Dons « Coluche » 75 % (7UD) (€)</label>
                <input
                  id="don-coluche"
                  type="text"
                  inputMode="decimal"
                  className="input"
                  value={household.donationsColuche}
                  onChange={(e) =>
                    onChange({ donationsColuche: Math.max(0, parseDecimalInput(e.target.value)) })
                  }
                />
                <span className="field-hint">
                  Réduction : <strong>{formatEur(result.reductionsDetail.donationsColuche)}</strong>
                </span>
              </div>

              <div className="field">
                <label htmlFor="don-general">Autres dons 66 % (7UF) (€)</label>
                <input
                  id="don-general"
                  type="text"
                  inputMode="decimal"
                  className="input"
                  value={household.donationsGeneral}
                  onChange={(e) =>
                    onChange({ donationsGeneral: Math.max(0, parseDecimalInput(e.target.value)) })
                  }
                />
                <span className="field-hint">
                  Réduction : <strong>{formatEur(result.reductionsDetail.donationsGeneral)}</strong>
                </span>
              </div>
            </div>

            <div className="grid-3">
              <div className="field">
                <label htmlFor="scol-college">Collège (7EA)</label>
                <input
                  id="scol-college"
                  type="number"
                  min={0}
                  className="input"
                  value={household.childrenCollege}
                  onChange={(e) =>
                    onChange({ childrenCollege: Math.max(0, Number(e.target.value) || 0) })
                  }
                />
              </div>
              <div className="field">
                <label htmlFor="scol-lycee">Lycée (7EC)</label>
                <input
                  id="scol-lycee"
                  type="number"
                  min={0}
                  className="input"
                  value={household.childrenLycee}
                  onChange={(e) =>
                    onChange({ childrenLycee: Math.max(0, Number(e.target.value) || 0) })
                  }
                />
              </div>
              <div className="field">
                <label htmlFor="scol-sup">Supérieur (7EF)</label>
                <input
                  id="scol-sup"
                  type="number"
                  min={0}
                  className="input"
                  value={household.childrenSuperieur}
                  onChange={(e) =>
                    onChange({ childrenSuperieur: Math.max(0, Number(e.target.value) || 0) })
                  }
                />
              </div>
            </div>
          </div>
        </section>

        <section className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">
                <Home size={18} /> Crédits d’impôt &amp; Avance de 60 % (janvier)
              </h2>
              <p className="card-subtitle">
                Emploi à domicile, garde d’enfants (garde exclusive ou alternée) et avance de
                mi-janvier.
              </p>
            </div>
          </div>

          <div className="stack" style={{ gap: '0.85rem' }}>
            <div className="field">
              <label htmlFor="home-emp">Emploi d’un salarié à domicile (7DB — 50 %) (€)</label>
              <input
                id="home-emp"
                type="text"
                inputMode="decimal"
                className="input"
                value={household.homeEmploymentExpenses}
                onChange={(e) =>
                  onChange({
                    homeEmploymentExpenses: Math.max(0, parseDecimalInput(e.target.value)),
                  })
                }
              />
              <span className="field-hint">
                Crédit calculé : <strong>{formatEur(result.creditsDetail.homeEmployment)}</strong>
              </span>
            </div>

            <div className="grid-2">
              <div className="field">
                <label htmlFor="childcare-exp">Garde &lt; 6 ans exclusive (7GA) (€)</label>
                <input
                  id="childcare-exp"
                  type="text"
                  inputMode="decimal"
                  className="input"
                  value={household.childcareExpenses}
                  onChange={(e) =>
                    onChange({
                      childcareExpenses: Math.max(0, parseDecimalInput(e.target.value)),
                    })
                  }
                />
              </div>
              <div className="field">
                <label htmlFor="childcare-cnt">Nb enfants (exclusive)</label>
                <input
                  id="childcare-cnt"
                  type="number"
                  min={0}
                  max={10}
                  className="input"
                  value={household.childcareChildrenCount}
                  onChange={(e) =>
                    onChange({
                      childcareChildrenCount: Math.max(0, Number(e.target.value) || 0),
                    })
                  }
                />
              </div>
            </div>

            <div className="grid-2">
              <div className="field">
                <label htmlFor="childcare-sh-exp">Garde &lt; 6 ans alternée (7GE) (€)</label>
                <input
                  id="childcare-sh-exp"
                  type="text"
                  inputMode="decimal"
                  className="input"
                  value={household.childcareSharedExpenses}
                  onChange={(e) =>
                    onChange({
                      childcareSharedExpenses: Math.max(0, parseDecimalInput(e.target.value)),
                    })
                  }
                />
                <span className="field-hint">Plafond divisé par 2 (1 750 €/enfant)</span>
              </div>
              <div className="field">
                <label htmlFor="childcare-sh-cnt">Nb enfants (alternée)</label>
                <input
                  id="childcare-sh-cnt"
                  type="number"
                  min={0}
                  max={10}
                  className="input"
                  value={household.childcareSharedChildrenCount}
                  onChange={(e) =>
                    onChange({
                      childcareSharedChildrenCount: Math.max(0, Number(e.target.value) || 0),
                    })
                  }
                />
              </div>
            </div>

            <div className="field">
              <label htmlFor="union-dues">Cotisations syndicales (7AC — 66 %, max 1 %) (€)</label>
              <input
                id="union-dues"
                type="text"
                inputMode="decimal"
                className="input"
                value={household.unionDues}
                onChange={(e) =>
                  onChange({ unionDues: Math.max(0, parseDecimalInput(e.target.value)) })
                }
              />
            </div>

            {/* Avance de 60 % de janvier (#5) */}
            <div style={{ paddingTop: '0.75rem', borderTop: '1px solid var(--border)' }}>
              <div className="grid-2">
                <div className="field">
                  <label htmlFor="jan-adv-mode">Avance de 60 % versée en janvier</label>
                  <select
                    id="jan-adv-mode"
                    className="select"
                    value={household.januaryAdvanceMode}
                    onChange={(e) =>
                      onChange({
                        januaryAdvanceMode: e.target.value as TaxHouseholdInput['januaryAdvanceMode'],
                      })
                    }
                  >
                    <option value="none">Aucune avance perçue (1re année)</option>
                    <option value="auto60">Automatique (60 % des crédits/dons)</option>
                    <option value="manual">Saisir le montant exact perçu en janvier</option>
                  </select>
                </div>
                {household.januaryAdvanceMode === 'manual' && (
                  <div className="field">
                    <label htmlFor="jan-adv-val">Montant reçu en janvier (€)</label>
                    <input
                      id="jan-adv-val"
                      type="text"
                      inputMode="decimal"
                      className="input"
                      value={household.januaryAdvanceManual}
                      onChange={(e) =>
                        onChange({
                          januaryAdvanceManual: Math.max(0, parseDecimalInput(e.target.value)),
                        })
                      }
                    />
                  </div>
                )}
              </div>
              <span className="field-hint">
                L’avance de mi-janvier est déduite du remboursement d’été (ou ajoutée au solde
                si vos dépenses ont baissé).
              </span>
            </div>

            <div style={{ paddingTop: '0.75rem', borderTop: '1px solid var(--border)' }}>
              <div className="field">
                <label
                  htmlFor="inflation-slider"
                  style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}
                >
                  <Sliders size={15} /> Indexation prévisionnelle du barème :{' '}
                  <strong>+{household.inflationProjectionPercent.toFixed(1)} %</strong>
                </label>
                <input
                  id="inflation-slider"
                  type="range"
                  min={0}
                  max={5}
                  step={0.1}
                  value={household.inflationProjectionPercent}
                  onChange={(e) =>
                    onChange({ inflationProjectionPercent: Number(e.target.value) })
                  }
                />
              </div>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
};
