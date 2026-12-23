import React, { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  RefreshCw,
  RotateCcw,
  Save,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import type { FiscalRules } from '../../shared/fiscalRules';
import { formatDateFr, formatEur } from '../utils/format';

export interface GovUpdateItem {
  id: string;
  title: string;
  link: string;
  publishedAt: string;
  summary: string;
  source: 'service-public.gouv.fr' | 'economie.gouv.fr' | 'bofip.impots.gouv.fr';
  isTaxRelevant: boolean;
  isFinanceLawAlert?: boolean;
  tags: string[];
}

export interface GovUpdatesResponse {
  fetchedAt: string;
  liveSourcesOk: string[];
  liveSourcesFailed: string[];
  financeLawAlerts?: { title: string; link: string; publishedAt: string; source: string }[];
  items: GovUpdateItem[];
}

interface GovUpdatesPanelProps {
  updates: GovUpdatesResponse | null;
  loading: boolean;
  refreshStatus?: string | null;
  onRefresh: () => void;
  fiscalRules: FiscalRules;
  allRules: FiscalRules[];
  isCustomRules: boolean;
  onSaveCustomRules: (rules: FiscalRules) => Promise<void>;
  onResetRules: () => Promise<void>;
}

export const GovUpdatesPanel: React.FC<GovUpdatesPanelProps> = ({
  updates,
  loading,
  refreshStatus,
  onRefresh,
  fiscalRules,
  allRules,
  isCustomRules,
  onSaveCustomRules,
  onResetRules,
}) => {
  const [taxOnly, setTaxOnly] = useState(true);
  const [showEditor, setShowEditor] = useState(false);
  const [rulesJsonText, setRulesJsonText] = useState(() =>
    JSON.stringify(fiscalRules, null, 2)
  );
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);

  const visibleItems = (updates?.items ?? []).filter((item) =>
    taxOnly ? item.isTaxRelevant : true
  );

  async function handleSaveRules() {
    setSaveError(null);
    setSaveMessage(null);
    try {
      const parsed = JSON.parse(rulesJsonText) as FiscalRules;
      if (!Array.isArray(parsed.brackets) || parsed.brackets.length < 2) {
        throw new Error('Le JSON doit contenir un tableau "brackets" valide.');
      }
      await onSaveCustomRules(parsed);
      setSaveMessage('Barème enregistré et appliqué immédiatement au calculateur.');
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'JSON invalide.');
    }
  }

  return (
    <div className="stack">
      {/* Alerte nouvelle loi de finances détectée (#8) */}
      {updates?.financeLawAlerts && updates.financeLawAlerts.length > 0 && (
        <div className="alert alert-warning">
          <AlertTriangle size={18} style={{ flexShrink: 0, marginTop: 2 }} />
          <div>
            <strong>Actualité « Loi de finances / barème » détectée :</strong>
            <ul style={{ margin: '0.35rem 0 0', paddingLeft: '1.1rem' }}>
              {updates.financeLawAlerts.slice(0, 3).map((a, i) => (
                <li key={i}>
                  <a href={a.link} target="_blank" rel="noopener noreferrer">
                    {a.title} ({a.source})
                  </a>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}

      {/* Veille gouvernementale */}
      <section className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title">
              <Sparkles size={18} /> Actualités officielles &amp; fiches de référence
            </h2>
            <p className="card-subtitle">
              Synchronisées quotidiennement avec les flux officiels{' '}
              <strong>service-public.gouv.fr</strong> et <strong>economie.gouv.fr</strong>.
            </p>
          </div>
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', alignItems: 'center' }}>
            <label className="checkbox-row" style={{ fontSize: '0.82rem' }}>
              <input
                type="checkbox"
                checked={taxOnly}
                onChange={(e) => setTaxOnly(e.target.checked)}
              />
              <span>Fiscalité &amp; impôts uniquement</span>
            </label>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={onRefresh}
              disabled={loading}
            >
              <RefreshCw size={15} />
              {loading ? 'Synchronisation…' : 'Actualiser'}
            </button>
          </div>
        </div>

        {refreshStatus && (
          <div className="alert alert-success" style={{ marginBottom: '0.85rem' }}>
            <CheckCircle2 size={16} style={{ flexShrink: 0, marginTop: 2 }} />
            <span>{refreshStatus}</span>
          </div>
        )}

        {updates && (
          <div
            style={{
              display: 'flex',
              gap: '0.5rem',
              flexWrap: 'wrap',
              marginBottom: '1rem',
              fontSize: '0.78rem',
            }}
          >
            <span className="pill">
              Dernière synchro : {new Date(updates.fetchedAt).toLocaleString('fr-FR')}
            </span>
            {updates.liveSourcesOk.map((src) => (
              <span key={src} className="pill pill-success">
                <CheckCircle2 size={13} /> Flux : {src}
              </span>
            ))}
          </div>
        )}

        <div className="stack" style={{ gap: '0.75rem' }}>
          {visibleItems.length === 0 ? (
            <p style={{ color: 'var(--text-muted)', margin: 0 }}>
              {loading
                ? 'Chargement des actualités…'
                : 'Aucune actualité ne correspond au filtre sélectionné.'}
            </p>
          ) : (
            visibleItems.slice(0, 15).map((item) => (
              <article key={item.id} className="news-card">
                <div className="news-meta">
                  <span className="pill">{item.source}</span>
                  <span>{formatDateFr(item.publishedAt)}</span>
                  {item.tags.map((tag) => (
                    <span key={tag} className="pill pill-success" style={{ fontSize: '0.72rem' }}>
                      {tag}
                    </span>
                  ))}
                </div>
                <h3 className="news-title">
                  <a href={item.link} target="_blank" rel="noopener noreferrer">
                    {item.title}{' '}
                    <ExternalLink size={13} style={{ verticalAlign: 'middle', opacity: 0.7 }} />
                  </a>
                </h3>
                {item.summary && <p className="news-summary">{item.summary}</p>}
              </article>
            ))
          )}
        </div>
      </section>

      {/* Barèmes versionnés & contrôle OpenFisca-France (#7, #8) */}
      <section className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title">
              <ShieldCheck size={18} /> Barèmes par année &amp; contrôle OpenFisca-France
            </h2>
            <p className="card-subtitle">
              Barème actif : <strong>{fiscalRules.label}</strong> ({fiscalRules.legalSource})
            </p>
          </div>
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            {isCustomRules && (
              <button
                type="button"
                className="btn btn-sm"
                onClick={async () => {
                  await onResetRules();
                  setSaveMessage('Barèmes intégrés restaurés.');
                }}
              >
                <RotateCcw size={14} /> Restaurer par défaut
              </button>
            )}
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => {
                setRulesJsonText(JSON.stringify(fiscalRules, null, 2));
                setShowEditor((v) => !v);
              }}
            >
              {showEditor ? 'Fermer l’éditeur' : 'Modifier ce barème (JSON)'}
            </button>
          </div>
        </div>

        {/* Statut des barèmes versionnés */}
        <div className="grid-2" style={{ marginBottom: '1rem' }}>
          {allRules.map((r) => (
            <div key={r.incomeYear} className="news-card">
              <div className="news-meta">
                <span className={`pill ${r.status === 'officiel' ? 'pill-success' : 'pill-warning'}`}>
                  {r.status === 'officiel' ? 'Officiel' : 'Provisoire'}
                </span>
                <strong>Revenus {r.incomeYear}</strong>
                <span>(déclaration {r.declarationYear})</span>
              </div>
              <p className="news-summary">{r.statusNote}</p>
              {r.verification && (
                <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                  Contrôle <strong>{r.verification.provider}</strong> ({formatDateFr(r.verification.checkedAt)}) :{' '}
                  {r.verification.matched.length} paramètre(s) concordant(s),{' '}
                  {r.verification.differences.length} écart(s).
                </div>
              )}
            </div>
          ))}
        </div>

        {/* Changements clés sourcés */}
        <div className="grid-2" style={{ marginBottom: '1rem' }}>
          {fiscalRules.keyChanges.map((change, i) => (
            <div key={i} className="news-card">
              <div className="news-meta">
                {change.impactCase && <span className="pill">{change.impactCase}</span>}
                {change.source && (
                  <a href={change.source.url} target="_blank" rel="noopener noreferrer">
                    Source officielle <ExternalLink size={11} style={{ verticalAlign: 'middle' }} />
                  </a>
                )}
              </div>
              <h3 className="news-title">{change.title}</h3>
              <p className="news-summary">{change.detail}</p>
            </div>
          ))}
        </div>

        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Tranche de revenu imposable (pour 1 part)</th>
                <th className="num">Taux marginal</th>
              </tr>
            </thead>
            <tbody>
              {fiscalRules.brackets.map((b, idx) => (
                <tr key={idx}>
                  <td>
                    {b.max === null
                      ? `Au-delà de ${formatEur(b.min)}`
                      : `De ${formatEur(b.min)} à ${formatEur(b.max)}`}
                  </td>
                  <td className="num" style={{ fontWeight: 700 }}>
                    {Math.round(b.rate * 100)} %
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {showEditor && (
          <div style={{ marginTop: '1.25rem', paddingTop: '1rem', borderTop: '1px solid var(--border)' }}>
            <h3 className="card-title" style={{ fontSize: '0.95rem', marginBottom: '0.4rem' }}>
              Éditeur de paramètres fiscaux (JSON)
            </h3>
            <textarea
              className="textarea"
              rows={12}
              style={{ fontFamily: 'ui-monospace, monospace', fontSize: '0.8rem' }}
              value={rulesJsonText}
              onChange={(e) => setRulesJsonText(e.target.value)}
            />
            {saveError && (
              <div className="alert alert-warning" style={{ marginTop: '0.6rem' }}>
                {saveError}
              </div>
            )}
            {saveMessage && (
              <div className="alert alert-success" style={{ marginTop: '0.6rem' }}>
                {saveMessage}
              </div>
            )}
            <div style={{ marginTop: '0.75rem' }}>
              <button type="button" className="btn btn-primary btn-sm" onClick={handleSaveRules}>
                <Save size={15} /> Enregistrer et appliquer
              </button>
            </div>
          </div>
        )}
      </section>
    </div>
  );
};
