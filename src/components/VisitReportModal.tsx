import React, { useState } from 'react';
import { Check, Copy, Download, Printer, X } from 'lucide-react';
import type {
  GuidelineResponse,
  PatientFeatures,
  RiskPredictionResult,
} from '../types/clinical.ts';

interface VisitReportModalProps {
  isOpen: boolean;
  patient: PatientFeatures;
  prediction: RiskPredictionResult;
  guidelineData: GuidelineResponse | null;
  onClose: () => void;
}

export function VisitReportModal({
  isOpen,
  patient,
  prediction,
  guidelineData,
  onClose,
}: VisitReportModalProps) {
  const [copied, setCopied] = useState(false);

  if (!isOpen) return null;

  const probPct = (prediction.probability * 100).toFixed(1);
  const generatedAt = new Date().toLocaleString();

  const buildMarkdown = () => {
    const lines = [
      '# CardioDSS — Cardiovascular Risk & Guideline Brief',
      `Generated: ${generatedAt}`,
      '',
      '> Disclaimer: Educational & Research Prototype only. Not validated for clinical diagnosis or treatment.',
      '',
      '## 1. Patient Clinical Profile',
      `- Age / Sex: ${Math.round(patient.age)} yrs · ${patient.male === 1 ? 'Male' : 'Female'}`,
      `- Blood Pressure: ${Math.round(patient.sysBP)}/${Math.round(patient.diaBP)} mmHg (BP Meds: ${patient.BPMeds ? 'Yes' : 'No'}, HTN History: ${patient.prevalentHyp ? 'Yes' : 'No'})`,
      `- Lipids & Glycemia: Total Cholesterol ${Math.round(patient.totChol)} mg/dL · Fasting Glucose ${Math.round(patient.glucose)} mg/dL · Diabetes: ${patient.diabetes ? 'Yes' : 'No'}`,
      `- Tobacco & Anthropometrics: ${patient.currentSmoker ? `Current Smoker (${Math.round(patient.cigsPerDay)} cigs/day)` : 'Non-Smoker'} · BMI ${patient.BMI.toFixed(1)} kg/m² · HR ${Math.round(patient.heartRate)} bpm`,
      '',
      '## 2. 10-Year CHD Risk Assessment',
      `- Calibrated 10-Year CHD Risk: ${probPct}% (${prediction.riskTier})`,
      `- Cohort Baseline Comparison: ${(prediction.probability * 100 - prediction.baselineProbability * 100) >= 0 ? '+' : ''}${(prediction.probability * 100 - prediction.baselineProbability * 100).toFixed(1)} percentage points vs. 15.2% Framingham mean`,
      '',
      '## 3. Top Feature Attributions (SHAP Decomposition)',
      ...prediction.contributions.slice(0, 6).map(
        (c) =>
          `- ${c.label} (${c.displayValue}${c.unit ? ' ' + c.unit : ''}): ${c.riskDeltaPct >= 0 ? '+' : ''}${c.riskDeltaPct.toFixed(1)}% risk impact`
      ),
      '',
      '## 4. Evidence-Grounded Guideline Considerations',
    ];

    if (guidelineData) {
      lines.push(guidelineData.summary, '');
      guidelineData.bullets.forEach((b) => {
        lines.push(`- **${b.category}:** ${b.recommendation} [${b.citations.join('; ')}]`);
      });
    } else {
      lines.push('- Guideline synthesis has not been run for the current profile yet.');
    }

    return lines.join('\n');
  };

  const handleDownloadMarkdown = () => {
    const md = buildMarkdown();
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `cardiodss_visit_brief_${Math.round(patient.age)}${patient.male ? 'M' : 'F'}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(buildMarkdown());
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Ignore clipboard failures
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4 print:p-0 print:bg-white print:static"
      role="dialog"
      aria-modal="true"
      aria-label="Clinical Visit Summary Brief"
    >
      <div className="bg-white border border-slate-200 rounded-lg max-w-3xl w-full max-h-[90vh] flex flex-col print:max-h-none print:border-0">
        {/* Modal Toolbar (hidden in print) */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 border-b border-slate-200 print:hidden">
          <h3 className="text-sm font-semibold text-slate-900">
            Clinical Visit Summary Brief
          </h3>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200/80 rounded-md transition-colors"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-700" /> : <Copy className="w-3.5 h-3.5" />}
              {copied ? 'Copied' : 'Copy'}
            </button>
            <button
              type="button"
              onClick={handleDownloadMarkdown}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200/80 rounded-md transition-colors"
            >
              <Download className="w-3.5 h-3.5" />
              Download .md
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-sky-600 hover:bg-sky-700 rounded-md transition-colors"
            >
              <Printer className="w-3.5 h-3.5" />
              Print / PDF
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 text-slate-400 hover:text-slate-700 rounded-md"
              aria-label="Close summary brief"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Printable Brief Content */}
        <div className="p-6 overflow-y-auto space-y-5 text-xs sm:text-sm print:overflow-visible">
          <div className="flex flex-wrap items-baseline justify-between gap-2 pb-4 border-b border-slate-200">
            <div>
              <h2 className="text-lg font-bold text-slate-900">
                CardioDSS · 10-Year Cardiovascular Risk &amp; Guideline Brief
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Educational &amp; Research Prototype — Not validated for clinical diagnosis or treatment.
              </p>
            </div>
            <span className="text-xs font-mono text-slate-500">{generatedAt}</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pb-4 border-b border-slate-200">
            <div>
              <div className="text-xs font-semibold text-slate-500 mb-1.5">Patient Vitals &amp; Labs</div>
              <dl className="space-y-1 text-xs">
                <div className="flex justify-between">
                  <dt className="text-slate-500">Demographics:</dt>
                  <dd className="font-mono text-slate-900">
                    {Math.round(patient.age)} yrs · {patient.male ? 'Male' : 'Female'}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-slate-500">Blood Pressure:</dt>
                  <dd className="font-mono text-slate-900">
                    {Math.round(patient.sysBP)}/{Math.round(patient.diaBP)} mmHg
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-slate-500">Total Cholesterol / Glucose:</dt>
                  <dd className="font-mono text-slate-900">
                    {Math.round(patient.totChol)} / {Math.round(patient.glucose)} mg/dL
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-slate-500">Smoking / Diabetes / BMI:</dt>
                  <dd className="font-mono text-slate-900">
                    {patient.currentSmoker ? `${Math.round(patient.cigsPerDay)}/day` : 'No'} ·{' '}
                    {patient.diabetes ? 'DM+' : 'DM-'} · {patient.BMI.toFixed(1)}
                  </dd>
                </div>
              </dl>
            </div>

            <div>
              <div className="text-xs font-semibold text-slate-500 mb-1.5">Calibrated Risk Output</div>
              <div className="text-3xl font-mono font-bold tabular-nums text-slate-900">
                {probPct}%
              </div>
              <div className="text-xs font-semibold text-slate-700 mt-1">
                Classification: {prediction.riskTier}
              </div>
              <div className="text-xs text-slate-500 mt-1">
                Cohort baseline: 15.2% · Log-odds: {prediction.logOdds.toFixed(3)}
              </div>
            </div>
          </div>

          <div>
            <div className="text-xs font-semibold text-slate-800 mb-2">
              Top SHAP Feature Attributions
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-1.5 text-xs">
              {prediction.contributions.slice(0, 6).map((c) => (
                <div key={c.feature} className="flex justify-between py-1 border-b border-slate-100">
                  <span className="text-slate-700">
                    {c.label} ({c.displayValue}
                    {c.unit ? ` ${c.unit}` : ''})
                  </span>
                  <span
                    className={`font-mono font-semibold tabular-nums ${
                      c.riskDeltaPct >= 0 ? 'text-rose-700' : 'text-teal-700'
                    }`}
                  >
                    {c.riskDeltaPct >= 0 ? '+' : ''}
                    {c.riskDeltaPct.toFixed(1)}%
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div>
            <div className="text-xs font-semibold text-slate-800 mb-2">
              Evidence-Grounded Guideline Considerations
            </div>
            {guidelineData ? (
              <div className="space-y-2.5 text-xs">
                <p className="text-slate-700 leading-relaxed">{guidelineData.summary}</p>
                <ul className="space-y-2">
                  {guidelineData.bullets.map((b, i) => (
                    <li key={i} className="text-slate-700 leading-relaxed">
                      <strong className="text-slate-900">{b.category}:</strong> {b.recommendation}{' '}
                      <span className="font-mono text-[11px] text-sky-700">
                        [{b.citations.join('; ')}]
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            ) : (
              <p className="text-xs text-slate-500">
                Guideline synthesis has not been generated for this patient profile yet.
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
