/**
 * File Parser Service - Extract text from PDF, DOCX, TXT, PPT/PPTX
 */

import fs from 'fs/promises';
import path from 'path';
import { logger } from '../utils/logger.js';

// Lazy imports for optional deps
let pdfParse;
let mammoth;
let XLSX;

async function loadPdfParse() {
  if (!pdfParse) {
    pdfParse = (await import('pdf-parse')).default;
  }
  return pdfParse;
}

async function loadMammoth() {
  if (!mammoth) {
    mammoth = (await import('mammoth')).default;
  }
  return mammoth;
}

async function loadXlsx() {
  if (!XLSX) {
    XLSX = await import('xlsx');
  }
  return XLSX;
}

/**
 * Parse TXT file
 */
export async function parseTxt(filePath) {
  const content = await fs.readFile(filePath, 'utf-8');
  return [{ sourceLabel: path.basename(filePath), sourceType: 'txt', sectionReference: null, text: content }];
}

/**
 * Parse DOCX file using mammoth
 */
export async function parseDocx(filePath) {
  try {
    const mammoth = await loadMammoth();
    const result = await mammoth.extractRawText({ path: filePath });
    const text = result.value || '';
    return [{ sourceLabel: path.basename(filePath), sourceType: 'docx', sectionReference: null, text }];
  } catch (err) {
    logger.error('DOCX parse error:', err.message);
    throw err;
  }
}

/**
 * Parse PDF file using pdf-parse
 */
export async function parsePdf(filePath) {
  try {
    const pdfParse = await loadPdfParse();
    const dataBuffer = await fs.readFile(filePath);
    const data = await pdfParse(dataBuffer);
    const text = data?.text || '';
    const numPages = data?.numpages || 1;
    return [
      {
        sourceLabel: path.basename(filePath),
        sourceType: 'pdf',
        sectionReference: `Pages 1-${numPages}`,
        text,
      },
    ];
  } catch (err) {
    logger.error('PDF parse error:', err.message);
    throw err;
  }
}

/**
 * Parse PPT/PPTX - XLSX can read some PPTX structure; best-effort extraction
 * TODO: Consider pptx-parser or officegen for better PPT support
 */
export async function parsePptx(filePath) {
  try {
    // PPTX is a ZIP file with slide XML. We extract all text runs (<a:t>)
    // from slide XML and (best-effort) notes XML.
    const JSZip = (await import('jszip')).default;
    const buffer = await fs.readFile(filePath);
    const zip = await JSZip.loadAsync(buffer);

    const keys = Object.keys(zip.files || {});
    const slideKeys = keys
      .filter((k) => /^ppt\/slides\/slide\d+\.xml$/i.test(k))
      .sort((a, b) => {
        const an = parseInt(a.match(/slide(\d+)\.xml/i)?.[1] || '0', 10);
        const bn = parseInt(b.match(/slide(\d+)\.xml/i)?.[1] || '0', 10);
        return an - bn;
      });

    const decodeXmlEntities = (s) => {
      if (!s) return '';
      return String(s)
        .replace(/&quot;/g, '"')
        .replace(/&apos;/g, "'")
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/&amp;/g, '&')
        .replace(/&#x([0-9a-fA-F]+);/g, (_, h) => String.fromCharCode(parseInt(h, 16)))
        .replace(/&#([0-9]+);/g, (_, d) => String.fromCharCode(parseInt(d, 10)));
    };

    const chunks = [];
    for (let i = 0; i < slideKeys.length; i++) {
      const slideKey = slideKeys[i];
      const slideIndex = i + 1;
      const xml = await zip.file(slideKey)?.async('string');
      if (!xml) continue;

      const tRegex = /<a:t(?:\s+[^>]*)?>([\s\S]*?)<\/a:t>/g;
      const texts = [];
      for (const match of xml.matchAll(tRegex)) {
        const raw = match?.[1] || '';
        const decoded = decodeXmlEntities(raw);
        const cleaned = decoded.replace(/\s+/g, ' ').trim();
        if (cleaned) texts.push(cleaned);
      }

      let combined = texts.join(' ');
      combined = combined.replace(/\s+/g, ' ').trim();

      // Best-effort speaker notes
      const noteKey = slideIndex
        ? slideIndex === 1
          ? 'ppt/notesSlides/notesSlide1.xml'
          : `ppt/notesSlides/notesSlide${slideIndex}.xml`
        : null;
      if (noteKey && zip.file(noteKey)) {
        const notesXml = await zip.file(noteKey).async('string');
        const noteTexts = [];
        for (const match of notesXml.matchAll(tRegex)) {
          const raw = match?.[1] || '';
          const decoded = decodeXmlEntities(raw);
          const cleaned = decoded.replace(/\s+/g, ' ').trim();
          if (cleaned) noteTexts.push(cleaned);
        }
        const notesCombined = noteTexts.join(' ').replace(/\s+/g, ' ').trim();
        if (notesCombined) {
          combined = combined ? `${combined} | Notes: ${notesCombined}` : notesCombined;
        }
      }

      if (combined) {
        chunks.push({
          sourceLabel: path.basename(filePath),
          sourceType: 'pptx',
          sectionReference: `Slide ${slideIndex}`,
          text: combined,
        });
      }
    }

    // If we couldn't extract any text, return empty (so the corpus builder can
    // decide how to report "no extracted content" without injecting parsing-limitation wording).
    return chunks;
  } catch (err) {
    logger.warn('PPTX parse error:', err.message);
    return [];
  }
}

/**
 * Route to appropriate parser based on extension
 */
export async function parseFile(filePath, fileType) {
  const ext = (fileType || path.extname(filePath)).toLowerCase();
  switch (ext) {
    case '.txt':
      return parseTxt(filePath);
    case '.docx':
    case '.doc':
      return parseDocx(filePath);
    case '.pdf':
      return parsePdf(filePath);
    case '.pptx':
    case '.ppt':
      return parsePptx(filePath);
    default:
      throw new Error(`Unsupported file type: ${ext}`);
  }
}
