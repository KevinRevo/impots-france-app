import React, { useEffect, useRef } from 'react';
import { ExternalLink, Shield, Trash2, X } from 'lucide-react';

interface LegalPrivacyModalProps {
  open: boolean;
  ephemeralMode: boolean;
  onToggleEphemeral: (next: boolean) => void;
  onWipeAllData: () => void;
  onClose: () => void;
}

export const LegalPrivacyModal: React.FC<LegalPrivacyModalProps> = ({
  open,
  ephemeralMode,
  onToggleEphemeral,
  onWipeAllData,
  onClose,
}) => {
  const dialogRef = useRef<HTMLDialogElement | null>(null);

  useEffect(() => {
    const el = dialogRef.current;
    if (!el) return;
    if (open && !el.open) {
      el.showModal();
    } else if (!open && el.open) {
      el.close();
    }
  }, [open]);

  return (
    <dialog
      ref={dialogRef}
      className="native-dialog"
      aria-labelledby="legal-modal-title"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === dialogRef.current) onClose();
      }}
    >
      <div className="card-header">
        <h2 id="legal-modal-title" className="card-title">
          <Shield size={18} /> Confidentialité (RGPD) &amp; Mentions légales
        </h2>
        <button
          type="button"
          className="btn btn-sm"
          onClick={onClose}
          aria-label="Fermer la fenêtre"
        >
          <X size={15} /> Fermer
        </button>
      </div>

      <div className="stack" style={{ gap: '0.9rem', fontSize: '0.88rem' }}>
        <div className="alert alert-info">
          <div>
            <strong>Site indépendant et non officiel :</strong> CalculIR n’est pas affilié à la
            Direction générale des Finances publiques (DGFiP) ni à aucun service de l’État. Pour
            votre déclaration officielle, utilisez{' '}
            <a
              href="https://www.impots.gouv.fr/simulateurs"
              target="_blank"
              rel="noopener noreferrer"
            >
              impots.gouv.fr/simulateurs{' '}
              <ExternalLink size={12} style={{ verticalAlign: 'middle' }} />
            </a>
            .
          </div>
        </div>

        <div>
          <h3 style={{ margin: '0 0 0.3rem', fontSize: '0.95rem' }}>
            1. Protection des données personnelles (RGPD)
          </h3>
          <p style={{ margin: 0, color: 'var(--text-muted)' }}>
            Toutes les analyses (fiches de paie PDF, OCR, avis d’imposition et calcul d’impôt)
            s’exécutent <strong>exclusivement en local dans votre navigateur</strong>. Aucune
            donnée fiscale, aucun bulletin et aucun cookie publicitaire ou analytique n’est
            envoyé à un serveur tiers. Par défaut, vos saisies sont mémorisées dans le stockage
            local de votre navigateur pour votre confort ; vous pouvez désactiver cette
            mémorisation ci-dessous (recommandé sur un ordinateur partagé).
          </p>
        </div>

        <div className="news-card">
          <label className="checkbox-row">
            <input
              type="checkbox"
              checked={ephemeralMode}
              onChange={(e) => onToggleEphemeral(e.target.checked)}
            />
            <span>
              <strong>Mode privé (ne rien conserver après fermeture de l’onglet)</strong>
            </span>
          </label>
          <p className="news-summary">
            Lorsque cette option est activée, le stockage persistant du navigateur est vidé
            immédiatement et vos données sont effacées dès la fermeture de l’onglet.
          </p>
          <div style={{ marginTop: '0.35rem' }}>
            <button
              type="button"
              className="btn btn-danger btn-sm"
              onClick={() => {
                if (
                  window.confirm(
                    'Effacer immédiatement toutes vos fiches de paie, réglages du foyer et checklist ?'
                  )
                ) {
                  onWipeAllData();
                }
              }}
            >
              <Trash2 size={14} /> Effacer toutes mes données maintenant
            </button>
          </div>
        </div>

        <div>
          <h3 style={{ margin: '0 0 0.3rem', fontSize: '0.95rem' }}>
            2. Mentions légales &amp; Sources
          </h3>
          <p style={{ margin: 0, color: 'var(--text-muted)' }}>
            Application open source hébergée sur GitHub Pages (
            <a
              href="https://github.com/KevinRevo/impots-france-app"
              target="_blank"
              rel="noopener noreferrer"
            >
              code source sur GitHub
            </a>
            ). Paramètres fiscaux contrôlés avec l’API publique{' '}
            <a href="https://openfisca.org/fr/" target="_blank" rel="noopener noreferrer">
              OpenFisca-France
            </a>
            , les fiches de{' '}
            <a
              href="https://www.service-public.gouv.fr/particuliers/vosdroits/F1419"
              target="_blank"
              rel="noopener noreferrer"
            >
              service-public.gouv.fr
            </a>{' '}
            et le{' '}
            <a
              href="https://bofip.impots.gouv.fr/bofip/2491-PGP.html"
              target="_blank"
              rel="noopener noreferrer"
            >
              BOFiP
            </a>
            . Les résultats sont fournis à titre indicatif ; seul l’avis émis par la DGFiP fait
            foi.
          </p>
        </div>
      </div>
    </dialog>
  );
};
