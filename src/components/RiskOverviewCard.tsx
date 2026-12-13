import React from 'react';
import { AlertOctagon, AlertTriangle, CheckCircle2, FileText, SlidersHorizontal } from 'lucide-react';
import type { RiskPredictionResult } from '../types/clinical.ts';

interface RiskOverviewCardProps {
  prediction: RiskPredictionResult;
  onOpenSimulator: () => void;
  onOpenReport: () => void;
}

export function RiskOverviewCard({
  prediction,
  onOpenSimulator,
  onOpenReport,
}: RiskOverviewCardProps) {
  const probPct = prediction.probability * 100;
  const baselinePct = prediction.baselineProbability * 100;
  const deltaFromBaseline = probPct - baselinePct;

  const tierStyles =
    prediction.riskTier === 'High Risk'
      ? {
          text: 'text-rose-700',
          surface: 'bg-rose-50 border-rose-200',
          bar: 'bg-rose-600',
          icon: <AlertOctagon className="w-4 h-4 text-rose-700 shrink-0" />,
          guidanceNote: 'Exceeds 20% 10-year threshold — intensive risk-factor modification & pharmacotherapy discussion indicated.',
        }
      : prediction.riskTier === 'Moderate Risk'
        ? {
            text: 'text-amber-700',
            surface: 'bg-amber-50 border-amber-200',
            bar: 'bg-amber-500',
            icon: <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0" />,
            guidanceNote: 'Between 10% and 19.9% threshold — clinician-patient risk discussion & targeted lifestyle/statin consideration.',
          }
        : {
            text: 'text-emerald-700',
            surface: 'bg-emerald-50 border-emerald-200',
            bar: 'bg-emerald-600',
            icon: <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />,
            guidanceNote: 'Below 10% threshold — emphasize sustained heart-healthy lifestyle and periodic reassessment.',
          };

  // Scale marker on 0..65% calibrated visual axis
  const maxAxis = 65;
  const patientMarkerPct = Math.min(98, Math.max(2, (probPct / maxAxis) * 100));
  const baselineMarkerPct = (baselinePct / maxAxis) * 100;
  const tenPctTick = (10 / maxAxis) * 100;
  const twentyPctTick = (20 / maxAxis) * 100;

  return (
    <section className="bg-white border border-slate-200 rounded-lg p-5">
      <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-4">
        <div>
          <div className="text-xs font-medium text-slate-500">
            Calibrated 10-Year Coronary Heart Disease Risk
          </div>
          <div className="mt-1.5 flex items-baseline gap-4 flex-wrap">
            <span className="text-4xl font-mono font-bold tabular-nums tracking-tight text-slate-900">
              {probPct.toFixed(1)}%
            </span>
            <span className={`inline-flex items-center gap-1.5 text-sm font-semibold ${tierStyles.text}`}>
              {tierStyles.icon}
              <span>{prediction.riskTier}</span>
            </span>
          </div>
          <p className="mt-2 text-xs text-slate-600 max-w-2xl leading-relaxed">
            {tierStyles.guidanceNote}
          </p>
        </div>

        <div className="flex flex-row md:flex-col items-start md:items-end gap-3 shrink-0">
          <div className="text-left md:text-right">
            <div className="text-[11px] font-medium text-slate-500">vs. Cohort Mean (15.2%)</div>
            <div
              className={`text-sm font-mono font-semibold tabular-nums ${
                deltaFromBaseline >= 0 ? 'text-rose-700' : 'text-emerald-700'
              }`}
            >
              {deltaFromBaseline >= 0 ? '+' : ''}
              {deltaFromBaseline.toFixed(1)} percentage pts
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onOpenReport}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 hover:text-slate-900 bg-slate-100 hover:bg-slate-200/80 rounded-md transition-colors whitespace-nowrap"
            >
              <FileText className="w-3.5 h-3.5" />
              Export Brief
            </button>
            <button
              type="button"
              onClick={onOpenSimulator}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 hover:text-slate-900 bg-slate-100 hover:bg-slate-200/80 rounded-md transition-colors whitespace-nowrap"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              Simulate Interventions
            </button>
          </div>
        </div>
      </div>

      {/* Calibrated Risk Spectrum Gauge */}
      <div className="mt-5 pt-4 border-t border-slate-100">
        <div className="flex items-center justify-between text-[11px] font-mono text-slate-500 mb-1.5 tabular-nums">
          <span>0%</span>
          <span>10% Moderate Threshold</span>
          <span>20% High Threshold</span>
          <span>65%+</span>
        </div>
        <div className="relative h-2.5 bg-slate-100 rounded-sm overflow-visible">
          {/* Clinical tier bands */}
          <div
            className="absolute inset-y-0 left-0 bg-emerald-100 rounded-l-sm"
            style={{ width: `${tenPctTick}%` }}
          />
          <div
            className="absolute inset-y-0 bg-amber-100"
            style={{ left: `${tenPctTick}%`, width: `${twentyPctTick - tenPctTick}%` }}
          />
          <div
            className="absolute inset-y-0 right-0 bg-rose-100 rounded-r-sm"
            style={{ left: `${twentyPctTick}%` }}
          />

          {/* Threshold ticks */}
          <div
            className="absolute -top-1 -bottom-1 w-px bg-slate-400"
            style={{ left: `${tenPctTick}%` }}
            title="10% Moderate Risk Threshold"
          />
          <div
            className="absolute -top-1 -bottom-1 w-px bg-slate-500"
            style={{ left: `${twentyPctTick}%` }}
            title="20% High Risk Threshold"
          />

          {/* Cohort Baseline Marker */}
          <div
            className="absolute -top-1 -bottom-1 w-0.5 bg-slate-700/60"
            style={{ left: `${baselineMarkerPct}%` }}
            title="Framingham Cohort Baseline: 15.2%"
          />

          {/* Patient Probability Indicator */}
          <div
            className={`absolute -top-1.5 w-3 h-5 rounded-xs border-2 border-white shadow-sm ${tierStyles.bar} transition-all duration-200`}
            style={{ left: `calc(${patientMarkerPct}% - 6px)` }}
            title={`Patient Predicted Risk: ${probPct.toFixed(1)}%`}
          />
        </div>
        <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500">
          <span>
            Cohort baseline: <strong className="font-mono tabular-nums text-slate-700">15.2%</strong>
          </span>
          <span aria-hidden="true">·</span>
          <span>
            Log-odds: <strong className="font-mono tabular-nums text-slate-700">{prediction.logOdds.toFixed(3)}</strong>
          </span>
          <span aria-hidden="true">·</span>
          <span>
            Modifiable risk factors elevated:{' '}
            <strong className="font-mono tabular-nums text-slate-700">
              {prediction.modifiableDrivers.length}
            </strong>
          </span>
        </div>
      </div>
    </section>
  );
}
