import React, { useState } from 'react';
import {
  Calendar,
  Check,
  ClipboardCheck,
  Copy,
  Download,
  ExternalLink,
  Printer,
} from 'lucide-react';
import type { TaxCalculationResult } from '../../shared/taxEngine';
import { formatEur } from '../utils/format';

interface DeclarationAssistantProps {
  result: TaxCalculationResult;
  checkedSteps: Record<string, boolean>;
  onToggleStep: (id: string) => void;
  onExportJson: () => void;
}

export const DeclarationAssistant: React.FC<DeclarationAssistantProps> = ({
  result,
  checkedSteps,
  onToggleStep,
  onExportJson,
}) => {
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [department, setDepartment] = useState<string>(() => {
    try {
      return localStorage.getItem('impots_fr_department_v1') || '75';
    } catch {
      return '75';
    }
  });

  function handleDepartmentChange(val: string) {
    setDepartment(val);
    try {
      localStorage.setItem('impots_fr_department_v1', val);
    } catch {
      // Silencieux en mode navigation privée stricte
    }
  }

  const declYear = result.rulesUsed.declarationYear;

  function getDepartmentZoneInfo(raw: string): {
    zone: 1 | 2 | 3;
    label: string;
    deadlineIso: string;
    deadlineDisplay: string;
  } {
    const clean = raw.trim().toUpperCase();
    const num = parseInt(clean, 10);
    if (clean === '99' || (num >= 1 && num <= 19)) {
      return {
        zone: 1,
        label: 'Zone 1 (dép. 01 à 19 & non-résidents)',
        deadlineIso: `${declYear}0521`,
        deadlineDisplay: `fin mai ${declYear} (repère : ~21 mai)`,
      };
    }
    if (clean === '2A' || clean === '2B' || (num >= 20 && num <= 54)) {
      return {
        zone: 2,
        label: 'Zone 2 (dép. 20 à 54)',
        deadlineIso: `${declYear}0528`,
        deadlineDisplay: `fin mai ${declYear} (repère : ~28 mai)`,
      };
    }
    return {
      zone: 3,
      label: 'Zone 3 (dép. 55 à 976)',
      deadlineIso: `${declYear}0604`,
      deadlineDisplay: `début juin ${declYear} (repère : ~4 juin)`,
    };
  }

  const zoneInfo = getDepartmentZoneInfo(department);

  function handleDownloadIcs() {
    const nowStamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z');
    const events = [
      {
        uid: `open-${declYear}@calculir`,
        date: `${declYear}0410`,
        summary: `Ouverture déclaration d’impôts ${declYear} (revenus ${declYear - 1})`,
        desc: 'Vérifiez vos cases 2042 sur impots.gouv.fr.',
      },
      {
        uid: `deadline-${declYear}@calculir`,
        date: zoneInfo.deadlineIso,
        summary: `Date limite indicative déclaration impôts — ${zoneInfo.label}`,
        desc: 'Vérifiez la date officielle exacte publiée au printemps sur service-public.gouv.fr.',
      },
      {
        uid: `avis-${declYear}@calculir`,
        date: `${declYear}0728`,
        summary: `Avis d’impôt ${declYear} & remboursement DGFiP éventuel`,
        desc: 'Vérifiez votre avis définitif dans votre espace particulier impots.gouv.fr.',
      },
      {
        uid: `solde-${declYear}@calculir`,
        date: `${declYear}0925`,
        summary: `Prélèvement du solde d’impôt ${declYear}`,
        desc: 'Prélèvement unique (≤ 300 €) ou 1re des 4 mensualités (> 300 €).',
      },
      {
        uid: `avance60-${declYear}@calculir`,
        date: `${declYear}1201`,
        summary: 'Moduler votre avance de 60 % des crédits d’impôt (avant mi-décembre)',
        desc: 'Si vos dépenses (emploi à domicile, garde d’enfants, dons) ont baissé, ajustez l’avance de janvier sur impots.gouv.fr.',
      },
    ];

    const lines = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//CalculIR//Calendrier Fiscal FR//FR',
      'CALSCALE:GREGORIAN',
      ...events.flatMap((e) => [
        'BEGIN:VEVENT',
        `UID:${e.uid}`,
        `DTSTAMP:${nowStamp}`,
        `DTSTART;VALUE=DATE:${e.date}`,
        `SUMMARY:${e.summary}`,
        `DESCRIPTION:${e.desc}`,
        'END:VEVENT',
      ]),
      'END:VCALENDAR',
    ];

    const blob = new Blob([lines.join('\r\n')], { type: 'text/calendar;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `calendrier-impots-${declYear}-zone${zoneInfo.zone}.ics`;
    a.click();
    URL.revokeObjectURL(url);
  }

  function copyValue(code: string, value: number | string) {
    navigator.clipboard?.writeText(String(value));
    setCopiedCode(code);
    setTimeout(() => setCopiedCode(null), 1800);
  }

  const checklist = [
    {
      id: 'check-1aj',
      title: 'Comparer la case 1AJ pré-remplie avec le cumul « Net imposable » de décembre',
      detail: `Votre total calculé est de ${formatEur(result.declarant1.annualNetImposable)}. En cas d’écart avec impots.gouv.fr, vérifiez les indemnités journalières (CPAM) ou primes exceptionnelles.`,
    },
    {
      id: 'check-pas',
      title: 'Vérifier la retenue à la source déjà prélevée (case 8HV / 8IV)',
      detail: `Total PAS détecté sur vos fiches : ${formatEur(result.totalPasAlreadyPaid)}. Cette somme est automatiquement déduite de votre impôt final.`,
    },
    {
      id: 'check-frais',
      title:
        result.declarant1.recommendedBestMode === 'reels'
          ? 'Opter pour les frais réels (case 1AK) plutôt que l’abattement de 10 %'
          : 'Conserver l’abattement forfaitaire de 10 % (automatique)',
      detail:
        result.declarant1.recommendedBestMode === 'reels'
          ? `Les frais réels (${formatEur(result.declarant1.realExpensesAmount)}) dépassent l’abattement de 10 % (${formatEur(result.declarant1.abattement10Amount)}). Renseignez la case 1AK et joignez/conservez le détail.`
          : `L’abattement de 10 % (${formatEur(result.declarant1.abattement10Amount)}) reste plus avantageux que vos frais réels saisis (${formatEur(result.declarant1.realExpensesAmount)}).`,
    },
    {
      id: 'check-rici',
      title: 'Déclarer vos réductions et crédits d’impôt (formulaire 2042 RICI)',
      detail:
        'Dons (7UD / 7UF), emploi à domicile (7DB + détail BDA/BDC), garde d’enfants < 6 ans (7GA), frais de scolarité (7EA/7EC/7EF). Gardez vos reçus fiscaux 3 ans.',
    },
    {
      id: 'check-taux-pas',
      title: 'Ajuster votre taux de prélèvement à la source après déclaration',
      detail: `Votre taux PAS idéal estimé est de ${result.recommendedPasRate} %. Si votre solde à payer est élevé, actualisez votre taux dans « Gérer mon prélèvement à la source » sur impots.gouv.fr.`,
    },
    {
      id: 'check-biens',
      title: 'Vérifier la rubrique « Gérer mes biens immobiliers » (si propriétaire)',
      detail:
        'Obligatoire uniquement en cas de changement d’occupation (locataire, résidence secondaire, vacance) afin d’éviter une taxe d’habitation par erreur.',
    },
    ...(result.declarationBoxes.some((b) => b.code.includes('3916'))
      ? [
          {
            id: 'check-3916',
            title: 'Remplir l’annexe 3916 (comptes détenus à l’étranger — case 8UU)',
            detail:
              'Obligatoire chaque année pour chaque compte bancaire, courtier ou plateforme crypto ouvert à l’étranger (même avec un solde nul).',
          },
        ]
      : []),
  ];

  const completedCount = checklist.filter((c) => checkedSteps[c.id]).length;

  return (
    <div className="stack">
      {/* Barre d'actions */}
      <section className="card">
        <div className="card-header" style={{ marginBottom: 0 }}>
          <div>
            <h2 className="card-title">
              <ClipboardCheck size={18} /> Assistant pas-à-pas à la déclaration 2042
            </h2>
            <p className="card-subtitle">
              Récapitulatif exact des cases officielles à vérifier ou remplir sur{' '}
              <a
                href="https://www.impots.gouv.fr/accueil"
                target="_blank"
                rel="noopener noreferrer"
              >
                impots.gouv.fr <ExternalLink size={12} style={{ verticalAlign: 'middle' }} />
              </a>
              .
            </p>
          </div>
          <div className="no-print" style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            <button type="button" className="btn btn-sm" onClick={onExportJson}>
              <Download size={15} /> Exporter JSON
            </button>
            <button type="button" className="btn btn-primary btn-sm" onClick={() => window.print()}>
              <Printer size={15} /> Imprimer / PDF
            </button>
          </div>
        </div>
      </section>

      {/* Tableau des cases 2042 */}
      <section className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title">Vos cases officielles 2042 pré-calculées</h2>
            <p className="card-subtitle">
              Cliquez sur « Copier » pour reporter un montant sans erreur dans votre espace
              Particulier impots.gouv.fr.
            </p>
          </div>
        </div>

        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Case</th>
                <th>Rubrique</th>
                <th>Libellé &amp; conseil</th>
                <th className="num">Montant / Action</th>
                <th className="no-print">Copier</th>
              </tr>
            </thead>
            <tbody>
              {result.declarationBoxes.map((box) => (
                <tr key={`${box.code}-${box.label}`}>
                  <td>
                    <span className="box-code">{box.code}</span>
                  </td>
                  <td style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>
                    {box.section}
                  </td>
                  <td>
                    <div style={{ fontWeight: 700 }}>{box.label}</div>
                    <div style={{ fontSize: '0.79rem', color: 'var(--text-muted)' }}>
                      {box.note}
                    </div>
                  </td>
                  <td className="num" style={{ fontWeight: 800, whiteSpace: 'nowrap' }}>
                    {typeof box.value === 'number' ? formatEur(box.value) : box.value}
                  </td>
                  <td className="no-print">
                    <button
                      type="button"
                      className="btn btn-sm"
                      onClick={() => copyValue(box.code, box.value)}
                    >
                      {copiedCode === box.code ? (
                        <>
                          <Check size={14} /> Copié
                        </>
                      ) : (
                        <>
                          <Copy size={14} /> Copier
                        </>
                      )}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Checklist + Calendrier */}
      <div className="grid-2">
        <section className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">
                Checklist personnalisée ({completedCount}/{checklist.length})
              </h2>
              <p className="card-subtitle">
                Cochez chaque étape au fur et à mesure de votre déclaration en ligne.
              </p>
            </div>
          </div>

          <div className="stack" style={{ gap: '0.65rem' }}>
            {checklist.map((item) => {
              const done = Boolean(checkedSteps[item.id]);
              return (
                <label
                  key={item.id}
                  className={`checklist-item ${done ? 'done' : ''}`}
                  style={{ cursor: 'pointer' }}
                >
                  <input
                    type="checkbox"
                    checked={done}
                    onChange={() => onToggleStep(item.id)}
                    style={{ marginTop: 3, width: 18, height: 18, accentColor: 'var(--primary)' }}
                  />
                  <div>
                    <div className="checklist-title" style={{ fontWeight: 700, fontSize: '0.9rem' }}>
                      {item.title}
                    </div>
                    <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginTop: 2 }}>
                      {item.detail}
                    </div>
                  </div>
                </label>
              );
            })}
          </div>
        </section>

        <section className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">
                <Calendar size={18} /> Calendrier fiscal personnalisé ({declYear})
              </h2>
              <p className="card-subtitle">
                Indiquez votre département pour connaître votre zone et exporter les rappels
                dans votre agenda.
              </p>
            </div>
            <button
              type="button"
              className="btn btn-primary btn-sm no-print"
              onClick={handleDownloadIcs}
            >
              <Download size={14} /> Exporter agenda (.ics)
            </button>
          </div>

          <div
            className="alert alert-info"
            style={{
              marginBottom: '0.85rem',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
              <label htmlFor="dept-input" style={{ fontWeight: 700 }}>
                Département :
              </label>
              <input
                id="dept-input"
                type="text"
                className="input"
                style={{ width: 82, padding: '0.3rem 0.5rem' }}
                placeholder="ex. 93"
                value={department}
                onChange={(e) => handleDepartmentChange(e.target.value)}
              />
            </div>
            <div>
              <strong>{zoneInfo.label}</strong> — échéance : <strong>{zoneInfo.deadlineDisplay}</strong>
            </div>
          </div>

          <div className="stack" style={{ gap: '0.75rem' }}>
            <div className="news-card">
              <div className="news-meta">
                <span className="pill">Mi-avril N+1</span>
              </div>
              <h3 className="news-title">Ouverture du service de déclaration en ligne</h3>
              <p className="news-summary">
                Accès au formulaire 2042 pré-rempli sur impots.gouv.fr (déclaration automatique
                possible si aucun changement ni crédit d’impôt à ajouter).
              </p>
            </div>

            <div className="news-card">
              <div className="news-meta">
                <span className="pill">Fin mai – Début juin N+1</span>
              </div>
              <h3 className="news-title">Dates limites par zone de département</h3>
              <p className="news-summary">
                Zone 1 (dép. 01 à 19 &amp; non-résidents) : fin mai • Zone 2 (dép. 20 à 54) : fin
                mai / début juin • Zone 3 (dép. 55 à 976) : début juin.
              </p>
            </div>

            <div className="news-card">
              <div className="news-meta">
                <span className="pill pill-success">Fin juillet – Août N+1</span>
              </div>
              <h3 className="news-title">Avis d’imposition &amp; remboursements</h3>
              <p className="news-summary">
                Mise à disposition de l’avis définitif et virement automatique des trop-perçus ou
                crédits d’impôt par la DGFiP.
              </p>
            </div>

            <div className="news-card">
              <div className="news-meta">
                <span className="pill pill-warning">Septembre – Décembre N+1</span>
              </div>
              <h3 className="news-title">Prélèvement du solde &amp; nouveau taux PAS</h3>
              <p className="news-summary">
                Application du nouveau taux PAS dès septembre. Solde ≤ 300 € prélevé en 1 fois
                fin septembre ; solde &gt; 300 € étalé en 4 mensualités (septembre à décembre).
              </p>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
};
