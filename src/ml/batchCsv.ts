import type { PatientFeatures, RiskPredictionResult } from '../types/clinical.ts';
import { predictPatientRisk } from './riskModel.ts';

export const FRAMINGHAM_MEDIANS: PatientFeatures = {
  male: 0,
  age: 49,
  education: 2,
  currentSmoker: 0,
  cigsPerDay: 0,
  BPMeds: 0,
  prevalentStroke: 0,
  prevalentHyp: 0,
  diabetes: 0,
  totChol: 234,
  sysBP: 128,
  diaBP: 82,
  BMI: 25.4,
  heartRate: 75,
  glucose: 78,
};

export interface BatchScoredRow {
  rowId: string;
  patient: PatientFeatures;
  prediction: RiskPredictionResult;
  imputedFields: string[];
  actualChd?: number | null;
}

export interface BatchParseResult {
  rows: BatchScoredRow[];
  totalImputedValues: number;
  hasGroundTruth: boolean;
}

const FEATURE_KEYS: Array<keyof PatientFeatures> = [
  'male',
  'age',
  'education',
  'currentSmoker',
  'cigsPerDay',
  'BPMeds',
  'prevalentStroke',
  'prevalentHyp',
  'diabetes',
  'totChol',
  'sysBP',
  'diaBP',
  'BMI',
  'heartRate',
  'glucose',
];

function splitCsvLine(line: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      inQuotes = !inQuotes;
    } else if (ch === ',' && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

export function parseAndScoreFraminghamCsv(csvText: string): BatchParseResult {
  const lines = csvText
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  if (lines.length < 2) {
    throw new Error('CSV must include a header row and at least one patient record.');
  }

  const rawHeaders = splitCsvLine(lines[0]);
  const headerLower = rawHeaders.map((h) => h.toLowerCase().replace(/['"]/g, '').trim());

  // Map column indices case-insensitively
  const colMap = new Map<string, number>();
  headerLower.forEach((h, idx) => colMap.set(h, idx));

  const idIdx = colMap.get('patient_id') ?? colMap.get('id') ?? colMap.get('mrn') ?? -1;
  const targetIdx = colMap.get('tenyearchd') ?? colMap.get('chd') ?? -1;

  // Require at least age and sysBP to confirm valid Framingham-style CSV
  if (!colMap.has('age') || !colMap.has('sysbp')) {
    throw new Error(
      'CSV header must include Framingham clinical columns (at minimum: age, sysBP, totChol, currentSmoker).'
    );
  }

  const rows: BatchScoredRow[] = [];
  let totalImputedValues = 0;
  let hasGroundTruth = false;

  for (let r = 1; r < lines.length; r++) {
    const cells = splitCsvLine(lines[r]);
    if (cells.length === 1 && cells[0] === '') continue;

    const imputedFields: string[] = [];
    const patientData: PatientFeatures = { ...FRAMINGHAM_MEDIANS };

    for (const key of FEATURE_KEYS) {
      const idx = colMap.get(key.toLowerCase());
      if (idx === undefined || idx >= cells.length) {
        imputedFields.push(key);
        totalImputedValues++;
        continue;
      }
      const rawVal = cells[idx];
      if (rawVal === '' || rawVal.toLowerCase() === 'na' || rawVal.toLowerCase() === 'nan' || rawVal.toLowerCase() === 'null') {
        imputedFields.push(key);
        totalImputedValues++;
      } else {
        const num = Number(rawVal);
        if (Number.isNaN(num)) {
          imputedFields.push(key);
          totalImputedValues++;
        } else {
          patientData[key] = num;
        }
      }
    }

    // Keep cigsPerDay consistent if non-smoker
    if (patientData.currentSmoker === 0 && imputedFields.includes('cigsPerDay')) {
      patientData.cigsPerDay = 0;
    }

    let actualChd: number | null = null;
    if (targetIdx !== -1 && targetIdx < cells.length) {
      const parsedTarget = Number(cells[targetIdx]);
      if (parsedTarget === 0 || parsedTarget === 1) {
        actualChd = parsedTarget;
        hasGroundTruth = true;
      }
    }

    const rowId =
      idIdx !== -1 && cells[idIdx] ? cells[idIdx] : `PT-${String(r).padStart(3, '0')}`;

    const prediction = predictPatientRisk(patientData);
    rows.push({
      rowId,
      patient: patientData,
      prediction,
      imputedFields,
      actualChd,
    });
  }

  return {
    rows,
    totalImputedValues,
    hasGroundTruth,
  };
}

export function generateDemoCohortCsv(): string {
  const header =
    'patient_id,male,age,education,currentSmoker,cigsPerDay,BPMeds,prevalentStroke,prevalentHyp,diabetes,totChol,sysBP,diaBP,BMI,heartRate,glucose,TenYearCHD';
  const records = [
    'FHS-101,1,64,1,1,25,0,0,1,1,274,168,100,31.8,86,154,1',
    'FHS-102,0,39,4,0,0,0,0,0,0,182,110,70,21.9,66,80,0',
    'FHS-103,1,58,2,1,20,1,0,1,0,256,152,92,28.4,78,96,1',
    'FHS-104,0,61,2,0,0,1,0,1,1,265,158,90,30.2,80,142,1',
    'FHS-105,1,46,3,1,15,0,0,0,0,224,126,80,25.6,74,84,0',
    'FHS-106,0,53,3,0,0,0,0,1,0,248,144,88,27.5,72,98,0',
    'FHS-107,1,67,1,0,0,1,1,1,0,238,162,94,26.9,76,108,1',
    'FHS-108,0,44,4,1,10,0,0,0,0,198,118,74,23.4,70,79,0',
    'FHS-109,1,55,2,1,30,0,0,0,0,289,138,86,27.8,82,92,1',
    'FHS-110,0,49,3,0,0,0,0,0,0,NA,122,78,24.8,68,85,0',
    'FHS-111,1,62,2,0,0,0,0,1,1,242,148,90,32.1,84,166,1',
    'FHS-112,0,36,4,0,0,0,0,0,0,174,108,68,21.2,64,76,0',
    'FHS-113,1,51,3,1,15,0,0,1,0,260,146,92,29.1,79,94,0',
    'FHS-114,0,66,1,0,0,1,0,1,0,278,166,96,28.7,77,104,1',
    'FHS-115,1,42,4,0,0,0,0,0,0,206,120,76,24.5,69,82,0',
    'FHS-116,0,57,2,1,12,0,0,1,0,252,140,86,26.4,75,NA,0',
    'FHS-117,1,60,2,1,20,0,0,1,1,264,156,94,30.6,85,138,1',
    'FHS-118,0,47,3,0,0,0,0,0,0,214,124,78,23.9,71,86,0',
    'FHS-119,1,54,2,0,0,0,0,1,0,236,138,88,27.2,74,90,0',
    'FHS-120,0,63,2,1,15,1,0,1,1,284,160,92,29.8,81,148,1',
  ];
  return [header, ...records].join('\n');
}

export function exportScoredCohortCsv(rows: BatchScoredRow[]): string {
  const header = [
    'patient_id',
    'age',
    'sex',
    'sysBP',
    'diaBP',
    'totChol',
    'glucose',
    'currentSmoker',
    'diabetes',
    'predicted_10yr_risk_pct',
    'risk_tier',
    'top_driver_1',
    'top_driver_2',
    'imputed_columns_count',
  ].join(',');

  const lines = rows.map((r) => {
    const d1 = (r.prediction.topDriversText[0] ?? '').replace(/,/g, ';');
    const d2 = (r.prediction.topDriversText[1] ?? '').replace(/,/g, ';');
    return [
      r.rowId,
      Math.round(r.patient.age),
      r.patient.male === 1 ? 'Male' : 'Female',
      Math.round(r.patient.sysBP),
      Math.round(r.patient.diaBP),
      Math.round(r.patient.totChol),
      Math.round(r.patient.glucose),
      r.patient.currentSmoker,
      r.patient.diabetes,
      (r.prediction.probability * 100).toFixed(2),
      r.prediction.riskTier,
      `"${d1}"`,
      `"${d2}"`,
      r.imputedFields.length,
    ].join(',');
  });

  return [header, ...lines].join('\n');
}
