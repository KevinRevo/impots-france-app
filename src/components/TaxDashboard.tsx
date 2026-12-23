import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  Calendar,
  CheckCircle2,
  ExternalLink,
  FileCheck2,
  FileUp,
  History,
  Info,
  PiggyBank,
  Save,
  Scale,
  Sparkles,
  Trash2,
  TrendingUp,
  Users,
} from 'lucide-react';
import type { RealTaxNoticeReference, YearSnapshot } from '../App';
import type { ParsedTaxNotice } from '../../shared/taxNoticeParser';
import {
  computePerOptimization,
  computeWhatIfScenarios,
  type PayslipEntry,
  type TaxCalculationResult,
  type TaxHouseholdInput,
} from '../../shared/taxEngine';
import { formatEur } from '../utils/format';
import { parseTaxNoticeFileInBrowser } from '../utils/clientPdfParser';
import { DecimalInput } from './DecimalInput';

interface TaxDashboardProps {
  result: TaxCalculationResult;
  payslips: PayslipEntry[];
  household: TaxHouseholdInput;
  hasPayslips: boolean;
  yearSnapshots: Record<number, YearSnapshot>;
  realNotices: Record<number, RealTaxNoticeReference>;
  onSaveYearSnapshot: () => void;
  onDeleteYearSnapshot: (year: number) => void;
  onSaveRealNotice: (ref: RealTaxNoticeReference) => void;
  onDeleteRealNotice: (year: number) => void;
  onApplyTaxNotice: (notice: ParsedTaxNotice) => void;
  onGoToPayslips: () => void;
  onLoadDemo: () => void;
}

export const TaxDashboard: React.FC<TaxDashboardProps> = ({
  result,
  payslips,
  household,
  hasPayslips,
  yearSnapshots,
  realNotices,
  onSaveYearSnapshot,
  onDeleteYearSnapshot,
  onSaveRealNotice,
  onDeleteRealNotice,
  onApplyTaxNotice,
  onGoToPayslips,
  onLoadDemo,
}) => {
  const isRefund = result.soldeAPayer < 0;
  const isPay = result.soldeAPayer > 0;
  const verdictClass = isPay ? 'pay' : isRefund ? 'refund' : 'neutral';

  const [perTestAmount, setPerTestAmount] = useState<number>(2000);
  const noticeFileRef = useRef<HTMLInputElement | null>(null);
  const [refYear, setRefYear] = useState<number>(() =>
    result.detectedIncomeYear <= 2025 ? result.detectedIncomeYear : 2025
  );
  const [importingNotice, setImportingNotice] = useState(false);
  const [noticeImportMsg, setNoticeImportMsg] = useState<string | null>(null);

  useEffect(() => {
    // Si l'utilisateur consulte une année passée (2024 ou 2025), aligner automatiquement l'avis réel sur cette année
    if (result.detectedIncomeYear <= 2025) {
      setRefYear(result.detectedIncomeYear);
    }
  }, [result.detectedIncomeYear]);

  const activeRealNotice: RealTaxNoticeReference = realNotices[refYear] ?? {
    incomeYear: refYear,
    revenuImposableReel: null,
    rfrReel: null,
    impotNetReel: null,
    pasPreleveReel: null,
    soldeReel: null,
    partsReelles: null,
    source: 'manual',
    updatedAt: new Date().toISOString(),
  };

  function updateRealNoticeField(patch: Partial<RealTaxNoticeReference>) {
    onSaveRealNotice({
      ...activeRealNotice,
      ...patch,
      incomeYear: refYear,
      updatedAt: new Date().toISOString(),
    });
  }

  async function handleNoticeUpload(file: File) {
    setImportingNotice(true);
    setNoticeImportMsg(null);
    try {
      const parsed = await parseTaxNoticeFileInBrowser(file);
      onApplyTaxNotice(parsed);
      if (parsed.incomeYear) {
        setRefYear(parsed.incomeYear);
      }
      setNoticeImportMsg(
        parsed.detectedFields.length > 0
          ? `Avis ${parsed.incomeYear ?? refYear} lu : ${parsed.detectedFields.join(', ')}.`
          : parsed.warnings[0] ?? 'Aucun champ détecté : saisissez les montants ci-dessous.'
      );
    } catch (err) {
      setNoticeImportMsg(
        err instanceof Error ? err.message : 'Impossible de lire cet avis d’impôt.'
      );
    } finally {
      setImportingNotice(false);
    }
  }

  // Cherche le calcul CalculIR correspondant à l'année de l'avis réel (pour vérifier la précision sur la même année)
  const sameYearCalculated =
    result.detectedIncomeYear === refYear
      ? {
          revenuNetImposable: result.revenuNetImposable,
          impotNetTotal: result.impotNetTotal,
          totalPasAlreadyPaid: result.totalPasAlreadyPaid,
          soldeAPayer: result.soldeAPayer,
          label: `Calcul CalculIR (revenus ${refYear})`,
        }
      : yearSnapshots[refYear]
      ? {
          revenuNetImposable: yearSnapshots[refYear].revenuNetImposable,
          impotNetTotal: yearSnapshots[refYear].impotNetTotal,
          totalPasAlreadyPaid: yearSnapshots[refYear].totalPasAlreadyPaid,
          soldeAPayer: yearSnapshots[refYear].soldeAPayer,
          label: `Archive CalculIR (revenus ${refYear})`,
        }
      : null;

  const hasAnyRealData =
    activeRealNotice.impotNetReel !== null ||
    activeRealNotice.soldeReel !== null ||
    activeRealNotice.revenuImposableReel !== null;

  const perOpt = useMemo(
    () => computePerOptimization(payslips, household, perTestAmount, result.rulesUsed),
    [payslips, household, perTestAmount, result.rulesUsed]
  );

  const whatIf = useMemo(
    () => computeWhatIfScenarios(payslips, household, result.rulesUsed),
    [payslips, household, result.rulesUsed]
  );

  const maxBracketTax = Math.max(
    1,
    ...result.bracketBreakdown.map((b) => b.totalTaxInBracket)
  );

  return (
    <div className="stack">
      {/* Statut du barème actif (honnêteté officiel vs provisoire) */}
      {result.rulesUsed.status === 'provisoire' && (
        <div className="alert alert-warning">
          <AlertTriangle size={18} style={{ flexShrink: 0, marginTop: 2 }} />
          <div>
            <strong>Barème provisoire ({result.rulesUsed.label}) :</strong>{' '}
            {result.rulesUsed.statusNote}
          </div>
        </div>
      )}

      {!hasPayslips && (
        <div className="alert alert-info">
          <Info size={18} style={{ flexShrink: 0, marginTop: 2 }} />
          <div style={{ flex: 1 }}>
            <strong>Aucune fiche de paie importée pour l’instant.</strong> Déposez vos
            bulletins (PDF ou photo scannée) ou chargez un exemple pour estimer votre solde
            d’impôt de l’année suivante.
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

      {/* Alerte de modulation du taux PAS (#17) */}
      {hasPayslips && result.pasAlert.level !== 'ok' && (
        <div
          className={`alert ${
            result.pasAlert.level === 'too_low' ? 'alert-warning' : 'alert-info'
          }`}
        >
          {result.pasAlert.level === 'too_low' ? (
            <AlertTriangle size={18} style={{ flexShrink: 0, marginTop: 2 }} />
          ) : (
            <Info size={18} style={{ flexShrink: 0, marginTop: 2 }} />
          )}
          <div style={{ flex: 1 }}>
            <strong>
              {result.pasAlert.level === 'past_year_info'
                ? `Rappel PAS (${result.detectedIncomeYear}) :`
                : result.pasAlert.level === 'already_aligned'
                ? 'Information prélèvement à la source :'
                : 'Alerte prélèvement à la source :'}
            </strong>{' '}
            {result.pasAlert.message}
            {result.pasAlert.level === 'too_low' || result.pasAlert.level === 'too_high' ? (
              <>
                {' '}
                <a
                  href="https://www.impots.gouv.fr/accueil"
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{ fontWeight: 700 }}
                >
                  Moduler sur impots.gouv.fr{' '}
                  <ExternalLink size={12} style={{ verticalAlign: 'middle' }} />
                </a>
              </>
            ) : null}
          </div>
        </div>
      )}

      {/* Verdict principal */}
      <section className={`hero-verdict ${verdictClass}`} aria-label="Résultat fiscal annuel">
        <div>
          <p className="hero-label">
            {isPay
              ? `Solde d’impôt restant à payer (déclaration ${result.rulesUsed.declarationYear})`
              : isRefund
              ? `Remboursement d’été attendu (déclaration ${result.rulesUsed.declarationYear})`
              : `Solde d’impôt estimé (déclaration ${result.rulesUsed.declarationYear})`}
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
                <ArrowDownRight size={14} /> Remboursement attendu
              </>
            ) : (
              <>
                <CheckCircle2 size={14} /> À l’équilibre
              </>
            )}
          </span>
          <span className="pill">
            <Scale size={14} /> {result.parts} part{result.parts > 1 ? 's' : ''} • TMI{' '}
            {result.tmi} %
          </span>
          {hasPayslips && (
            <span className={`pill ${result.declarant1.usedProjection ? 'pill-warning' : 'pill-success'}`}>
              {result.declarant1.usedProjection ? (
                <TrendingUp size={14} />
              ) : (
                <CheckCircle2 size={14} />
              )}{' '}
              {result.declarant1.projectionMethod}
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
            Taux PAS recommandé : <strong>{result.recommendedPasRate} %</strong>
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
            {result.januaryAdvanceReceived > 0
              ? `Avance janvier : ${formatEur(result.januaryAdvanceReceived)}`
              : `Frais déduits : ${formatEur(
                  result.declarant1.appliedDeduction +
                    (result.declarant2?.appliedDeduction ?? 0)
                )}`}
          </p>
        </div>
      </section>

      {/* Alertes légales */}
      {(result.plafonnementQfApplied ||
        result.collectionThresholdBeforeCreditsApplied ||
        result.collectionThresholdAfterCreditsApplied ||
        result.minRefundThresholdApplied ||
        result.creditsDetail.nichesCapApplied ||
        result.cehr > 0 ||
        result.cdhr > 0) && (
        <div className="stack" style={{ gap: '0.65rem' }}>
          {result.plafonnementQfApplied && (
            <div className="alert alert-warning">
              <AlertTriangle size={18} style={{ flexShrink: 0, marginTop: 2 }} />
              <div>
                <strong>Plafonnement du quotient familial :</strong> l’avantage de vos
                demi-parts supplémentaires dépasse le plafond légal (gain plafonné de{' '}
                <strong>{formatEur(result.plafonnementQfGainCappedBy)}</strong>
                {result.complementaryReductionAfterCap > 0
                  ? `, atténué par ${formatEur(result.complementaryReductionAfterCap)} de réduction complémentaire`
                  : ''}
                ).
              </div>
            </div>
          )}
          {result.collectionThresholdBeforeCreditsApplied && (
            <div className="alert alert-success">
              <CheckCircle2 size={18} style={{ flexShrink: 0, marginTop: 2 }} />
              <div>
                <strong>Seuil de 61 € (CGI art. 1657) :</strong> votre impôt avant crédits
                d’impôt est inférieur à 61 € et n’est pas mis en recouvrement.
              </div>
            </div>
          )}
          {result.minRefundThresholdApplied && (
            <div className="alert alert-info">
              <Info size={18} style={{ flexShrink: 0, marginTop: 2 }} />
              <div>
                <strong>Seuil de restitution de 8 € :</strong> les remboursements strictement
                inférieurs à 8 € ne sont pas versés par la DGFiP.
              </div>
            </div>
          )}
          {result.creditsDetail.nichesCapApplied && (
            <div className="alert alert-warning">
              <AlertTriangle size={18} style={{ flexShrink: 0, marginTop: 2 }} />
              <div>
                <strong>Plafonnement global des niches fiscales (10 000 €) atteint.</strong>
              </div>
            </div>
          )}
          {(result.cehr > 0 || result.cdhr > 0) && (
            <div className="alert alert-warning">
              <AlertTriangle size={18} style={{ flexShrink: 0, marginTop: 2 }} />
              <div>
                <strong>Contributions hauts revenus :</strong>{' '}
                {result.cehr > 0 && `CEHR : ${formatEur(result.cehr)}. `}
                {result.cdhr > 0 &&
                  `CDHR (impôt minimal 20 %${
                    result.cdhrDecote > 0
                      ? `, après décote de lissage de ${formatEur(result.cdhrDecote)}`
                      : ''
                  }) : ${formatEur(result.cdhr)}.`}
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
                Quotient familial de {formatEur(result.quotientFamilial)} pour 1 part,
                multiplié par {result.parts} part{result.parts > 1 ? 's' : ''}.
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
                <Calendar size={16} /> Échéancier prévisionnel ({result.rulesUsed.declarationYear})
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
                  <td>Salaires &amp; remplacement (D1{result.declarant2 ? ' + D2' : ''})</td>
                  <td className="num">
                    {formatEur(
                      result.declarant1.annualNetImposable +
                        (result.declarant2?.annualNetImposable ?? 0)
                    )}
                  </td>
                </tr>
                <tr>
                  <td>− Frais professionnels déduits</td>
                  <td className="num">
                    −{' '}
                    {formatEur(
                      result.declarant1.appliedDeduction +
                        (result.declarant2?.appliedDeduction ?? 0)
                    )}
                  </td>
                </tr>
                {result.otherIncomesSummary.pensionsTaxable > 0 && (
                  <tr>
                    <td>+ Pensions imposables (après abattement 10 %)</td>
                    <td className="num">+ {formatEur(result.otherIncomesSummary.pensionsTaxable)}</td>
                  </tr>
                )}
                {result.otherIncomesSummary.foncierTaxable > 0 && (
                  <tr>
                    <td>+ Revenus fonciers imposables</td>
                    <td className="num">+ {formatEur(result.otherIncomesSummary.foncierTaxable)}</td>
                  </tr>
                )}
                {result.otherIncomesSummary.microEnterpriseTaxable > 0 && (
                  <tr>
                    <td>+ Revenus micro-entreprise imposables</td>
                    <td className="num">
                      + {formatEur(result.otherIncomesSummary.microEnterpriseTaxable)}
                    </td>
                  </tr>
                )}
                {result.otherIncomesSummary.rsuTaxable > 0 && (
                  <tr>
                    <td>+ Actions gratuites / RSU imposables (après abattement 50 %)</td>
                    <td className="num">+ {formatEur(result.otherIncomesSummary.rsuTaxable)}</td>
                  </tr>
                )}
                {result.otherIncomesSummary.capitalTaxableInBareme > 0 && (
                  <tr>
                    <td>+ Placements / PV au barème (option 2OP)</td>
                    <td className="num">
                      + {formatEur(result.otherIncomesSummary.capitalTaxableInBareme)}
                    </td>
                  </tr>
                )}
                {result.deductionsRevenuGlobal > 0 && (
                  <tr>
                    <td>
                      − Déductions du revenu global (PER / pensions
                      {result.otherIncomesSummary.deductibleCsgAmount > 0
                        ? ` + CSG déductible ${formatEur(result.otherIncomesSummary.deductibleCsgAmount)}`
                        : ''}
                      )
                    </td>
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
                    <td>− Décote</td>
                    <td className="num" style={{ color: 'var(--success)' }}>
                      − {formatEur(result.decote)}
                    </td>
                  </tr>
                )}
                {result.reductionsDetail.total > 0 && (
                  <tr>
                    <td>− Réductions d’impôt</td>
                    <td className="num" style={{ color: 'var(--success)' }}>
                      − {formatEur(result.reductionsDetail.total)}
                    </td>
                  </tr>
                )}
                {result.otherIncomesSummary.capitalPfuIr > 0 && (
                  <tr>
                    <td>+ PFU sur placements / PV (12,8 % d’IR)</td>
                    <td className="num">+ {formatEur(result.otherIncomesSummary.capitalPfuIr)}</td>
                  </tr>
                )}
                {result.otherIncomesSummary.bspcePfuIr > 0 && (
                  <tr>
                    <td>+ BSPCE au taux forfaitaire (12,8 % d’IR)</td>
                    <td className="num">+ {formatEur(result.otherIncomesSummary.bspcePfuIr)}</td>
                  </tr>
                )}
                {result.creditsDetail.totalAfterCap > 0 && (
                  <tr>
                    <td>− Crédits d’impôt</td>
                    <td className="num" style={{ color: 'var(--success)' }}>
                      − {formatEur(result.creditsDetail.totalAfterCap)}
                    </td>
                  </tr>
                )}
                {result.cehr > 0 && (
                  <tr>
                    <td>+ CEHR</td>
                    <td className="num">+ {formatEur(result.cehr)}</td>
                  </tr>
                )}
                {result.cdhr > 0 && (
                  <tr>
                    <td>+ CDHR</td>
                    <td className="num">+ {formatEur(result.cdhr)}</td>
                  </tr>
                )}
                <tr style={{ background: 'var(--surface-subtle)', fontWeight: 700 }}>
                  <td>= Impôt net total dû</td>
                  <td className="num">{formatEur(result.impotNetTotal)}</td>
                </tr>
                <tr>
                  <td>− Prélèvement à la source déjà versé</td>
                  <td className="num">− {formatEur(result.totalPasAlreadyPaid)}</td>
                </tr>
                {result.januaryAdvanceReceived > 0 && (
                  <tr>
                    <td>+ Avance de 60 % déjà reçue en janvier</td>
                    <td className="num">+ {formatEur(result.januaryAdvanceReceived)}</td>
                  </tr>
                )}
                <tr style={{ fontWeight: 800, fontSize: '0.96rem' }}>
                  <td>
                    {result.soldeAPayer >= 0
                      ? '= Solde à payer à l’automne'
                      : '= Remboursement d’été attendu'}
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
                {result.otherIncomesSummary.socialContributionsDueDgfip > 0 && (
                  <tr style={{ background: 'var(--surface-subtle)' }}>
                    <td>
                      <em>
                        Prélèvements sociaux (17,2 %) appelés sur l’avis DGFiP (foncier / RSU)
                      </em>
                    </td>
                    <td className="num" style={{ fontWeight: 700 }}>
                      + {formatEur(result.otherIncomesSummary.socialContributionsDueDgfip)}
                    </td>
                  </tr>
                )}
                {result.otherIncomesSummary.socialContributionsBankWithheld > 0 && (
                  <tr style={{ background: 'var(--surface-subtle)' }}>
                    <td>
                      <em>
                        Pour mémoire : PS (17,2 %) sur placements / PV / BSPCE (souvent prélevés
                        à la source par la banque)
                      </em>
                    </td>
                    <td className="num" style={{ fontWeight: 700 }}>
                      {formatEur(result.otherIncomesSummary.socialContributionsBankWithheld)}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      {/* Comparateur taux individualisé / taux du foyer pour les couples (#14) */}
      {result.couplePasComparison && (
        <section className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">
                <Users size={18} /> Couple : taux individualisé vs taux du foyer
              </h2>
              <p className="card-subtitle">
                L’impôt total du foyer est identique ; seule la répartition mensuelle entre
                conjoints change.
              </p>
            </div>
          </div>
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Conjoint</th>
                  <th className="num">Taux du foyer ({result.couplePasComparison.commonRate} %)</th>
                  <th className="num">Taux individualisé</th>
                  <th className="num">Prélèvement mensuel (individualisé)</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>Déclarant 1</td>
                  <td className="num">{formatEur(result.couplePasComparison.d1MonthlyCommon)} / mois</td>
                  <td className="num" style={{ fontWeight: 700 }}>
                    {result.couplePasComparison.d1IndividualRate} %
                  </td>
                  <td className="num" style={{ fontWeight: 700 }}>
                    {formatEur(result.couplePasComparison.d1MonthlyIndividual)} / mois
                  </td>
                </tr>
                <tr>
                  <td>Déclarant 2</td>
                  <td className="num">{formatEur(result.couplePasComparison.d2MonthlyCommon)} / mois</td>
                  <td className="num" style={{ fontWeight: 700 }}>
                    {result.couplePasComparison.d2IndividualRate} %
                  </td>
                  <td className="num" style={{ fontWeight: 700 }}>
                    {formatEur(result.couplePasComparison.d2MonthlyIndividual)} / mois
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Optimiseur PER (#15) + Simulateur "Et si… ?" (#16) */}
      <div className="grid-2">
        <section className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">
                <PiggyBank size={18} /> Optimiseur PER (Plan d’épargne retraite)
              </h2>
              <p className="card-subtitle">
                Plafond annuel estimé : <strong>{formatEur(perOpt.estimatedCeiling)}</strong>
                {household.perAvailableCeiling ? ' (issu de votre avis d’impôt)' : ' (10 % des revenus)'}.
              </p>
            </div>
          </div>

          <div className="field" style={{ marginBottom: '0.9rem' }}>
            <label htmlFor="per-sim-slider">
              Versement PER simulé : <strong>{formatEur(perTestAmount)}</strong>
            </label>
            <input
              id="per-sim-slider"
              type="range"
              min={0}
              max={Math.max(5000, perOpt.estimatedCeiling)}
              step={250}
              value={Math.min(perTestAmount, Math.max(5000, perOpt.estimatedCeiling))}
              onChange={(e) => setPerTestAmount(Number(e.target.value))}
            />
          </div>

          <div className="grid-3">
            <div className="kpi-card">
              <p className="kpi-label">Économie d’impôt</p>
              <p className="kpi-value" style={{ color: 'var(--success)' }}>
                {formatEur(perOpt.taxSavings)}
              </p>
              <p className="kpi-sub">Taux effectif : {perOpt.effectiveRate} %</p>
            </div>
            <div className="kpi-card">
              <p className="kpi-label">Effort réel</p>
              <p className="kpi-value">{formatEur(perOpt.netCostAfterTax)}</p>
              <p className="kpi-sub">Après baisse d’impôt</p>
            </div>
            <div className="kpi-card">
              <p className="kpi-label">Nouvel impôt net</p>
              <p className="kpi-value">{formatEur(perOpt.newTax)}</p>
              <p className="kpi-sub">Avant PER : {formatEur(perOpt.baseTax)}</p>
            </div>
          </div>
        </section>

        <section className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">
                <Sparkles size={18} /> Simulateur « Et si… ? »
              </h2>
              <p className="card-subtitle">
                Impact immédiat sur votre impôt annuel par rapport à votre situation actuelle.
              </p>
            </div>
          </div>

          <div className="stack" style={{ gap: '0.6rem' }}>
            {whatIf.map((sc) => (
              <div
                key={sc.id}
                className="news-card"
                style={{
                  flexDirection: 'row',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: '0.75rem',
                }}
              >
                <div>
                  <div style={{ fontWeight: 700, fontSize: '0.9rem' }}>{sc.title}</div>
                  <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                    {sc.description}
                  </div>
                </div>
                <div style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                  <div
                    style={{
                      fontWeight: 800,
                      color:
                        sc.deltaTax < 0
                          ? 'var(--success)'
                          : sc.deltaTax > 0
                          ? 'var(--danger)'
                          : 'var(--text)',
                    }}
                  >
                    {sc.deltaTax > 0 ? '+' : ''}
                    {formatEur(sc.deltaTax)}
                  </div>
                  <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>
                    Impôt : {formatEur(sc.newTax)}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* Comparaison avec votre avis d'impôt réel (N-1 ou année passée) */}
      <section className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title">
              <FileCheck2 size={18} /> Comparer au résultat réel de votre avis d’impôt (N−1 ou
              année passée)
            </h2>
            <p className="card-subtitle">
              Importez votre avis d’impôt PDF (ou saisissez ses chiffres) pour vérifier la
              précision du calcul sur une année passée (2024, 2025…) ou comparer votre année en
              cours à ce que vous avez réellement payé en N−1.
            </p>
          </div>
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', alignItems: 'center' }}>
            <select
              aria-label="Année de revenus de l’avis d’impôt réel"
              className="select"
              style={{ width: 'auto' }}
              value={refYear}
              onChange={(e) => setRefYear(Number(e.target.value))}
            >
              <option value={2024}>Avis réel — Revenus 2024 (avis 2025)</option>
              <option value={2025}>Avis réel — Revenus 2025 (avis 2026)</option>
              <option value={2026}>Avis réel — Revenus 2026 (avis 2027)</option>
            </select>
            <input
              ref={noticeFileRef}
              type="file"
              accept="application/pdf,.pdf"
              hidden
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) {
                  void handleNoticeUpload(f);
                  e.target.value = '';
                }
              }}
            />
            <button
              type="button"
              className="btn btn-primary btn-sm"
              disabled={importingNotice}
              onClick={() => noticeFileRef.current?.click()}
            >
              <FileUp size={14} />{' '}
              {importingNotice ? 'Lecture PDF…' : 'Importer mon avis (PDF)'}
            </button>
            {realNotices[refYear] && (
              <button
                type="button"
                className="btn btn-danger btn-sm"
                onClick={() => onDeleteRealNotice(refYear)}
              >
                <Trash2 size={14} /> Effacer
              </button>
            )}
          </div>
        </div>

        {noticeImportMsg && (
          <div className="alert alert-info" style={{ marginBottom: '0.85rem' }}>
            <Info size={16} style={{ flexShrink: 0, marginTop: 2 }} />
            <span>{noticeImportMsg}</span>
          </div>
        )}

        <div className="grid-4" style={{ marginBottom: '1rem' }}>
          <div className="field">
            <label htmlFor="real-rni">Revenu imposable réel ({refYear}) (€)</label>
            <DecimalInput
              id="real-rni"
              className="input"
              placeholder="Ex. 42 500"
              allowEmpty
              value={activeRealNotice.revenuImposableReel}
              onValueChange={(v) => updateRealNoticeField({ revenuImposableReel: v, source: 'manual' })}
            />
          </div>
          <div className="field">
            <label htmlFor="real-tax">Impôt net réel DGFiP ({refYear}) (€)</label>
            <DecimalInput
              id="real-tax"
              className="input"
              placeholder="Ex. 5 240"
              allowEmpty
              value={activeRealNotice.impotNetReel}
              onValueChange={(v) => updateRealNoticeField({ impotNetReel: v, source: 'manual' })}
            />
          </div>
          <div className="field">
            <label htmlFor="real-pas">PAS déjà prélevé ({refYear}) (€)</label>
            <DecimalInput
              id="real-pas"
              className="input"
              placeholder="Ex. 4 800"
              allowEmpty
              value={activeRealNotice.pasPreleveReel}
              onValueChange={(v) => updateRealNoticeField({ pasPreleveReel: v, source: 'manual' })}
            />
          </div>
          <div className="field">
            <label htmlFor="real-solde">Solde réel ({refYear}) (€, − si remb.)</label>
            <DecimalInput
              id="real-solde"
              className="input"
              placeholder="Ex. 440 ou -250"
              allowEmpty
              value={activeRealNotice.soldeReel}
              onValueChange={(v) => updateRealNoticeField({ soldeReel: v, source: 'manual' })}
            />
          </div>
        </div>

        {hasAnyRealData && (() => {
          const targetCalc = sameYearCalculated ?? {
            revenuNetImposable: result.revenuNetImposable,
            impotNetTotal: result.impotNetTotal,
            totalPasAlreadyPaid: result.totalPasAlreadyPaid,
            soldeAPayer: result.soldeAPayer,
            label: `Année en cours (revenus ${result.detectedIncomeYear})`,
          };
          const isSameYear = sameYearCalculated !== null;
          const rows = [
            {
              label: 'Revenu net imposable',
              calc: targetCalc.revenuNetImposable,
              real: activeRealNotice.revenuImposableReel,
            },
            {
              label: 'Impôt net total',
              calc: targetCalc.impotNetTotal,
              real: activeRealNotice.impotNetReel,
            },
            {
              label: 'Prélèvement à la source (PAS)',
              calc: targetCalc.totalPasAlreadyPaid,
              real: activeRealNotice.pasPreleveReel,
            },
            {
              label: 'Solde final (+ à payer / − remboursé)',
              calc: targetCalc.soldeAPayer,
              real: activeRealNotice.soldeReel,
            },
          ];

          const taxDelta =
            activeRealNotice.impotNetReel !== null
              ? targetCalc.impotNetTotal - activeRealNotice.impotNetReel
              : null;

          return (
            <div className="stack" style={{ gap: '0.75rem' }}>
              {isSameYear && taxDelta !== null && (
                <div
                  className={`alert ${
                    Math.abs(taxDelta) <= 10 ? 'alert-success' : 'alert-warning'
                  }`}
                >
                  {Math.abs(taxDelta) <= 10 ? (
                    <CheckCircle2 size={18} style={{ flexShrink: 0, marginTop: 2 }} />
                  ) : (
                    <AlertTriangle size={18} style={{ flexShrink: 0, marginTop: 2 }} />
                  )}
                  <div>
                    {Math.abs(taxDelta) <= 10 ? (
                      <>
                        <strong>Concordance excellente sur {refYear} :</strong> l’écart entre
                        CalculIR et votre avis réel DGFiP est de{' '}
                        <strong>{formatEur(Math.abs(taxDelta))}</strong> (≤ 10 €).
                      </>
                    ) : (
                      <>
                        <strong>
                          Écart constaté sur {refYear} : {taxDelta > 0 ? '+' : ''}
                          {formatEur(taxDelta)}
                        </strong>{' '}
                        entre CalculIR et votre avis réel. Vérifiez : autres revenus (placements,
                        foncier, IJ), frais réels vs 10 %, dons/crédits d’impôt, ou avance de
                        60 % de janvier.
                      </>
                    )}
                  </div>
                </div>
              )}

              {!isSameYear && (
                <div className="alert alert-info">
                  <Info size={16} style={{ flexShrink: 0, marginTop: 2 }} />
                  <span>
                    <strong>Évolution {result.detectedIncomeYear} vs avis réel {refYear} :</strong>{' '}
                    pour vérifier la précision sur la même année {refYear}, sélectionnez « Revenus{' '}
                    {refYear} » dans l’onglet Foyer ou archivez vos fiches {refYear}.
                  </span>
                </div>
              )}

              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Indicateur</th>
                      <th className="num">Avis réel DGFiP ({refYear})</th>
                      <th className="num">{targetCalc.label}</th>
                      <th className="num">Écart</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((row) => {
                      const delta = row.real !== null ? row.calc - row.real : null;
                      const pct =
                        delta !== null && row.real !== null && Math.abs(row.real) > 0
                          ? Math.round((delta / Math.abs(row.real)) * 1000) / 10
                          : null;
                      return (
                        <tr key={row.label}>
                          <td style={{ fontWeight: 600 }}>{row.label}</td>
                          <td className="num">
                            {row.real !== null ? formatEur(row.real) : '—'}
                          </td>
                          <td className="num">{formatEur(row.calc)}</td>
                          <td
                            className="num"
                            style={{
                              fontWeight: 700,
                              color:
                                delta === null
                                  ? 'var(--text-muted)'
                                  : isSameYear && Math.abs(delta) <= 10
                                  ? 'var(--success)'
                                  : delta > 0
                                  ? 'var(--danger)'
                                  : 'var(--success)',
                            }}
                          >
                            {delta !== null
                              ? `${delta > 0 ? '+' : ''}${formatEur(delta)}${
                                  pct !== null ? ` (${delta > 0 ? '+' : ''}${pct} %)` : ''
                                }`
                              : '—'}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          );
        })()}
      </section>

      {/* Dossiers multi-années & Comparateur N vs N-1 (#4) */}
      <section className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title">
              <History size={18} /> Suivi multi-années (comparaison N vs N−1)
            </h2>
            <p className="card-subtitle">
              Archivez le bilan de vos revenus {result.detectedIncomeYear} pour le comparer
              avec une autre année fiscale (ex. 2025 vs 2026).
            </p>
          </div>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={onSaveYearSnapshot}
          >
            <Save size={15} /> Archiver les revenus {result.detectedIncomeYear}
          </button>
        </div>

        {Object.keys(yearSnapshots).length === 0 ? (
          <p style={{ margin: 0, fontSize: '0.86rem', color: 'var(--text-muted)' }}>
            Aucun dossier archivé pour le moment. Cliquez sur « Archiver les revenus{' '}
            {result.detectedIncomeYear} » pour mémoriser cette année et la comparer ensuite à
            une autre année.
          </p>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Année des revenus</th>
                  <th className="num">Parts</th>
                  <th className="num">Revenu net imposable</th>
                  <th className="num">TMI</th>
                  <th className="num">Taux moyen</th>
                  <th className="num">Impôt net dû</th>
                  <th className="num">Solde N+1</th>
                  <th aria-label="Actions"></th>
                </tr>
              </thead>
              <tbody>
                {Object.values(yearSnapshots)
                  .sort((a, b) => a.incomeYear - b.incomeYear)
                  .map((snap, idx, arr) => {
                    const prev = idx > 0 ? arr[idx - 1] : null;
                    const deltaTax = prev ? snap.impotNetTotal - prev.impotNetTotal : null;
                    return (
                      <tr key={snap.incomeYear}>
                        <td style={{ fontWeight: 700 }}>
                          Revenus {snap.incomeYear}{' '}
                          {snap.incomeYear === result.detectedIncomeYear && (
                            <span className="pill" style={{ marginLeft: 6, fontSize: '0.7rem' }}>
                              Année active
                            </span>
                          )}
                        </td>
                        <td className="num">{snap.parts}</td>
                        <td className="num">{formatEur(snap.revenuNetImposable)}</td>
                        <td className="num">{snap.tmi} %</td>
                        <td className="num">{snap.tauxMoyenImposition} %</td>
                        <td className="num" style={{ fontWeight: 700 }}>
                          {formatEur(snap.impotNetTotal)}
                          {deltaTax !== null && (
                            <div
                              style={{
                                fontSize: '0.73rem',
                                color: deltaTax > 0 ? 'var(--danger)' : 'var(--success)',
                              }}
                            >
                              {deltaTax > 0 ? '+' : ''}
                              {formatEur(deltaTax)} vs {prev!.incomeYear}
                            </div>
                          )}
                        </td>
                        <td className="num">
                          {snap.soldeAPayer < 0 ? '+ ' : ''}
                          {formatEur(Math.abs(snap.soldeAPayer))}
                        </td>
                        <td>
                          <button
                            type="button"
                            className="btn btn-sm btn-danger"
                            aria-label={`Supprimer l’archive ${snap.incomeYear}`}
                            onClick={() => onDeleteYearSnapshot(snap.incomeYear)}
                          >
                            <Trash2 size={14} />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};
