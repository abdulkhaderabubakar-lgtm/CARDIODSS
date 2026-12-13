import React, { useState } from 'react';
import { BookOpen, ChevronDown, ChevronUp, RefreshCw, Send } from 'lucide-react';
import type { GuidelineResponse, RetrievedGuideline } from '../types/clinical.ts';

interface GuidelineAssistantPanelProps {
  guidelineData: GuidelineResponse | null;
  isLoading: boolean;
  error: string | null;
  onRefresh: () => void;
  onAskFollowUp: (question: string) => Promise<{ answer: string; citations: RetrievedGuideline[] }>;
}

const SUGGESTED_QUESTIONS = [
  'When is combination antihypertensive therapy preferred?',
  'What statin intensity applies to this patient risk tier?',
  'Should low-dose aspirin be initiated for primary prevention?',
  'What follow-up interval is recommended after initiating therapy?',
];

export function GuidelineAssistantPanel({
  guidelineData,
  isLoading,
  error,
  onRefresh,
  onAskFollowUp,
}: GuidelineAssistantPanelProps) {
  const [showCitations, setShowCitations] = useState(false);
  const [highlightedCitationKey, setHighlightedCitationKey] = useState<string | null>(null);
  const [question, setQuestion] = useState('');
  const [chatHistory, setChatHistory] = useState<
    Array<{ question: string; answer: string; citations: RetrievedGuideline[] }>
  >([]);
  const [isAsking, setIsAsking] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);

  const handleCitationClick = (citLabel: string) => {
    setShowCitations(true);
    setHighlightedCitationKey(citLabel);
  };

  const handleAsk = async (qText: string) => {
    const trimmed = qText.trim();
    if (!trimmed || isAsking) return;
    setIsAsking(true);
    setChatError(null);
    try {
      const res = await onAskFollowUp(trimmed);
      setChatHistory((prev) => [...prev, { question: trimmed, answer: res.answer, citations: res.citations }]);
      setQuestion('');
    } catch (err: unknown) {
      setChatError(err instanceof Error ? err.message : 'Unable to answer follow-up question.');
    } finally {
      setIsAsking(false);
    }
  };

  return (
    <section className="bg-white border border-slate-200 rounded-lg p-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-4 border-b border-slate-200">
        <div>
          <div className="flex items-center gap-2">
            <BookOpen className="w-4 h-4 text-sky-700 shrink-0" />
            <h3 className="text-base font-semibold text-slate-900">
              Evidence-Grounded Clinical Guideline Assistant
            </h3>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            Synthesized strictly from retrieved ACC/AHA Primary Prevention &amp; WHO HEARTS excerpts with page citations
          </p>
        </div>

        <button
          type="button"
          onClick={onRefresh}
          disabled={isLoading}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 hover:text-slate-900 bg-slate-100 hover:bg-slate-200/80 disabled:opacity-50 rounded-md transition-colors whitespace-nowrap self-start sm:self-auto"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
          {isLoading ? 'Synthesizing...' : 'Regenerate Guidance'}
        </button>
      </div>

      {/* Loading Skeleton */}
      {isLoading && (
        <div className="py-5 space-y-3" aria-busy="true">
          <div className="h-4 bg-slate-100 rounded w-3/4 animate-pulse" />
          <div className="h-4 bg-slate-100 rounded w-full animate-pulse" />
          <div className="h-4 bg-slate-100 rounded w-5/6 animate-pulse" />
          <div className="pt-2 space-y-2">
            <div className="h-12 bg-slate-50 border border-slate-100 rounded animate-pulse" />
            <div className="h-12 bg-slate-50 border border-slate-100 rounded animate-pulse" />
          </div>
        </div>
      )}

      {/* Error State */}
      {!isLoading && error && (
        <div className="mt-4 p-4 bg-rose-50 border border-rose-200 rounded-md text-xs text-rose-800">
          <div className="font-semibold mb-1">Guideline Synthesis Unavailable</div>
          <p>{error}</p>
        </div>
      )}

      {/* Empty Initial State */}
      {!isLoading && !error && !guidelineData && (
        <div className="py-8 text-center">
          <p className="text-sm text-slate-600 mb-3">
            Run risk evaluation to retrieve matching ACC/AHA and WHO HEARTS clinical guideline recommendations for this patient profile.
          </p>
          <button
            type="button"
            onClick={onRefresh}
            className="px-4 py-2 bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold rounded-md transition-colors"
          >
            Retrieve Clinical Guidelines
          </button>
        </div>
      )}

      {/* Populated Grounded Output */}
      {!isLoading && !error && guidelineData && (
        <div className="mt-4 space-y-5">
          {/* Auto-Constructed Query */}
          <div className="text-xs text-slate-500">
            <span className="font-medium text-slate-700">Retrieval Query: </span>
            <span className="font-mono text-[11px]">{guidelineData.queryUsed}</span>
          </div>

          {/* Executive Summary */}
          <p className="text-sm text-slate-800 leading-relaxed bg-slate-50 border border-slate-200/80 rounded-md p-3.5">
            {guidelineData.summary}
          </p>

          {/* Structured Guideline Considerations */}
          {guidelineData.bullets.length > 0 && (
            <div className="divide-y divide-slate-200 border border-slate-200 rounded-md">
              {guidelineData.bullets.map((b, idx) => (
                <div key={idx} className="p-3.5 text-sm">
                  <div className="flex flex-wrap items-baseline justify-between gap-2 mb-1">
                    <span className="text-xs font-semibold text-slate-900">{b.category}</span>
                    <div className="flex flex-wrap items-center gap-2">
                      {b.citations.map((cit, cIdx) => (
                        <button
                          key={cIdx}
                          type="button"
                          onClick={() => handleCitationClick(cit)}
                          className="text-[11px] font-mono text-sky-700 hover:text-sky-900 hover:underline"
                        >
                          [{cit}]
                        </button>
                      ))}
                    </div>
                  </div>
                  <p className="text-xs sm:text-sm text-slate-700 leading-relaxed">
                    {b.recommendation}
                  </p>
                </div>
              ))}
            </div>
          )}

          {/* Uncovered Factors Explicit Transparency */}
          {guidelineData.uncoveredFactors.length > 0 && (
            <div className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-md p-3">
              <span className="font-semibold">Not directly covered in retrieved excerpts: </span>
              <span>{guidelineData.uncoveredFactors.join(' · ')}</span>
            </div>
          )}

          {/* Expandable Retrieved Source Excerpts */}
          <div className="border-t border-slate-200 pt-4">
            <button
              type="button"
              onClick={() => setShowCitations((v) => !v)}
              className="flex items-center justify-between w-full text-left text-xs font-semibold text-slate-700 hover:text-slate-900 py-1"
            >
              <span>
                Retrieved Guideline Excerpts ({guidelineData.citations.length} chunks ranked by BM25 similarity)
              </span>
              {showCitations ? (
                <ChevronUp className="w-4 h-4 text-slate-500" />
              ) : (
                <ChevronDown className="w-4 h-4 text-slate-500" />
              )}
            </button>

            {showCitations && (
              <div className="mt-3 space-y-2.5">
                {guidelineData.citations.map((cit) => {
                  const isHighlighted =
                    highlightedCitationKey &&
                    (highlightedCitationKey.includes(String(cit.page)) ||
                      highlightedCitationKey.toLowerCase().includes(cit.shortSource.toLowerCase()));
                  return (
                    <div
                      key={cit.id}
                      className={`p-3 rounded-md border text-xs transition-colors ${
                        isHighlighted
                          ? 'bg-sky-50/70 border-sky-300'
                          : 'bg-slate-50 border-slate-200'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                        <span className="font-semibold text-slate-900">
                          {cit.source} · Page {cit.page}
                        </span>
                        <span className="font-mono tabular-nums text-[11px] text-slate-500">
                          {cit.section} · Similarity {(cit.score * 100).toFixed(0)}%
                        </span>
                      </div>
                      <p className="text-slate-700 leading-relaxed">{cit.text}</p>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Grounded Follow-Up Q&A */}
          <div className="border-t border-slate-200 pt-4">
            <div className="text-xs font-semibold text-slate-800 mb-2">
              Ask a Follow-Up Question Grounded in the Corpus
            </div>
            <div className="flex flex-wrap gap-2 mb-3">
              {SUGGESTED_QUESTIONS.map((sq) => (
                <button
                  key={sq}
                  type="button"
                  onClick={() => handleAsk(sq)}
                  disabled={isAsking}
                  className="text-left text-xs text-sky-700 hover:text-sky-900 hover:underline disabled:opacity-50"
                >
                  {sq}
                </button>
              ))}
            </div>

            {chatHistory.length > 0 && (
              <div className="space-y-3 mb-3">
                {chatHistory.map((item, idx) => (
                  <div key={idx} className="bg-slate-50 border border-slate-200 rounded-md p-3 text-xs space-y-1.5">
                    <div className="font-semibold text-slate-900">Q: {item.question}</div>
                    <div className="text-slate-700 leading-relaxed whitespace-pre-line">{item.answer}</div>
                  </div>
                ))}
              </div>
            )}

            {chatError && (
              <div className="mb-2 text-xs text-rose-700">{chatError}</div>
            )}

            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleAsk(question);
              }}
              className="flex items-center gap-2"
            >
              <input
                type="text"
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                placeholder="Ask about BP targets, statin eligibility, aspirin caveats, or follow-up intervals..."
                className="flex-1 text-xs bg-white border border-slate-300 rounded-md px-3 py-2 focus:outline-none focus:border-sky-600"
              />
              <button
                type="submit"
                disabled={isAsking || !question.trim()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-slate-900 hover:bg-slate-800 disabled:bg-slate-400 text-white text-xs font-medium rounded-md transition-colors whitespace-nowrap"
              >
                <Send className="w-3.5 h-3.5" />
                {isAsking ? 'Asking...' : 'Ask'}
              </button>
            </form>
          </div>
        </div>
      )}
    </section>
  );
}
