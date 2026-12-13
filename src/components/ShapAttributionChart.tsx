import React, { useState } from 'react';
import type { FeatureContribution, RiskPredictionResult } from '../types/clinical.ts';

interface ShapAttributionChartProps {
  prediction: RiskPredictionResult;
}

export function ShapAttributionChart({ prediction }: ShapAttributionChartProps) {
  const [showAll, setShowAll] = useState(false);
  const [hoveredFeature, setHoveredFeature] = useState<FeatureContribution | null>(null);

  const visibleRows = showAll
    ? prediction.contributions
    : prediction.contributions.slice(0, 8);

  const maxAbsDelta = Math.max(
    4,
    ...visibleRows.map((c) => Math.abs(c.riskDeltaPct))
  );

  return (
    <section className="bg-white border border-slate-200 rounded-lg p-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-4">
        <div>
          <h3 className="text-base font-semibold text-slate-900">
            Explainable Risk Attribution (SHAP Decomposition)
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Additive risk shift relative to Framingham cohort baseline (15.2%) · Crimson increases risk, teal reduces risk
          </p>
        </div>

        <div className="inline-flex items-center p-0.5 bg-slate-100 border border-slate-200 rounded-md self-start sm:self-auto shrink-0">
          <button
            type="button"
            onClick={() => setShowAll(false)}
            className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap ${
              !showAll ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Top 8 Drivers
          </button>
          <button
            type="button"
            onClick={() => setShowAll(true)}
            className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap ${
              showAll ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            All 15 Features
          </button>
        </div>
      </div>

      {/* Interactive inspector line */}
      <div className="mb-3 px-3 py-2 bg-slate-50 border border-slate-200/80 rounded-md text-xs text-slate-600 flex flex-wrap items-center justify-between gap-2 min-h-[34px]">
        {hoveredFeature ? (
          <>
            <span className="font-medium text-slate-900">
              {hoveredFeature.label}:{' '}
              <span className="font-mono tabular-nums">
                {hoveredFeature.displayValue}
                {hoveredFeature.unit ? ` ${hoveredFeature.unit}` : ''}
              </span>
            </span>
            <span className="font-mono tabular-nums text-slate-600">
              Baseline: {hoveredFeature.baselineDisplay} ·{' '}
              {hoveredFeature.modifiable ? 'Modifiable' : 'Non-modifiable'} · Log-odds{' '}
              {hoveredFeature.logOddsImpact >= 0 ? '+' : ''}
              {hoveredFeature.logOddsImpact.toFixed(3)}
            </span>
          </>
        ) : (
          <span>Hover any feature row to inspect cohort baseline comparison and modifiability.</span>
        )}
      </div>

      {/* Column Headers */}
      <div className="grid grid-cols-12 gap-2 text-[11px] font-medium text-slate-500 pb-2 border-b border-slate-200 px-1">
        <div className="col-span-5 sm:col-span-4">Clinical Feature</div>
        <div className="col-span-3 sm:col-span-2 text-right">Patient Value</div>
        <div className="hidden sm:block sm:col-span-4 text-center">Risk Impact Distribution</div>
        <div className="col-span-4 sm:col-span-2 text-right">SHAP Delta</div>
      </div>

      {/* Diverging Rows */}
      <div className="divide-y divide-slate-100">
        {visibleRows.map((item) => {
          const isPositive = item.riskDeltaPct >= 0;
          const widthPct = Math.min(100, (Math.abs(item.riskDeltaPct) / maxAbsDelta) * 100);

          return (
            <div
              key={item.feature}
              onMouseEnter={() => setHoveredFeature(item)}
              onMouseLeave={() => setHoveredFeature(null)}
              className="grid grid-cols-12 gap-2 items-center py-2 px-1 hover:bg-slate-50 transition-colors text-xs"
            >
              <div className="col-span-5 sm:col-span-4 min-w-0">
                <div className="font-medium text-slate-800 truncate">{item.label}</div>
                <div className="text-[11px] text-slate-400">
                  {item.modifiable ? 'Modifiable' : 'Non-modifiable'}
                </div>
              </div>

              <div className="col-span-3 sm:col-span-2 text-right font-mono tabular-nums text-slate-700 truncate">
                {item.displayValue}
                {item.unit ? <span className="text-slate-400 ml-0.5">{item.unit}</span> : null}
              </div>

              {/* Diverging Bar */}
              <div className="hidden sm:flex sm:col-span-4 items-center">
                {/* Left half (negative / protective) */}
                <div className="w-1/2 flex justify-end pr-0.5">
                  {!isPositive && (
                    <div
                      className="h-3.5 bg-teal-600/85 rounded-l-xs transition-all duration-200"
                      style={{ width: `${widthPct}%` }}
                    />
                  )}
                </div>
                {/* Zero Axis */}
                <div className="w-px h-5 bg-slate-300 shrink-0" />
                {/* Right half (positive / risk-increasing) */}
                <div className="w-1/2 flex justify-start pl-0.5">
                  {isPositive && (
                    <div
                      className="h-3.5 bg-rose-600/85 rounded-r-xs transition-all duration-200"
                      style={{ width: `${widthPct}%` }}
                    />
                  )}
                </div>
              </div>

              <div
                className={`col-span-4 sm:col-span-2 text-right font-mono font-semibold tabular-nums ${
                  isPositive ? 'text-rose-700' : 'text-teal-700'
                }`}
              >
                {isPositive ? '+' : ''}
                {item.riskDeltaPct.toFixed(1)}%
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
