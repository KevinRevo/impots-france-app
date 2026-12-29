import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  Calculator,
  ClipboardCheck,
  FileSpreadsheet,
  Landmark,
  Lock,
  Moon,
  Shield,
  SlidersHorizontal,
  Sun,
} from 'lucide-react';
import {
  EMBEDDED_RULES,
  getRulesForIncomeYear,
  mergeRules,
  projectFiscalRulesForInflation,
  type FiscalRules,
} from '../shared/fiscalRules';
import {
  calculateFrenchIncomeTax,
  detectIncomeYearFromPayslips,
  type PayslipEntry,
  type TaxHouseholdInput,
} from '../shared/taxEngine';
import type { ParsedTaxNotice } from '../shared/taxNoticeParser';
import { TaxDashboard } from './components/TaxDashboard';
import { PayslipManager } from './components/PayslipManager';
import { FoyerConfig } from './components/FoyerConfig';
import { DeclarationAssistant } from './components/DeclarationAssistant';
import {
  GovUpdatesPanel,
  type GovUpdatesResponse,
} from './components/GovUpdatesPanel';
import { LegalPrivacyModal } from './components/LegalPrivacyModal';
import { SalarySimulator } from './components/SalarySimulator';
import { createDemoPayslips, DEFAULT_HOUSEHOLD } from './utils/format';

type TabId = 'dashboard' | 'payslips' | 'salary' | 'foyer' | 'declaration' | 'updates';

const STORAGE_KEYS = {
  payslips: 'impots_fr_payslips_v1',
  household: 'impots_fr_household_v1',
  checklist: 'impots_fr_checklist_v1',
  theme: 'impots_fr_theme_v1',
  customRules: 'impots_fr_custom_rules_v1',
  ephemeral: 'impots_fr_ephemeral_v1',
  snapshots: 'impots_fr_year_snapshots_v1',
  realNotices: 'impots_fr_real_notices_v1',
};

export interface YearSnapshot {
  incomeYear: number;
  savedAt: string;
  parts: number;
  revenuNetImposable: number;
  tmi: number;
  tauxMoyenImposition: number;
  impotNetTotal: number;
  totalPasAlreadyPaid: number;
  soldeAPayer: number;
}

export interface RealTaxNoticeReference {
  incomeYear: number;
  revenuImposableReel: number | null;
  rfrReel: number | null;
  impotNetReel: number | null;
  pasPreleveReel: number | null;
  soldeReel: number | null;
  partsReelles: number | null;
  source: 'pdf' | 'manual';
  updatedAt: string;
}

function readStorage<T>(key: string, fallback: T): T {
  try {
    const raw = sessionStorage.getItem(key) ?? localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export const App: React.FC = () => {
  const [activeTab, setActiveTab] = useState<TabId>('dashboard');
  const [legalOpen, setLegalOpen] = useState(false);
  const [ephemeralMode, setEphemeralMode] = useState<boolean>(() =>
    readStorage<boolean>(STORAGE_KEYS.ephemeral, false)
  );
  const [theme, setTheme] = useState<'light' | 'dark'>(() =>
    readStorage<'light' | 'dark'>(
      STORAGE_KEYS.theme,
      window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
    )
  );

  const [payslips, setPayslips] = useState<PayslipEntry[]>(() =>
    readStorage<PayslipEntry[]>(STORAGE_KEYS.payslips, [])
  );
  const [household, setHousehold] = useState<TaxHouseholdInput>(() => {
    const saved = readStorage<Partial<TaxHouseholdInput>>(STORAGE_KEYS.household, {});
    return {
      ...DEFAULT_HOUSEHOLD,
      ...saved,
      otherIncomes: {
        ...DEFAULT_HOUSEHOLD.otherIncomes,
        ...(saved.otherIncomes ?? {}),
      },
      declarant1RealExpenses: {
        ...DEFAULT_HOUSEHOLD.declarant1RealExpenses,
        ...(saved.declarant1RealExpenses ?? {}),
      },
      declarant2RealExpenses: {
        ...DEFAULT_HOUSEHOLD.declarant2RealExpenses,
        ...(saved.declarant2RealExpenses ?? {}),
      },
    };
  });
  const [checkedSteps, setCheckedSteps] = useState<Record<string, boolean>>(() =>
    readStorage<Record<string, boolean>>(STORAGE_KEYS.checklist, {})
  );
  const [yearSnapshots, setYearSnapshots] = useState<Record<number, YearSnapshot>>(() =>
    readStorage<Record<number, YearSnapshot>>(STORAGE_KEYS.snapshots, {})
  );
  const [realNotices, setRealNotices] = useState<Record<number, RealTaxNoticeReference>>(() =>
    readStorage<Record<number, RealTaxNoticeReference>>(STORAGE_KEYS.realNotices, {})
  );

  const [allRules, setAllRules] = useState<FiscalRules[]>(EMBEDDED_RULES);
  const [isCustomRules, setIsCustomRules] = useState(false);
  const [govUpdates, setGovUpdates] = useState<GovUpdatesResponse | null>(null);
  const [loadingUpdates, setLoadingUpdates] = useState(false);
  const [refreshStatus, setRefreshStatus] = useState<string | null>(null);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem(STORAGE_KEYS.theme, JSON.stringify(theme));
  }, [theme]);

  useEffect(() => {
    const target = ephemeralMode ? sessionStorage : localStorage;
    target.setItem(STORAGE_KEYS.payslips, JSON.stringify(payslips));
    target.setItem(STORAGE_KEYS.household, JSON.stringify(household));
    target.setItem(STORAGE_KEYS.checklist, JSON.stringify(checkedSteps));
    target.setItem(STORAGE_KEYS.snapshots, JSON.stringify(yearSnapshots));
    target.setItem(STORAGE_KEYS.realNotices, JSON.stringify(realNotices));
    if (ephemeralMode) {
      localStorage.removeItem(STORAGE_KEYS.payslips);
      localStorage.removeItem(STORAGE_KEYS.household);
      localStorage.removeItem(STORAGE_KEYS.checklist);
      localStorage.removeItem(STORAGE_KEYS.snapshots);
      localStorage.removeItem(STORAGE_KEYS.realNotices);
    }
  }, [payslips, household, checkedSteps, yearSnapshots, realNotices, ephemeralMode]);

  function handleToggleEphemeral(next: boolean) {
    setEphemeralMode(next);
    if (next) {
      localStorage.removeItem(STORAGE_KEYS.payslips);
      localStorage.removeItem(STORAGE_KEYS.household);
      localStorage.removeItem(STORAGE_KEYS.checklist);
      localStorage.removeItem(STORAGE_KEYS.customRules);
      sessionStorage.setItem(STORAGE_KEYS.ephemeral, 'true');
    } else {
      sessionStorage.removeItem(STORAGE_KEYS.ephemeral);
      localStorage.removeItem(STORAGE_KEYS.ephemeral);
    }
  }

  function handleWipeAllData() {
    setPayslips([]);
    setHousehold(DEFAULT_HOUSEHOLD);
    setCheckedSteps({});
    setYearSnapshots({});
    setRealNotices({});
    setAllRules(EMBEDDED_RULES);
    setIsCustomRules(false);
    for (const key of Object.values(STORAGE_KEYS)) {
      if (key === STORAGE_KEYS.theme) continue;
      localStorage.removeItem(key);
      sessionStorage.removeItem(key);
    }
    setLegalOpen(false);
  }

  async function loadGovUpdates(force = false) {
    setLoadingUpdates(true);
    if (force) setRefreshStatus(null);
    const nowTime = new Date().toLocaleTimeString('fr-FR', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });

    try {
      // 1. Mode serveur local (Express) : synchronisation directe des flux RSS
      try {
        const res = await fetch(`/api/gov-updates${force ? '?refresh=true' : ''}`, {
          cache: 'no-store',
        });
        if (res.ok && res.headers.get('content-type')?.includes('application/json')) {
          const data = (await res.json()) as GovUpdatesResponse;
          setGovUpdates(data);
          if (force) {
            setRefreshStatus(
              `Synchronisé en direct à ${nowTime} (${data.items.length} actualités chargées).`
            );
          }
          return;
        }
      } catch {
        // Mode statique (GitHub Pages)
      }

      // 2. Mode statique (GitHub Pages) : recharge gov-updates.json + rules/index.json + contrôle live OpenFisca
      const [staticRes, rulesRes] = await Promise.all([
        fetch(`./gov-updates.json?t=${Date.now()}`, { cache: 'no-store' }).catch(() => null),
        fetch(`./rules/index.json?t=${Date.now()}`, { cache: 'no-store' }).catch(() => null),
      ]);

      let loadedCount = 0;
      if (staticRes?.ok) {
        const data = (await staticRes.json()) as GovUpdatesResponse;
        setGovUpdates(data);
        loadedCount = data.items.length;
      }

      if (rulesRes?.ok && rulesRes.headers.get('content-type')?.includes('application/json')) {
        const rulesData = (await rulesRes.json()) as { rules?: FiscalRules[] };
        if (Array.isArray(rulesData.rules) && rulesData.rules.length > 0) {
          setAllRules((prev) => mergeRules(prev, rulesData.rules!));
        }
      }

      if (force) {
        let openfiscaNote = '';
        try {
          const ofRes = await fetch(
            'https://api.fr.openfisca.org/latest/parameter/impot_revenu.bareme_ir_depuis_1945.bareme'
          );
          if (ofRes.ok) {
            const ofJson = (await ofRes.json()) as { brackets?: Record<string, unknown> };
            const latestDate = Object.keys(ofJson.brackets ?? {})
              .sort()
              .pop();
            if (latestDate) {
              openfiscaNote = ` • OpenFisca-France vérifié en direct (dernier barème publié : ${latestDate}).`;
            }
          }
        } catch {
          // Hors ligne ou bloqué
        }
        setRefreshStatus(
          loadedCount > 0
            ? `Vérifié à ${nowTime} — ${loadedCount} actualités à jour (synchronisation quotidienne GitHub Actions)${openfiscaNote}`
            : `Impossible de joindre les sources à ${nowTime} (vérifiez votre connexion).`
        );
      }
    } finally {
      setLoadingUpdates(false);
    }
  }

  useEffect(() => {
    void (async () => {
      // 1. Charger les barèmes versionnés synchronisés avec OpenFisca (public/rules/index.json)
      try {
        const res = await fetch(`./rules/index.json?t=${Date.now()}`);
        if (res.ok && res.headers.get('content-type')?.includes('application/json')) {
          const data = (await res.json()) as { rules?: FiscalRules[] };
          if (Array.isArray(data.rules) && data.rules.length > 0) {
            setAllRules((prev) => mergeRules(prev, data.rules!));
          }
        }
      } catch {
        // Fallback embarqué
      }

      // 2. Barème personnalisé local (serveur ou navigateur)
      try {
        const res = await fetch('/api/fiscal-rules');
        if (res.ok && res.headers.get('content-type')?.includes('application/json')) {
          const data = (await res.json()) as { rules: FiscalRules; isCustom: boolean };
          if (data.isCustom) {
            setAllRules((prev) => mergeRules(prev, [data.rules]));
            setIsCustomRules(true);
            return;
          }
        }
      } catch {
        // Fallback navigateur
      }
      const savedCustom = readStorage<FiscalRules | null>(STORAGE_KEYS.customRules, null);
      if (savedCustom && Array.isArray(savedCustom.brackets)) {
        setAllRules((prev) => mergeRules(prev, [savedCustom]));
        setIsCustomRules(true);
      }
    })();
    void loadGovUpdates(false);
  }, []);

  const targetIncomeYear =
    household.incomeYearMode === 'auto'
      ? detectIncomeYearFromPayslips(payslips, 2026)
      : household.incomeYearMode;

  const activeBaseRule = useMemo(
    () => getRulesForIncomeYear(targetIncomeYear, allRules),
    [targetIncomeYear, allRules]
  );

  const effectiveRules = useMemo(
    () =>
      projectFiscalRulesForInflation(
        activeBaseRule,
        household.inflationProjectionPercent
      ),
    [activeBaseRule, household.inflationProjectionPercent]
  );

  const taxResult = useMemo(
    () => calculateFrenchIncomeTax(payslips, household, effectiveRules, allRules),
    [payslips, household, effectiveRules, allRules]
  );

  function handleSaveRealNotice(ref: RealTaxNoticeReference) {
    setRealNotices((prev) => ({ ...prev, [ref.incomeYear]: ref }));
  }

  function handleDeleteRealNotice(year: number) {
    setRealNotices((prev) => {
      const next = { ...prev };
      delete next[year];
      return next;
    });
  }

  function handleApplyTaxNotice(notice: ParsedTaxNotice) {
    if (notice.perCeilingD1) {
      setHousehold((prev) => ({
        ...prev,
        perAvailableCeiling: notice.perCeilingD1 ?? prev.perAvailableCeiling,
      }));
    }
    const yr = notice.incomeYear ?? taxResult.detectedIncomeYear - 1;
    if (
      notice.impotNetReel !== null ||
      notice.soldeReel !== null ||
      notice.rfr !== null ||
      notice.revenuImposable !== null
    ) {
      handleSaveRealNotice({
        incomeYear: yr,
        revenuImposableReel: notice.revenuImposable,
        rfrReel: notice.rfr,
        impotNetReel: notice.impotNetReel,
        pasPreleveReel: notice.pasPreleveReel,
        soldeReel: notice.soldeReel,
        partsReelles: notice.parts,
        source: 'pdf',
        updatedAt: new Date().toISOString(),
      });
    }
  }

  function handleLoadDemoWithConfirm() {
    const existingForYear = payslips.filter((p) => p.year === targetIncomeYear);
    if (
      existingForYear.length > 0 &&
      !window.confirm(
        `Vous avez déjà ${existingForYear.length} fiche(s) pour ${targetIncomeYear}. Les remplacer par l’exemple de démonstration ${targetIncomeYear} ? (Les autres années sont conservées.)`
      )
    ) {
      return;
    }
    setPayslips((prev) => [
      ...prev.filter((p) => p.year !== targetIncomeYear),
      ...createDemoPayslips(targetIncomeYear),
    ]);
  }

  function handleSaveCurrentYearSnapshot() {
    const snap: YearSnapshot = {
      incomeYear: taxResult.detectedIncomeYear,
      savedAt: new Date().toISOString(),
      parts: taxResult.parts,
      revenuNetImposable: taxResult.revenuNetImposable,
      tmi: taxResult.tmi,
      tauxMoyenImposition: taxResult.tauxMoyenImposition,
      impotNetTotal: taxResult.impotNetTotal,
      totalPasAlreadyPaid: taxResult.totalPasAlreadyPaid,
      soldeAPayer: taxResult.soldeAPayer,
    };
    setYearSnapshots((prev) => ({ ...prev, [snap.incomeYear]: snap }));
  }

  function handleDeleteYearSnapshot(year: number) {
    setYearSnapshots((prev) => {
      const next = { ...prev };
      delete next[year];
      return next;
    });
  }

  function handleExportJson() {
    const payload = {
      exportedAt: new Date().toISOString(),
      fiscalRules: effectiveRules.label,
      household,
      payslips,
      summary: {
        impotNetTotal: taxResult.impotNetTotal,
        totalPasAlreadyPaid: taxResult.totalPasAlreadyPaid,
        januaryAdvanceReceived: taxResult.januaryAdvanceReceived,
        soldeAPayer: taxResult.soldeAPayer,
        tmi: taxResult.tmi,
        tauxMoyenImposition: taxResult.tauxMoyenImposition,
        declarationBoxes: taxResult.declarationBoxes,
      },
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `recap-impots-2042-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  async function handleSaveCustomRules(rules: FiscalRules) {
    try {
      const res = await fetch('/api/fiscal-rules', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(rules),
      });
      if (res.ok && res.headers.get('content-type')?.includes('application/json')) {
        const data = (await res.json()) as { rules: FiscalRules; isCustom: boolean };
        setAllRules((prev) => mergeRules(prev, [data.rules]));
        setIsCustomRules(data.isCustom);
        return;
      }
    } catch {
      // Fallback navigateur
    }
    const target = ephemeralMode ? sessionStorage : localStorage;
    target.setItem(STORAGE_KEYS.customRules, JSON.stringify(rules));
    setAllRules((prev) => mergeRules(prev, [rules]));
    setIsCustomRules(true);
  }

  async function handleResetRules() {
    try {
      await fetch('/api/fiscal-rules', { method: 'DELETE' });
    } catch {
      // Fallback navigateur
    }
    localStorage.removeItem(STORAGE_KEYS.customRules);
    sessionStorage.removeItem(STORAGE_KEYS.customRules);
    setAllRules(EMBEDDED_RULES);
    setIsCustomRules(false);
  }

  const taxNewsCount = govUpdates?.items.filter((i) => i.isTaxRelevant).length ?? 0;

  return (
    <>
      <a className="skip-link" href="#main-content">
        Aller au contenu principal
      </a>
      <div className="disclaimer-bar">
        Outil indépendant et non officiel, sans lien avec l’administration fiscale (DGFiP) •
        Traitement 100 % local dans votre navigateur
      </div>
      <header className="app-header">
        <div className="header-inner">
          <div className="brand">
            <div className="brand-badge" aria-hidden="true">
              IR
            </div>
            <div>
              <h1 className="brand-title">CalculIR</h1>
              <p className="brand-subtitle">
                Simulateur indépendant d’impôt sur le revenu • Fiches de paie • Aide 2042
              </p>
            </div>
          </div>

          <div className="header-actions">
            <select
              aria-label="Choisir l’année fiscale active"
              className="select"
              style={{
                width: 'auto',
                padding: '0.32rem 0.65rem',
                fontSize: '0.8rem',
                fontWeight: 700,
              }}
              value={String(targetIncomeYear)}
              onChange={(e) =>
                setHousehold((prev) => ({
                  ...prev,
                  incomeYearMode: Number(e.target.value),
                }))
              }
            >
              {allRules
                .slice()
                .sort((a, b) => b.incomeYear - a.incomeYear)
                .map((r) => (
                  <option key={r.incomeYear} value={r.incomeYear}>
                    Revenus {r.incomeYear} → Impôts {r.declarationYear}
                    {r.incomeYear === 2025 ? ' (N−1)' : ''}
                  </option>
                ))}
            </select>
            <span
              className={`pill ${
                effectiveRules.status === 'officiel' ? 'pill-success' : 'pill-warning'
              }`}
            >
              {effectiveRules.status === 'officiel' ? 'Barème officiel' : 'Barème provisoire'}
            </span>
            {ephemeralMode && (
              <span className="pill" title="Aucune donnée enregistrée après fermeture">
                <Lock size={13} /> Mode privé
              </span>
            )}
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => setLegalOpen(true)}
            >
              <Shield size={14} /> Confidentialité
            </button>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => setTheme((t) => (t === 'light' ? 'dark' : 'light'))}
              aria-label="Basculer le thème clair ou sombre"
            >
              {theme === 'light' ? <Moon size={15} /> : <Sun size={15} />}
              {theme === 'light' ? 'Sombre' : 'Clair'}
            </button>
          </div>
        </div>

        <nav className="nav-tabs" role="tablist" aria-label="Sections de l’application">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'dashboard'}
            className={`nav-tab ${activeTab === 'dashboard' ? 'active' : ''}`}
            onClick={() => setActiveTab('dashboard')}
          >
            <Calculator size={16} /> Calcul &amp; Solde
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'payslips'}
            className={`nav-tab ${activeTab === 'payslips' ? 'active' : ''}`}
            onClick={() => setActiveTab('payslips')}
          >
            <FileSpreadsheet size={16} /> Fiches de paie (
            {payslips.filter((p) => p.year === targetIncomeYear).length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'salary'}
            className={`nav-tab ${activeTab === 'salary' ? 'active' : ''}`}
            onClick={() => setActiveTab('salary')}
          >
            <ArrowLeftRight size={16} /> Brut ↔ Net
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'foyer'}
            className={`nav-tab ${activeTab === 'foyer' ? 'active' : ''}`}
            onClick={() => setActiveTab('foyer')}
          >
            <SlidersHorizontal size={16} /> Foyer, Revenus &amp; Crédits
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'declaration'}
            className={`nav-tab ${activeTab === 'declaration' ? 'active' : ''}`}
            onClick={() => setActiveTab('declaration')}
          >
            <ClipboardCheck size={16} /> Aide Déclaration 2042
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'updates'}
            className={`nav-tab ${activeTab === 'updates' ? 'active' : ''}`}
            onClick={() => setActiveTab('updates')}
          >
            <Landmark size={16} /> Actualités &amp; Barèmes
            {taxNewsCount > 0 && (
              <span
                className="pill pill-success"
                style={{ padding: '0.1rem 0.45rem', fontSize: '0.72rem' }}
              >
                {taxNewsCount}
              </span>
            )}
          </button>
        </nav>
      </header>

      <main id="main-content" className="main-container">
        {activeTab === 'dashboard' && (
          <TaxDashboard
            result={taxResult}
            payslips={payslips}
            household={household}
            hasPayslips={payslips.some((p) => p.year === targetIncomeYear)}
            yearSnapshots={yearSnapshots}
            realNotices={realNotices}
            onSaveYearSnapshot={handleSaveCurrentYearSnapshot}
            onDeleteYearSnapshot={handleDeleteYearSnapshot}
            onSaveRealNotice={handleSaveRealNotice}
            onDeleteRealNotice={handleDeleteRealNotice}
            onApplyTaxNotice={handleApplyTaxNotice}
            onGoToPayslips={() => setActiveTab('payslips')}
            onLoadDemo={handleLoadDemoWithConfirm}
          />
        )}

        {activeTab === 'payslips' && (
          <PayslipManager
            payslips={payslips}
            activeIncomeYear={targetIncomeYear}
            isCouple={household.maritalStatus === 'married_pacs'}
            projectionMode={household.projectionMode}
            onProjectionModeChange={(projectionMode) =>
              setHousehold((prev) => ({ ...prev, projectionMode }))
            }
            onAddPayslips={(entries, replaceIds) =>
              setPayslips((prev) => {
                const filtered =
                  replaceIds && replaceIds.length > 0
                    ? prev.filter((p) => !replaceIds.includes(p.id))
                    : prev;
                return [...filtered, ...entries];
              })
            }
            onUpdatePayslip={(id, patch) =>
              setPayslips((prev) =>
                prev.map((p) => (p.id === id ? { ...p, ...patch } : p))
              )
            }
            onDeletePayslip={(id) =>
              setPayslips((prev) => prev.filter((p) => p.id !== id))
            }
            onClearAll={() => {
              if (
                window.confirm(
                  `Effacer uniquement les fiches de l’année ${targetIncomeYear} ? Les autres années seront conservées.`
                )
              ) {
                setPayslips((prev) => prev.filter((p) => p.year !== targetIncomeYear));
              }
            }}
            onLoadDemo={handleLoadDemoWithConfirm}
            onApplyTaxNotice={handleApplyTaxNotice}
            onSwitchYear={(year) =>
              setHousehold((prev) => ({ ...prev, incomeYearMode: year }))
            }
          />
        )}

        {activeTab === 'salary' && (
          <SalarySimulator
            household={household}
            rules={effectiveRules}
            activeIncomeYear={targetIncomeYear}
            onInjectIntoPayslips={(entries) => {
              const existingForYear = payslips.filter((p) => p.year === targetIncomeYear);
              if (
                existingForYear.length > 0 &&
                !window.confirm(
                  `Remplacer vos ${existingForYear.length} fiche(s) de ${targetIncomeYear} par cette simulation (12 mois) ? Les autres années sont conservées.`
                )
              ) {
                return;
              }
              setPayslips((prev) => [
                ...prev.filter((p) => p.year !== targetIncomeYear),
                ...entries,
              ]);
              setActiveTab('dashboard');
            }}
          />
        )}

        {activeTab === 'foyer' && (
          <FoyerConfig
            household={household}
            result={taxResult}
            availableYears={allRules.map((r) => r.incomeYear)}
            onChange={(patch) => setHousehold((prev) => ({ ...prev, ...patch }))}
          />
        )}

        {activeTab === 'declaration' && (
          <DeclarationAssistant
            result={taxResult}
            checkedSteps={checkedSteps}
            onToggleStep={(id) =>
              setCheckedSteps((prev) => ({ ...prev, [id]: !prev[id] }))
            }
            onExportJson={handleExportJson}
          />
        )}

        {activeTab === 'updates' && (
          <GovUpdatesPanel
            updates={govUpdates}
            loading={loadingUpdates}
            refreshStatus={refreshStatus}
            onRefresh={() => void loadGovUpdates(true)}
            fiscalRules={activeBaseRule}
            allRules={allRules}
            isCustomRules={isCustomRules}
            onSaveCustomRules={handleSaveCustomRules}
            onResetRules={handleResetRules}
          />
        )}
      </main>

      <footer className="app-footer">
        <strong>CalculIR</strong> — Simulateur indépendant et non officiel (sans lien avec la
        DGFiP). Traitement 100 % local.{' '}
        <button
          type="button"
          className="btn btn-sm"
          style={{ marginLeft: '0.5rem' }}
          onClick={() => setLegalOpen(true)}
        >
          Mentions légales, RGPD &amp; effacer mes données
        </button>
      </footer>

      <LegalPrivacyModal
        open={legalOpen}
        ephemeralMode={ephemeralMode}
        onToggleEphemeral={handleToggleEphemeral}
        onWipeAllData={handleWipeAllData}
        onClose={() => setLegalOpen(false)}
      />
    </>
  );
};
