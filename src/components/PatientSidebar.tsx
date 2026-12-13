import React from 'react';
import { Bookmark, RotateCcw } from 'lucide-react';
import type { PatientFeatures, SavedPatientCase } from '../types/clinical.ts';
import { PRESET_PROFILES } from '../ml/riskModel.ts';

interface PatientSidebarProps {
  patient: PatientFeatures;
  selectedPresetId: string;
  savedCases: SavedPatientCase[];
  isEvaluating: boolean;
  onSelectPreset: (presetId: string) => void;
  onLoadSavedCase: (saved: SavedPatientCase) => void;
  onSaveCase: () => void;
  onDeleteSavedCase: (id: string) => void;
  onChangeField: <K extends keyof PatientFeatures>(field: K, value: PatientFeatures[K]) => void;
  onReset: () => void;
  onEvaluate: () => void;
}

interface BinaryToggleProps {
  label: string;
  value: number;
  optionZero: string;
  optionOne: string;
  onChange: (val: number) => void;
}

function BinaryToggle({ label, value, optionZero, optionOne, onChange }: BinaryToggleProps) {
  return (
    <div className="flex items-center justify-between gap-3 py-1.5">
      <span className="text-xs font-medium text-slate-700">{label}</span>
      <div className="inline-flex items-center p-0.5 bg-slate-100 rounded-md border border-slate-200 shrink-0">
        <button
          type="button"
          onClick={() => onChange(0)}
          className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap ${
            value === 0
              ? 'bg-white text-slate-900 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          {optionZero}
        </button>
        <button
          type="button"
          onClick={() => onChange(1)}
          className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap ${
            value === 1
              ? 'bg-white text-slate-900 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          {optionOne}
        </button>
      </div>
    </div>
  );
}

interface SliderInputProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  unit: string;
  decimals?: number;
  disabled?: boolean;
  onChange: (val: number) => void;
}

function SliderInput({
  label,
  value,
  min,
  max,
  step = 1,
  unit,
  decimals = 0,
  disabled = false,
  onChange,
}: SliderInputProps) {
  return (
    <div className={`py-1.5 ${disabled ? 'opacity-45 pointer-events-none' : ''}`}>
      <div className="flex items-baseline justify-between mb-1.5">
        <label className="text-xs font-medium text-slate-700">{label}</label>
        <div className="flex items-baseline gap-1">
          <input
            type="number"
            value={decimals > 0 ? Number(value.toFixed(decimals)) : Math.round(value)}
            min={min}
            max={max}
            step={step}
            disabled={disabled}
            onChange={(e) => {
              const parsed = parseFloat(e.target.value);
              if (!Number.isNaN(parsed)) {
                onChange(Math.min(max, Math.max(min, parsed)));
              }
            }}
            className="w-16 text-right font-mono text-xs font-semibold tabular-nums text-slate-900 bg-slate-50 border border-slate-200 rounded px-1.5 py-0.5 focus:outline-none focus:border-sky-600"
          />
          <span className="text-[11px] font-mono text-slate-500 w-10">{unit}</span>
        </div>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(parseFloat(e.target.value))}
        className="w-full clinical-slider"
      />
    </div>
  );
}

export function PatientSidebar({
  patient,
  selectedPresetId,
  savedCases,
  isEvaluating,
  onSelectPreset,
  onLoadSavedCase,
  onSaveCase,
  onDeleteSavedCase,
  onChangeField,
  onReset,
  onEvaluate,
}: PatientSidebarProps) {
  const handleSmokerToggle = (val: number) => {
    onChangeField('currentSmoker', val);
    if (val === 0) {
      onChangeField('cigsPerDay', 0);
    } else if (patient.cigsPerDay === 0) {
      onChangeField('cigsPerDay', 10);
    }
  };

  return (
    <aside className="w-full lg:w-[356px] shrink-0 bg-white border border-slate-200 rounded-lg flex flex-col">
      {/* Header & Presets */}
      <div className="p-4 border-b border-slate-200">
        <div className="flex items-center justify-between gap-2 mb-3">
          <h2 className="text-sm font-semibold text-slate-900">Patient Vitals &amp; Labs</h2>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={onSaveCase}
              title="Save current patient snapshot locally"
              className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded transition-colors whitespace-nowrap"
            >
              <Bookmark className="w-3.5 h-3.5" />
              Save
            </button>
            <button
              type="button"
              onClick={onReset}
              title="Reset to preset defaults"
              className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded transition-colors whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset
            </button>
          </div>
        </div>

        <label className="block text-xs text-slate-500 mb-1.5">Clinical Profile Preset</label>
        <select
          value={selectedPresetId}
          onChange={(e) => onSelectPreset(e.target.value)}
          className="w-full text-xs font-medium text-slate-900 bg-slate-50 border border-slate-200 rounded-md px-2.5 py-2 focus:outline-none focus:border-sky-600"
        >
          {PRESET_PROFILES.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name} — {p.subtitle}
            </option>
          ))}
          {selectedPresetId === 'custom' && (
            <option value="custom">Custom Patient Profile</option>
          )}
        </select>

        {savedCases.length > 0 && (
          <div className="mt-3 pt-3 border-t border-slate-100">
            <div className="text-xs text-slate-500 mb-1.5">Saved Snapshots</div>
            <div className="space-y-1 max-h-28 overflow-y-auto">
              {savedCases.map((sc) => (
                <div
                  key={sc.id}
                  className="flex items-center justify-between gap-2 text-xs py-1 px-2 rounded hover:bg-slate-50"
                >
                  <button
                    type="button"
                    onClick={() => onLoadSavedCase(sc)}
                    className="text-left truncate font-medium text-slate-700 hover:text-sky-700 flex-1"
                  >
                    {sc.name} · <span className="font-mono tabular-nums">{(sc.probability * 100).toFixed(1)}%</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteSavedCase(sc.id)}
                    className="text-slate-400 hover:text-rose-600 text-[11px] px-1"
                    aria-label={`Delete ${sc.name}`}
                  >
                    Remove
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Parameter Groups */}
      <div className="p-4 space-y-5 flex-1">
        {/* Group 1: Demographics & History */}
        <div>
          <h3 className="text-xs font-semibold text-slate-500 mb-2">
            Demographics &amp; Medical History
          </h3>
          <div className="divide-y divide-slate-100">
            <SliderInput
              label="Age"
              value={patient.age}
              min={25}
              max={85}
              unit="yrs"
              onChange={(v) => onChangeField('age', v)}
            />
            <BinaryToggle
              label="Biological Sex"
              value={patient.male}
              optionZero="Female"
              optionOne="Male"
              onChange={(v) => onChangeField('male', v)}
            />
            <div className="flex items-center justify-between gap-3 py-1.5">
              <span className="text-xs font-medium text-slate-700">Education Tier</span>
              <select
                value={patient.education}
                onChange={(e) => onChangeField('education', Number(e.target.value))}
                className="text-xs font-mono text-slate-800 bg-slate-50 border border-slate-200 rounded px-2 py-1 focus:outline-none focus:border-sky-600"
              >
                <option value={1}>1 · Some High School</option>
                <option value={2}>2 · High School / GED</option>
                <option value={3}>3 · Some College</option>
                <option value={4}>4 · College Degree</option>
              </select>
            </div>
            <BinaryToggle
              label="Hypertension History"
              value={patient.prevalentHyp}
              optionZero="No"
              optionOne="Yes"
              onChange={(v) => onChangeField('prevalentHyp', v)}
            />
            <BinaryToggle
              label="On BP Medication"
              value={patient.BPMeds}
              optionZero="No"
              optionOne="Yes"
              onChange={(v) => onChangeField('BPMeds', v)}
            />
            <BinaryToggle
              label="Diabetes History"
              value={patient.diabetes}
              optionZero="No"
              optionOne="Yes"
              onChange={(v) => onChangeField('diabetes', v)}
            />
            <BinaryToggle
              label="Prior Stroke"
              value={patient.prevalentStroke}
              optionZero="No"
              optionOne="Yes"
              onChange={(v) => onChangeField('prevalentStroke', v)}
            />
          </div>
        </div>

        {/* Group 2: Tobacco Exposure */}
        <div className="pt-3 border-t border-slate-200">
          <h3 className="text-xs font-semibold text-slate-500 mb-2">Tobacco Exposure</h3>
          <div className="divide-y divide-slate-100">
            <BinaryToggle
              label="Current Smoker"
              value={patient.currentSmoker}
              optionZero="No"
              optionOne="Yes"
              onChange={handleSmokerToggle}
            />
            <SliderInput
              label="Cigarettes / Day"
              value={patient.cigsPerDay}
              min={0}
              max={60}
              unit="cigs"
              disabled={patient.currentSmoker === 0}
              onChange={(v) => onChangeField('cigsPerDay', v)}
            />
          </div>
        </div>

        {/* Group 3: Vitals & Metabolic Biomarkers */}
        <div className="pt-3 border-t border-slate-200">
          <h3 className="text-xs font-semibold text-slate-500 mb-2">Vitals &amp; Biomarkers</h3>
          <div className="divide-y divide-slate-100">
            <SliderInput
              label="Systolic BP"
              value={patient.sysBP}
              min={85}
              max={240}
              unit="mmHg"
              onChange={(v) => onChangeField('sysBP', v)}
            />
            <SliderInput
              label="Diastolic BP"
              value={patient.diaBP}
              min={50}
              max={145}
              unit="mmHg"
              onChange={(v) => onChangeField('diaBP', v)}
            />
            <SliderInput
              label="Total Cholesterol"
              value={patient.totChol}
              min={110}
              max={450}
              unit="mg/dL"
              onChange={(v) => onChangeField('totChol', v)}
            />
            <SliderInput
              label="Fasting Glucose"
              value={patient.glucose}
              min={50}
              max={380}
              unit="mg/dL"
              onChange={(v) => onChangeField('glucose', v)}
            />
            <SliderInput
              label="Body Mass Index"
              value={patient.BMI}
              min={16}
              max={52}
              step={0.1}
              decimals={1}
              unit="kg/m²"
              onChange={(v) => onChangeField('BMI', v)}
            />
            <SliderInput
              label="Resting Heart Rate"
              value={patient.heartRate}
              min={44}
              max={140}
              unit="bpm"
              onChange={(v) => onChangeField('heartRate', v)}
            />
          </div>
        </div>
      </div>

      {/* Anchored CTA */}
      <div className="p-4 border-t border-slate-200 bg-slate-50/70 rounded-b-lg">
        <button
          type="button"
          onClick={onEvaluate}
          disabled={isEvaluating}
          className="w-full py-2.5 px-4 bg-sky-600 hover:bg-sky-700 disabled:bg-sky-400 text-white text-sm font-semibold rounded-md transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600"
        >
          {isEvaluating ? 'Retrieving Guidelines...' : 'Evaluate Risk & Guidelines'}
        </button>
      </div>
    </aside>
  );
}
