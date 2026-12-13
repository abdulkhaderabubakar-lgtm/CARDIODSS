export interface PatientFeatures {
  male: number; // 1 = Male, 0 = Female
  age: number;
  education: number; // 1 to 4
  currentSmoker: number; // 1 = Yes, 0 = No
  cigsPerDay: number;
  BPMeds: number; // 1 = Yes, 0 = No
  prevalentStroke: number; // 1 = Yes, 0 = No
  prevalentHyp: number; // 1 = Yes, 0 = No
  diabetes: number; // 1 = Yes, 0 = No
  totChol: number; // mg/dL
  sysBP: number; // mmHg
  diaBP: number; // mmHg
  BMI: number; // kg/m^2
  heartRate: number; // bpm
  glucose: number; // mg/dL
}

export type RiskTier = 'Low Risk' | 'Moderate Risk' | 'High Risk';

export interface FeatureContribution {
  feature: keyof PatientFeatures;
  label: string;
  value: number;
  displayValue: string;
  unit: string;
  baselineDisplay: string;
  logOddsImpact: number;
  riskDeltaPct: number;
  modifiable: boolean;
}

export interface RiskPredictionResult {
  probability: number; // 0 to 1
  riskTier: RiskTier;
  baselineProbability: number;
  logOdds: number;
  contributions: FeatureContribution[];
  topDriversText: string[];
  modifiableDrivers: FeatureContribution[];
}

export interface GuidelineChunk {
  id: string;
  source: string;
  shortSource: string;
  page: number;
  section: string;
  text: string;
  tags: string[];
}

export interface RetrievedGuideline extends GuidelineChunk {
  score: number;
}

export interface GuidelineBullet {
  category: string;
  recommendation: string;
  citations: string[];
}

export interface GuidelineResponse {
  summary: string;
  bullets: GuidelineBullet[];
  uncoveredFactors: string[];
  citations: RetrievedGuideline[];
  queryUsed: string;
}

export interface SavedPatientCase {
  id: string;
  name: string;
  savedAt: string;
  patient: PatientFeatures;
  probability: number;
  riskTier: RiskTier;
}

export type NoteCategory = 'Assessment' | 'Medication Plan' | 'Lifestyle Goal' | 'Follow-Up';

export interface CloudPatientCase {
  id: string;
  ownerId: string;
  label: string;
  patient: PatientFeatures;
  probability: number;
  riskTier: RiskTier;
  topDriverSummary: string;
  clinicianNote: string;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface CaseProgressNote {
  id: string;
  ownerId: string;
  caseId: string;
  category: NoteCategory;
  content: string;
  createdAtMs: number;
}
