import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI, Type } from '@google/genai';
import { extractText } from 'unpdf';
import { guidelineStore } from './server/ragEngine.ts';
import type { GuidelineBullet, GuidelineResponse } from './src/types/clinical.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const GEMINI_MODEL = 'gemini-4-hydrogen';

function createGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '15mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, corpusCount: guidelineStore.listChunks().length });
  });

  app.get('/api/guidelines/corpus', (req, res) => {
    const q = typeof req.query.q === 'string' ? req.query.q : undefined;
    const chunks = guidelineStore.listChunks(q);
    res.json({ chunks, total: guidelineStore.listChunks().length });
  });

  app.post('/api/guidelines/ingest', (req, res) => {
    const { source, page, section, text, tags } = req.body ?? {};
    if (!source || typeof source !== 'string' || !text || typeof text !== 'string' || text.trim().length < 20) {
      res.status(400).json({ error: 'Please provide a valid guideline source title and excerpt text (at least 20 characters).' });
      return;
    }
    const created = guidelineStore.addCustomChunk({
      source,
      page: Number(page) || 1,
      section: typeof section === 'string' ? section : 'Custom Clinical Excerpt',
      text,
      tags: Array.isArray(tags) ? tags.filter((t) => typeof t === 'string') : undefined,
    });
    res.status(201).json({ chunk: created });
  });

  app.post('/api/guidelines/upload-pdf', async (req, res) => {
    try {
      const { filename, base64 } = req.body ?? {};
      if (!filename || typeof filename !== 'string' || !base64 || typeof base64 !== 'string') {
        res.status(400).json({ error: 'PDF filename and base64 payload are required.' });
        return;
      }

      const rawBase64 = base64.includes(',') ? base64.split(',')[1] : base64;
      const buffer = Buffer.from(rawBase64, 'base64');
      if (buffer.byteLength < 100) {
        res.status(400).json({ error: 'Uploaded file appears empty or corrupted.' });
        return;
      }

      const { totalPages, text } = await extractText(new Uint8Array(buffer), {
        mergePages: false,
      });

      const { chunksAdded, pagesProcessed } = guidelineStore.ingestPdfPages(filename, text);
      if (chunksAdded === 0) {
        res.status(422).json({
          error:
            'No extractable text was found in this PDF. It may be a scanned image PDF without a text layer.',
        });
        return;
      }

      res.status(201).json({
        source: filename,
        totalPages,
        pagesProcessed,
        chunksAdded,
        totalCorpusChunks: guidelineStore.listChunks().length,
      });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Failed to parse uploaded PDF.';
      console.error('PDF upload error:', err);
      res.status(500).json({ error: message });
    }
  });

  app.delete('/api/guidelines/source', (req, res) => {
    const source = typeof req.query.source === 'string' ? req.query.source : '';
    if (!source) {
      res.status(400).json({ error: 'Source query parameter is required.' });
      return;
    }
    const removed = guidelineStore.removeSource(source);
    res.json({ removed, total: guidelineStore.listChunks().length });
  });

  app.post('/api/guidelines/eval', (_req, res) => {
    const evalCases = [
      {
        id: 'eval-1',
        query: 'High risk patient with systolic blood pressure 164 mmHg Stage 2 hypertension medication target',
        expectedId: 'who-hearts-p18-bp',
        expectedLabel: 'WHO HEARTS CVD, p. 18',
      },
      {
        id: 'eval-2',
        query: 'Elevated total cholesterol 268 mg/dL high 10-year CVD risk statin intensity',
        expectedId: 'aha-2019-p28-lipids-statin',
        expectedLabel: 'ACC/AHA Primary Prevention, p. 28',
      },
      {
        id: 'eval-3',
        query: 'Current smoker 20 cigarettes per day tobacco cessation pharmacotherapy varenicline',
        expectedId: 'aha-2019-p33-tobacco',
        expectedLabel: 'ACC/AHA Primary Prevention, p. 33',
      },
      {
        id: 'eval-4',
        query: 'Type 2 diabetes fasting glucose 148 mg/dL metformin SGLT2 inhibitor GLP-1',
        expectedId: 'aha-2019-p36-diabetes',
        expectedLabel: 'ACC/AHA Primary Prevention, p. 36',
      },
      {
        id: 'eval-5',
        query: 'Should low-dose aspirin be used routinely for primary prevention over age 70 bleeding risk',
        expectedId: 'aha-2019-p40-aspirin',
        expectedLabel: 'ACC/AHA Primary Prevention, p. 40',
      },
      {
        id: 'eval-6',
        query: 'History of prior stroke secondary prevention antiplatelet and statin therapy',
        expectedId: 'who-hearts-p29-stroke-history',
        expectedLabel: 'WHO HEARTS CVD, p. 29',
      },
    ];

    const results = evalCases.map((tc) => {
      const retrieved = guidelineStore.retrieve(tc.query, 3);
      const rankIdx = retrieved.findIndex((r) => r.id === tc.expectedId);
      const hitAt3 = rankIdx !== -1;
      const reciprocalRank = hitAt3 ? 1 / (rankIdx + 1) : 0;
      const top = retrieved[0];

      return {
        id: tc.id,
        query: tc.query,
        expectedLabel: tc.expectedLabel,
        topRetrievedLabel: top ? `${top.shortSource}, p. ${top.page}` : 'None',
        topScore: top ? top.score : 0,
        rank: hitAt3 ? rankIdx + 1 : null,
        hitAt3,
        reciprocalRank,
      };
    });

    const hitRateAt3 = results.filter((r) => r.hitAt3).length / results.length;
    const mrr = results.reduce((acc, r) => acc + r.reciprocalRank, 0) / results.length;
    const meanTopScore = results.reduce((acc, r) => acc + r.topScore, 0) / results.length;

    res.json({
      totalQueries: results.length,
      hitRateAt3,
      mrr,
      meanTopScore,
      results,
    });
  });

  app.post('/api/guidelines/query', async (req, res) => {
    try {
      const { riskTier, riskProb, topDrivers, patientSummary } = req.body ?? {};
      if (!riskTier || typeof riskProb !== 'number' || !Array.isArray(topDrivers)) {
        res.status(400).json({ error: 'Invalid request payload: riskTier, riskProb, and topDrivers are required.' });
        return;
      }

      const driversStr = topDrivers.join(', ');
      const queryUsed = `Cardiovascular disease primary prevention guidelines for ${riskTier} (${(
        riskProb * 100
      ).toFixed(1)}% 10-year risk) with top drivers: ${driversStr}`;

      const retrieved = guidelineStore.retrieve(queryUsed, 5);
      const contextText = retrieved
        .map(
          (c, i) =>
            `[Excerpt ${i + 1} | Source: ${c.shortSource}, Page ${c.page} | Section: ${c.section}]\n${c.text}`
        )
        .join('\n\n');

      const ai = createGeminiClient();
      if (!ai) {
        res.status(503).json({
          error:
            'GEMINI_API_KEY is not configured. Add your Gemini API key in Settings > Secrets to generate AI-grounded guideline summaries.',
        });
        return;
      }

      const systemInstruction = [
        'You are a Clinical Decision Support Guideline Assistant.',
        'Your task is to summarize evidence-based clinical guideline considerations for a clinician based ONLY on the provided guideline excerpts.',
        'Strict Rules:',
        '1. Do NOT invent recommendations, drug dosages, or clinical thresholds outside the provided excerpts.',
        '2. Cite the exact short source and page number for every recommendation (e.g., "ACC/AHA Primary Prevention, p. 24").',
        '3. If a patient risk factor is not covered by the retrieved excerpts, list it explicitly in uncoveredFactors.',
        '4. Keep the tone objective, concise, and assistive (not prescriptive).',
      ].join('\n');

      const userPrompt = [
        `Patient Risk Summary:`,
        `- Predicted 10-Year CHD Risk: ${(riskProb * 100).toFixed(1)}% (${riskTier})`,
        `- Top Contributing Drivers (SHAP Attribution): ${driversStr}`,
        patientSummary ? `- Clinical Context: ${patientSummary}` : '',
        '',
        `Retrieved Guideline Excerpts:`,
        contextText,
        '',
        'Synthesize structured guideline considerations grounded exclusively in the excerpts above.',
      ]
        .filter(Boolean)
        .join('\n');

      const response = await ai.models.generateContent({
        model: GEMINI_MODEL,
        contents: userPrompt,
        config: {
          systemInstruction,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              summary: {
                type: Type.STRING,
                description: 'A concise 2-3 sentence clinical overview grounded in the excerpts with inline source/page citations.',
              },
              bullets: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    category: {
                      type: Type.STRING,
                      description: 'Short clinical domain label (e.g., Blood Pressure, Lipid Therapy, Tobacco Cessation, Glycemic Care, Follow-Up).',
                    },
                    recommendation: {
                      type: Type.STRING,
                      description: 'Specific guideline consideration grounded strictly in the retrieved excerpts.',
                    },
                    citations: {
                      type: Type.ARRAY,
                      items: { type: Type.STRING },
                      description: 'Exact source and page citations, e.g., "ACC/AHA Primary Prevention, p. 24".',
                    },
                  },
                },
              },
              uncoveredFactors: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: 'Any patient factors from the prompt not directly addressed in the retrieved excerpts (empty array if all covered).',
              },
            },
          },
        },
      });

      const rawText = (response.text ?? '{}').trim();
      let parsed: {
        summary?: string;
        bullets?: GuidelineBullet[];
        uncoveredFactors?: string[];
      } = {};
      try {
        parsed = JSON.parse(rawText);
      } catch {
        parsed = { summary: rawText, bullets: [], uncoveredFactors: [] };
      }

      const payload: GuidelineResponse = {
        summary: parsed.summary ?? 'Guideline synthesis complete.',
        bullets: Array.isArray(parsed.bullets) ? parsed.bullets : [],
        uncoveredFactors: Array.isArray(parsed.uncoveredFactors) ? parsed.uncoveredFactors : [],
        citations: retrieved,
        queryUsed,
      };

      res.json(payload);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Failed to query guideline assistant.';
      console.error('Guideline query error:', err);
      res.status(500).json({ error: message });
    }
  });

  app.post('/api/guidelines/chat', async (req, res) => {
    try {
      const { question, riskTier, riskProb, topDrivers } = req.body ?? {};
      if (!question || typeof question !== 'string' || question.trim().length < 3) {
        res.status(400).json({ error: 'Please enter a clinical question.' });
        return;
      }

      const retrieved = guidelineStore.retrieve(`${question} ${(topDrivers ?? []).join(' ')}`, 4);
      const contextText = retrieved
        .map(
          (c, i) =>
            `[Excerpt ${i + 1} | Source: ${c.shortSource}, Page ${c.page} | Section: ${c.section}]\n${c.text}`
        )
        .join('\n\n');

      const ai = createGeminiClient();
      if (!ai) {
        res.status(503).json({
          error:
            'GEMINI_API_KEY is not configured. Add your Gemini API key in Settings > Secrets to ask follow-up clinical questions.',
        });
        return;
      }

      const response = await ai.models.generateContent({
        model: GEMINI_MODEL,
        contents: [
          `Current Patient Context: ${riskTier ?? 'Unknown'} (${
            typeof riskProb === 'number' ? (riskProb * 100).toFixed(1) + '%' : 'N/A'
          } 10-year CHD risk). Key drivers: ${(topDrivers ?? []).join(', ')}.`,
          `Clinician Follow-Up Question: ${question.trim()}`,
          `Retrieved Guideline Excerpts:\n${contextText}`,
        ].join('\n\n'),
        config: {
          systemInstruction:
            'You are a Clinical Guideline Assistant. Answer the clinician question using ONLY the retrieved guideline excerpts below. Cite exact source and page numbers in brackets (e.g., [ACC/AHA Primary Prevention, p. 40]). If the excerpts do not contain the answer, state that clearly without guessing.',
        },
      });

      res.json({
        answer: response.text ?? 'No response generated.',
        citations: retrieved,
      });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Failed to answer follow-up question.';
      console.error('Guideline chat error:', err);
      res.status(500).json({ error: message });
    }
  });

  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('/{*splat}', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`CardioDSS server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start CardioDSS server:', err);
  process.exit(1);
});
