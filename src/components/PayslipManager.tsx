import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  FileCheck2,
  FileText,
  FileUp,
  Plus,
  ScanLine,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import type { PayslipEntry } from '../../shared/taxEngine';
import type { ParsedTaxNotice } from '../../shared/taxNoticeParser';
import { formatEur, formatEurExact, MONTH_LABELS_FR, parseDecimalInput } from '../utils/format';
import { DecimalInput } from './DecimalInput';
import {
  parsePayslipFileInBrowser,
  parseTaxNoticeFileInBrowser,
} from '../utils/clientPdfParser';

interface PayslipManagerProps {
  payslips: PayslipEntry[];
  activeIncomeYear: number;
  isCouple: boolean;
  projectionMode: 'cumul_or_sum' | 'annualize_12_months' | 'cumul_plus_remaining';
  onProjectionModeChange: (
    mode: 'cumul_or_sum' | 'annualize_12_months' | 'cumul_plus_remaining'
  ) => void;
  onAddPayslips: (entries: PayslipEntry[], replaceExistingIds?: string[]) => void;
  onUpdatePayslip: (id: string, patch: Partial<PayslipEntry>) => void;
  onDeletePayslip: (id: string) => void;
  onClearAll: () => void;
  onLoadDemo: () => void;
  onApplyTaxNotice: (notice: ParsedTaxNotice) => void;
  onSwitchYear?: (year: number) => void;
}

interface PendingReviewItem {
  entry: PayslipEntry;
  confidence: 'high' | 'medium' | 'low';
  warnings: string[];
  detectedFields: string[];
  usedOcr?: boolean;
  rawTextPreview?: string;
  duplicateAction?: 'replace' | 'ignore' | 'keep_both';
}

export const PayslipManager: React.FC<PayslipManagerProps> = ({
  payslips,
  activeIncomeYear,
  isCouple,
  projectionMode,
  onProjectionModeChange,
  onAddPayslips,
  onUpdatePayslip,
  onDeletePayslip,
  onClearAll,
  onLoadDemo,
  onApplyTaxNotice,
  onSwitchYear,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const noticeInputRef = useRef<HTMLInputElement | null>(null);
  const [uploadDeclarant, setUploadDeclarant] = useState<1 | 2>(1);
  const [isDragging, setIsDragging] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [progressLabel, setProgressLabel] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [pendingReview, setPendingReview] = useState<PendingReviewItem[]>([]);
  const [noticeResult, setNoticeResult] = useState<ParsedTaxNotice | null>(null);
  const [isParsingNotice, setIsParsingNotice] = useState(false);

  // Formulaire ajout manuel (accepte virgule ou point)
  const [manualMonth, setManualMonth] = useState<number>(new Date().getMonth() + 1);
  const [manualYear, setManualYear] = useState<number>(activeIncomeYear);

  useEffect(() => {
    setManualYear(activeIncomeYear);
  }, [activeIncomeYear]);
  const [manualDeclarant, setManualDeclarant] = useState<1 | 2>(1);
  const [manualNetImposable, setManualNetImposable] = useState<string>('2950');
  const [manualCumulNet, setManualCumulNet] = useState<string>('');
  const [manualPas, setManualPas] = useState<string>('215');
  const [manualExemptOt, setManualExemptOt] = useState<string>('0');

  async function handleFiles(files: FileList | File[]) {
    const accepted = Array.from(files).filter(
      (f) =>
        f.type === 'application/pdf' ||
        f.type.startsWith('image/') ||
        /\.(pdf|png|jpe?g|webp)$/i.test(f.name)
    );
    if (accepted.length === 0) {
      setUploadError(
        'Veuillez sélectionner un fichier PDF ou une photo de bulletin (PNG, JPG, WebP).'
      );
      return;
    }

    setUploadError(null);
    setIsUploading(true);
    setProgressLabel('Analyse en cours…');
    try {
      const results: PendingReviewItem[] = [];
      for (const file of accepted) {
        const isImage =
          file.type.startsWith('image/') || /\.(png|jpe?g|webp)$/i.test(file.name);

        // Si image ou pas de serveur local : lecture directe dans le navigateur (avec OCR auto si scanné)
        if (isImage) {
          results.push(
            await parsePayslipFileInBrowser(file, uploadDeclarant, setProgressLabel)
          );
          continue;
        }

        let serverParsed: PendingReviewItem | null = null;
        try {
          const formData = new FormData();
          formData.append('declarant', String(uploadDeclarant));
          formData.append('files', file);
          const res = await fetch('/api/payslips/parse', {
            method: 'POST',
            body: formData,
          });
          if (res.ok && res.headers.get('content-type')?.includes('application/json')) {
            const data = (await res.json()) as { results: PendingReviewItem[] };
            if (data.results?.[0] && data.results[0].confidence !== 'low') {
              serverParsed = data.results[0];
            }
          }
        } catch {
          // Mode statique (GitHub Pages)
        }

        if (serverParsed) {
          results.push(serverParsed);
        } else {
          results.push(
            await parsePayslipFileInBrowser(file, uploadDeclarant, setProgressLabel)
          );
        }
      }

      setPendingReview((prev) => [...prev, ...results]);
    } catch (err) {
      setUploadError(
        err instanceof Error
          ? err.message
          : 'Erreur inconnue lors de la lecture du document.'
      );
    } finally {
      setIsUploading(false);
      setProgressLabel(null);
    }
  }

  async function handleTaxNoticeFile(file: File) {
    setIsParsingNotice(true);
    setProgressLabel('Lecture de l’avis d’imposition…');
    try {
      const parsed = await parseTaxNoticeFileInBrowser(file, setProgressLabel);
      setNoticeResult(parsed);
      if (parsed.perCeilingD1 || parsed.rfr) {
        onApplyTaxNotice(parsed);
      }
    } catch (err) {
      setUploadError(
        err instanceof Error ? err.message : 'Impossible de lire l’avis d’imposition.'
      );
    } finally {
      setIsParsingNotice(false);
      setProgressLabel(null);
    }
  }

  function updatePendingEntry(idx: number, patch: Partial<PayslipEntry>) {
    setPendingReview((prev) =>
      prev.map((item, i) =>
        i === idx ? { ...item, entry: { ...item.entry, ...patch } } : item
      )
    );
  }

  function findExistingDuplicate(entry: PayslipEntry): PayslipEntry | undefined {
    return payslips.find(
      (p) =>
        p.declarant === entry.declarant &&
        p.year === entry.year &&
        p.month === entry.month
    );
  }

  function confirmPendingReview() {
    if (pendingReview.length === 0) return;
    const toAdd: PayslipEntry[] = [];
    const replaceIds: string[] = [];
    const seenBatchKeys = new Map<string, number>();

    for (const item of pendingReview) {
      const key = `${item.entry.declarant}-${item.entry.year}-${item.entry.month}`;
      const existing = findExistingDuplicate(item.entry);
      const action = item.duplicateAction ?? 'replace';

      if (existing) {
        if (action === 'ignore') continue;
        if (action === 'replace') replaceIds.push(existing.id);
      }

      // Déduplication intra-lot si 2 fichiers du même batch concernent le même mois
      if (seenBatchKeys.has(key) && action !== 'keep_both') {
        if (action === 'ignore') continue;
        toAdd[seenBatchKeys.get(key)!] = item.entry;
      } else {
        seenBatchKeys.set(key, toAdd.length);
        toAdd.push(item.entry);
      }
    }

    if (toAdd.length > 0) {
      onAddPayslips(toAdd, replaceIds);
    }
    setPendingReview([]);
  }

  function handleManualAdd(e: React.FormEvent) {
    e.preventDefault();
    const net = parseDecimalInput(manualNetImposable);
    const pas = parseDecimalInput(manualPas);
    const cumul = manualCumulNet.trim() ? parseDecimalInput(manualCumulNet) : null;
    const ot = parseDecimalInput(manualExemptOt);

    const entry: PayslipEntry = {
      id: `manual-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      declarant: isCouple ? manualDeclarant : 1,
      month: manualMonth,
      year: manualYear,
      label: `${MONTH_LABELS_FR[manualMonth - 1]} ${manualYear}`,
      grossSalary: Math.round(net * 1.24),
      netImposable: net,
      cumulNetImposable: cumul,
      pasWithheld: pas,
      cumulPasWithheld: null,
      pasRate: net > 0 ? Math.round((pas / net) * 1000) / 10 : null,
      netPaid: Math.max(0, net - pas),
      exemptOvertime: ot,
      source: 'manual',
    };

    const existing = findExistingDuplicate(entry);
    if (existing) {
      if (
        !window.confirm(
          `Une fiche existe déjà pour ${entry.label} (Net imposable : ${formatEurExact(existing.netImposable)}). Voulez-vous la remplacer ?`
        )
      ) {
        return;
      }
      onAddPayslips([entry], [existing.id]);
    } else {
      onAddPayslips([entry]);
    }
  }

  const sorted = payslips
    .filter((p) => p.year === activeIncomeYear)
    .sort((a, b) => a.declarant - b.declarant || a.year - b.year || a.month - b.month);
  const otherYearsCount = payslips.length - sorted.length;

  return (
    <div className="stack">
      {/* Zone d'import PDF & photos (OCR) */}
      <section className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title">
              <FileUp size={18} /> Importer vos fiches de paie (PDF ou photo scannée)
            </h2>
            <p className="card-subtitle">
              Analyse 100 % locale dans votre navigateur (vos documents ne quittent jamais
              votre appareil). Si un PDF est scanné ou photographié, la reconnaissance optique
              française (OCR) se lance automatiquement.
            </p>
          </div>
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            {isCouple && (
              <select
                aria-label="Déclarant concerné par l’import"
                className="select"
                style={{ width: 'auto' }}
                value={uploadDeclarant}
                onChange={(e) => setUploadDeclarant(Number(e.target.value) as 1 | 2)}
              >
                <option value={1}>Pour : Déclarant 1</option>
                <option value={2}>Pour : Déclarant 2</option>
              </select>
            )}
            <button type="button" className="btn btn-sm" onClick={onLoadDemo}>
              <Sparkles size={15} /> Exemple 12 mois ({activeIncomeYear})
            </button>
          </div>
        </div>

        <div
          className={`dropzone ${isDragging ? 'dragging' : ''}`}
          role="button"
          tabIndex={0}
          aria-label="Zone de dépôt de fiches de paie PDF ou images"
          onClick={() => fileInputRef.current?.click()}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              fileInputRef.current?.click();
            }
          }}
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setIsDragging(false);
            if (e.dataTransfer.files?.length) {
              void handleFiles(e.dataTransfer.files);
            }
          }}
        >
          <input
            ref={fileInputRef}
            type="file"
            accept="application/pdf,.pdf,image/png,image/jpeg,image/webp"
            multiple
            hidden
            onChange={(e) => {
              if (e.target.files?.length) {
                void handleFiles(e.target.files);
                e.target.value = '';
              }
            }}
          />
          <FileText size={32} style={{ color: 'var(--primary)', marginBottom: '0.5rem' }} />
          <div style={{ fontWeight: 700, fontSize: '0.98rem' }}>
            {isUploading
              ? progressLabel ?? 'Analyse en cours…'
              : 'Glissez-déposez vos fiches de paie (PDF ou photo) ici ou cliquez pour parcourir'}
          </div>
          <p style={{ margin: '0.3rem 0 0', fontSize: '0.82rem', color: 'var(--text-muted)' }}>
            Silae, PayFit, ADP, Sage, Cegid, Fonction publique (ENSAP)… Les montants extraits
            sont toujours vérifiés par vous avant d’entrer dans le calcul.
          </p>
        </div>

        {uploadError && (
          <div className="alert alert-warning" style={{ marginTop: '0.9rem' }}>
            <AlertCircle size={18} style={{ flexShrink: 0 }} />
            <span>{uploadError}</span>
          </div>
        )}
      </section>

      {/* Écran de contrôle avant validation (#13) */}
      {pendingReview.length > 0 && (
        <section
          className="card"
          aria-label="Contrôle des fiches importées avant validation"
          style={{ borderColor: 'var(--primary)', borderWidth: 2 }}
        >
          <div className="card-header">
            <div>
              <h2 className="card-title">
                <FileCheck2 size={18} /> Contrôle avant ajout ({pendingReview.length} fiche
                {pendingReview.length > 1 ? 's' : ''})
              </h2>
              <p className="card-subtitle">
                Vérifiez ou corrigez les montants détectés ci-dessous, puis cliquez sur
                « Valider et ajouter au calcul ».
              </p>
            </div>
            <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => setPendingReview([])}
              >
                <X size={15} /> Annuler
              </button>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={confirmPendingReview}
              >
                <Check size={15} /> Valider et ajouter au calcul
              </button>
            </div>
          </div>

          <div className="stack" style={{ gap: '0.85rem' }}>
            {pendingReview.map((item, idx) => (
              <div key={item.entry.id} className="news-card">
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: '0.5rem',
                    flexWrap: 'wrap',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                    <strong>{item.entry.fileName ?? item.entry.label}</strong>
                    <span
                      className={`pill ${
                        item.confidence === 'high'
                          ? 'pill-success'
                          : item.confidence === 'medium'
                          ? 'pill-warning'
                          : 'pill-danger'
                      }`}
                    >
                      {item.confidence === 'high'
                        ? 'Confiance élevée'
                        : item.confidence === 'medium'
                        ? 'À vérifier'
                        : 'Lecture incomplète'}
                    </span>
                    {item.usedOcr && (
                      <span className="pill">
                        <ScanLine size={12} /> Lu par OCR
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    className="btn btn-sm btn-danger"
                    onClick={() =>
                      setPendingReview((prev) => prev.filter((_, i) => i !== idx))
                    }
                  >
                    <Trash2 size={14} /> Ignorer
                  </button>
                </div>

                {item.detectedFields.length > 0 && (
                  <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                    Champs repérés : {item.detectedFields.join(' · ')}
                  </div>
                )}

                {item.warnings.map((w, wi) => (
                  <div key={wi} className="alert alert-warning" style={{ padding: '0.55rem 0.75rem' }}>
                    <AlertCircle size={15} style={{ flexShrink: 0, marginTop: 2 }} />
                    <span>{w}</span>
                  </div>
                ))}

                <div className="grid-4">
                  <div className="field">
                    <label>Mois / Année</label>
                    <div style={{ display: 'flex', gap: '0.35rem' }}>
                      <select
                        className="select"
                        value={item.entry.month}
                        onChange={(e) => {
                          const m = Number(e.target.value);
                          updatePendingEntry(idx, {
                            month: m,
                            label: `${MONTH_LABELS_FR[m - 1]} ${item.entry.year}`,
                          });
                        }}
                      >
                        {MONTH_LABELS_FR.map((m, mi) => (
                          <option key={m} value={mi + 1}>
                            {m}
                          </option>
                        ))}
                      </select>
                      <input
                        type="number"
                        className="input"
                        style={{ width: 82 }}
                        value={item.entry.year}
                        onChange={(e) => {
                          const y = Number(e.target.value) || 2026;
                          updatePendingEntry(idx, {
                            year: y,
                            label: `${MONTH_LABELS_FR[item.entry.month - 1]} ${y}`,
                          });
                        }}
                      />
                    </div>
                  </div>

                  <div className="field">
                    <label>Net imposable (€)</label>
                    <DecimalInput
                      className="input"
                      value={item.entry.netImposable}
                      onValueChange={(v) =>
                        updatePendingEntry(idx, { netImposable: v ?? 0 })
                      }
                    />
                  </div>

                  <div className="field">
                    <label>Cumul net imposable (€)</label>
                    <DecimalInput
                      className="input"
                      placeholder="Optionnel"
                      allowEmpty
                      value={item.entry.cumulNetImposable ?? null}
                      onValueChange={(v) =>
                        updatePendingEntry(idx, { cumulNetImposable: v })
                      }
                    />
                  </div>

                  <div className="field">
                    <label>PAS prélevé (€)</label>
                    <DecimalInput
                      className="input"
                      value={item.entry.pasWithheld}
                      onValueChange={(v) =>
                        updatePendingEntry(idx, { pasWithheld: v ?? 0 })
                      }
                    />
                  </div>
                </div>

                {/* Alerte année différente de l'année active */}
                {item.entry.year !== activeIncomeYear && (
                  <div
                    className="alert alert-info"
                    style={{
                      padding: '0.55rem 0.75rem',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      flexWrap: 'wrap',
                    }}
                  >
                    <span>
                      <strong>Année {item.entry.year} détectée :</strong> cette fiche sera
                      rangée séparément dans le dossier <strong>Revenus {item.entry.year}</strong>{' '}
                      sans jamais se mélanger avec {activeIncomeYear}.
                    </span>
                    {onSwitchYear && (
                      <button
                        type="button"
                        className="btn btn-sm"
                        onClick={() => onSwitchYear(item.entry.year)}
                      >
                        Afficher Revenus {item.entry.year}
                      </button>
                    )}
                  </div>
                )}

                {/* Alerte doublon (#1) */}
                {(() => {
                  const dup = findExistingDuplicate(item.entry);
                  if (!dup) return null;
                  return (
                    <div
                      className="alert alert-warning"
                      style={{
                        padding: '0.55rem 0.75rem',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        flexWrap: 'wrap',
                      }}
                    >
                      <span>
                        <strong>Doublon détecté :</strong> une fiche existe déjà pour{' '}
                        <strong>{dup.label}</strong> (Net imposable :{' '}
                        {formatEurExact(dup.netImposable)}).
                      </span>
                      <select
                        aria-label={`Action doublon pour ${item.entry.label}`}
                        className="select"
                        style={{ width: 'auto', padding: '0.28rem 0.5rem', fontSize: '0.82rem' }}
                        value={item.duplicateAction ?? 'replace'}
                        onChange={(e) =>
                          setPendingReview((prev) =>
                            prev.map((p, i) =>
                              i === idx
                                ? {
                                    ...p,
                                    duplicateAction: e.target.value as
                                      | 'replace'
                                      | 'ignore'
                                      | 'keep_both',
                                  }
                                : p
                            )
                          )
                        }
                      >
                        <option value="replace">Remplacer la fiche existante</option>
                        <option value="ignore">Ignorer ce doublon</option>
                        <option value="keep_both">Conserver les deux</option>
                      </select>
                    </div>
                  );
                })()}

                {/* Diagnostic PDF (#2) */}
                {item.rawTextPreview && (
                  <details style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                    <summary style={{ cursor: 'pointer', fontWeight: 600 }}>
                      Diagnostic PDF — Voir le texte brut lu
                    </summary>
                    <pre
                      style={{
                        marginTop: '0.45rem',
                        padding: '0.65rem',
                        background: 'var(--surface-subtle)',
                        borderRadius: 6,
                        maxHeight: 200,
                        overflow: 'auto',
                        whiteSpace: 'pre-wrap',
                        fontSize: '0.73rem',
                      }}
                    >
                      {item.rawTextPreview}
                    </pre>
                  </details>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Import de l'avis d'imposition précédent (#18) */}
      <section className="card">
        <div className="card-header" style={{ marginBottom: noticeResult ? '0.9rem' : 0 }}>
          <div>
            <h2 className="card-title">
              <FileCheck2 size={18} /> Importer votre avis d’impôt précédent (PDF)
            </h2>
            <p className="card-subtitle">
              Récupère automatiquement votre <strong>plafond épargne retraite (PER)</strong>,
              votre revenu fiscal de référence et votre taux de prélèvement à la source.
            </p>
          </div>
          <div>
            <input
              ref={noticeInputRef}
              type="file"
              accept="application/pdf,.pdf"
              hidden
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) {
                  void handleTaxNoticeFile(f);
                  e.target.value = '';
                }
              }}
            />
            <button
              type="button"
              className="btn btn-sm"
              disabled={isParsingNotice}
              onClick={() => noticeInputRef.current?.click()}
            >
              <FileUp size={15} />{' '}
              {isParsingNotice ? 'Lecture en cours…' : 'Choisir mon avis d’impôt (PDF)'}
            </button>
          </div>
        </div>

        {noticeResult && (
          <div
            className={`alert ${
              noticeResult.detectedFields.length > 0 ? 'alert-success' : 'alert-warning'
            }`}
          >
            <CheckCircle2 size={18} style={{ flexShrink: 0, marginTop: 2 }} />
            <div>
              {noticeResult.detectedFields.length > 0 ? (
                <>
                  <strong>Avis d’impôt analysé :</strong>{' '}
                  {noticeResult.rfr ? `RFR ${formatEur(noticeResult.rfr)}` : ''}
                  {noticeResult.parts ? ` · ${noticeResult.parts} part(s)` : ''}
                  {noticeResult.pasRate !== null ? ` · Taux PAS ${noticeResult.pasRate} %` : ''}
                  {noticeResult.perCeilingD1
                    ? ` · Plafond PER appliqué (${formatEur(noticeResult.perCeilingD1)})`
                    : ''}
                </>
              ) : (
                noticeResult.warnings[0]
              )}
            </div>
          </div>
        )}
      </section>

      {/* Mode de projection + Ajout manuel */}
      <div className="grid-2">
        <section className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">
                <Plus size={18} /> Ajouter une fiche manuellement
              </h2>
              <p className="card-subtitle">
                Vous pouvez saisir les montants avec une virgule ou un point (ex. 2 950,40).
              </p>
            </div>
          </div>
          <form onSubmit={handleManualAdd} className="stack" style={{ gap: '0.8rem' }}>
            <div className="grid-3">
              <div className="field">
                <label htmlFor="m-month">Mois</label>
                <select
                  id="m-month"
                  className="select"
                  value={manualMonth}
                  onChange={(e) => setManualMonth(Number(e.target.value))}
                >
                  {MONTH_LABELS_FR.map((m, idx) => (
                    <option key={m} value={idx + 1}>
                      {m}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label htmlFor="m-year">Année</label>
                <input
                  id="m-year"
                  type="number"
                  className="input"
                  value={manualYear}
                  onChange={(e) => setManualYear(Number(e.target.value))}
                  min={2020}
                  max={2030}
                />
              </div>
              {isCouple && (
                <div className="field">
                  <label htmlFor="m-decl">Déclarant</label>
                  <select
                    id="m-decl"
                    className="select"
                    value={manualDeclarant}
                    onChange={(e) => setManualDeclarant(Number(e.target.value) as 1 | 2)}
                  >
                    <option value={1}>Déclarant 1</option>
                    <option value={2}>Déclarant 2</option>
                  </select>
                </div>
              )}
            </div>

            <div className="grid-2">
              <div className="field">
                <label htmlFor="m-net">Net imposable du mois (€)</label>
                <input
                  id="m-net"
                  type="text"
                  inputMode="decimal"
                  className="input"
                  value={manualNetImposable}
                  onChange={(e) => setManualNetImposable(e.target.value)}
                  required
                />
              </div>
              <div className="field">
                <label htmlFor="m-pas">Prélèvement à la source (€)</label>
                <input
                  id="m-pas"
                  type="text"
                  inputMode="decimal"
                  className="input"
                  value={manualPas}
                  onChange={(e) => setManualPas(e.target.value)}
                  required
                />
              </div>
            </div>

            <div className="grid-2">
              <div className="field">
                <label htmlFor="m-cumul">Cumul net imposable (optionnel)</label>
                <input
                  id="m-cumul"
                  type="text"
                  inputMode="decimal"
                  className="input"
                  placeholder="Ex. 35 400"
                  value={manualCumulNet}
                  onChange={(e) => setManualCumulNet(e.target.value)}
                />
              </div>
              <div className="field">
                <label htmlFor="m-ot">Heures sup exonérées (€)</label>
                <input
                  id="m-ot"
                  type="text"
                  inputMode="decimal"
                  className="input"
                  value={manualExemptOt}
                  onChange={(e) => setManualExemptOt(e.target.value)}
                />
              </div>
            </div>

            <div>
              <button type="submit" className="btn btn-primary">
                <Plus size={16} /> Ajouter cette fiche
              </button>
            </div>
          </form>
        </section>

        <section className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">Méthode d’annualisation</h2>
              <p className="card-subtitle">
                Comment estimer l’année complète si toutes les fiches ne sont pas encore
                disponibles ?
              </p>
            </div>
          </div>
          <div className="stack" style={{ gap: '0.75rem' }}>
            <label
              className="checklist-item"
              style={{ cursor: 'pointer', alignItems: 'center' }}
            >
              <input
                type="radio"
                name="projectionMode"
                checked={projectionMode === 'cumul_plus_remaining'}
                onChange={() => onProjectionModeChange('cumul_plus_remaining')}
              />
              <div>
                <div style={{ fontWeight: 700, fontSize: '0.9rem' }}>
                  Cumul acquis + salaire courant × mois restants (recommandé si primes / bonus)
                </div>
                <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                  Conserve votre cumul déjà perçu (y compris une prime ponctuelle en début
                  d’année) et projette uniquement les mois restants sur la base de votre salaire
                  mensuel habituel.
                </div>
              </div>
            </label>

            <label
              className="checklist-item"
              style={{ cursor: 'pointer', alignItems: 'center' }}
            >
              <input
                type="radio"
                name="projectionMode"
                checked={projectionMode === 'annualize_12_months'}
                onChange={() => onProjectionModeChange('annualize_12_months')}
              />
              <div>
                <div style={{ fontWeight: 700, fontSize: '0.9rem' }}>
                  Extrapolation linéaire sur 12 mois (cumul × 12 / mois)
                </div>
                <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                  Utile si vos primes sont régulières chaque trimestre. Attention : surestime
                  l’année si vous avez touché une prime exceptionnelle unique.
                </div>
              </div>
            </label>

            <label
              className="checklist-item"
              style={{ cursor: 'pointer', alignItems: 'center' }}
            >
              <input
                type="radio"
                name="projectionMode"
                checked={projectionMode === 'cumul_or_sum'}
                onChange={() => onProjectionModeChange('cumul_or_sum')}
              />
              <div>
                <div style={{ fontWeight: 700, fontSize: '0.9rem' }}>
                  Somme exacte des fiches uniquement (année incomplète / CDD)
                </div>
                <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                  Additionne strictement les fiches enregistrées sans extrapoler sur 12 mois.
                </div>
              </div>
            </label>
          </div>
        </section>
      </div>

      {/* Tableau des fiches enregistrées + Frise calendrier 12 mois (#1) */}
      <section className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title">
              Fiches de paie {activeIncomeYear} ({sorted.length})
            </h2>
            <p className="card-subtitle">
              Tous les montants restent modifiables directement dans le tableau.
              {otherYearsCount > 0 && (
                <>
                  {' '}
                  <strong>
                    ({otherYearsCount} fiche{otherYearsCount > 1 ? 's' : ''} d’autres années
                    conservée{otherYearsCount > 1 ? 's' : ''} séparément)
                  </strong>
                </>
              )}
            </p>
          </div>
          {sorted.length > 0 && (
            <button type="button" className="btn btn-danger btn-sm" onClick={onClearAll}>
              <Trash2 size={15} /> Effacer l’année {activeIncomeYear}
            </button>
          )}
        </div>

        {sorted.length > 0 && (() => {
          const activeYear = activeIncomeYear;
          const shortMonths = ['Jan', 'Fév', 'Mar', 'Avr', 'Mai', 'Juin', 'Juil', 'Août', 'Sep', 'Oct', 'Nov', 'Déc'];
          const declarantsToShow: (1 | 2)[] = isCouple ? [1, 2] : [1];
          return (
            <div className="stack" style={{ gap: '0.6rem', marginBottom: '1rem' }}>
              {declarantsToShow.map((decl) => {
                const monthsSet = new Set(
                  sorted.filter((p) => p.declarant === decl && p.year === activeYear).map((p) => p.month)
                );
                return (
                  <div
                    key={decl}
                    style={{
                      padding: '0.75rem 0.9rem',
                      borderRadius: 8,
                      background: 'var(--surface-subtle)',
                      border: '1px solid var(--border)',
                    }}
                  >
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        marginBottom: '0.5rem',
                        fontSize: '0.8rem',
                        fontWeight: 600,
                      }}
                    >
                      <span>Calendrier {activeYear} (Déclarant {decl})</span>
                      <span>{monthsSet.size} / 12 mois présents</span>
                    </div>
                    <div
                      style={{
                        display: 'grid',
                        gridTemplateColumns: 'repeat(auto-fit, minmax(56px, 1fr))',
                        gap: '0.35rem',
                      }}
                    >
                      {shortMonths.map((label, idx) => {
                        const present = monthsSet.has(idx + 1);
                        return (
                          <div
                            key={label}
                            style={{
                              textAlign: 'center',
                              padding: '0.3rem 0.25rem',
                              borderRadius: 6,
                              fontSize: '0.76rem',
                              fontWeight: 700,
                              background: present ? 'var(--success-soft)' : 'var(--surface)',
                              color: present ? 'var(--success)' : 'var(--text-muted)',
                              border: `1px solid ${present ? 'var(--success)' : 'var(--border)'}`,
                            }}
                            title={
                              present
                                ? `${MONTH_LABELS_FR[idx]} ${activeYear} importé`
                                : `${MONTH_LABELS_FR[idx]} ${activeYear} manquant`
                            }
                          >
                            {label}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          );
        })()}

        {sorted.length === 0 ? (
          <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem', margin: 0 }}>
            Aucune fiche de paie pour le moment. Importez un PDF / une photo ci-dessus ou
            cliquez sur « Exemple 12 mois (2026) ».
          </p>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Période</th>
                  {isCouple && <th>Déclarant</th>}
                  <th className="num">Net imposable (€)</th>
                  <th className="num">Cumul net imp. (€)</th>
                  <th className="num">PAS prélevé (€)</th>
                  <th className="num">HS exonérées (€)</th>
                  <th>Source</th>
                  <th aria-label="Actions"></th>
                </tr>
              </thead>
              <tbody>
                {sorted.map((p) => (
                  <tr key={p.id}>
                    <td>
                      <div style={{ fontWeight: 600 }}>{p.label}</div>
                      {p.fileName && (
                        <div style={{ fontSize: '0.73rem', color: 'var(--text-muted)' }}>
                          {p.fileName}
                        </div>
                      )}
                    </td>
                    {isCouple && (
                      <td>
                        <select
                          aria-label={`Déclarant pour ${p.label}`}
                          className="select"
                          style={{ padding: '0.25rem 0.45rem', width: 'auto', fontSize: '0.82rem' }}
                          value={p.declarant}
                          onChange={(e) =>
                            onUpdatePayslip(p.id, {
                              declarant: Number(e.target.value) as 1 | 2,
                            })
                          }
                        >
                          <option value={1}>D1</option>
                          <option value={2}>D2</option>
                        </select>
                      </td>
                    )}
                    <td className="num">
                      <DecimalInput
                        aria-label={`Net imposable ${p.label}`}
                        className="inline-num-input"
                        value={p.netImposable}
                        onValueChange={(v) =>
                          onUpdatePayslip(p.id, { netImposable: v ?? 0 })
                        }
                      />
                    </td>
                    <td className="num">
                      <DecimalInput
                        aria-label={`Cumul net imposable ${p.label}`}
                        className="inline-num-input"
                        placeholder="—"
                        allowEmpty
                        value={p.cumulNetImposable ?? null}
                        onValueChange={(v) =>
                          onUpdatePayslip(p.id, { cumulNetImposable: v })
                        }
                      />
                    </td>
                    <td className="num">
                      <DecimalInput
                        aria-label={`PAS prélevé ${p.label}`}
                        className="inline-num-input"
                        value={p.pasWithheld}
                        onValueChange={(v) =>
                          onUpdatePayslip(p.id, { pasWithheld: v ?? 0 })
                        }
                      />
                    </td>
                    <td className="num">
                      <DecimalInput
                        aria-label={`Heures sup exonérées ${p.label}`}
                        className="inline-num-input"
                        value={p.exemptOvertime}
                        onValueChange={(v) =>
                          onUpdatePayslip(p.id, { exemptOvertime: v ?? 0 })
                        }
                      />
                    </td>
                    <td>
                      <span className="pill" style={{ fontSize: '0.72rem' }}>
                        {p.source === 'pdf' ? 'PDF/OCR' : p.source === 'demo' ? 'Démo' : 'Manuel'}
                      </span>
                    </td>
                    <td>
                      <button
                        type="button"
                        className="btn btn-sm btn-danger"
                        title="Supprimer cette fiche"
                        aria-label={`Supprimer ${p.label}`}
                        onClick={() => onDeletePayslip(p.id)}
                      >
                        <Trash2 size={14} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr style={{ background: 'var(--surface-subtle)', fontWeight: 700 }}>
                  <td colSpan={isCouple ? 2 : 1}>Total des lignes</td>
                  <td className="num">
                    {formatEurExact(
                      sorted.reduce((acc, p) => acc + (p.netImposable || 0), 0)
                    )}
                  </td>
                  <td className="num">—</td>
                  <td className="num">
                    {formatEurExact(
                      sorted.reduce((acc, p) => acc + (p.pasWithheld || 0), 0)
                    )}
                  </td>
                  <td className="num">
                    {formatEurExact(
                      sorted.reduce((acc, p) => acc + (p.exemptOvertime || 0), 0)
                    )}
                  </td>
                  <td colSpan={2}></td>
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};
