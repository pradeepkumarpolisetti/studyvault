import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { DEMO_RESOURCES } from './src/data/demoResources.ts';
import { generateDemoResourcePdf } from './src/server/pdfGenerator.ts';
import { verifyBearerFirebaseToken } from './src/server/firebaseTokenVerifier.ts';
import { inspectPdfBuffer } from './src/server/pdfInspector.ts';
import {
  askGroundedStudyAssistant,
  type CandidateChunk,
} from './src/server/geminiAssistant.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function startServer() {
  const app = express();
  const port = Number(process.env.PORT) || 3000;

  // Binary PDF inspection route (must run BEFORE express.json so raw PDF buffer is preserved)
  app.post(
    '/api/pdfs/inspect',
    express.raw({ type: 'application/pdf', limit: '16mb' }),
    async (req, res) => {
      try {
        await verifyBearerFirebaseToken(req.headers.authorization);
      } catch (authError) {
        const msg =
          authError instanceof Error ? authError.message : 'Unauthorized';
        const statusCode = msg.startsWith('FORBIDDEN:') ? 403 : 401;
        res.status(statusCode).json({ ok: false, error: msg });
        return;
      }

      if (!Buffer.isBuffer(req.body)) {
        res.status(400).json({
          ok: false,
          error: 'Expected binary application/pdf request body.',
        });
        return;
      }

      try {
        const result = await inspectPdfBuffer(req.body);
        res.json({ ok: true, result });
      } catch (err) {
        const message =
          err instanceof Error ? err.message : 'Failed to inspect PDF file.';
        res.status(400).json({ ok: false, error: message });
      }
    }
  );

  app.use(express.json({ limit: '2mb' }));

  // Health endpoint
  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      service: 'StudyVault',
      demoResourceCount: DEMO_RESOURCES.length,
    });
  });

  // Genuine, readable PDF generation for DEMO CONTENT resources
  app.get('/api/demo-pdfs/:resourceId', (req, res) => {
    const resourceId = String(req.params.resourceId || '').trim();
    const resource = DEMO_RESOURCES.find((item) => item.id === resourceId);
    if (!resource) {
      res.status(404).json({
        error: 'Demo resource PDF not found.',
      });
      return;
    }

    const pdfBuffer = generateDemoResourcePdf(resource);
    const isDownload = req.query.download === '1';
    const safeFileName = resource.fileName.replace(/[^a-zA-Z0-9._-]/g, '_');

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Length', String(pdfBuffer.length));
    res.setHeader(
      'Content-Disposition',
      `${isDownload ? 'attachment' : 'inline'}; filename="${safeFileName}"`
    );
    res.send(pdfBuffer);
  });

  // Retrieval-grounded AI Study Assistant endpoint powered by Gemini
  app.post('/api/assistant/ask', async (req, res) => {
    const body = req.body as
      | {
          question?: unknown;
          excerpts?: unknown;
        }
      | undefined;

    const question =
      typeof body?.question === 'string' ? body.question.trim() : '';

    if (!question || question.length > 2000) {
      res.status(400).json({
        ok: false,
        code: 'INVALID_QUESTION',
        message: 'Please enter a valid study question (1 to 2000 characters).',
      });
      return;
    }

    const rawExcerpts = Array.isArray(body?.excerpts) ? body.excerpts : [];
    const candidates: CandidateChunk[] = [];
    for (const item of rawExcerpts.slice(0, 120)) {
      if (!item || typeof item !== 'object') continue;
      const obj = item as Record<string, unknown>;
      if (
        typeof obj.resourceId === 'string' &&
        typeof obj.resourceTitle === 'string' &&
        typeof obj.text === 'string' &&
        obj.text.trim().length > 0
      ) {
        candidates.push({
          id: typeof obj.id === 'string' ? obj.id : `c_${candidates.length}`,
          resourceId: obj.resourceId.slice(0, 128),
          resourceTitle: obj.resourceTitle.slice(0, 140),
          subject:
            typeof obj.subject === 'string'
              ? obj.subject.slice(0, 120)
              : 'General',
          pageNumber:
            typeof obj.pageNumber === 'number' &&
            Number.isFinite(obj.pageNumber) &&
            obj.pageNumber >= 1
              ? Math.round(obj.pageNumber)
              : 1,
          text: obj.text.slice(0, 2000),
          keywords: Array.isArray(obj.keywords)
            ? obj.keywords
                .filter((k): k is string => typeof k === 'string')
                .slice(0, 15)
            : undefined,
        });
      }
    }

    try {
      const responseData = await askGroundedStudyAssistant(
        question,
        candidates
      );
      res.json({
        ok: true,
        ...responseData,
      });
    } catch (error) {
      const rawMsg =
        error instanceof Error ? error.message : 'Gemini request failed.';
      const upperMsg = rawMsg.toUpperCase();
      console.error('Assistant Gemini error:', rawMsg);

      if (upperMsg.includes('GEMINI_API_KEY_MISSING')) {
        res.status(503).json({
          ok: false,
          code: 'GEMINI_API_KEY_MISSING',
          message:
            'Server Gemini API key is not configured. Please check GEMINI_API_KEY in Settings > Secrets.',
        });
        return;
      }

      if (upperMsg.includes('RESOURCE_EXHAUSTED') || upperMsg.includes('429')) {
        res.status(429).json({
          ok: false,
          code: 'QUOTA_EXHAUSTED',
          message:
            'Gemini usage quota was reached temporarily. Please wait a moment and try again.',
        });
        return;
      }

      if (
        upperMsg.includes('PERMISSION_DENIED') ||
        upperMsg.includes('API_KEY_INVALID') ||
        upperMsg.includes('API KEY NOT VALID')
      ) {
        res.status(403).json({
          ok: false,
          code: 'GEMINI_AUTH_ERROR',
          message:
            'Gemini API key could not be validated. Please check GEMINI_API_KEY in Settings > Secrets.',
        });
        return;
      }

      if (upperMsg.includes('NOT_FOUND') || upperMsg.includes('404')) {
        res.status(502).json({
          ok: false,
          code: 'GEMINI_MODEL_NOT_FOUND',
          message:
            'Requested Gemini model was not found on the upstream API endpoint.',
        });
        return;
      }

      res.status(500).json({
        ok: false,
        code: 'ASSISTANT_ERROR',
        message: `Unable to complete Gemini request (${rawMsg.slice(0, 140)}).`,
      });
    }
  });

  app.use('/api', (_req, res) => {
    res.status(404).json({
      ok: false,
      error: 'API endpoint not found.',
    });
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`StudyVault server running on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start StudyVault server:', err);
  process.exit(1);
});
