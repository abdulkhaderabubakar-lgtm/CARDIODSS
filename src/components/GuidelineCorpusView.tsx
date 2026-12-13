import React, { useEffect, useRef, useState } from 'react';
import { FileUp, Plus, Search, Trash2 } from 'lucide-react';
import type { GuidelineChunk } from '../types/clinical.ts';

export function GuidelineCorpusView() {
  const [chunks, setChunks] = useState<GuidelineChunk[]>([]);
  const [search, setSearch] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // PDF upload state
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [isUploadingPdf, setIsUploadingPdf] = useState(false);
  const [uploadStatus, setUploadStatus] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);

  // Add custom guideline excerpt form
  const [showAddForm, setShowAddForm] = useState(false);
  const [source, setSource] = useState('');
  const [page, setPage] = useState('1');
  const [section, setSection] = useState('');
  const [text, setText] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [addMessage, setAddMessage] = useState<string | null>(null);

  const fetchCorpus = async (query: string) => {
    setIsLoading(true);
    setError(null);
    try {
      const url = query.trim()
        ? `/api/guidelines/corpus?q=${encodeURIComponent(query.trim())}`
        : '/api/guidelines/corpus';
      const res = await fetch(url);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to load guideline corpus.');
      setChunks(data.chunks ?? []);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to load corpus.');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchCorpus(search);
    }, 180);
    return () => clearTimeout(timer);
  }, [search]);

  const handlePdfUpload = async (file: File) => {
    if (!file.name.toLowerCase().endsWith('.pdf')) {
      setUploadError('Please select a valid .pdf file.');
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setUploadError('PDF file exceeds 10 MB limit.');
      return;
    }

    setIsUploadingPdf(true);
    setUploadError(null);
    setUploadStatus(null);

    try {
      const base64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result ?? ''));
        reader.onerror = () => reject(new Error('Failed to read PDF file.'));
        reader.readAsDataURL(file);
      });

      const res = await fetch('/api/guidelines/upload-pdf', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ filename: file.name, base64 }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to parse and index PDF.');

      setUploadStatus(
        `Indexed "${data.source}" (${data.pagesProcessed} of ${data.totalPages} pages · ${data.chunksAdded} chunks added to RAG index).`
      );
      fetchCorpus(search);
    } catch (err: unknown) {
      setUploadError(err instanceof Error ? err.message : 'PDF upload failed.');
    } finally {
      setIsUploadingPdf(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleRemoveSource = async (sourceName: string) => {
    try {
      const res = await fetch(
        `/api/guidelines/source?source=${encodeURIComponent(sourceName)}`,
        { method: 'DELETE' }
      );
      if (res.ok) {
        setUploadStatus(`Removed chunks from "${sourceName}".`);
        fetchCorpus(search);
      }
    } catch {
      // Ignore transient errors
    }
  };

  const handleIngest = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setAddMessage(null);
    try {
      const res = await fetch('/api/guidelines/ingest', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          source,
          page: Number(page) || 1,
          section,
          text,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to index excerpt.');
      setSource('');
      setPage('1');
      setSection('');
      setText('');
      setShowAddForm(false);
      setAddMessage('Added excerpt to live RAG retrieval index.');
      fetchCorpus(search);
    } catch (err: unknown) {
      setAddMessage(err instanceof Error ? err.message : 'Failed to add excerpt.');
    } finally {
      setSubmitting(false);
    }
  };

  const distinctSources = Array.from(new Set(chunks.map((c) => c.source)));

  return (
    <div className="space-y-6">
      <section className="bg-white border border-slate-200 rounded-lg p-5">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">
              Indexed Clinical Guideline Corpus (RAG Store)
            </h2>
            <p className="text-xs text-slate-500 mt-1">
              Chunked guideline excerpts from ACC/AHA, WHO HEARTS, and your uploaded clinical PDFs indexed page-by-page for grounded retrieval.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <input
              ref={fileInputRef}
              type="file"
              accept="application/pdf,.pdf"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) handlePdfUpload(f);
              }}
            />
            <button
              type="button"
              disabled={isUploadingPdf}
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-sky-600 hover:bg-sky-700 disabled:bg-sky-400 rounded-md transition-colors whitespace-nowrap"
            >
              <FileUp className="w-3.5 h-3.5" />
              {isUploadingPdf ? 'Parsing PDF...' : 'Upload Guideline PDF'}
            </button>
            <button
              type="button"
              onClick={() => setShowAddForm((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200/80 rounded-md transition-colors whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              {showAddForm ? 'Close Note Form' : 'Add Text Excerpt'}
            </button>
          </div>
        </div>

        {/* Upload feedback */}
        {uploadStatus && (
          <div className="mt-3 p-3 bg-emerald-50 border border-emerald-200 rounded-md text-xs text-emerald-800">
            {uploadStatus}
          </div>
        )}
        {uploadError && (
          <div className="mt-3 p-3 bg-rose-50 border border-rose-200 rounded-md text-xs text-rose-800">
            {uploadError}
          </div>
        )}

        {/* Active Sources Summary */}
        {distinctSources.length > 0 && (
          <div className="mt-4 pt-3 border-t border-slate-100 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-slate-600">
            <span className="font-medium text-slate-700">Indexed Documents:</span>
            {distinctSources.map((srcName) => {
              const count = chunks.filter((c) => c.source === srcName).length;
              const isBuiltIn =
                srcName.startsWith('2019 ACC/AHA') || srcName.startsWith('WHO HEARTS');
              return (
                <span key={srcName} className="inline-flex items-center gap-1.5">
                  <span>
                    {srcName} (<span className="font-mono tabular-nums">{count}</span>)
                  </span>
                  {!isBuiltIn && (
                    <button
                      type="button"
                      onClick={() => handleRemoveSource(srcName)}
                      title={`Remove ${srcName}`}
                      className="text-slate-400 hover:text-rose-600"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  )}
                </span>
              );
            })}
          </div>
        )}

        {/* Search Input */}
        <div className="mt-4 relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter indexed chunks by keyword (e.g., statin, Stage 2, varenicline, aspirin, Page 24)..."
            className="w-full pl-9 pr-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-md focus:outline-none focus:border-sky-600"
          />
        </div>

        {addMessage && (
          <div className="mt-3 text-xs text-emerald-700 font-medium">{addMessage}</div>
        )}

        {/* Custom Excerpt Form */}
        {showAddForm && (
          <form
            onSubmit={handleIngest}
            className="mt-4 p-4 bg-slate-50 border border-slate-200 rounded-md space-y-3"
          >
            <div className="text-xs font-semibold text-slate-800">
              Add Clinical Guideline Excerpt to Session RAG Index
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
              <input
                type="text"
                required
                value={source}
                onChange={(e) => setSource(e.target.value)}
                placeholder="Document title (e.g. ESC Dyslipidemia 2023)"
                className="sm:col-span-2 text-xs bg-white border border-slate-300 rounded px-2.5 py-2 focus:outline-none focus:border-sky-600"
              />
              <input
                type="text"
                required
                value={section}
                onChange={(e) => setSection(e.target.value)}
                placeholder="Section title"
                className="text-xs bg-white border border-slate-300 rounded px-2.5 py-2 focus:outline-none focus:border-sky-600"
              />
              <input
                type="number"
                min={1}
                required
                value={page}
                onChange={(e) => setPage(e.target.value)}
                placeholder="Page #"
                className="text-xs font-mono bg-white border border-slate-300 rounded px-2.5 py-2 focus:outline-none focus:border-sky-600"
              />
            </div>
            <textarea
              required
              rows={3}
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="Paste verbatim clinical guideline excerpt text (minimum 20 characters)..."
              className="w-full text-xs bg-white border border-slate-300 rounded px-2.5 py-2 focus:outline-none focus:border-sky-600"
            />
            <div className="flex justify-end">
              <button
                type="submit"
                disabled={submitting}
                className="px-4 py-2 bg-sky-600 hover:bg-sky-700 disabled:bg-sky-400 text-white text-xs font-semibold rounded-md transition-colors"
              >
                {submitting ? 'Indexing...' : 'Add to RAG Vector Store'}
              </button>
            </div>
          </form>
        )}
      </section>

      {/* Chunks List */}
      {error && (
        <div className="p-4 bg-rose-50 border border-rose-200 rounded-md text-xs text-rose-800">
          {error}
        </div>
      )}

      {isLoading ? (
        <div className="space-y-3">
          <div className="h-24 bg-white border border-slate-200 rounded-lg animate-pulse" />
          <div className="h-24 bg-white border border-slate-200 rounded-lg animate-pulse" />
        </div>
      ) : chunks.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-lg p-8 text-center text-xs text-slate-500">
          No guideline chunks matched "{search}". Try clearing your search filter.
        </div>
      ) : (
        <div className="space-y-3">
          {chunks.map((chunk) => (
            <article
              key={chunk.id}
              className="bg-white border border-slate-200 rounded-lg p-4"
            >
              <div className="flex flex-wrap items-baseline justify-between gap-2 mb-1.5">
                <h3 className="text-sm font-semibold text-slate-900">{chunk.section}</h3>
                <span className="text-xs font-mono text-slate-500">
                  {chunk.shortSource} · Page {chunk.page}
                </span>
              </div>
              <p className="text-xs sm:text-sm text-slate-700 leading-relaxed">{chunk.text}</p>
              <div className="mt-2.5 text-[11px] text-slate-400">
                {chunk.source} · Keywords: {chunk.tags.join(', ')}
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
