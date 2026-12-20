import React from 'react';
import { Car, HeartHandshake, Home, Sliders, Users } from 'lucide-react';
import type {
  ExpenseMode,
  RealExpensesConfig,
  TaxCalculationResult,
  TaxHouseholdInput,
} from '../../shared/taxEngine';
import { calculateMileageCost } from '../../shared/taxEngine';
import { formatEur } from '../utils/format';

interface FoyerConfigProps {
  household: TaxHouseholdInput;
  result: TaxCalculationResult;
  onChange: (patch: Partial<TaxHouseholdInput>) => void;
}

export const FoyerConfig: React.FC<FoyerConfigProps> = ({
  household,
  result,
  onChange,
}) => {
  const isCouple = household.maritalStatus === 'married_pacs';

  function updateRealExpenses(
    declarant: 1 | 2,
    patch: Partial<RealExpensesConfig>
  ) {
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

  const mileageD1 = calculateMileageCost(
    household.declarant1RealExpenses.annualKm,
    household.declarant1RealExpenses.fiscalHorsepower,
    household.declarant1RealExpenses.isElectric,
    result.rulesUsed
  );

  return (
    <div className="stack">
      {/* Situation familiale */}
      <section className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title">
              <Users size={18} /> Situation familiale &amp; Quotient familial
            </h2>
            <p className="card-subtitle">
              Nombre de parts fiscales calculé automatiquement selon l’article 194 du CGI :{' '}
              <strong>
                {result.parts} part{result.parts > 1 ? 's' : ''}
              </strong>
            </p>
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
              <option value="widowed">Veuf / Veuve (1 part)</option>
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
            <label htmlFor="disability-parts">Demi-parts invalidité / CMI / ancien combattant</label>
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
            <span className="field-hint">Cases P / F / G / W (+0,5 part chacune)</span>
          </div>
        </div>

        {!isCouple && (household.childrenFullCustody > 0 || household.childrenSharedCustody > 0) && (
          <div style={{ marginTop: '1rem' }}>
            <label className="checkbox-row">
              <input
                type="checkbox"
                checked={household.singleParent}
                onChange={(e) => onChange({ singleParent: e.target.checked })}
              />
              <span>
                <strong>Parent isolé (Case T)</strong> — Vous vivez seul(e) avec vos enfants au
                1er janvier (+0,5 part, plafond spécifique{' '}
                {formatEur(result.rulesUsed.quotientFamilial.singleParentFirstFullPartCap)})
              </span>
            </label>
          </div>
        )}
      </section>

      {/* Frais professionnels : Abattement 10% vs Frais réels */}
      <section className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title">
              <Car size={18} /> Frais professionnels : Abattement 10 % vs Frais réels (Barème km
              2026)
            </h2>
            <p className="card-subtitle">
              L’application compare automatiquement l’abattement forfaitaire de 10 % (
              {formatEur(result.declarant1.abattement10Amount)}) et vos frais réels (
              {formatEur(result.declarant1.realExpensesAmount)}) pour le Déclarant 1.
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
              <option value="abattement10">Forcer l’abattement forfaitaire 10 %</option>
              <option value="reels">Forcer les frais réels (case 1AK)</option>
            </select>
          </div>

          <div className="field">
            <label htmlFor="d1-km">Kilomètres professionnels / an (domicile-travail)</label>
            <input
              id="d1-km"
              type="number"
              min={0}
              className="input"
              value={household.declarant1RealExpenses.annualKm}
              onChange={(e) =>
                updateRealExpenses(1, { annualKm: Math.max(0, Number(e.target.value) || 0) })
              }
            />
            <span className="field-hint">
              Indemnité barème 2026 : <strong>{formatEur(mileageD1)}</strong>
            </span>
          </div>

          <div className="field">
            <label htmlFor="d1-cv">Puissance fiscale du véhicule (CV)</label>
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
              <option value={7}>7 CV et plus (plafonné)</option>
            </select>
          </div>
        </div>

        <div className="grid-4" style={{ alignItems: 'end' }}>
          <div className="field">
            <label htmlFor="d1-meals">Nombre de repas déductibles / an</label>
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
            <label htmlFor="d1-meal-cost">Surcoût repas déductible (€ / repas)</label>
            <input
              id="d1-meal-cost"
              type="number"
              step="0.05"
              min={0}
              className="input"
              value={household.declarant1RealExpenses.mealUnitCost}
              onChange={(e) =>
                updateRealExpenses(1, {
                  mealUnitCost: Math.max(0, Number(e.target.value) || 0),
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
          </div>

          <div className="field">
            <label htmlFor="d1-other">Autres frais (péages, parking, matériel €)</label>
            <input
              id="d1-other"
              type="number"
              min={0}
              className="input"
              value={household.declarant1RealExpenses.otherExpenses}
              onChange={(e) =>
                updateRealExpenses(1, {
                  otherExpenses: Math.max(0, Number(e.target.value) || 0),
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
            <span>Véhicule 100 % électrique (majoration légale de +20 % sur le barème km)</span>
          </label>
        </div>
      </section>

      {/* Déductions, Réductions et Crédits d'impôt */}
      <div className="grid-2">
        <section className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">
                <HeartHandshake size={18} /> Déductions &amp; Réductions d’impôt
              </h2>
              <p className="card-subtitle">
                Épargne retraite (PER), pensions alimentaires, dons et frais de scolarité.
              </p>
            </div>
          </div>

          <div className="stack" style={{ gap: '0.85rem' }}>
            <div className="grid-2">
              <div className="field">
                <label htmlFor="per-contrib">Versements PER (Case 6NS) (€)</label>
                <input
                  id="per-contrib"
                  type="number"
                  min={0}
                  className="input"
                  value={household.perContributions}
                  onChange={(e) =>
                    onChange({ perContributions: Math.max(0, Number(e.target.value) || 0) })
                  }
                />
                <span className="field-hint">Déduit du revenu net global (gain = TMI)</span>
              </div>
              <div className="field">
                <label htmlFor="alimony">Pensions alimentaires versées (6EL/6GU) (€)</label>
                <input
                  id="alimony"
                  type="number"
                  min={0}
                  className="input"
                  value={household.alimonyPaid}
                  onChange={(e) =>
                    onChange({ alimonyPaid: Math.max(0, Number(e.target.value) || 0) })
                  }
                />
              </div>
            </div>

            <div className="grid-2">
              <div className="field">
                <label htmlFor="don-coluche">Dons « Coluche » 75 % (Case 7UD) (€)</label>
                <input
                  id="don-coluche"
                  type="number"
                  min={0}
                  className="input"
                  value={household.donationsColuche}
                  onChange={(e) =>
                    onChange({ donationsColuche: Math.max(0, Number(e.target.value) || 0) })
                  }
                />
                <span className="field-hint">
                  Plafond doublé à 2 000 € (LF 2026) → Réduction :{' '}
                  <strong>{formatEur(result.reductionsDetail.donationsColuche)}</strong>
                </span>
              </div>

              <div className="field">
                <label htmlFor="don-general">Autres dons 66 % (Case 7UF) (€)</label>
                <input
                  id="don-general"
                  type="number"
                  min={0}
                  className="input"
                  value={household.donationsGeneral}
                  onChange={(e) =>
                    onChange({ donationsGeneral: Math.max(0, Number(e.target.value) || 0) })
                  }
                />
                <span className="field-hint">
                  Réduction : <strong>{formatEur(result.reductionsDetail.donationsGeneral)}</strong>
                </span>
              </div>
            </div>

            <div className="grid-3">
              <div className="field">
                <label htmlFor="scol-college">Enfants collège (7EA)</label>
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
                <label htmlFor="scol-lycee">Enfants lycée (7EC)</label>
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
                <label htmlFor="scol-sup">Études sup. (7EF)</label>
                <input
                  id="scol-sup"
                  type="number"
                  min={0}
                  className="input"
                  value={household.childrenSuperieur}
                  onChange={(e) =>
                    onChange({
                      childrenSuperieur: Math.max(0, Number(e.target.value) || 0),
                    })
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
                <Home size={18} /> Crédits d’impôt (remboursables) &amp; Projection N+1
              </h2>
              <p className="card-subtitle">
                Contrairement aux réductions, un crédit d’impôt supérieur à votre impôt vous est
                remboursé par la DGFiP.
              </p>
            </div>
          </div>

          <div className="stack" style={{ gap: '0.85rem' }}>
            <div className="field">
              <label htmlFor="home-emp">
                Emploi d’un salarié à domicile (Case 7DB — crédit 50 %) (€)
              </label>
              <input
                id="home-emp"
                type="number"
                min={0}
                className="input"
                value={household.homeEmploymentExpenses}
                onChange={(e) =>
                  onChange({
                    homeEmploymentExpenses: Math.max(0, Number(e.target.value) || 0),
                  })
                }
              />
              <span className="field-hint">
                Crédit calculé : <strong>{formatEur(result.creditsDetail.homeEmployment)}</strong>
              </span>
            </div>

            <div className="grid-2">
              <div className="field">
                <label htmlFor="childcare-exp">Frais de garde &lt; 6 ans (Case 7GA) (€)</label>
                <input
                  id="childcare-exp"
                  type="number"
                  min={0}
                  className="input"
                  value={household.childcareExpenses}
                  onChange={(e) =>
                    onChange({
                      childcareExpenses: Math.max(0, Number(e.target.value) || 0),
                    })
                  }
                />
              </div>
              <div className="field">
                <label htmlFor="childcare-cnt">Nb d’enfants &lt; 6 ans gardés</label>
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

            <div className="field">
              <label htmlFor="union-dues">Cotisations syndicales (Case 7AC — crédit 66 %) (€)</label>
              <input
                id="union-dues"
                type="number"
                min={0}
                className="input"
                value={household.unionDues}
                onChange={(e) =>
                  onChange({ unionDues: Math.max(0, Number(e.target.value) || 0) })
                }
              />
            </div>

            <div
              style={{
                paddingTop: '0.85rem',
                borderTop: '1px solid var(--border)',
              }}
            >
              <div className="field">
                <label htmlFor="inflation-slider" style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                  <Sliders size={15} /> Hypothèse de revalorisation du barème N+1 (inflation) :{' '}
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
                <span className="field-hint">
                  Laissez à 0,0 % pour le barème exact de la Loi de Finances 2026, ou testez une
                  indexation prévisionnelle pour la future Loi de Finances 2027.
                </span>
              </div>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
};
