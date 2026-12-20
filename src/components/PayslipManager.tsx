import React, { useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  FileText,
  FileUp,
  Plus,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type { PayslipEntry } from '../../shared/taxEngine';
import { formatEurExact, MONTH_LABELS_FR } from '../utils/format';
import { parsePayslipPdfInBrowser } from '../utils/clientPdfParser';

interface PayslipManagerProps {
  payslips: PayslipEntry[];
  isCouple: boolean;
  projectionMode: 'cumul_or_sum' | 'annualize_12_months';
  onProjectionModeChange: (mode: 'cumul_or_sum' | 'annualize_12_months') => void;
  onAddPayslips: (entries: PayslipEntry[]) => void;
  onUpdatePayslip: (id: string, patch: Partial<PayslipEntry>) => void;
  onDeletePayslip: (id: string) => void;
  onClearAll: () => void;
  onLoadDemo: () => void;
}

interface ParseFeedback {
  fileName: string;
  confidence: 'high' | 'medium' | 'low';
  warnings: string[];
  detectedFields: string[];
}

export const PayslipManager: React.FC<PayslipManagerProps> = ({
  payslips,
  isCouple,
  projectionMode,
  onProjectionModeChange,
  onAddPayslips,
  onUpdatePayslip,
  onDeletePayslip,
  onClearAll,
  onLoadDemo,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [uploadDeclarant, setUploadDeclarant] = useState<1 | 2>(1);
  const [isDragging, setIsDragging] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [feedbacks, setFeedbacks] = useState<ParseFeedback[]>([]);

  // Formulaire ajout manuel
  const [manualMonth, setManualMonth] = useState<number>(new Date().getMonth() + 1);
  const [manualYear, setManualYear] = useState<number>(2026);
  const [manualDeclarant, setManualDeclarant] = useState<1 | 2>(1);
  const [manualNetImposable, setManualNetImposable] = useState<string>('2950');
  const [manualCumulNet, setManualCumulNet] = useState<string>('');
  const [manualPas, setManualPas] = useState<string>('215');
  const [manualExemptOt, setManualExemptOt] = useState<string>('0');

  async function handleFiles(files: FileList | File[]) {
    const pdfs = Array.from(files).filter(
      (f) => f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf')
    );
    if (pdfs.length === 0) {
      setUploadError('Veuillez sélectionner un ou plusieurs fichiers PDF (.pdf).');
      return;
    }

    setUploadError(null);
    setIsUploading(true);
    try {
      let results: {
        entry: PayslipEntry;
        confidence: 'high' | 'medium' | 'low';
        warnings: string[];
        detectedFields: string[];
      }[];

      // Essayer d'abord l'API locale si active, sinon analyse 100 % navigateur (GitHub Pages)
      try {
        const formData = new FormData();
        formData.append('declarant', String(uploadDeclarant));
        for (const file of pdfs) {
          formData.append('files', file);
        }

        const res = await fetch('/api/payslips/parse', {
          method: 'POST',
          body: formData,
        });

        if (!res.ok) {
          throw new Error(`API unavailable (${res.status})`);
        }
        const data = (await res.json()) as { results: typeof results };
        results = data.results;
      } catch {
        results = await Promise.all(
          pdfs.map((file) => parsePayslipPdfInBrowser(file, uploadDeclarant))
        );
      }

      onAddPayslips(results.map((r) => r.entry));
      setFeedbacks(
        results.map((r) => ({
          fileName: r.entry.fileName ?? r.entry.label,
          confidence: r.confidence,
          warnings: r.warnings,
          detectedFields: r.detectedFields,
        }))
      );
    } catch (err) {
      setUploadError(
        err instanceof Error
          ? err.message
          : 'Erreur inconnue lors de la lecture du PDF.'
      );
    } finally {
      setIsUploading(false);
    }
  }

  function handleManualAdd(e: React.FormEvent) {
    e.preventDefault();
    const net = Number(manualNetImposable.replace(',', '.')) || 0;
    const pas = Number(manualPas.replace(',', '.')) || 0;
    const cumul = manualCumulNet.trim()
      ? Number(manualCumulNet.replace(',', '.')) || null
      : null;
    const ot = Number(manualExemptOt.replace(',', '.')) || 0;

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
    onAddPayslips([entry]);
  }

  const sorted = [...payslips].sort(
    (a, b) => a.declarant - b.declarant || a.year - b.year || a.month - b.month
  );

  return (
    <div className="stack">
      {/* Zone d'import PDF */}
      <section className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title">
              <FileUp size={18} /> Importer vos fiches de paie (PDF)
            </h2>
            <p className="card-subtitle">
              Analyse 100 % locale en mémoire (vos PDF ne sont jamais stockés ni envoyés sur
              Internet). Compatible avec le bulletin de paie clarifié français (Silae, PayFit,
              ADP, Sage, Cegid, Fonction publique…).
            </p>
          </div>
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            {isCouple && (
              <select
                aria-label="Déclarant concerné par l’import PDF"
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
              <Sparkles size={15} /> Charger un exemple (12 mois)
            </button>
          </div>
        </div>

        <div
          className={`dropzone ${isDragging ? 'dragging' : ''}`}
          role="button"
          tabIndex={0}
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
            accept="application/pdf,.pdf"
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
              ? 'Analyse des bulletins de paie en cours…'
              : 'Glissez-déposez vos fiches de paie PDF ici ou cliquez pour parcourir'}
          </div>
          <p style={{ margin: '0.3rem 0 0', fontSize: '0.82rem', color: 'var(--text-muted)' }}>
            Astuce : vous pouvez déposer de 1 à 12 fiches de paie, ou uniquement la fiche de
            décembre (qui contient le cumul annuel officiel).
          </p>
        </div>

        {uploadError && (
          <div className="alert alert-warning" style={{ marginTop: '0.9rem' }}>
            <AlertCircle size={18} style={{ flexShrink: 0 }} />
            <span>{uploadError}</span>
          </div>
        )}

        {feedbacks.length > 0 && (
          <div className="stack" style={{ marginTop: '0.9rem', gap: '0.55rem' }}>
            {feedbacks.map((fb, idx) => (
              <div
                key={idx}
                className={`alert ${
                  fb.confidence === 'high' ? 'alert-success' : 'alert-warning'
                }`}
              >
                {fb.confidence === 'high' ? (
                  <CheckCircle2 size={18} style={{ flexShrink: 0, marginTop: 2 }} />
                ) : (
                  <AlertCircle size={18} style={{ flexShrink: 0, marginTop: 2 }} />
                )}
                <div>
                  <strong>{fb.fileName}</strong> — Détection :{' '}
                  {fb.detectedFields.length > 0
                    ? fb.detectedFields.join(', ')
                    : 'aucun champ standard détecté'}
                  {fb.warnings.map((w, wi) => (
                    <div key={wi} style={{ fontSize: '0.8rem', marginTop: '0.2rem' }}>
                      {w}
                    </div>
                  ))}
                </div>
              </div>
            ))}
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
                Utile pour un PDF scanné ou pour simuler rapidement une rémunération mensuelle.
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
                  type="number"
                  step="0.01"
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
                  type="number"
                  step="0.01"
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
                  type="number"
                  step="0.01"
                  className="input"
                  placeholder="Ex: 35 400 (fiche de déc.)"
                  value={manualCumulNet}
                  onChange={(e) => setManualCumulNet(e.target.value)}
                />
              </div>
              <div className="field">
                <label htmlFor="m-ot">Heures sup exonérées (€)</label>
                <input
                  id="m-ot"
                  type="number"
                  step="0.01"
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
                Comment calculer votre revenu annuel si vous n’avez pas encore les 12 fiches de
                l’année ?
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
                checked={projectionMode === 'annualize_12_months'}
                onChange={() => onProjectionModeChange('annualize_12_months')}
              />
              <div>
                <div style={{ fontWeight: 700, fontSize: '0.9rem' }}>
                  Projection automatique sur 12 mois (recommandé en cours d’année)
                </div>
                <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                  Extrapole sur une année complète à partir de votre dernier cumul mensuel (ou
                  de la moyenne des fiches importées). Si la fiche de décembre est présente, le
                  cumul officiel de décembre est utilisé directement.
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
                  N’extrapole pas sur 12 mois : additionne strictement les fiches présentes (ou
                  utilise le cumul annuel si une seule fiche contient le cumul).
                </div>
              </div>
            </label>
          </div>
        </section>
      </div>

      {/* Tableau des fiches importées */}
      <section className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title">
              Fiches de paie enregistrées ({payslips.length})
            </h2>
            <p className="card-subtitle">
              Tous les montants sont modifiables directement dans le tableau ; le calcul fiscal
              se met à jour instantanément.
            </p>
          </div>
          {payslips.length > 0 && (
            <button type="button" className="btn btn-danger btn-sm" onClick={onClearAll}>
              <Trash2 size={15} /> Tout effacer
            </button>
          )}
        </div>

        {sorted.length === 0 ? (
          <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem', margin: 0 }}>
            Aucune fiche de paie pour le moment. Importez un PDF ci-dessus ou cliquez sur
            « Charger un exemple ».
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
                      <input
                        type="number"
                        step="0.01"
                        aria-label={`Net imposable ${p.label}`}
                        className="inline-num-input"
                        value={p.netImposable}
                        onChange={(e) =>
                          onUpdatePayslip(p.id, {
                            netImposable: Number(e.target.value) || 0,
                          })
                        }
                      />
                    </td>
                    <td className="num">
                      <input
                        type="number"
                        step="0.01"
                        aria-label={`Cumul net imposable ${p.label}`}
                        className="inline-num-input"
                        placeholder="—"
                        value={p.cumulNetImposable ?? ''}
                        onChange={(e) =>
                          onUpdatePayslip(p.id, {
                            cumulNetImposable: e.target.value
                              ? Number(e.target.value)
                              : null,
                          })
                        }
                      />
                    </td>
                    <td className="num">
                      <input
                        type="number"
                        step="0.01"
                        aria-label={`PAS prélevé ${p.label}`}
                        className="inline-num-input"
                        value={p.pasWithheld}
                        onChange={(e) =>
                          onUpdatePayslip(p.id, {
                            pasWithheld: Number(e.target.value) || 0,
                          })
                        }
                      />
                    </td>
                    <td className="num">
                      <input
                        type="number"
                        step="0.01"
                        aria-label={`Heures sup exonérées ${p.label}`}
                        className="inline-num-input"
                        value={p.exemptOvertime}
                        onChange={(e) =>
                          onUpdatePayslip(p.id, {
                            exemptOvertime: Number(e.target.value) || 0,
                          })
                        }
                      />
                    </td>
                    <td>
                      <span className="pill" style={{ fontSize: '0.72rem' }}>
                        {p.source === 'pdf' ? 'PDF' : p.source === 'demo' ? 'Démo' : 'Manuel'}
                      </span>
                    </td>
                    <td>
                      <button
                        type="button"
                        className="btn btn-sm btn-danger"
                        title="Supprimer cette fiche"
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
