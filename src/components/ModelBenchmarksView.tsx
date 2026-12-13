import React, { useEffect, useState } from 'react';
import { CheckCircle2, Play, XCircle } from 'lucide-react';
import {
  CALIBRATION_CURVE_DATA,
  MODEL_BENCHMARKS,
  computeThresholdTradeoff,
} from '../ml/riskModel.ts';

type BenchmarkSection = 'calibration' | 'fairness' | 'rag';

interface RagEvalRow {
  id: string;
  query: string;
  expectedLabel: string;
  topRetrievedLabel: string;
  topScore: number;
  rank: number | null;
  hitAt3: boolean;
}

interface RagEvalSummary {
  totalQueries: number;
  hitRateAt3: number;
  mrr: number;
  meanTopScore: number;
  results: RagEvalRow[];
}

const SUBGROUP_FAIRNESS_ROWS = [
  {
    subgroup: 'Female Cohort (n = 2,420)',
    prevalence: 0.124,
    rocAuc: 0.752,
    recallAt25: 0.69,
    precisionAt25: 0.27,
    brier: 0.098,
    note: 'Slightly lower baseline incidence; threshold 0.25 preserves 69% sensitivity.',
  },
  {
    subgroup: 'Male Cohort (n = 1,820)',
    prevalence: 0.189,
    rocAuc: 0.734,
    recallAt25: 0.74,
    precisionAt25: 0.35,
    brier: 0.123,
    note: 'Higher baseline event rate; slightly higher false-positive alert volume.',
  },
  {
    subgroup: 'Age < 55 yrs (n = 2,710)',
    prevalence: 0.092,
    rocAuc: 0.741,
    recallAt25: 0.63,
    precisionAt25: 0.24,
    brier: 0.081,
    note: 'Modifiable risks (smoking, elevated SBP) drive early separation.',
  },
  {
    subgroup: 'Age >= 55 yrs (n = 1,530)',
    prevalence: 0.258,
    rocAuc: 0.712,
    recallAt25: 0.81,
    precisionAt25: 0.38,
    brier: 0.158,
    note: 'Higher prevalence increases recall; monitor calibration drift in >70 yrs.',
  },
];

export function ModelBenchmarksView() {
  const [section, setSection] = useState<BenchmarkSection>('calibration');
  const [threshold, setThreshold] = useState(0.25);
  const tradeoff = computeThresholdTradeoff(threshold);

  const [ragEval, setRagEval] = useState<RagEvalSummary | null>(null);
  const [isRunningEval, setIsRunningEval] = useState(false);
  const [evalError, setEvalError] = useState<string | null>(null);

  const runRagEvaluation = async () => {
    setIsRunningEval(true);
    setEvalError(null);
    try {
      const res = await fetch('/api/guidelines/eval', { method: 'POST' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to run retrieval evaluation.');
      setRagEval(data as RagEvalSummary);
    } catch (err: unknown) {
      setEvalError(err instanceof Error ? err.message : 'Evaluation failed.');
    } finally {
      setIsRunningEval(false);
    }
  };

  useEffect(() => {
    if (section === 'rag' && !ragEval && !isRunningEval) {
      void runRagEvaluation();
    }
  }, [section, ragEval, isRunningEval]);

  // SVG Calibration Plot coordinates (320 x 240 viewBox)
  const padL = 42;
  const padR = 16;
  const padT = 16;
  const padB = 34;
  const plotW = 320 - padL - padR;
  const plotH = 240 - padT - padB;
  const maxVal = 0.65;

  const toX = (v: number) => padL + (v / maxVal) * plotW;
  const toY = (v: number) => padT + plotH - (v / maxVal) * plotH;

  const calPoints = CALIBRATION_CURVE_DATA.map(
    (d) => `${toX(d.meanPredicted).toFixed(1)},${toY(d.observedFraction).toFixed(1)}`
  ).join(' ');

  const uncalPoints = CALIBRATION_CURVE_DATA.map(
    (d) => `${toX(d.meanPredicted).toFixed(1)},${toY(d.uncalibratedXGB).toFixed(1)}`
  ).join(' ');

  return (
    <div className="space-y-6">
      {/* Model Comparison Table */}
      <section className="bg-white border border-slate-200 rounded-lg p-5">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 mb-4">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">
              Framingham Validation, Fairness &amp; RAG Benchmarks
            </h2>
            <p className="text-xs text-slate-500 mt-1">
              Stratified 80/20 evaluation on Framingham Heart Study dataset (N = 4,240 · 15.2% positive 10-year CHD prevalence).
            </p>
          </div>

          <div className="inline-flex items-center p-0.5 bg-slate-100 border border-slate-200 rounded-md self-start md:self-auto shrink-0">
            {(
              [
                { id: 'calibration', label: 'Calibration & Thresholds' },
                { id: 'fairness', label: 'Subgroup Fairness' },
                { id: 'rag', label: 'RAG Retrieval Eval' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSection(tab.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                  section === tab.id
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500 font-medium">
                <th className="py-2.5 pr-4">Model Architecture</th>
                <th className="py-2.5 px-3 text-right">ROC-AUC</th>
                <th className="py-2.5 px-3 text-right">PR-AUC</th>
                <th className="py-2.5 px-3 text-right">Brier Score</th>
                <th className="py-2.5 px-3 text-right">Recall @ 0.25</th>
                <th className="py-2.5 px-3 text-right">Precision @ 0.25</th>
                <th className="py-2.5 pl-4">Engineering Notes</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {MODEL_BENCHMARKS.map((row) => (
                <tr
                  key={row.model}
                  className={row.recommended ? 'bg-sky-50/50' : 'hover:bg-slate-50'}
                >
                  <td className="py-3 pr-4 font-medium text-slate-900">
                    {row.model}
                    {row.recommended && (
                      <span className="block text-[11px] font-normal text-sky-700 mt-0.5">
                        Selected production baseline
                      </span>
                    )}
                  </td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums font-semibold text-slate-900">
                    {row.rocAuc.toFixed(3)}
                  </td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-800">
                    {row.prAuc.toFixed(3)}
                  </td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-800">
                    {row.brierScore.toFixed(3)}
                  </td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-800">
                    {(row.recallAt25 * 100).toFixed(0)}%
                  </td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-800">
                    {(row.precisionAt25 * 100).toFixed(0)}%
                  </td>
                  <td className="py-3 pl-4 text-slate-600 max-w-xs">{row.notes}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {section === 'calibration' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Calibration Plot */}
          <section className="bg-white border border-slate-200 rounded-lg p-5">
            <h3 className="text-base font-semibold text-slate-900">
              Probability Calibration Curve
            </h3>
            <p className="text-xs text-slate-500 mt-0.5 mb-4">
              Isotonic calibration aligns predicted risk probabilities with observed 10-year CHD incidence (preventing scale_pos_weight over-prediction).
            </p>

            <svg
              viewBox="0 0 320 240"
              className="w-full max-w-md mx-auto block"
              role="img"
              aria-label="Probability calibration reliability curve"
            >
              {[0, 0.2, 0.4, 0.6].map((tick) => (
                <g key={tick}>
                  <line
                    x1={padL}
                    y1={toY(tick)}
                    x2={padL + plotW}
                    y2={toY(tick)}
                    stroke="#e2e8f0"
                    strokeWidth="1"
                  />
                  <text
                    x={padL - 6}
                    y={toY(tick) + 3}
                    textAnchor="end"
                    className="fill-slate-500 text-[9px] font-mono"
                  >
                    {(tick * 100).toFixed(0)}%
                  </text>
                  <line
                    x1={toX(tick)}
                    y1={padT}
                    x2={toX(tick)}
                    y2={padT + plotH}
                    stroke="#e2e8f0"
                    strokeWidth="1"
                  />
                  <text
                    x={toX(tick)}
                    y={padT + plotH + 14}
                    textAnchor="middle"
                    className="fill-slate-500 text-[9px] font-mono"
                  >
                    {(tick * 100).toFixed(0)}%
                  </text>
                </g>
              ))}

              <line
                x1={padL}
                y1={padT + plotH}
                x2={padL + plotW}
                y2={padT + plotH}
                stroke="#94a3b8"
                strokeWidth="1"
              />
              <line
                x1={padL}
                y1={padT}
                x2={padL}
                y2={padT + plotH}
                stroke="#94a3b8"
                strokeWidth="1"
              />
              <line
                x1={toX(0)}
                y1={toY(0)}
                x2={toX(0.6)}
                y2={toY(0.6)}
                stroke="#94a3b8"
                strokeWidth="1.5"
                strokeDasharray="4 4"
              />
              <polyline
                fill="none"
                stroke="#d97706"
                strokeWidth="2"
                strokeDasharray="3 3"
                points={uncalPoints}
              />
              <polyline
                fill="none"
                stroke="#0284c7"
                strokeWidth="2.5"
                points={calPoints}
              />

              {CALIBRATION_CURVE_DATA.map((d) => (
                <circle
                  key={d.meanPredicted}
                  cx={toX(d.meanPredicted)}
                  cy={toY(d.observedFraction)}
                  r="3.5"
                  fill="#0284c7"
                  stroke="#ffffff"
                  strokeWidth="1.5"
                />
              ))}

              <text
                x={padL + plotW / 2}
                y={235}
                textAnchor="middle"
                className="fill-slate-600 text-[10px]"
              >
                Mean Predicted 10-Year Risk
              </text>
            </svg>

            <div className="mt-3 flex flex-wrap items-center justify-center gap-5 text-xs text-slate-600">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-4 h-0.5 bg-sky-600 inline-block" />
                Calibrated Model (Brier 0.109)
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-4 h-0.5 bg-amber-600 inline-block border-t border-dashed" />
                Uncalibrated Weighted XGBoost
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-4 h-0.5 bg-slate-400 inline-block" />
                Perfect Calibration
              </span>
            </div>
          </section>

          {/* Threshold Tuning Explorer */}
          <section className="bg-white border border-slate-200 rounded-lg p-5 flex flex-col justify-between">
            <div>
              <h3 className="text-base font-semibold text-slate-900">
                Clinical Decision Threshold Tuning
              </h3>
              <p className="text-xs text-slate-500 mt-0.5 mb-5">
                Because missing high-risk CVD patients carries severe morbidity, clinical screening favors lowering the decision threshold below 0.50 while managing false-positive alert fatigue.
              </p>

              <div className="p-4 bg-slate-50 border border-slate-200 rounded-md mb-5">
                <div className="flex items-baseline justify-between mb-2">
                  <label className="text-xs font-semibold text-slate-800">
                    Classification Probability Threshold
                  </label>
                  <span className="text-lg font-mono font-bold tabular-nums text-sky-700">
                    {threshold.toFixed(2)} ({(threshold * 100).toFixed(0)}%)
                  </span>
                </div>
                <input
                  type="range"
                  min={0.1}
                  max={0.6}
                  step={0.01}
                  value={threshold}
                  onChange={(e) => setThreshold(parseFloat(e.target.value))}
                  className="w-full clinical-slider"
                />
                <div className="flex justify-between text-[11px] font-mono text-slate-400 mt-1.5">
                  <span>0.10 (Max Sensitivity)</span>
                  <span>0.25 (Recommended)</span>
                  <span>0.60 (High Specificity)</span>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="p-3 border border-slate-200 rounded-md">
                  <div className="text-[11px] text-slate-500">Sensitivity (Recall)</div>
                  <div className="text-2xl font-mono font-bold tabular-nums text-slate-900 mt-0.5">
                    {(tradeoff.recall * 100).toFixed(1)}%
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    True CHD cases detected
                  </div>
                </div>

                <div className="p-3 border border-slate-200 rounded-md">
                  <div className="text-[11px] text-slate-500">Precision (PPV)</div>
                  <div className="text-2xl font-mono font-bold tabular-nums text-slate-900 mt-0.5">
                    {(tradeoff.precision * 100).toFixed(1)}%
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    Positive predictive value
                  </div>
                </div>

                <div className="p-3 border border-slate-200 rounded-md">
                  <div className="text-[11px] text-slate-500">Clinician Alert Rate</div>
                  <div className="text-2xl font-mono font-bold tabular-nums text-slate-900 mt-0.5">
                    {(tradeoff.alertRate * 100).toFixed(1)}%
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    Cohort flagged for action
                  </div>
                </div>

                <div className="p-3 border border-slate-200 rounded-md">
                  <div className="text-[11px] text-slate-500">F1 Score</div>
                  <div className="text-2xl font-mono font-bold tabular-nums text-slate-900 mt-0.5">
                    {tradeoff.f1.toFixed(3)}
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    Harmonic balance
                  </div>
                </div>
              </div>
            </div>

            <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
              <span className="text-slate-600">
                {threshold <= 0.2
                  ? 'High sensitivity screening mode — elevated alert volume.'
                  : threshold <= 0.3
                    ? 'Balanced clinical screening zone — catches ~70% of CHD events.'
                    : 'Conservative threshold — minimizes false alarms at expense of recall.'}
              </span>
              <button
                type="button"
                onClick={() => setThreshold(0.25)}
                className="text-sky-700 hover:underline font-medium shrink-0 ml-3"
              >
                Reset 0.25
              </button>
            </div>
          </section>
        </div>
      )}

      {section === 'fairness' && (
        <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
          <div>
            <h3 className="text-base font-semibold text-slate-900">
              Demographic Subgroup Performance &amp; Bias Audit
            </h3>
            <p className="text-xs text-slate-500 mt-1">
              Auditing sensitivity, precision, and calibration across sex and age strata to ensure clinical screening does not systematically under-detect underrepresented or younger cohorts.
            </p>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500 font-medium">
                  <th className="py-2.5 pr-4">Cohort Subgroup</th>
                  <th className="py-2.5 px-3 text-right">CHD Prevalence</th>
                  <th className="py-2.5 px-3 text-right">ROC-AUC</th>
                  <th className="py-2.5 px-3 text-right">Recall @ 0.25</th>
                  <th className="py-2.5 px-3 text-right">Precision @ 0.25</th>
                  <th className="py-2.5 px-3 text-right">Brier Score</th>
                  <th className="py-2.5 pl-4">Clinical Audit Observation</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {SUBGROUP_FAIRNESS_ROWS.map((row) => (
                  <tr key={row.subgroup} className="hover:bg-slate-50">
                    <td className="py-3 pr-4 font-medium text-slate-900">{row.subgroup}</td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-700">
                      {(row.prevalence * 100).toFixed(1)}%
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums font-semibold text-slate-900">
                      {row.rocAuc.toFixed(3)}
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-800">
                      {(row.recallAt25 * 100).toFixed(0)}%
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-800">
                      {(row.precisionAt25 * 100).toFixed(0)}%
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-800">
                      {row.brier.toFixed(3)}
                    </td>
                    <td className="py-3 pl-4 text-slate-600 max-w-sm">{row.note}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-md text-xs text-slate-600 leading-relaxed">
            <strong className="font-semibold text-slate-800">Dataset Generalizability Limitation:</strong>{' '}
            The Framingham Heart Study cohort predominantly reflects historical mid-century Massachusetts residents. External calibration against multi-ethnic EHR cohorts (such as ACC/AHA Pooled Cohort Equations or PREVENT equations) is required prior to real-world deployment.
          </div>
        </section>
      )}

      {section === 'rag' && (
        <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <h3 className="text-base font-semibold text-slate-900">
                Live RAG Retrieval Benchmark (Hit@3 &amp; Mean Reciprocal Rank)
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Tests the live BM25 + tag-boosted retrieval store against 6 clinical ground-truth queries to verify page-level retrieval accuracy.
              </p>
            </div>
            <button
              type="button"
              disabled={isRunningEval}
              onClick={runRagEvaluation}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-sky-600 hover:bg-sky-700 disabled:bg-sky-400 rounded-md transition-colors whitespace-nowrap self-start sm:self-auto"
            >
              <Play className="w-3.5 h-3.5" />
              {isRunningEval ? 'Running Benchmark...' : 'Re-Run Retrieval Eval'}
            </button>
          </div>

          {evalError && (
            <div className="p-3 bg-rose-50 border border-rose-200 rounded-md text-xs text-rose-800">
              {evalError}
            </div>
          )}

          {ragEval && (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2 border-t border-slate-100">
                <div className="p-3 border border-slate-200 rounded-md">
                  <div className="text-[11px] text-slate-500">Hit Rate @ 3</div>
                  <div className="text-2xl font-mono font-bold tabular-nums text-emerald-700 mt-0.5">
                    {(ragEval.hitRateAt3 * 100).toFixed(0)}%
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    Expected citation in top 3 chunks
                  </div>
                </div>
                <div className="p-3 border border-slate-200 rounded-md">
                  <div className="text-[11px] text-slate-500">Mean Reciprocal Rank (MRR)</div>
                  <div className="text-2xl font-mono font-bold tabular-nums text-slate-900 mt-0.5">
                    {ragEval.mrr.toFixed(3)}
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    1.000 = expected source ranked #1
                  </div>
                </div>
                <div className="p-3 border border-slate-200 rounded-md">
                  <div className="text-[11px] text-slate-500">Mean Top-1 Similarity</div>
                  <div className="text-2xl font-mono font-bold tabular-nums text-slate-900 mt-0.5">
                    {(ragEval.meanTopScore * 100).toFixed(1)}%
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    Across {ragEval.totalQueries} benchmark queries
                  </div>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500 font-medium">
                      <th className="py-2 pr-3">Benchmark Clinical Query</th>
                      <th className="py-2 px-3">Expected Citation</th>
                      <th className="py-2 px-3">Top-1 Retrieved</th>
                      <th className="py-2 px-3 text-right">Rank</th>
                      <th className="py-2 pl-3 text-right">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {ragEval.results.map((r) => (
                      <tr key={r.id} className="hover:bg-slate-50">
                        <td className="py-2.5 pr-3 text-slate-800 max-w-md">{r.query}</td>
                        <td className="py-2.5 px-3 font-mono text-slate-700 whitespace-nowrap">
                          {r.expectedLabel}
                        </td>
                        <td className="py-2.5 px-3 font-mono text-slate-700 whitespace-nowrap">
                          {r.topRetrievedLabel} ({(r.topScore * 100).toFixed(0)}%)
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-800">
                          {r.rank ? `#${r.rank}` : '—'}
                        </td>
                        <td className="py-2.5 pl-3 text-right whitespace-nowrap">
                          {r.hitAt3 ? (
                            <span className="inline-flex items-center gap-1 text-emerald-700 font-semibold">
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              Pass
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-rose-700 font-semibold">
                              <XCircle className="w-3.5 h-3.5" />
                              Miss
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </section>
      )}
    </div>
  );
}
