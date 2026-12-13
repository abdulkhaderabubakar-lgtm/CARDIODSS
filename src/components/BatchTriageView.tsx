import React, { useMemo, useRef, useState } from 'react';
import {
  AlertOctagon,
  AlertTriangle,
  ArrowUpDown,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Search,
  Upload,
} from 'lucide-react';
import type { PatientFeatures, RiskTier } from '../types/clinical.ts';
import {
  exportScoredCohortCsv,
  generateDemoCohortCsv,
  parseAndScoreFraminghamCsv,
  type BatchParseResult,
  type BatchScoredRow,
} from '../ml/batchCsv.ts';

interface BatchTriageViewProps {
  onInspectPatient: (patient: PatientFeatures) => void;
}

type TierFilter = 'all' | RiskTier;
type SortField = 'risk' | 'age' | 'sysBP' | 'rowId';

export function BatchTriageView({ onInspectPatient }: BatchTriageViewProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [batchResult, setBatchResult] = useState<BatchParseResult>(() =>
    parseAndScoreFraminghamCsv(generateDemoCohortCsv())
  );
  const [sourceLabel, setSourceLabel] = useState<string>('Demo Framingham Cohort (20 patients)');
  const [parseError, setParseError] = useState<string | null>(null);
  const [tierFilter, setTierFilter] = useState<TierFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<SortField>('risk');
  const [sortDesc, setSortDesc] = useState(true);

  const handleCsvFile = async (file: File) => {
    setParseError(null);
    try {
      const text = await file.text();
      const parsed = parseAndScoreFraminghamCsv(text);
      setBatchResult(parsed);
      setSourceLabel(`${file.name} (${parsed.rows.length} patients)`);
    } catch (err: unknown) {
      setParseError(err instanceof Error ? err.message : 'Unable to parse CSV file.');
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleDownloadTemplate = () => {
    const csv = generateDemoCohortCsv();
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'framingham_sample_cohort.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExportScored = () => {
    const csv = exportScoredCohortCsv(filteredRows);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'cardiodss_scored_triage.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const summary = useMemo(() => {
    const rows = batchResult.rows;
    const total = rows.length;
    const high = rows.filter((r) => r.prediction.riskTier === 'High Risk').length;
    const moderate = rows.filter((r) => r.prediction.riskTier === 'Moderate Risk').length;
    const low = rows.filter((r) => r.prediction.riskTier === 'Low Risk').length;
    const avgRisk =
      total > 0
        ? (rows.reduce((acc, r) => acc + r.prediction.probability, 0) / total) * 100
        : 0;
    return { total, high, moderate, low, avgRisk };
  }, [batchResult]);

  const filteredRows = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    const list = batchResult.rows.filter((row) => {
      if (tierFilter !== 'all' && row.prediction.riskTier !== tierFilter) return false;
      if (!q) return true;
      const driverStr = row.prediction.topDriversText.join(' ').toLowerCase();
      return (
        row.rowId.toLowerCase().includes(q) ||
        row.prediction.riskTier.toLowerCase().includes(q) ||
        driverStr.includes(q)
      );
    });

    list.sort((a, b) => {
      let cmp = 0;
      if (sortBy === 'risk') cmp = a.prediction.probability - b.prediction.probability;
      else if (sortBy === 'age') cmp = a.patient.age - b.patient.age;
      else if (sortBy === 'sysBP') cmp = a.patient.sysBP - b.patient.sysBP;
      else cmp = a.rowId.localeCompare(b.rowId);
      return sortDesc ? -cmp : cmp;
    });

    return list;
  }, [batchResult.rows, tierFilter, searchQuery, sortBy, sortDesc]);

  const toggleSort = (field: SortField) => {
    if (sortBy === field) {
      setSortDesc((v) => !v);
    } else {
      setSortBy(field);
      setSortDesc(field !== 'rowId');
    }
  };

  const renderTier = (row: BatchScoredRow) => {
    const tier = row.prediction.riskTier;
    if (tier === 'High Risk') {
      return (
        <span className="inline-flex items-center gap-1 text-rose-700 font-semibold">
          <AlertOctagon className="w-3.5 h-3.5 shrink-0" />
          High Risk
        </span>
      );
    }
    if (tier === 'Moderate Risk') {
      return (
        <span className="inline-flex items-center gap-1 text-amber-700 font-semibold">
          <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
          Moderate
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 text-emerald-700 font-semibold">
        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
        Low Risk
      </span>
    );
  };

  return (
    <div className="space-y-5">
      {/* Header & Actions */}
      <section className="bg-white border border-slate-200 rounded-lg p-5">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">
              Batch Cohort Risk Triage (CSV Screening)
            </h2>
            <p className="text-xs text-slate-500 mt-1">
              Upload any Framingham-formatted CSV cohort to impute missing lab values (median strategy), compute calibrated 10-year CHD risk, and prioritize high-risk patients.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <input
              ref={fileInputRef}
              type="file"
              accept=".csv,text/csv"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) handleCsvFile(f);
              }}
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-sky-600 hover:bg-sky-700 rounded-md transition-colors whitespace-nowrap"
            >
              <Upload className="w-3.5 h-3.5" />
              Upload Framingham CSV
            </button>
            <button
              type="button"
              onClick={handleDownloadTemplate}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200/80 rounded-md transition-colors whitespace-nowrap"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              Sample CSV
            </button>
            <button
              type="button"
              onClick={handleExportScored}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200/80 rounded-md transition-colors whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              Export Scored CSV
            </button>
          </div>
        </div>

        {parseError && (
          <div className="mt-4 p-3 bg-rose-50 border border-rose-200 rounded-md text-xs text-rose-800">
            {parseError}
          </div>
        )}

        {/* Cohort Summary Strip */}
        <div className="mt-5 pt-5 border-t border-slate-200 grid grid-cols-2 sm:grid-cols-5 gap-4">
          <div>
            <div className="text-[11px] text-slate-500">Active Cohort</div>
            <div className="text-sm font-semibold text-slate-900 mt-1 truncate" title={sourceLabel}>
              {sourceLabel}
            </div>
            <div className="text-[11px] font-mono text-slate-400 tabular-nums mt-0.5">
              {batchResult.totalImputedValues} missing values imputed
            </div>
          </div>

          <div>
            <div className="text-[11px] text-slate-500">High Risk (&ge;20%)</div>
            <div className="text-2xl font-mono font-bold tabular-nums text-rose-700 mt-0.5">
              {summary.high}
            </div>
          </div>

          <div>
            <div className="text-[11px] text-slate-500">Moderate (10–19.9%)</div>
            <div className="text-2xl font-mono font-bold tabular-nums text-amber-700 mt-0.5">
              {summary.moderate}
            </div>
          </div>

          <div>
            <div className="text-[11px] text-slate-500">Low Risk (&lt;10%)</div>
            <div className="text-2xl font-mono font-bold tabular-nums text-emerald-700 mt-0.5">
              {summary.low}
            </div>
          </div>

          <div>
            <div className="text-[11px] text-slate-500">Mean Cohort Risk</div>
            <div className="text-2xl font-mono font-bold tabular-nums text-slate-900 mt-0.5">
              {summary.avgRisk.toFixed(1)}%
            </div>
          </div>
        </div>
      </section>

      {/* Filter Toolbar & High-Density Table */}
      <section className="bg-white border border-slate-200 rounded-lg p-5">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-4">
          {/* Segmented Tier Filter */}
          <div className="inline-flex items-center p-0.5 bg-slate-100 border border-slate-200 rounded-md self-start">
            {(['all', 'High Risk', 'Moderate Risk', 'Low Risk'] as const).map((tier) => (
              <button
                key={tier}
                type="button"
                onClick={() => setTierFilter(tier)}
                className={`px-3 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                  tierFilter === tier
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tier === 'all' ? `All (${summary.total})` : tier}
              </button>
            ))}
          </div>

          {/* Search */}
          <div className="relative w-full sm:w-64">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search patient ID or risk driver..."
              className="w-full pl-8 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-md focus:outline-none focus:border-sky-600"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500 font-medium">
                <th className="py-2 pr-3">
                  <button
                    type="button"
                    onClick={() => toggleSort('rowId')}
                    className="inline-flex items-center gap-1 hover:text-slate-900"
                  >
                    Patient ID
                    <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-2 px-2 text-right">
                  <button
                    type="button"
                    onClick={() => toggleSort('age')}
                    className="inline-flex items-center gap-1 hover:text-slate-900"
                  >
                    Age / Sex
                    <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-2 px-2 text-right">
                  <button
                    type="button"
                    onClick={() => toggleSort('sysBP')}
                    className="inline-flex items-center gap-1 hover:text-slate-900"
                  >
                    BP (mmHg)
                    <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-2 px-2 text-right">Chol (mg/dL)</th>
                <th className="py-2 px-2">Smoker / DM</th>
                <th className="py-2 px-2 text-right">
                  <button
                    type="button"
                    onClick={() => toggleSort('risk')}
                    className="inline-flex items-center gap-1 hover:text-slate-900"
                  >
                    10-Yr Risk
                    <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-2 px-2">Risk Tier</th>
                <th className="py-2 px-2">Primary SHAP Driver</th>
                {batchResult.hasGroundTruth && <th className="py-2 px-2 text-right">Actual</th>}
                <th className="py-2 pl-2 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredRows.map((row) => (
                <tr key={row.rowId} className="hover:bg-slate-50 h-10">
                  <td className="py-2 pr-3 font-mono font-medium text-slate-900 whitespace-nowrap">
                    {row.rowId}
                  </td>
                  <td className="py-2 px-2 text-right font-mono tabular-nums text-slate-700 whitespace-nowrap">
                    {Math.round(row.patient.age)} {row.patient.male === 1 ? 'M' : 'F'}
                  </td>
                  <td className="py-2 px-2 text-right font-mono tabular-nums text-slate-700 whitespace-nowrap">
                    {Math.round(row.patient.sysBP)}/{Math.round(row.patient.diaBP)}
                  </td>
                  <td className="py-2 px-2 text-right font-mono tabular-nums text-slate-700">
                    {Math.round(row.patient.totChol)}
                  </td>
                  <td className="py-2 px-2 text-slate-600 whitespace-nowrap">
                    {row.patient.currentSmoker ? 'Smoker' : 'Non-smoker'} ·{' '}
                    {row.patient.diabetes ? 'DM' : 'No DM'}
                  </td>
                  <td className="py-2 px-2 text-right font-mono font-semibold tabular-nums text-slate-900">
                    {(row.prediction.probability * 100).toFixed(1)}%
                  </td>
                  <td className="py-2 px-2 whitespace-nowrap">{renderTier(row)}</td>
                  <td className="py-2 px-2 text-slate-600 max-w-[220px] truncate">
                    {row.prediction.topDriversText[0] ?? '—'}
                  </td>
                  {batchResult.hasGroundTruth && (
                    <td className="py-2 px-2 text-right font-mono tabular-nums text-slate-600">
                      {row.actualChd === 1 ? 'CHD+' : row.actualChd === 0 ? 'CHD-' : '—'}
                    </td>
                  )}
                  <td className="py-2 pl-2 text-right whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => onInspectPatient(row.patient)}
                      className="text-xs font-medium text-sky-700 hover:text-sky-900 hover:underline"
                    >
                      Inspect &amp; Guide
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          {filteredRows.length === 0 && (
            <div className="py-8 text-center text-xs text-slate-500">
              No patient records match the active filter.
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
