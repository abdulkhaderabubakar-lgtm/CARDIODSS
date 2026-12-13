# CardioDSS — Cardiovascular Risk Predictor & Clinical Guideline Assistant

> **Disclaimer:** CardioDSS is an educational and research portfolio prototype. It is **not** a cleared medical device and must **not** be used for clinical diagnosis, prescribing, or patient care decisions.

## Overview
CardioDSS is an end-to-end AI/ML Clinical Decision Support System (CDSS) prototype built around 10-year Coronary Heart Disease (CHD) risk stratification and evidence-grounded clinical guideline retrieval.

### Core Capabilities
1. **10-Year CHD Risk Prediction & SHAP-Style Feature Attribution**
   - Evaluates the 15 Framingham Heart Study clinical features (`age`, `male`, `education`, `currentSmoker`, `cigsPerDay`, `BPMeds`, `prevalentStroke`, `prevalentHyp`, `diabetes`, `totChol`, `sysBP`, `diaBP`, `BMI`, `heartRate`, `glucose`).
   - Decomposes each patient's predicted probability against the Framingham cohort baseline (`15.2%`) using exact additive feature attribution (`SHAP Delta` in percentage points and log-odds).
2. **Evidence-Grounded Guideline Assistant (RAG)**
   - Indexes clinical guideline excerpts from the *2019 ACC/AHA Primary Prevention Guideline* and *WHO HEARTS Technical Package* with page-level metadata.
   - Retrieves top-matching chunks using BM25 + clinical tag boosting, then synthesizes structured considerations grounded strictly in the retrieved excerpts with clickable page citations and follow-up clinical Q&A.
   - Supports uploading custom digital-text clinical PDFs (`unpdf` page-by-page extraction and overlapping 600-char chunking) directly into the live retrieval index.
3. **Batch Cohort Triage (CSV Screening)**
   - Parses Framingham-compatible CSV cohorts, applies cohort median imputation to missing lab fields, scores every record, and provides risk-tier filtering, sorting, patient drill-down, and scored CSV export.
4. **Modifiable Risk Counterfactual Simulator**
   - Simulates interventions (smoking cessation, blood pressure control, lipid lowering, glycemic/weight targets) to compare current vs. projected 10-year risk and estimated Number Needed to Treat (NNT).
5. **Model Validation, Fairness & RAG Benchmarks**
   - Documents Framingham validation metrics comparing Logistic Regression, Random Forest, and Isotonic-Calibrated XGBoost (`ROC-AUC`, `PR-AUC`, `Brier Score`).
   - Includes an interactive decision threshold tuner (`0.10`–`0.60`), sex/age subgroup fairness audit, and live RAG retrieval evaluation (`Hit@3`, `MRR`).
6. **Clinician Case Notes, Cloud History & Visit Brief Export**
   - Optional Google Sign-In + Firebase Firestore persistence for saving patient evaluations and timestamped longitudinal notes across devices, alongside copy/Markdown/print-ready clinical visit summaries.

## Architecture
- **Frontend:** React 19, TypeScript, Tailwind CSS v4, custom SVG data visualizations
- **Backend:** Express + Node.js (`server.ts`)
- **AI / RAG:** `@google/genai` (`gemini-4-hydrogen`) server-side synthesis + BM25 vector store + `unpdf` PDF ingestion
- **Auth & Persistence:** Firebase Authentication (Google Sign-In) + Cloud Firestore with hardened owner-scoped `firestore.rules`

## Local Development
```bash
npm install
npm run dev
```
Configure `GEMINI_API_KEY` in `.env` (or in AI Studio **Settings > Secrets**) to enable live guideline synthesis and follow-up Q&A.
