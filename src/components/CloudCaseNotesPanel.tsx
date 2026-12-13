import React, { useEffect, useState } from 'react';
import { Cloud, LogIn, LogOut, Plus, Save, Trash2 } from 'lucide-react';
import type { User } from 'firebase/auth';
import type {
  CaseProgressNote,
  CloudPatientCase,
  NoteCategory,
  PatientFeatures,
  RiskPredictionResult,
} from '../types/clinical.ts';
import {
  addCaseProgressNote,
  deleteCaseProgressNote,
  deleteCloudPatientCase,
  savePatientCaseToCloud,
  signInWithGoogle,
  signOutClinician,
  subscribeToCaseNotes,
  updateCaseClinicianNote,
} from '../firebase.ts';

interface CloudCaseNotesPanelProps {
  authReady: boolean;
  user: User | null;
  cloudCases: CloudPatientCase[];
  cloudError: string | null;
  activePatient: PatientFeatures;
  activePrediction: RiskPredictionResult;
  onLoadCase: (patient: PatientFeatures) => void;
}

const NOTE_CATEGORIES: NoteCategory[] = [
  'Assessment',
  'Medication Plan',
  'Lifestyle Goal',
  'Follow-Up',
];

export function CloudCaseNotesPanel({
  authReady,
  user,
  cloudCases,
  cloudError,
  activePatient,
  activePrediction,
  onLoadCase,
}: CloudCaseNotesPanelProps) {
  const [caseLabel, setCaseLabel] = useState('');
  const [initialNote, setInitialNote] = useState('');
  const [isSavingCase, setIsSavingCase] = useState(false);
  const [actionFeedback, setActionFeedback] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const [selectedCaseId, setSelectedCaseId] = useState<string | null>(null);
  const [editedSummaryNote, setEditedSummaryNote] = useState('');
  const [isUpdatingNote, setIsUpdatingNote] = useState(false);

  const [progressNotes, setProgressNotes] = useState<CaseProgressNote[]>([]);
  const [noteCategory, setNoteCategory] = useState<NoteCategory>('Assessment');
  const [noteContent, setNoteContent] = useState('');
  const [isAddingProgress, setIsAddingProgress] = useState(false);

  const selectedCase = cloudCases.find((c) => c.id === selectedCaseId) ?? null;

  useEffect(() => {
    if (!selectedCaseId && cloudCases.length > 0) {
      setSelectedCaseId(cloudCases[0].id);
      setEditedSummaryNote(cloudCases[0].clinicianNote);
    } else if (selectedCase) {
      setEditedSummaryNote(selectedCase.clinicianNote);
    }
  }, [cloudCases, selectedCaseId, selectedCase]);

  useEffect(() => {
    if (!authReady || !user?.uid || !selectedCaseId) {
      setProgressNotes([]);
      return;
    }
    const unsub = subscribeToCaseNotes(
      user.uid,
      selectedCaseId,
      (notes) => setProgressNotes(notes),
      (err) => setActionError(err.message)
    );
    return unsub;
  }, [authReady, user?.uid, selectedCaseId]);

  const handleSignIn = async () => {
    setActionError(null);
    try {
      await signInWithGoogle();
    } catch (err: unknown) {
      setActionError(err instanceof Error ? err.message : 'Google sign-in failed.');
    }
  };

  const handleSignOut = async () => {
    setActionError(null);
    setSelectedCaseId(null);
    await signOutClinician();
  };

  const handleSaveToCloud = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setIsSavingCase(true);
    setActionError(null);
    setActionFeedback(null);
    try {
      const defaultLabel = `${Math.round(activePatient.age)}${activePatient.male ? 'M' : 'F'} · SBP ${Math.round(activePatient.sysBP)} · ${activePrediction.riskTier}`;
      const newId = await savePatientCaseToCloud({
        label: caseLabel.trim() || defaultLabel,
        patient: activePatient,
        probability: activePrediction.probability,
        riskTier: activePrediction.riskTier,
        topDriverSummary: activePrediction.topDriversText[0] ?? 'Baseline risk profile',
        clinicianNote: initialNote.trim(),
      });
      setSelectedCaseId(newId);
      setCaseLabel('');
      setInitialNote('');
      setActionFeedback('Saved evaluation to cloud history.');
    } catch (err: unknown) {
      setActionError(err instanceof Error ? err.message : 'Failed to save case.');
    } finally {
      setIsSavingCase(false);
    }
  };

  const handleUpdateSummaryNote = async () => {
    if (!selectedCase) return;
    setIsUpdatingNote(true);
    setActionError(null);
    setActionFeedback(null);
    try {
      await updateCaseClinicianNote(selectedCase.id, editedSummaryNote);
      setActionFeedback('Updated clinical summary note.');
    } catch (err: unknown) {
      setActionError(err instanceof Error ? err.message : 'Failed to update note.');
    } finally {
      setIsUpdatingNote(false);
    }
  };

  const handleAddProgressNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCase || !noteContent.trim()) return;
    setIsAddingProgress(true);
    setActionError(null);
    try {
      await addCaseProgressNote({
        caseId: selectedCase.id,
        category: noteCategory,
        content: noteContent,
      });
      setNoteContent('');
    } catch (err: unknown) {
      setActionError(err instanceof Error ? err.message : 'Failed to add progress note.');
    } finally {
      setIsAddingProgress(false);
    }
  };

  const handleDeleteCase = async (id: string) => {
    setActionError(null);
    try {
      await deleteCloudPatientCase(id);
      if (selectedCaseId === id) {
        setSelectedCaseId(null);
      }
    } catch (err: unknown) {
      setActionError(err instanceof Error ? err.message : 'Failed to delete case.');
    }
  };

  return (
    <section className="bg-white border border-slate-200 rounded-lg p-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-4 border-b border-slate-200">
        <div>
          <div className="flex items-center gap-2">
            <Cloud className="w-4 h-4 text-sky-700 shrink-0" />
            <h3 className="text-base font-semibold text-slate-900">
              Clinician Case Notes &amp; Cloud History
            </h3>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            Persist patient risk evaluations and timestamped follow-up notes across sessions and devices
          </p>
        </div>

        {authReady && user ? (
          <div className="flex items-center gap-3 text-xs shrink-0">
            <span className="text-slate-600 truncate max-w-[200px]">
              {user.email || user.displayName}
            </span>
            <button
              type="button"
              onClick={handleSignOut}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 font-medium text-slate-700 bg-slate-100 hover:bg-slate-200/80 rounded-md transition-colors whitespace-nowrap"
            >
              <LogOut className="w-3.5 h-3.5" />
              Sign Out
            </button>
          </div>
        ) : (
          <button
            type="button"
            disabled={!authReady}
            onClick={handleSignIn}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 disabled:bg-slate-400 rounded-md transition-colors whitespace-nowrap self-start sm:self-auto"
          >
            <LogIn className="w-3.5 h-3.5" />
            {authReady ? 'Sign in with Google' : 'Initializing...'}
          </button>
        )}
      </div>

      {(cloudError || actionError) && (
        <div className="mt-4 p-3 bg-rose-50 border border-rose-200 rounded-md text-xs text-rose-800 break-words">
          {actionError || cloudError}
        </div>
      )}

      {actionFeedback && (
        <div className="mt-4 p-2.5 bg-emerald-50 border border-emerald-200 rounded-md text-xs text-emerald-800">
          {actionFeedback}
        </div>
      )}

      {!user ? (
        <div className="py-6 text-center space-y-2">
          <p className="text-xs sm:text-sm text-slate-600 max-w-xl mx-auto">
            Sign in with your Google account to save evaluated patient profiles, record clinical assessment notes, and synchronize your case history across devices.
          </p>
        </div>
      ) : (
        <div className="mt-4 grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Left: Save Current Case + Saved Cloud Cases List */}
          <div className="lg:col-span-5 space-y-4">
            <form
              onSubmit={handleSaveToCloud}
              className="p-3.5 bg-slate-50 border border-slate-200 rounded-md space-y-2.5"
            >
              <div className="text-xs font-semibold text-slate-800">
                Save Active Evaluation ({(activePrediction.probability * 100).toFixed(1)}% ·{' '}
                {activePrediction.riskTier})
              </div>
              <input
                type="text"
                maxLength={100}
                value={caseLabel}
                onChange={(e) => setCaseLabel(e.target.value)}
                placeholder={`Case label (default: ${Math.round(activePatient.age)}${activePatient.male ? 'M' : 'F'} · SBP ${Math.round(activePatient.sysBP)})`}
                className="w-full text-xs bg-white border border-slate-300 rounded px-2.5 py-1.5 focus:outline-none focus:border-sky-600"
              />
              <textarea
                rows={2}
                maxLength={2000}
                value={initialNote}
                onChange={(e) => setInitialNote(e.target.value)}
                placeholder="Initial clinician assessment or care plan note (optional)..."
                className="w-full text-xs bg-white border border-slate-300 rounded px-2.5 py-1.5 focus:outline-none focus:border-sky-600"
              />
              <button
                type="submit"
                disabled={isSavingCase}
                className="w-full inline-flex items-center justify-center gap-1.5 py-2 px-3 bg-sky-600 hover:bg-sky-700 disabled:bg-sky-400 text-white text-xs font-semibold rounded-md transition-colors"
              >
                <Save className="w-3.5 h-3.5" />
                {isSavingCase ? 'Saving to Cloud...' : 'Save Evaluation to Cloud'}
              </button>
            </form>

            <div>
              <div className="text-xs font-semibold text-slate-700 mb-2">
                Saved Cloud Cases ({cloudCases.length})
              </div>
              {cloudCases.length === 0 ? (
                <div className="p-4 border border-slate-200 rounded-md text-xs text-slate-500 text-center">
                  No cloud cases saved yet. Save the active evaluation above to begin tracking longitudinal notes.
                </div>
              ) : (
                <div className="divide-y divide-slate-200 border border-slate-200 rounded-md max-h-72 overflow-y-auto">
                  {cloudCases.map((c) => {
                    const isSelected = c.id === selectedCaseId;
                    return (
                      <div
                        key={c.id}
                        className={`p-2.5 text-xs transition-colors ${
                          isSelected ? 'bg-sky-50/70' : 'hover:bg-slate-50'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => setSelectedCaseId(c.id)}
                            className="text-left flex-1 min-w-0"
                          >
                            <div className="font-semibold text-slate-900 truncate">
                              {c.label}
                            </div>
                            <div className="text-[11px] font-mono tabular-nums text-slate-500 mt-0.5">
                              {(c.probability * 100).toFixed(1)}% · {c.riskTier}
                            </div>
                          </button>

                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedCaseId(c.id);
                                onLoadCase(c.patient);
                              }}
                              className="text-[11px] font-medium text-sky-700 hover:underline"
                            >
                              Load
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteCase(c.id)}
                              className="text-slate-400 hover:text-rose-600 p-0.5"
                              aria-label={`Delete ${c.label}`}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Right: Selected Case Summary Note & Timestamped Progress Notes */}
          <div className="lg:col-span-7 border border-slate-200 rounded-md p-4 flex flex-col justify-between space-y-4">
            {!selectedCase ? (
              <div className="py-12 text-center text-xs text-slate-500">
                Select a saved cloud case on the left to view or add clinical notes.
              </div>
            ) : (
              <>
                <div className="space-y-3">
                  <div className="flex flex-wrap items-baseline justify-between gap-2 pb-2 border-b border-slate-100">
                    <div>
                      <h4 className="text-sm font-semibold text-slate-900">
                        {selectedCase.label}
                      </h4>
                      <div className="text-[11px] font-mono text-slate-500">
                        {(selectedCase.probability * 100).toFixed(1)}% · {selectedCase.riskTier} ·{' '}
                        {selectedCase.topDriverSummary}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onLoadCase(selectedCase.patient)}
                      className="text-xs font-medium text-sky-700 hover:underline"
                    >
                      Load Vitals into Predictor
                    </button>
                  </div>

                  {/* Primary Summary Note */}
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Primary Case Summary Note
                    </label>
                    <textarea
                      rows={2}
                      maxLength={2000}
                      value={editedSummaryNote}
                      onChange={(e) => setEditedSummaryNote(e.target.value)}
                      placeholder="Summarize clinical impression, risk discussion, or medication plan..."
                      className="w-full text-xs bg-slate-50 border border-slate-200 rounded p-2 focus:outline-none focus:border-sky-600"
                    />
                    <div className="mt-1.5 flex justify-end">
                      <button
                        type="button"
                        disabled={isUpdatingNote}
                        onClick={handleUpdateSummaryNote}
                        className="px-3 py-1 bg-slate-900 hover:bg-slate-800 disabled:bg-slate-400 text-white text-[11px] font-medium rounded transition-colors"
                      >
                        {isUpdatingNote ? 'Saving...' : 'Update Summary Note'}
                      </button>
                    </div>
                  </div>

                  {/* Timestamped Progress Notes */}
                  <div className="pt-2 border-t border-slate-100">
                    <div className="text-xs font-semibold text-slate-800 mb-2">
                      Longitudinal Progress Notes ({progressNotes.length})
                    </div>
                    {progressNotes.length === 0 ? (
                      <div className="text-xs text-slate-400 py-2">
                        No follow-up notes logged for this case yet.
                      </div>
                    ) : (
                      <div className="space-y-2 max-h-44 overflow-y-auto pr-1">
                        {progressNotes.map((n) => (
                          <div
                            key={n.id}
                            className="p-2.5 bg-slate-50 border border-slate-200/80 rounded text-xs"
                          >
                            <div className="flex items-center justify-between gap-2 mb-1">
                              <span className="font-semibold text-slate-800">
                                {n.category}
                              </span>
                              <div className="flex items-center gap-2">
                                <span className="text-[11px] font-mono text-slate-400">
                                  {new Date(n.createdAtMs).toLocaleDateString()}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => deleteCaseProgressNote(selectedCase.id, n.id)}
                                  className="text-slate-400 hover:text-rose-600"
                                  aria-label="Delete progress note"
                                >
                                  <Trash2 className="w-3 h-3" />
                                </button>
                              </div>
                            </div>
                            <p className="text-slate-700 leading-relaxed">{n.content}</p>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                {/* Add Progress Note Form */}
                <form
                  onSubmit={handleAddProgressNote}
                  className="pt-3 border-t border-slate-200 flex flex-col sm:flex-row gap-2"
                >
                  <select
                    value={noteCategory}
                    onChange={(e) => setNoteCategory(e.target.value as NoteCategory)}
                    className="text-xs bg-slate-50 border border-slate-300 rounded-md px-2.5 py-2 focus:outline-none focus:border-sky-600"
                  >
                    {NOTE_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    maxLength={1500}
                    value={noteContent}
                    onChange={(e) => setNoteContent(e.target.value)}
                    placeholder="Add progress note (e.g., Initiated lisinopril 10mg; recheck BP in 4 wks)..."
                    className="flex-1 text-xs bg-white border border-slate-300 rounded-md px-2.5 py-2 focus:outline-none focus:border-sky-600"
                  />
                  <button
                    type="submit"
                    disabled={isAddingProgress || !noteContent.trim()}
                    className="inline-flex items-center justify-center gap-1 px-3 py-2 bg-sky-600 hover:bg-sky-700 disabled:bg-sky-400 text-white text-xs font-semibold rounded-md transition-colors whitespace-nowrap"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Add Note
                  </button>
                </form>
              </>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
