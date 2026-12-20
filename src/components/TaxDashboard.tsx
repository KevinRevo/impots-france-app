import React from 'react';
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  Calendar,
  CheckCircle2,
  FileUp,
  Info,
  Scale,
  TrendingUp,
} from 'lucide-react';
import type { TaxCalculationResult } from '../../shared/taxEngine';
import { formatEur } from '../utils/format';

interface TaxDashboardProps {
  result: TaxCalculationResult;
  hasPayslips: boolean;
  onGoToPayslips: () => void;
  onLoadDemo: () => void;
}

export const TaxDashboard: React.FC<TaxDashboardProps> = ({
  result,
  hasPayslips,
  onGoToPayslips,
  onLoadDemo,
}) => {
  const isRefund = result.soldeAPayer < 0;
  const isPay = result.soldeAPayer > 0;
  const verdictClass = isPay ? 'pay' : isRefund ? 'refund' : 'neutral';

  const maxBracketTax = Math.max(
    1,
    ...result.bracketBreakdown.map((b) => b.totalTaxInBracket)
  );

  return (
    <div className="stack">
      {!hasPayslips && (
        <div className="alert alert-info">
          <Info size={18} style={{ flexShrink: 0, marginTop: 2 }} />
          <div style={{ flex: 1 }}>
            <strong>Aucune fiche de paie importée pour l’instant.</strong> Déposez vos
            bulletins de paie PDF (ou saisissez vos montants) pour obtenir votre calcul légal
            exact de l’impôt à payer l’année suivante.
            <div style={{ display: 'flex', gap: '0.6rem', marginTop: '0.7rem', flexWrap: 'wrap' }}>
              <button type="button" className="btn btn-primary btn-sm" onClick={onGoToPayslips}>
                <FileUp size={15} /> Importer mes fiches de paie
              </button>
              <button type="button" className="btn btn-sm" onClick={onLoadDemo}>
                Charger un exemple réaliste (12 mois)
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Hero Verdict */}
      <section className={`hero-verdict ${verdictClass}`} aria-label="Résultat fiscal annuel">
        <div>
          <p className="hero-label">
            {isPay
              ? 'Solde d’impôt restant à payer l’année suivante (N+1)'
              : isRefund
              ? 'Remboursement attendu de la DGFiP l’année suivante (N+1)'
              : 'Solde d’impôt estimé pour l’année suivante (N+1)'}
          </p>
          <p className={`hero-amount ${verdictClass}`}>
            {isRefund ? '+ ' : ''}
            {formatEur(Math.abs(result.soldeAPayer))}
          </p>
          <p className="hero-meta">{result.paymentSchedule.summary}</p>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', alignItems: 'flex-end' }}>
          <span className={`pill ${isPay ? 'pill-danger' : isRefund ? 'pill-success' : ''}`}>
            {isPay ? (
              <>
                <ArrowUpRight size={14} /> Solde à régler
              </>
            ) : isRefund ? (
              <>
                <ArrowDownRight size={14} /> Trop-perçu remboursé
              </>
            ) : (
              <>
                <CheckCircle2 size={14} /> À l’équilibre
              </>
            )}
          </span>
          <span className="pill">
            <Scale size={14} /> {result.parts} part{result.parts > 1 ? 's' : ''} fiscale
            {result.parts > 1 ? 's' : ''} • TMI {result.tmi} %
          </span>
          {result.declarant1.usedProjection && (
            <span className="pill pill-warning">
              <TrendingUp size={14} /> {result.declarant1.projectionMethod}
            </span>
          )}
        </div>
      </section>

      {/* KPIs */}
      <section className="grid-4" aria-label="Indicateurs fiscaux clés">
        <div className="kpi-card">
          <p className="kpi-label">Impôt net total dû</p>
          <p className="kpi-value">{formatEur(result.impotNetTotal)}</p>
          <p className="kpi-sub">
            Taux moyen : <strong>{result.tauxMoyenImposition} %</strong>
          </p>
        </div>

        <div className="kpi-card">
          <p className="kpi-label">Déjà prélevé à la source (PAS)</p>
          <p className="kpi-value">{formatEur(result.totalPasAlreadyPaid)}</p>
          <p className="kpi-sub">
            Taux PAS idéal estimé : <strong>{result.recommendedPasRate} %</strong>
          </p>
        </div>

        <div className="kpi-card">
          <p className="kpi-label">Revenu net imposable (RNI)</p>
          <p className="kpi-value">{formatEur(result.revenuNetImposable)}</p>
          <p className="kpi-sub">
            Quotient familial : <strong>{formatEur(result.quotientFamilial)}</strong> / part
          </p>
        </div>

        <div className="kpi-card">
          <p className="kpi-label">Revenu fiscal de référence (RFR)</p>
          <p className="kpi-value">{formatEur(result.revenuFiscalDeReference)}</p>
          <p className="kpi-sub">
            Déduction frais :{' '}
            <strong>
              {formatEur(
                result.declarant1.appliedDeduction +
                  (result.declarant2?.appliedDeduction ?? 0)
              )}
            </strong>
          </p>
        </div>
      </section>

      {/* Alertes intelligentes */}
      {(result.plafonnementQfApplied ||
        result.collectionThresholdApplied ||
        result.creditsDetail.nichesCapApplied ||
        result.cehr > 0 ||
        result.cdhr > 0) && (
        <div className="stack" style={{ gap: '0.7rem' }}>
          {result.plafonnementQfApplied && (
            <div className="alert alert-warning">
              <AlertTriangle size={18} style={{ flexShrink: 0, marginTop: 2 }} />
              <div>
                <strong>Plafonnement du quotient familial appliqué :</strong> l’avantage fiscal
                lié à vos demi-parts supplémentaires dépasse le plafond légal (
                {formatEur(result.rulesUsed.quotientFamilial.capPerHalfPart)} / demi-part).
                L’impôt brut est majoré de{' '}
                <strong>{formatEur(result.plafonnementQfGainCappedBy)}</strong>.
              </div>
            </div>
          )}
          {result.collectionThresholdApplied && (
            <div className="alert alert-success">
              <CheckCircle2 size={18} style={{ flexShrink: 0, marginTop: 2 }} />
              <div>
                <strong>Seuil de mise en recouvrement (CGI art. 1657) :</strong> votre impôt
                étant inférieur à {result.rulesUsed.collectionThreshold} €, il n’est pas mis en
                recouvrement (ramené à 0 €).
              </div>
            </div>
          )}
          {result.creditsDetail.nichesCapApplied && (
            <div className="alert alert-warning">
              <AlertTriangle size={18} style={{ flexShrink: 0, marginTop: 2 }} />
              <div>
                <strong>Plafonnement global des niches fiscales atteint :</strong> vos crédits
                d’impôt (emploi à domicile + garde d’enfants) sont plafonnés à{' '}
                {formatEur(result.rulesUsed.creditsAndReductions.globalNichesCap)} par an.
              </div>
            </div>
          )}
          {(result.cehr > 0 || result.cdhr > 0) && (
            <div className="alert alert-warning">
              <AlertTriangle size={18} style={{ flexShrink: 0, marginTop: 2 }} />
              <div>
                <strong>Contributions hauts revenus applicables :</strong>{' '}
                {result.cehr > 0 && `CEHR : ${formatEur(result.cehr)}. `}
                {result.cdhr > 0 &&
                  `CDHR (Loi de Finances 2026 — taux minimal 20 %) : ${formatEur(result.cdhr)}.`}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Deux colonnes : Barème progressif + Cascade légale */}
      <div className="grid-2">
        <section className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">Décomposition par tranche du barème</h2>
              <p className="card-subtitle">
                Appliqué à votre quotient familial de {formatEur(result.quotientFamilial)} (pour
                1 part), puis multiplié par {result.parts} part{result.parts > 1 ? 's' : ''}.
              </p>
            </div>
          </div>

          <div className="stack" style={{ gap: '0.45rem' }}>
            {result.bracketBreakdown.map((b, idx) => {
              const pct =
                b.totalTaxInBracket > 0
                  ? Math.max(4, Math.round((b.totalTaxInBracket / maxBracketTax) * 100))
                  : 0;
              const label =
                b.max === null
                  ? `> ${formatEur(b.min)}`
                  : `${formatEur(b.min)} – ${formatEur(b.max)}`;
              return (
                <div className="bracket-row" key={idx}>
                  <div>
                    <div style={{ fontWeight: 700, fontSize: '0.88rem' }}>
                      Tranche {Math.round(b.rate * 100)} %
                    </div>
                    <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>{label}</div>
                  </div>
                  <div className="bar-track" aria-hidden="true">
                    <div className="bar-fill" style={{ width: `${pct}%` }} />
                  </div>
                  <div style={{ textAlign: 'right', fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>
                    {formatEur(b.totalTaxInBracket)}
                  </div>
                </div>
              );
            })}
          </div>

          {result.paymentSchedule.installments.length > 0 && (
            <div style={{ marginTop: '1.25rem', paddingTop: '1rem', borderTop: '1px solid var(--border)' }}>
              <h3 className="card-title" style={{ fontSize: '0.94rem', marginBottom: '0.6rem' }}>
                <Calendar size={16} /> Échéancier prévisionnel DGFiP (N+1)
              </h3>
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Échéance</th>
                      <th className="num">Montant</th>
                    </tr>
                  </thead>
                  <tbody>
                    {result.paymentSchedule.installments.map((inst, i) => (
                      <tr key={i}>
                        <td>{inst.month}</td>
                        <td className="num" style={{ fontWeight: 700 }}>
                          {inst.amount < 0
                            ? `+ ${formatEur(Math.abs(inst.amount))} (virement)`
                            : formatEur(inst.amount)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </section>

        {/* Cascade de calcul légal */}
        <section className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">Détail du calcul légal (CGI)</h2>
              <p className="card-subtitle">{result.rulesUsed.legalSource}</p>
            </div>
          </div>

          <div className="table-wrap">
            <table className="data-table">
              <tbody>
                <tr>
                  <td>Salaires nets imposables (Déclarant 1)</td>
                  <td className="num">{formatEur(result.declarant1.annualNetImposable)}</td>
                </tr>
                {result.declarant2 && (
                  <tr>
                    <td>Salaires nets imposables (Déclarant 2)</td>
                    <td className="num">{formatEur(result.declarant2.annualNetImposable)}</td>
                  </tr>
                )}
                <tr>
                  <td>
                    − Déduction frais pro (
                    {result.declarant1.chosenExpenseMode === 'reels'
                      ? 'Frais réels'
                      : 'Abattement 10 %'}
                    {result.declarant2
                      ? ` / ${
                          result.declarant2.chosenExpenseMode === 'reels'
                            ? 'Frais réels'
                            : '10 %'
                        }`
                      : ''}
                    )
                  </td>
                  <td className="num">
                    −{' '}
                    {formatEur(
                      result.declarant1.appliedDeduction +
                        (result.declarant2?.appliedDeduction ?? 0)
                    )}
                  </td>
                </tr>
                {result.deductionsRevenuGlobal > 0 && (
                  <tr>
                    <td>− Déductions du revenu global (PER / pensions)</td>
                    <td className="num">− {formatEur(result.deductionsRevenuGlobal)}</td>
                  </tr>
                )}
                <tr style={{ background: 'var(--surface-subtle)', fontWeight: 700 }}>
                  <td>= Revenu net imposable</td>
                  <td className="num">{formatEur(result.revenuNetImposable)}</td>
                </tr>
                <tr>
                  <td>Impôt brut (barème + quotient familial)</td>
                  <td className="num">{formatEur(result.impotBrut)}</td>
                </tr>
                {result.decote > 0 && (
                  <tr>
                    <td>− Décote (CGI art. 197 I-4)</td>
                    <td className="num" style={{ color: 'var(--success)' }}>
                      − {formatEur(result.decote)}
                    </td>
                  </tr>
                )}
                {result.reductionsDetail.total > 0 && (
                  <tr>
                    <td>− Réductions d’impôt (dons, scolarité)</td>
                    <td className="num" style={{ color: 'var(--success)' }}>
                      − {formatEur(result.reductionsDetail.total)}
                    </td>
                  </tr>
                )}
                {result.creditsDetail.totalAfterCap > 0 && (
                  <tr>
                    <td>− Crédits d’impôt (domicile, garde, syndicat)</td>
                    <td className="num" style={{ color: 'var(--success)' }}>
                      − {formatEur(result.creditsDetail.totalAfterCap)}
                    </td>
                  </tr>
                )}
                {result.cehr > 0 && (
                  <tr>
                    <td>+ CEHR (Hauts revenus)</td>
                    <td className="num">+ {formatEur(result.cehr)}</td>
                  </tr>
                )}
                {result.cdhr > 0 && (
                  <tr>
                    <td>+ CDHR (Taux minimal 20 %)</td>
                    <td className="num">+ {formatEur(result.cdhr)}</td>
                  </tr>
                )}
                <tr style={{ background: 'var(--surface-subtle)', fontWeight: 700 }}>
                  <td>= Impôt net total dû</td>
                  <td className="num">{formatEur(result.impotNetTotal)}</td>
                </tr>
                <tr>
                  <td>− Prélèvement à la source déjà payé</td>
                  <td className="num">− {formatEur(result.totalPasAlreadyPaid)}</td>
                </tr>
                <tr style={{ fontWeight: 800, fontSize: '0.96rem' }}>
                  <td>
                    {result.soldeAPayer >= 0
                      ? '= Solde à payer en N+1'
                      : '= Remboursement DGFiP en N+1'}
                  </td>
                  <td
                    className="num"
                    style={{
                      color:
                        result.soldeAPayer > 0
                          ? 'var(--danger)'
                          : result.soldeAPayer < 0
                          ? 'var(--success)'
                          : 'inherit',
                    }}
                  >
                    {result.soldeAPayer < 0 ? '+ ' : ''}
                    {formatEur(Math.abs(result.soldeAPayer))}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  );
};
