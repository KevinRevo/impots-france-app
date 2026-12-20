import React, { useState } from 'react';
import {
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
  source: 'service-public.gouv.fr' | 'economie.gouv.fr' | 'impots.gouv.fr';
  isTaxRelevant: boolean;
  tags: string[];
}

export interface GovUpdatesResponse {
  fetchedAt: string;
  liveSourcesOk: string[];
  liveSourcesFailed: string[];
  items: GovUpdateItem[];
}

interface GovUpdatesPanelProps {
  updates: GovUpdatesResponse | null;
  loading: boolean;
  onRefresh: () => void;
  fiscalRules: FiscalRules;
  isCustomRules: boolean;
  onSaveCustomRules: (rules: FiscalRules) => Promise<void>;
  onResetRules: () => Promise<void>;
}

export const GovUpdatesPanel: React.FC<GovUpdatesPanelProps> = ({
  updates,
  loading,
  onRefresh,
  fiscalRules,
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
      setSaveMessage('Barème fiscal enregistré et appliqué immédiatement au calculateur.');
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'JSON invalide.');
    }
  }

  return (
    <div className="stack">
      {/* Veille gouvernementale en direct */}
      <section className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title">
              <Sparkles size={18} /> Veille officielle du Gouvernement français (temps réel)
            </h2>
            <p className="card-subtitle">
              Synchronisée directement avec les flux officiels{' '}
              <strong>service-public.gouv.fr</strong> et <strong>economie.gouv.fr</strong> pour
              suivre les dernières nouveautés fiscales et déclaratives.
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
              <RefreshCw size={15} className={loading ? 'spin' : ''} />
              {loading ? 'Synchronisation…' : 'Actualiser les sources officielles'}
            </button>
          </div>
        </div>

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
              Dernière vérif. : {new Date(updates.fetchedAt).toLocaleString('fr-FR')}
            </span>
            {updates.liveSourcesOk.map((src) => (
              <span key={src} className="pill pill-success">
                <CheckCircle2 size={13} /> Flux direct : {src}
              </span>
            ))}
            {updates.liveSourcesFailed.length > 0 && (
              <span className="pill pill-warning">
                Mode secours actif pour : {updates.liveSourcesFailed.join(', ')}
              </span>
            )}
          </div>
        )}

        <div className="stack" style={{ gap: '0.75rem' }}>
          {visibleItems.length === 0 ? (
            <p style={{ color: 'var(--text-muted)', margin: 0 }}>
              {loading
                ? 'Chargement des actualités gouvernementales…'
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

      {/* Nouveautés clés de la Loi de Finances active */}
      <section className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title">
              <ShieldCheck size={18} /> Nouveautés fiscales intégrées au moteur de calcul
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
                  setSaveMessage('Barème officiel 2026 restauré.');
                }}
              >
                <RotateCcw size={14} /> Restaurer officiel 2026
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
              {showEditor ? 'Fermer l’éditeur de barème' : 'Mettre à jour le barème (LF N+1)'}
            </button>
          </div>
        </div>

        <div className="grid-2" style={{ marginBottom: '1rem' }}>
          {fiscalRules.keyChanges.map((change, i) => (
            <div key={i} className="news-card">
              <div className="news-meta">
                {change.impactCase && <span className="pill">{change.impactCase}</span>}
              </div>
              <h3 className="news-title">{change.title}</h3>
              <p className="news-summary">{change.detail}</p>
            </div>
          ))}
        </div>

        {/* Tableau récapitulatif du barème actif */}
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
            <p className="card-subtitle" style={{ marginBottom: '0.7rem' }}>
              Dès la promulgation d’une nouvelle Loi de Finances (ex. LF 2027), vous pouvez
              actualiser ici les tranches, seuils de décote ou plafonds sans modifier le code.
            </p>
            <textarea
              className="textarea"
              rows={14}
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
            <div style={{ marginTop: '0.75rem', display: 'flex', gap: '0.6rem' }}>
              <button type="button" className="btn btn-primary btn-sm" onClick={handleSaveRules}>
                <Save size={15} /> Enregistrer et appliquer ce barème
              </button>
            </div>
          </div>
        )}
      </section>
    </div>
  );
};
