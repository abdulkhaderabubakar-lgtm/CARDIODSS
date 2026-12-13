import { INITIAL_GUIDELINE_CORPUS } from './guidelineCorpus.ts';
import type { GuidelineChunk, RetrievedGuideline } from '../src/types/clinical.ts';

const STOP_WORDS = new Set([
  'a', 'an', 'the', 'and', 'or', 'for', 'of', 'to', 'in', 'with', 'on', 'at', 'by',
  'is', 'are', 'be', 'as', 'from', 'that', 'this', 'who', 'can', 'may', 'should',
  'patient', 'patients', 'guideline', 'guidelines', 'clinical', 'risk', 'management',
]);

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s/-]/g, ' ')
    .split(/[\s/]+/)
    .filter((tok) => tok.length > 1 && !STOP_WORDS.has(tok));
}

export class GuidelineVectorStore {
  private chunks: GuidelineChunk[];

  constructor() {
    this.chunks = [...INITIAL_GUIDELINE_CORPUS];
  }

  listChunks(search?: string): GuidelineChunk[] {
    if (!search || !search.trim()) {
      return this.chunks;
    }
    const q = search.toLowerCase().trim();
    return this.chunks.filter(
      (c) =>
        c.text.toLowerCase().includes(q) ||
        c.section.toLowerCase().includes(q) ||
        c.source.toLowerCase().includes(q) ||
        c.tags.some((t) => t.toLowerCase().includes(q))
    );
  }

  addCustomChunk(input: {
    source: string;
    page: number;
    section: string;
    text: string;
    tags?: string[];
  }): GuidelineChunk {
    const chunk: GuidelineChunk = {
      id: `custom-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      source: input.source.trim(),
      shortSource: input.source.trim().slice(0, 32),
      page: Math.max(1, Math.round(input.page || 1)),
      section: input.section.trim() || 'Custom Clinical Note',
      text: input.text.trim(),
      tags: input.tags?.length ? input.tags : inferClinicalTags(input.text),
    };
    this.chunks.unshift(chunk);
    return chunk;
  }

  ingestPdfPages(filename: string, pages: string[]): { chunksAdded: number; pagesProcessed: number } {
    const cleanSource = filename.replace(/\.pdf$/i, '').trim() || 'Uploaded Guideline PDF';
    const shortSource = cleanSource.slice(0, 34);
    const newChunks: GuidelineChunk[] = [];
    let pagesProcessed = 0;

    pages.forEach((rawPage, idx) => {
      const normalized = rawPage.replace(/\s+/g, ' ').trim();
      if (normalized.length < 50) return;
      pagesProcessed += 1;
      const pageNum = idx + 1;
      const subChunks = chunkPageText(normalized, 600, 100);
      subChunks.forEach((chunkText, cIdx) => {
        newChunks.push({
          id: `pdf-${Date.now()}-${pageNum}-${cIdx}`,
          source: filename,
          shortSource,
          page: pageNum,
          section: `${shortSource} (Excerpt ${cIdx + 1})`,
          text: chunkText,
          tags: inferClinicalTags(chunkText),
        });
      });
    });

    this.chunks = [...newChunks, ...this.chunks];
    return { chunksAdded: newChunks.length, pagesProcessed };
  }

  removeSource(sourceName: string): number {
    const before = this.chunks.length;
    this.chunks = this.chunks.filter((c) => c.source !== sourceName);
    return before - this.chunks.length;
  }

  /**
   * BM25 + tag-boosted TF-IDF similarity scoring across all indexed guideline chunks.
   */
  retrieve(query: string, topK = 4): RetrievedGuideline[] {
    const queryTokens = tokenize(query);
    if (queryTokens.length === 0) {
      return this.chunks.slice(0, topK).map((c) => ({ ...c, score: 0.5 }));
    }

    const docsTokens = this.chunks.map((c) => {
      const combined = `${c.section} ${c.tags.join(' ')} ${c.tags.join(' ')} ${c.text}`;
      return tokenize(combined);
    });

    const N = docsTokens.length;
    const avgDocLen =
      docsTokens.reduce((acc, tokens) => acc + tokens.length, 0) / Math.max(1, N);

    // Document frequency per query token
    const df = new Map<string, number>();
    for (const qt of new Set(queryTokens)) {
      let count = 0;
      for (const dt of docsTokens) {
        if (dt.includes(qt)) count++;
      }
      df.set(qt, count);
    }

    const k1 = 1.5;
    const b = 0.75;

    const scored: RetrievedGuideline[] = this.chunks.map((chunk, idx) => {
      const dt = docsTokens[idx];
      const docLen = dt.length;
      const tfMap = new Map<string, number>();
      for (const tok of dt) {
        tfMap.set(tok, (tfMap.get(tok) ?? 0) + 1);
      }

      let bm25 = 0;
      for (const qt of queryTokens) {
        const tf = tfMap.get(qt) ?? 0;
        if (tf === 0) continue;
        const docFreq = df.get(qt) ?? 0;
        const idf = Math.log(1 + (N - docFreq + 0.5) / (docFreq + 0.5));
        const denom = tf + k1 * (1 - b + b * (docLen / avgDocLen));
        bm25 += idf * ((tf * (k1 + 1)) / denom);
      }

      // Exact phrase / tag bonus
      const lowerQuery = query.toLowerCase();
      let tagBonus = 0;
      for (const tag of chunk.tags) {
        if (lowerQuery.includes(tag.toLowerCase())) {
          tagBonus += 1.4;
        }
      }

      const rawScore = bm25 + tagBonus;
      // Normalize to a clean 0..1 similarity confidence range
      const normalized = 1 - Math.exp(-rawScore / 5.5);

      return {
        ...chunk,
        score: Number(normalized.toFixed(3)),
      };
    });

    scored.sort((a, b) => b.score - a.score);
    return scored.slice(0, topK);
  }
}

const CLINICAL_TAG_PATTERNS: Array<{ tag: string; pattern: RegExp }> = [
  { tag: 'systolic blood pressure', pattern: /systolic|hypertension|blood pressure|\bbp\b|mmhg/i },
  { tag: 'cholesterol', pattern: /cholesterol|ldl|statin|lipid|dyslipidemia/i },
  { tag: 'smoking', pattern: /smok|tobacco|nicotine|cessation|cigarette/i },
  { tag: 'diabetes', pattern: /diabet|glucose|glycem|hba1c|metformin|sglt2|glp-1/i },
  { tag: 'aspirin', pattern: /aspirin|antiplatelet|bleeding/i },
  { tag: 'bmi', pattern: /bmi|obesity|overweight|weight|physical activity|exercise|diet/i },
  { tag: 'stroke', pattern: /stroke|cerebrovascular|tia/i },
];

function inferClinicalTags(text: string): string[] {
  const tags = CLINICAL_TAG_PATTERNS.filter((p) => p.pattern.test(text)).map((p) => p.tag);
  return tags.length > 0 ? tags : ['uploaded guideline', 'cardiovascular'];
}

function chunkPageText(text: string, chunkSize = 600, overlap = 100): string[] {
  const chunks: string[] = [];
  let start = 0;
  while (start < text.length) {
    const end = Math.min(text.length, start + chunkSize);
    chunks.push(text.slice(start, end).trim());
    if (end >= text.length) break;
    start += chunkSize - overlap;
  }
  return chunks.filter((c) => c.length >= 40);
}

export const guidelineStore = new GuidelineVectorStore();
