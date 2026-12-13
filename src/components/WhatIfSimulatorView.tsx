import React, { useMemo, useState } from 'react';
import { ArrowRight, Check, RotateCcw } from 'lucide-react';
import type { PatientFeatures } from '../types/clinical.ts';
import { predictPatientRisk } from '../ml/riskModel.ts';

interface WhatIfSimulatorViewProps {
  basePatient: PatientFeatures;
  onApplyToPatient: (updated: PatientFeatures) => void;
}

export function WhatIfSimulatorView({
  basePatient,
  onApplyToPatient,
}: WhatIfSimulatorViewProps) {
  const [simPatient, setSimPatient] = useState<PatientFeatures>({ ...basePatient });
  const [appliedNotice, setAppliedNotice] = useState(false);

  const basePred = useMemo(() => predictPatientRisk(basePatient), [basePatient]);
  const simPred = useMemo(() => predictPatientRisk(simPatient), [simPatient]);

  const absReductionPct = (basePred.probability - simPred.probability) * 100;
  const relReductionPct =
    basePred.probability > 0 ? (absReductionPct / (basePred.probability * 100)) * 100 : 0;
  const nnt = absReductionPct > 0.2 ? Math.round(100 / absReductionPct) : null;

  const applyInterventionPreset = (mode: 'smoking' | 'bp' | 'lipids' | 'comprehensive' | 'reset') => {
    setAppliedNotice(false);
    if (mode === 'reset') {
      setSimPatient({ ...basePatient });
      return;
    }
    setSimPatient((prev) => {
      const next = { ...prev };
      if (mode === 'smoking' || mode === 'comprehensive') {
        next.currentSmoker = 0;
        next.cigsPerDay = 0;
      }
      if (mode === 'bp' || mode === 'comprehensive') {
        next.sysBP = Math.min(next.sysBP, 124);
        next.diaBP = Math.min(next.diaBP, 78);
      }
      if (mode === 'lipids' || mode === 'comprehensive') {
        next.totChol = Math.min(next.totChol, 185);
      }
      if (mode === 'comprehensive') {
        next.BMI = Math.min(next.BMI, 25.0);
        next.glucose = Math.min(next.glucose, 98);
      }
      return next;
    });
  };

  const handleApplyToMain = () => {
    onApplyToPatient(simPatient);
    setAppliedNotice(true);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white border border-slate-200 rounded-lg p-5">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">
              Modifiable Risk Factor Counterfactual Simulator
            </h2>
            <p className="text-xs text-slate-500 mt-1">
              Test how clinical interventions (smoking cessation, blood pressure control, lipid lowering, glycemic &amp; weight targets) shift 10-year CHD risk.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => applyInterventionPreset('reset')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200/80 rounded-md transition-colors whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset to Baseline
            </button>
            <button
              type="button"
              onClick={handleApplyToMain}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-sky-600 hover:bg-sky-700 rounded-md transition-colors whitespace-nowrap"
            >
              {appliedNotice ? <Check className="w-3.5 h-3.5" /> : null}
              {appliedNotice ? 'Applied to Patient' : 'Apply to Active Patient'}
            </button>
          </div>
        </div>

        {/* Comparison Summary Strip */}
        <div className="mt-5 pt-5 border-t border-slate-200 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div>
            <div className="text-xs text-slate-500">Current 10-Year Risk</div>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="text-2xl font-mono font-bold tabular-nums text-slate-900">
                {(basePred.probability * 100).toFixed(1)}%
              </span>
              <span className="text-xs font-medium text-slate-600">{basePred.riskTier}</span>
            </div>
          </div>

          <div>
            <div className="text-xs text-slate-500">Projected Post-Intervention Risk</div>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="text-2xl font-mono font-bold tabular-nums text-sky-700">
                {(simPred.probability * 100).toFixed(1)}%
              </span>
              <span className="text-xs font-medium text-slate-600">{simPred.riskTier}</span>
            </div>
          </div>

          <div>
            <div className="text-xs text-slate-500">Absolute Risk Change</div>
            <div className="mt-1 flex items-baseline gap-2">
              <span
                className={`text-2xl font-mono font-bold tabular-nums ${
                  absReductionPct > 0.05
                    ? 'text-emerald-700'
                    : absReductionPct < -0.05
                      ? 'text-rose-700'
                      : 'text-slate-700'
                }`}
              >
                {absReductionPct > 0 ? '-' : absReductionPct < 0 ? '+' : ''}
                {Math.abs(absReductionPct).toFixed(1)}%
              </span>
              <span className="text-xs font-mono tabular-nums text-slate-500">
                ({relReductionPct >= 0 ? '-' : '+'}
                {Math.abs(relReductionPct).toFixed(0)}% relative)
              </span>
            </div>
          </div>

          <div>
            <div className="text-xs text-slate-500">Estimated 10-Year NNT</div>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="text-2xl font-mono font-bold tabular-nums text-slate-900">
                {nnt ? `${nnt}` : '—'}
              </span>
              <span className="text-xs text-slate-500">
                {nnt ? 'patients treated to prevent 1 event' : 'Adjust parameters'}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Quick Protocol Buttons & Modifiable Sliders */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-lg p-5 space-y-4">
          <h3 className="text-sm font-semibold text-slate-900">One-Click Clinical Scenarios</h3>
          <div className="space-y-2">
            {[
              {
                id: 'smoking' as const,
                title: 'Complete Tobacco Cessation',
                desc: 'Sets current smoker to No and cigarettes/day to 0.',
              },
              {
                id: 'bp' as const,
                title: 'ACC/AHA Blood Pressure Target (<125/78)',
                desc: 'Simulates antihypertensive + DASH sodium reduction.',
              },
              {
                id: 'lipids' as const,
                title: 'Statin & Diet Lipid Target (185 mg/dL)',
                desc: 'Simulates ~30% total cholesterol reduction.',
              },
              {
                id: 'comprehensive' as const,
                title: 'Comprehensive Guideline Care Bundle',
                desc: 'Combines cessation, BP <125/78, Chol 185, BMI <=25, Glucose <=98.',
              },
            ].map((sc) => (
              <button
                key={sc.id}
                type="button"
                onClick={() => applyInterventionPreset(sc.id)}
                className="w-full text-left p-3 border border-slate-200 hover:border-sky-400 hover:bg-sky-50/40 rounded-md transition-colors flex items-center justify-between gap-3"
              >
                <div>
                  <div className="text-xs font-semibold text-slate-900">{sc.title}</div>
                  <div className="text-[11px] text-slate-500 mt-0.5">{sc.desc}</div>
                </div>
                <ArrowRight className="w-4 h-4 text-slate-400 shrink-0" />
              </button>
            ))}
          </div>
        </div>

        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-lg p-5 space-y-4">
          <h3 className="text-sm font-semibold text-slate-900">Fine-Tune Modifiable Factors</h3>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-4">
            {/* Smoking */}
            <div className="sm:col-span-2 flex items-center justify-between pb-3 border-b border-slate-100">
              <div>
                <div className="text-xs font-medium text-slate-800">Smoking Cessation Status</div>
                <div className="text-[11px] text-slate-500">
                  Baseline: {basePatient.currentSmoker ? `${basePatient.cigsPerDay} cigs/day` : 'Non-smoker'}
                </div>
              </div>
              <div className="inline-flex items-center p-0.5 bg-slate-100 border border-slate-200 rounded-md">
                <button
                  type="button"
                  onClick={() => setSimPatient((p) => ({ ...p, currentSmoker: 0, cigsPerDay: 0 }))}
                  className={`px-3 py-1 text-xs font-medium rounded transition-colors ${
                    simPatient.currentSmoker === 0 ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                  }`}
                >
                  Non-Smoker
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setSimPatient((p) => ({
                      ...p,
                      currentSmoker: 1,
                      cigsPerDay: p.cigsPerDay || 10,
                    }))
                  }
                  className={`px-3 py-1 text-xs font-medium rounded transition-colors ${
                    simPatient.currentSmoker === 1 ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                  }`}
                >
                  Smoker
                </button>
              </div>
            </div>

            {/* Systolic BP */}
            <div>
              <div className="flex justify-between text-xs mb-1">
                <span className="font-medium text-slate-700">Systolic BP</span>
                <span className="font-mono tabular-nums font-semibold text-slate-900">
                  {Math.round(simPatient.sysBP)} mmHg
                </span>
              </div>
              <input
                type="range"
                min={95}
                max={220}
                value={simPatient.sysBP}
                onChange={(e) => setSimPatient((p) => ({ ...p, sysBP: Number(e.target.value) }))}
                className="w-full clinical-slider"
              />
              <div className="text-[11px] font-mono text-slate-400 mt-1">
                Current: {Math.round(basePatient.sysBP)} mmHg
              </div>
            </div>

            {/* Diastolic BP */}
            <div>
              <div className="flex justify-between text-xs mb-1">
                <span className="font-medium text-slate-700">Diastolic BP</span>
                <span className="font-mono tabular-nums font-semibold text-slate-900">
                  {Math.round(simPatient.diaBP)} mmHg
                </span>
              </div>
              <input
                type="range"
                min={55}
                max={130}
                value={simPatient.diaBP}
                onChange={(e) => setSimPatient((p) => ({ ...p, diaBP: Number(e.target.value) }))}
                className="w-full clinical-slider"
              />
              <div className="text-[11px] font-mono text-slate-400 mt-1">
                Current: {Math.round(basePatient.diaBP)} mmHg
              </div>
            </div>

            {/* Total Cholesterol */}
            <div>
              <div className="flex justify-between text-xs mb-1">
                <span className="font-medium text-slate-700">Total Cholesterol</span>
                <span className="font-mono tabular-nums font-semibold text-slate-900">
                  {Math.round(simPatient.totChol)} mg/dL
                </span>
              </div>
              <input
                type="range"
                min={120}
                max={380}
                value={simPatient.totChol}
                onChange={(e) => setSimPatient((p) => ({ ...p, totChol: Number(e.target.value) }))}
                className="w-full clinical-slider"
              />
              <div className="text-[11px] font-mono text-slate-400 mt-1">
                Current: {Math.round(basePatient.totChol)} mg/dL
              </div>
            </div>

            {/* Fasting Glucose */}
            <div>
              <div className="flex justify-between text-xs mb-1">
                <span className="font-medium text-slate-700">Fasting Glucose</span>
                <span className="font-mono tabular-nums font-semibold text-slate-900">
                  {Math.round(simPatient.glucose)} mg/dL
                </span>
              </div>
              <input
                type="range"
                min={60}
                max={300}
                value={simPatient.glucose}
                onChange={(e) => setSimPatient((p) => ({ ...p, glucose: Number(e.target.value) }))}
                className="w-full clinical-slider"
              />
              <div className="text-[11px] font-mono text-slate-400 mt-1">
                Current: {Math.round(basePatient.glucose)} mg/dL
              </div>
            </div>

            {/* BMI */}
            <div>
              <div className="flex justify-between text-xs mb-1">
                <span className="font-medium text-slate-700">Body Mass Index</span>
                <span className="font-mono tabular-nums font-semibold text-slate-900">
                  {simPatient.BMI.toFixed(1)} kg/m²
                </span>
              </div>
              <input
                type="range"
                min={18}
                max={46}
                step={0.1}
                value={simPatient.BMI}
                onChange={(e) => setSimPatient((p) => ({ ...p, BMI: Number(e.target.value) }))}
                className="w-full clinical-slider"
              />
              <div className="text-[11px] font-mono text-slate-400 mt-1">
                Current: {basePatient.BMI.toFixed(1)} kg/m²
              </div>
            </div>

            {/* Cigarettes/day */}
            <div className={simPatient.currentSmoker === 0 ? 'opacity-45 pointer-events-none' : ''}>
              <div className="flex justify-between text-xs mb-1">
                <span className="font-medium text-slate-700">Cigarettes / Day</span>
                <span className="font-mono tabular-nums font-semibold text-slate-900">
                  {Math.round(simPatient.cigsPerDay)} cigs
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={50}
                value={simPatient.cigsPerDay}
                disabled={simPatient.currentSmoker === 0}
                onChange={(e) => setSimPatient((p) => ({ ...p, cigsPerDay: Number(e.target.value) }))}
                className="w-full clinical-slider"
              />
              <div className="text-[11px] font-mono text-slate-400 mt-1">
                Current: {Math.round(basePatient.cigsPerDay)} cigs/day
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
