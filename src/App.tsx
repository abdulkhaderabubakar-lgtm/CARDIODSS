import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { auth, subscribeToCloudCases } from './firebase.ts';
import { PRESET_PROFILES, predictPatientRisk } from './ml/riskModel.ts';
import type {
  CloudPatientCase,
  GuidelineResponse,
  PatientFeatures,
  RetrievedGuideline,
  SavedPatientCase,
} from './types/clinical.ts';
import { PatientSidebar } from './components/PatientSidebar.tsx';
import { RiskOverviewCard } from './components/RiskOverviewCard.tsx';
import { ShapAttributionChart } from './components/ShapAttributionChart.tsx';
import { GuidelineAssistantPanel } from './components/GuidelineAssistantPanel.tsx';
import { CloudCaseNotesPanel } from './components/CloudCaseNotesPanel.tsx';
import { WhatIfSimulatorView } from './components/WhatIfSimulatorView.tsx';
import { ModelBenchmarksView } from './components/ModelBenchmarksView.tsx';
import { GuidelineCorpusView } from './components/GuidelineCorpusView.tsx';
import { BatchTriageView } from './components/BatchTriageView.tsx';
import { VisitReportModal } from './components/VisitReportModal.tsx';

type ActiveTab = 'predictor' | 'batch' | 'simulator' | 'benchmarks' | 'corpus';

const STORAGE_KEY = 'cardiodss_saved_cases_v1';

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('predictor');
  const [selectedPresetId, setSelectedPresetId] = useState<string>(PRESET_PROFILES[0].id);
  const [patient, setPatient] = useState<PatientFeatures>({ ...PRESET_PROFILES[0].patient });

  const [savedCases, setSavedCases] = useState<SavedPatientCase[]>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      return raw ? (JSON.parse(raw) as SavedPatientCase[]) : [];
    } catch {
      return [];
    }
  });

  const [guidelineData, setGuidelineData] = useState<GuidelineResponse | null>(null);
  const [isLoadingGuidelines, setIsLoadingGuidelines] = useState(false);
  const [guidelineError, setGuidelineError] = useState<string | null>(null);
  const [isReportOpen, setIsReportOpen] = useState(false);

  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [cloudCases, setCloudCases] = useState<CloudPatientCase[]>([]);
  const [cloudError, setCloudError] = useState<string | null>(null);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      setAuthReady(true);
      if (!currentUser) {
        setCloudCases([]);
      }
    });
    return unsub;
  }, []);

  useEffect(() => {
    if (!authReady || !user?.uid) return;
    setCloudError(null);
    const unsub = subscribeToCloudCases(
      user.uid,
      (cases) => setCloudCases(cases),
      (err) => setCloudError(err.message)
    );
    return unsub;
  }, [authReady, user?.uid]);

  const prediction = useMemo(() => predictPatientRisk(patient), [patient]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(savedCases));
    } catch {
      // Ignore storage quota errors
    }
  }, [savedCases]);

  const fetchGuidelinesForPatient = useCallback(
    async (targetPatient: PatientFeatures) => {
      const pred = predictPatientRisk(targetPatient);
      setIsLoadingGuidelines(true);
      setGuidelineError(null);
      try {
        const patientSummary = [
          `${targetPatient.age}yo ${targetPatient.male ? 'male' : 'female'}`,
          `SBP ${Math.round(targetPatient.sysBP)}/${Math.round(targetPatient.diaBP)} mmHg`,
          `Total Chol ${Math.round(targetPatient.totChol)} mg/dL`,
          `Glucose ${Math.round(targetPatient.glucose)} mg/dL`,
          `BMI ${targetPatient.BMI.toFixed(1)}`,
          targetPatient.currentSmoker ? `Smoker (${targetPatient.cigsPerDay} cigs/day)` : 'Non-smoker',
          targetPatient.diabetes ? 'Diabetes history' : null,
          targetPatient.prevalentStroke ? 'Prior stroke history' : null,
        ]
          .filter(Boolean)
          .join(', ');

        const res = await fetch('/api/guidelines/query', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            riskTier: pred.riskTier,
            riskProb: pred.probability,
            topDrivers: pred.topDriversText,
            patientSummary,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || 'Failed to synthesize clinical guidelines.');
        }
        setGuidelineData(data as GuidelineResponse);
      } catch (err: unknown) {
        setGuidelineError(
          err instanceof Error ? err.message : 'Unable to retrieve clinical guidelines.'
        );
      } finally {
        setIsLoadingGuidelines(false);
      }
    },
    []
  );

  // Initial guideline synthesis on first load for the default High-Risk Sample
  useEffect(() => {
    fetchGuidelinesForPatient(PRESET_PROFILES[0].patient);
  }, [fetchGuidelinesForPatient]);

  const handleSelectPreset = (presetId: string) => {
    const found = PRESET_PROFILES.find((p) => p.id === presetId);
    if (!found) return;
    setSelectedPresetId(found.id);
    const nextPatient = { ...found.patient };
    setPatient(nextPatient);
    fetchGuidelinesForPatient(nextPatient);
  };

  const handleChangeField = <K extends keyof PatientFeatures>(
    field: K,
    value: PatientFeatures[K]
  ) => {
    setSelectedPresetId('custom');
    setPatient((prev) => ({ ...prev, [field]: value }));
  };

  const handleReset = () => {
    const base = PRESET_PROFILES.find((p) => p.id === selectedPresetId) ?? PRESET_PROFILES[0];
    setSelectedPresetId(base.id);
    const nextPatient = { ...base.patient };
    setPatient(nextPatient);
    fetchGuidelinesForPatient(nextPatient);
  };

  const handleSaveCase = () => {
    const label = `${patient.age}${patient.male ? 'M' : 'F'} · SBP ${Math.round(patient.sysBP)}`;
    const newCase: SavedPatientCase = {
      id: `case-${Date.now()}`,
      name: label,
      savedAt: new Date().toISOString(),
      patient: { ...patient },
      probability: prediction.probability,
      riskTier: prediction.riskTier,
    };
    setSavedCases((prev) => [newCase, ...prev].slice(0, 8));
  };

  const handleLoadSavedCase = (saved: SavedPatientCase) => {
    setSelectedPresetId('custom');
    setPatient({ ...saved.patient });
    fetchGuidelinesForPatient(saved.patient);
  };

  const handleDeleteSavedCase = (id: string) => {
    setSavedCases((prev) => prev.filter((c) => c.id !== id));
  };

  const handleAskFollowUp = async (
    question: string
  ): Promise<{ answer: string; citations: RetrievedGuideline[] }> => {
    const res = await fetch('/api/guidelines/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        question,
        riskTier: prediction.riskTier,
        riskProb: prediction.probability,
        topDrivers: prediction.topDriversText,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || 'Failed to answer follow-up question.');
    }
    return data as { answer: string; citations: RetrievedGuideline[] };
  };

  const navItems: Array<{ id: ActiveTab; label: string }> = [
    { id: 'predictor', label: 'Risk Predictor' },
    { id: 'batch', label: 'Batch Triage' },
    { id: 'simulator', label: 'What-If Simulator' },
    { id: 'benchmarks', label: 'Model Benchmarks' },
    { id: 'corpus', label: 'Guideline Corpus' },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-[#F8FAFC] text-slate-900">
      {/* Top Bar Contract: Zone 1 Wordmark, Zone 2 Nav Links, Zone 3 Single Primary Action */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-30 print:hidden">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-8">
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              setActiveTab('predictor');
            }}
            className="text-lg font-display font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
          >
            CardioDSS
          </a>

          <nav className="flex items-center gap-5 sm:gap-7 overflow-x-auto" aria-label="Primary">
            {navItems.map((item) => {
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`relative py-4 text-xs sm:text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                    isActive
                      ? 'text-slate-900'
                      : 'text-slate-500 hover:text-slate-900'
                  }`}
                >
                  {item.label}
                  {isActive && (
                    <span className="absolute inset-x-0 bottom-0 h-0.5 bg-sky-600" />
                  )}
                </button>
              );
            })}
          </nav>

          <div className="shrink-0">
            <button
              type="button"
              onClick={() => {
                setActiveTab('predictor');
                fetchGuidelinesForPatient(patient);
              }}
              disabled={isLoadingGuidelines}
              className="px-4 py-2 text-xs font-semibold text-white bg-sky-600 hover:bg-sky-700 disabled:bg-sky-400 rounded-md transition-colors whitespace-nowrap shrink-0"
            >
              {isLoadingGuidelines ? 'Evaluating...' : 'Evaluate Patient'}
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className={`flex-1 max-w-[1440px] w-full mx-auto px-4 sm:px-6 py-5 space-y-5 ${isReportOpen ? 'print:hidden' : ''}`}>
        {/* Clean Clinical Prototype Disclaimer */}
        <div className="bg-white border border-slate-200 rounded-md px-4 py-2.5 text-xs text-slate-600 flex flex-wrap items-center justify-between gap-2">
          <span>
            <strong className="font-semibold text-slate-800">Educational &amp; Research Prototype:</strong>{' '}
            Not validated as a medical device and not intended for clinical diagnosis or treatment decisions.
          </span>
          <span className="font-mono text-[11px] text-slate-500">
            Framingham 10-Yr CHD Model · ACC/AHA &amp; WHO HEARTS Corpus
          </span>
        </div>

        {activeTab === 'predictor' && (
          <div className="flex flex-col lg:flex-row items-start gap-5">
            <PatientSidebar
              patient={patient}
              selectedPresetId={selectedPresetId}
              savedCases={savedCases}
              isEvaluating={isLoadingGuidelines}
              onSelectPreset={handleSelectPreset}
              onLoadSavedCase={handleLoadSavedCase}
              onSaveCase={handleSaveCase}
              onDeleteSavedCase={handleDeleteSavedCase}
              onChangeField={handleChangeField}
              onReset={handleReset}
              onEvaluate={() => fetchGuidelinesForPatient(patient)}
            />

            <div className="flex-1 min-w-0 w-full space-y-5">
              <RiskOverviewCard
                prediction={prediction}
                onOpenSimulator={() => setActiveTab('simulator')}
                onOpenReport={() => setIsReportOpen(true)}
              />
              <ShapAttributionChart prediction={prediction} />
              <GuidelineAssistantPanel
                guidelineData={guidelineData}
                isLoading={isLoadingGuidelines}
                error={guidelineError}
                onRefresh={() => fetchGuidelinesForPatient(patient)}
                onAskFollowUp={handleAskFollowUp}
              />
              <CloudCaseNotesPanel
                authReady={authReady}
                user={user}
                cloudCases={cloudCases}
                cloudError={cloudError}
                activePatient={patient}
                activePrediction={prediction}
                onLoadCase={(loadedPatient) => {
                  setSelectedPresetId('custom');
                  setPatient({ ...loadedPatient });
                  fetchGuidelinesForPatient(loadedPatient);
                }}
              />
            </div>
          </div>
        )}

        {activeTab === 'batch' && (
          <BatchTriageView
            onInspectPatient={(target) => {
              setSelectedPresetId('custom');
              setPatient({ ...target });
              setActiveTab('predictor');
              fetchGuidelinesForPatient(target);
            }}
          />
        )}

        {activeTab === 'simulator' && (
          <WhatIfSimulatorView
            basePatient={patient}
            onApplyToPatient={(updated) => {
              setSelectedPresetId('custom');
              setPatient(updated);
              setActiveTab('predictor');
              fetchGuidelinesForPatient(updated);
            }}
          />
        )}

        {activeTab === 'benchmarks' && <ModelBenchmarksView />}

        {activeTab === 'corpus' && <GuidelineCorpusView />}
      </main>

      <VisitReportModal
        isOpen={isReportOpen}
        patient={patient}
        prediction={prediction}
        guidelineData={guidelineData}
        onClose={() => setIsReportOpen(false)}
      />

      <footer className="border-t border-slate-200 bg-white mt-8 print:hidden">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-4 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
          <span>CardioDSS · Cardiovascular Risk Predictor &amp; Guideline Assistant</span>
          <span>Framingham Cohort Features · Explainable Feature Attribution · Grounded RAG</span>
        </div>
      </footer>
    </div>
  );
}
