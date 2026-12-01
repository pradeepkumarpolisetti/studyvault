import crypto from 'crypto';
import path from 'path';
import { pathToFileURL } from 'url';
import * as pdfjsLib from 'pdfjs-dist/legacy/build/pdf.mjs';
import { MAX_PDF_SIZE_BYTES } from '../data/academicStructure.ts';
import type {
  PdfInspectionResult,
  PiiFindingSummary,
} from '../types/academic.ts';

// Configure pdfjs worker path for Node ESM runtime
const workerFile = path.resolve(
  process.cwd(),
  'node_modules/pdfjs-dist/legacy/build/pdf.worker.mjs'
);
pdfjsLib.GlobalWorkerOptions.workerSrc = pathToFileURL(workerFile).href;

const STOP_WORDS = new Set([
  'the', 'and', 'for', 'with', 'that', 'this', 'from', 'are', 'was', 'were',
  'will', 'can', 'has', 'have', 'had', 'not', 'but', 'into', 'than', 'then',
  'when', 'where', 'which', 'what', 'who', 'how', 'why', 'its', 'their', 'they',
  'you', 'your', 'each', 'such', 'using', 'used', 'also', 'been', 'being',
  'between', 'about', 'under', 'over', 'after', 'before', 'page', 'section',
]);

function extractKeywords(text: string): string[] {
  const words = text
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !STOP_WORDS.has(w));

  const freq = new Map<string, number>();
  for (const word of words) {
    freq.set(word, (freq.get(word) || 0) + 1);
  }

  return Array.from(freq.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 15)
    .map(([word]) => word);
}

function splitTextIntoChunks(text: string, maxLen = 850, overlap = 100): string[] {
  const normalized = text.replace(/\s+/g, ' ').trim();
  if (!normalized) return [];
  if (normalized.length <= maxLen) return [normalized];

  const chunks: string[] = [];
  let start = 0;

  while (start < normalized.length) {
    let end = Math.min(start + maxLen, normalized.length);
    if (end < normalized.length) {
      const lastPeriod = normalized.lastIndexOf('. ', end);
      const lastSpace = normalized.lastIndexOf(' ', end);
      if (lastPeriod > start + maxLen * 0.5) {
        end = lastPeriod + 1;
      } else if (lastSpace > start + maxLen * 0.5) {
        end = lastSpace;
      }
    }

    const piece = normalized.slice(start, end).trim();
    if (piece.length > 0) {
      chunks.push(piece);
    }

    if (end >= normalized.length) break;
    start = Math.max(end - overlap, start + 1);
  }

  return chunks;
}

function scanPageForPii(
  pageNumber: number,
  text: string,
  accumulators: {
    emails: { count: number; pages: Set<number> };
    phones: { count: number; pages: Set<number> };
    ids: { count: number; pages: Set<number> };
  }
) {
  // 1. Email addresses
  const emailRegex = /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g;
  const emailMatches = text.match(emailRegex);
  if (emailMatches && emailMatches.length > 0) {
    accumulators.emails.count += emailMatches.length;
    accumulators.emails.pages.add(pageNumber);
  }

  // 2. Phone numbers (10-13 digits with realistic separators or country code, avoiding equation decimals)
  const phoneRegex =
    /(?:(?:\+|00)\d{1,3}[\s.-]?)?(?:\(\d{2,5}\)[\s.-]?|\b\d{3,5}[\s.-])\d{3,4}[\s.-]?\d{4}\b|\b(?:\+91[\s-]?)?[6-9]\d{9}\b/g;
  const phoneMatches = text.match(phoneRegex);
  if (phoneMatches && phoneMatches.length > 0) {
    accumulators.phones.count += phoneMatches.length;
    accumulators.phones.pages.add(pageNumber);
  }

  // 3. Common personal identity / student ID / national ID patterns
  const idPatterns = [
    /\b\d{4}[\s-]\d{4}[\s-]\d{4}\b/g, // 12-digit grouped ID (e.g. Aadhaar)
    /\b\d{3}-\d{2}-\d{4}\b/g, // SSN format
    /\b[A-Z]{5}\d{4}[A-Z]\b/g, // PAN format
    /(?:roll\s*(?:no|number)|student\s*id|reg(?:istration)?\s*(?:no|number)|enrollment\s*(?:no|number)|aadhaar\s*(?:no|number)?|passport\s*(?:no|number)?)\s*[:#-]\s*[A-Za-z0-9-]{5,}/gi,
  ];

  let idMatchCount = 0;
  for (const regex of idPatterns) {
    const matches = text.match(regex);
    if (matches) {
      idMatchCount += matches.length;
    }
  }
  if (idMatchCount > 0) {
    accumulators.ids.count += idMatchCount;
    accumulators.ids.pages.add(pageNumber);
  }
}

export async function inspectPdfBuffer(
  buffer: Buffer
): Promise<PdfInspectionResult> {
  if (buffer.length === 0) {
    throw new Error('Uploaded PDF file is empty.');
  }
  if (buffer.length > MAX_PDF_SIZE_BYTES) {
    throw new Error('Uploaded PDF exceeds the 15 MB size limit.');
  }

  const header = buffer.subarray(0, 5).toString('latin1');
  if (header !== '%PDF-') {
    throw new Error('Invalid file signature. Only genuine PDF documents are accepted.');
  }

  const sha256Hash = crypto.createHash('sha256').update(buffer).digest('hex');

  const loadingTask = pdfjsLib.getDocument({
    data: new Uint8Array(buffer),
    useWorkerFetch: false,
    disableFontFace: true,
    verbosity: 0,
  });

  const accumulators = {
    emails: { count: 0, pages: new Set<number>() },
    phones: { count: 0, pages: new Set<number>() },
    ids: { count: 0, pages: new Set<number>() },
  };

  const chunks: PdfInspectionResult['chunks'] = [];
  let pageCount = 0;
  let totalExtractedChars = 0;
  let globalChunkIndex = 0;
  const MAX_CHUNKS = 200;

  try {
    const pdfDoc = await loadingTask.promise;
    pageCount = pdfDoc.numPages;

    if (pageCount < 1 || pageCount > 2000) {
      throw new Error(`Unsupported PDF page count (${pageCount}).`);
    }

    for (let pageNum = 1; pageNum <= pageCount; pageNum++) {
      const page = await pdfDoc.getPage(pageNum);
      const textContent = await page.getTextContent();
      const pageText = textContent.items
        .map((item) => ('str' in item ? item.str : ''))
        .join(' ')
        .replace(/\s+/g, ' ')
        .trim();

      const nonWhitespaceLen = pageText.replace(/\s/g, '').length;
      totalExtractedChars += nonWhitespaceLen;

      if (pageText.length > 0) {
        scanPageForPii(pageNum, pageText, accumulators);

        if (chunks.length < MAX_CHUNKS) {
          const pageChunks = splitTextIntoChunks(pageText, 850, 100);
          for (const chunkText of pageChunks) {
            if (chunks.length >= MAX_CHUNKS) break;
            chunks.push({
              pageNumber: pageNum,
              chunkIndex: globalChunkIndex++,
              text: chunkText.slice(0, 1950),
              keywords: extractKeywords(chunkText),
            });
          }
        }
      }
    }
  } finally {
    await loadingTask.destroy().catch(() => {});
  }

  const piiFindings: PiiFindingSummary[] = [];
  if (accumulators.emails.count > 0) {
    piiFindings.push({
      category: 'Email Address',
      count: accumulators.emails.count,
      pageNumbers: Array.from(accumulators.emails.pages).sort((a, b) => a - b),
    });
  }
  if (accumulators.phones.count > 0) {
    piiFindings.push({
      category: 'Phone Number',
      count: accumulators.phones.count,
      pageNumbers: Array.from(accumulators.phones.pages).sort((a, b) => a - b),
    });
  }
  if (accumulators.ids.count > 0) {
    piiFindings.push({
      category: 'Identity / Roll / ID Number',
      count: accumulators.ids.count,
      pageNumbers: Array.from(accumulators.ids.pages).sort((a, b) => a - b),
    });
  }

  const piiBlocked = piiFindings.length > 0;
  const extractionStatus =
    totalExtractedChars >= 30 ? 'extracted' : 'no_text_ocr_needed';

  return {
    sha256Hash,
    fileSizeBytes: buffer.length,
    pageCount,
    extractionStatus,
    piiBlocked,
    piiFindings,
    // Do not return chunks when blocked by PII
    chunks: piiBlocked ? [] : chunks,
  };
}
