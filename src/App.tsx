import React, { useEffect, useMemo, useState } from 'react';
import {
  Calculator,
  ClipboardCheck,
  FileSpreadsheet,
  Landmark,
  Moon,
  SlidersHorizontal,
  Sun,
} from 'lucide-react';
import {
  OFFICIAL_FISCAL_RULES_2026,
  projectFiscalRulesForInflation,
  type FiscalRules,
} from '../shared/fiscalRules';
import {
  calculateFrenchIncomeTax,
  type PayslipEntry,
  type TaxHouseholdInput,
} from '../shared/taxEngine';
import { TaxDashboard } from './components/TaxDashboard';
import { PayslipManager } from './components/PayslipManager';
import { FoyerConfig } from './components/FoyerConfig';
import { DeclarationAssistant } from './components/DeclarationAssistant';
import {
  GovUpdatesPanel,
  type GovUpdatesResponse,
} from './components/GovUpdatesPanel';
import { createDemoPayslips, DEFAULT_HOUSEHOLD } from './utils/format';

type TabId = 'dashboard' | 'payslips' | 'foyer' | 'declaration' | 'updates';

const STORAGE_KEYS = {
  payslips: 'impots_fr_payslips_v1',
  household: 'impots_fr_household_v1',
  checklist: 'impots_fr_checklist_v1',
  theme: 'impots_fr_theme_v1',
  customRules: 'impots_fr_custom_rules_v1',
};

function readStorage<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export const App: React.FC = () => {
  const [activeTab, setActiveTab] = useState<TabId>('dashboard');
  const [theme, setTheme] = useState<'light' | 'dark'>(() =>
    readStorage<'light' | 'dark'>(
      STORAGE_KEYS.theme,
      window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
    )
  );

  const [payslips, setPayslips] = useState<PayslipEntry[]>(() =>
    readStorage<PayslipEntry[]>(STORAGE_KEYS.payslips, [])
  );
  const [household, setHousehold] = useState<TaxHouseholdInput>(() => ({
    ...DEFAULT_HOUSEHOLD,
    ...readStorage<Partial<TaxHouseholdInput>>(STORAGE_KEYS.household, {}),
  }));
  const [checkedSteps, setCheckedSteps] = useState<Record<string, boolean>>(() =>
    readStorage<Record<string, boolean>>(STORAGE_KEYS.checklist, {})
  );

  const [baseFiscalRules, setBaseFiscalRules] = useState<FiscalRules>(
    OFFICIAL_FISCAL_RULES_2026
  );
  const [isCustomRules, setIsCustomRules] = useState(false);

  const [govUpdates, setGovUpdates] = useState<GovUpdatesResponse | null>(null);
  const [loadingUpdates, setLoadingUpdates] = useState(false);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem(STORAGE_KEYS.theme, JSON.stringify(theme));
  }, [theme]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.payslips, JSON.stringify(payslips));
  }, [payslips]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.household, JSON.stringify(household));
  }, [household]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.checklist, JSON.stringify(checkedSteps));
  }, [checkedSteps]);

  async function loadGovUpdates(force = false) {
    setLoadingUpdates(true);
    try {
      const res = await fetch(`/api/gov-updates${force ? '?refresh=true' : ''}`);
      if (res.ok && res.headers.get('content-type')?.includes('application/json')) {
        const data = (await res.json()) as GovUpdatesResponse;
        setGovUpdates(data);
        return;
      }
    } catch {
      // Mode statique (GitHub Pages)
    }

    try {
      const staticRes = await fetch(`./gov-updates.json?t=${Date.now()}`);
      if (staticRes.ok) {
        const data = (await staticRes.json()) as GovUpdatesResponse;
        setGovUpdates(data);
      }
    } catch {
      // Silencieux
    } finally {
      setLoadingUpdates(false);
    }
  }

  useEffect(() => {
    void (async () => {
      try {
        const res = await fetch('/api/fiscal-rules');
        if (res.ok && res.headers.get('content-type')?.includes('application/json')) {
          const data = (await res.json()) as { rules: FiscalRules; isCustom: boolean };
          setBaseFiscalRules(data.rules);
          setIsCustomRules(data.isCustom);
          return;
        }
      } catch {
        // Fallback localStorage / officiel embarqué
      }
      const savedCustom = readStorage<FiscalRules | null>(STORAGE_KEYS.customRules, null);
      if (savedCustom && Array.isArray(savedCustom.brackets)) {
        setBaseFiscalRules(savedCustom);
        setIsCustomRules(true);
      }
    })();
    void loadGovUpdates(false);
  }, []);

  const effectiveRules = useMemo(
    () =>
      projectFiscalRulesForInflation(
        baseFiscalRules,
        household.inflationProjectionPercent
      ),
    [baseFiscalRules, household.inflationProjectionPercent]
  );

  const taxResult = useMemo(
    () => calculateFrenchIncomeTax(payslips, household, effectiveRules),
    [payslips, household, effectiveRules]
  );

  function handleExportJson() {
    const payload = {
      exportedAt: new Date().toISOString(),
      fiscalRules: effectiveRules.label,
      household,
      payslips,
      summary: {
        impotNetTotal: taxResult.impotNetTotal,
        totalPasAlreadyPaid: taxResult.totalPasAlreadyPaid,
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
        setBaseFiscalRules(data.rules);
        setIsCustomRules(data.isCustom);
        return;
      }
    } catch {
      // Fallback navigateur (GitHub Pages)
    }
    localStorage.setItem(STORAGE_KEYS.customRules, JSON.stringify(rules));
    setBaseFiscalRules(rules);
    setIsCustomRules(true);
  }

  async function handleResetRules() {
    try {
      const res = await fetch('/api/fiscal-rules', { method: 'DELETE' });
      if (res.ok && res.headers.get('content-type')?.includes('application/json')) {
        const data = (await res.json()) as { rules: FiscalRules; isCustom: boolean };
        setBaseFiscalRules(data.rules);
        setIsCustomRules(data.isCustom);
        return;
      }
    } catch {
      // Fallback navigateur
    }
    localStorage.removeItem(STORAGE_KEYS.customRules);
    setBaseFiscalRules(OFFICIAL_FISCAL_RULES_2026);
    setIsCustomRules(false);
  }

  const taxNewsCount =
    govUpdates?.items.filter((i) => i.isTaxRelevant).length ?? 0;

  return (
    <>
      <div className="tricolor-bar" aria-hidden="true" />
      <header className="app-header">
        <div className="header-inner">
          <div className="brand">
            <div className="brand-badge" aria-hidden="true">
              IR
            </div>
            <div>
              <h1 className="brand-title">ImpôtsFrance</h1>
              <p className="brand-subtitle">
                Calculateur légal (CGI / LF 2026) • Fiches de paie • Aide 2042 à jour
              </p>
            </div>
          </div>

          <div className="header-actions">
            <span className="pill">
              Barème {effectiveRules.declarationYear}
              {household.inflationProjectionPercent > 0
                ? ` (+${household.inflationProjectionPercent.toFixed(1)} %)`
                : ''}
            </span>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => setTheme((t) => (t === 'light' ? 'dark' : 'light'))}
              aria-label="Basculer le thème clair/sombre"
            >
              {theme === 'light' ? <Moon size={15} /> : <Sun size={15} />}
              {theme === 'light' ? 'Sombre' : 'Clair'}
            </button>
          </div>
        </div>

        <nav className="nav-tabs" aria-label="Sections de l'application">
          <button
            type="button"
            className={`nav-tab ${activeTab === 'dashboard' ? 'active' : ''}`}
            onClick={() => setActiveTab('dashboard')}
          >
            <Calculator size={16} /> Calcul &amp; Solde N+1
          </button>
          <button
            type="button"
            className={`nav-tab ${activeTab === 'payslips' ? 'active' : ''}`}
            onClick={() => setActiveTab('payslips')}
          >
            <FileSpreadsheet size={16} /> Fiches de paie ({payslips.length})
          </button>
          <button
            type="button"
            className={`nav-tab ${activeTab === 'foyer' ? 'active' : ''}`}
            onClick={() => setActiveTab('foyer')}
          >
            <SlidersHorizontal size={16} /> Foyer, Frais &amp; Crédits
          </button>
          <button
            type="button"
            className={`nav-tab ${activeTab === 'declaration' ? 'active' : ''}`}
            onClick={() => setActiveTab('declaration')}
          >
            <ClipboardCheck size={16} /> Aide Déclaration 2042
          </button>
          <button
            type="button"
            className={`nav-tab ${activeTab === 'updates' ? 'active' : ''}`}
            onClick={() => setActiveTab('updates')}
          >
            <Landmark size={16} /> Nouveautés Gouvernement
            {taxNewsCount > 0 && (
              <span className="pill pill-success" style={{ padding: '0.1rem 0.45rem', fontSize: '0.72rem' }}>
                {taxNewsCount}
              </span>
            )}
          </button>
        </nav>
      </header>

      <main className="main-container">
        {activeTab === 'dashboard' && (
          <TaxDashboard
            result={taxResult}
            hasPayslips={payslips.length > 0}
            onGoToPayslips={() => setActiveTab('payslips')}
            onLoadDemo={() => setPayslips(createDemoPayslips(2026))}
          />
        )}

        {activeTab === 'payslips' && (
          <PayslipManager
            payslips={payslips}
            isCouple={household.maritalStatus === 'married_pacs'}
            projectionMode={household.projectionMode}
            onProjectionModeChange={(projectionMode) =>
              setHousehold((prev) => ({ ...prev, projectionMode }))
            }
            onAddPayslips={(entries) => setPayslips((prev) => [...prev, ...entries])}
            onUpdatePayslip={(id, patch) =>
              setPayslips((prev) =>
                prev.map((p) => (p.id === id ? { ...p, ...patch } : p))
              )
            }
            onDeletePayslip={(id) =>
              setPayslips((prev) => prev.filter((p) => p.id !== id))
            }
            onClearAll={() => setPayslips([])}
            onLoadDemo={() => setPayslips(createDemoPayslips(2026))}
          />
        )}

        {activeTab === 'foyer' && (
          <FoyerConfig
            household={household}
            result={taxResult}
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
            onRefresh={() => void loadGovUpdates(true)}
            fiscalRules={baseFiscalRules}
            isCustomRules={isCustomRules}
            onSaveCustomRules={handleSaveCustomRules}
            onResetRules={handleResetRules}
          />
        )}
      </main>

      <footer className="app-footer">
        <strong>ImpôtsFrance</strong> — Traitement 100 % local et confidentiel. Outil d’aide au
        calcul et à la déclaration conforme au Code Général des Impôts (Loi de Finances 2026) ;
        seul l’avis d’imposition émis par la DGFiP (impots.gouv.fr) fait foi.
      </footer>
    </>
  );
};
