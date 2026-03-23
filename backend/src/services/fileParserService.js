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
    const XLSX = await loadXlsx();
    const workbook = XLSX.readFile(filePath, { type: 'file' });
    const chunks = [];
    workbook.SheetNames.forEach((name, idx) => {
      const sheet = workbook.Sheets[name];
      const text = XLSX.utils.sheet_to_txt(sheet);
      if (text && text.trim()) {
        chunks.push({
          sourceLabel: path.basename(filePath),
          sourceType: 'pptx',
          sectionReference: `Slide ${idx + 1}`,
          text: text.trim(),
        });
      }
    });
    if (chunks.length === 0) {
      // Fallback: try to get any text
      const firstSheet = workbook.Sheets[workbook.SheetNames[0]];
      const text = firstSheet ? XLSX.utils.sheet_to_txt(firstSheet) : '';
      chunks.push({
        sourceLabel: path.basename(filePath),
        sourceType: 'pptx',
        sectionReference: null,
        text: text || '(PPTX extraction limited - consider manual input)',
      });
    }
    return chunks;
  } catch (err) {
    logger.warn('PPTX parse fallback - limited support:', err.message);
    return [
      {
        sourceLabel: path.basename(filePath),
        sourceType: 'pptx',
        sectionReference: null,
        text: '(PPT/PPTX parsing has limited support. Please add key content manually or use PDF export.)',
      },
    ];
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
