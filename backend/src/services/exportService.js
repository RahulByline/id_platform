/**
 * DOCX and PPTX Export Service - IDD, Storyboard, and Mockup exports
 */

import pptxgen from 'pptxgenjs';
import {
  Document,
  Packer,
  Paragraph,
  TextRun,
  Table,
  TableRow,
  TableCell,
  WidthType,
  BorderStyle,
  HeadingLevel,
  AlignmentType,
  PageBreak,
} from 'docx';
import { stripHtml } from '../utils/htmlUtils.js';
import fs from 'fs/promises';
import path from 'path';
import { v4 as uuidv4 } from 'uuid';
import { config } from '../config/index.js';
import { logger } from '../utils/logger.js';

const EXPORT_DIR = config.export?.dir || './exports';

async function ensureExportDir() {
  await fs.mkdir(EXPORT_DIR, { recursive: true });
}

function tryParseJson(str) {
  if (!str || typeof str !== 'string') return null;
  try {
    return JSON.parse(str);
  } catch {
    return null;
  }
}

/**
 * Export IDD document to DOCX
 */
export async function exportIddDocx(idd, projectTitle) {
  await ensureExportDir();

  const children = [
    new Paragraph({
      text: 'Instructional Design Document',
      heading: HeadingLevel.TITLE,
      alignment: AlignmentType.CENTER,
      spacing: { after: 200 },
    }),
    new Paragraph({
      text: projectTitle,
      heading: HeadingLevel.HEADING_1,
      spacing: { after: 400 },
    }),
  ];

  const addSection = (title, content, isTable = false, tableData = null) => {
    if (!content && !tableData) return;
    children.push(
      new Paragraph({
        text: title,
        heading: HeadingLevel.HEADING_2,
        spacing: { before: 300, after: 100 },
      })
    );
    if (isTable && tableData) {
      const [headers, ...rows] = tableData;
      const tableRows = [
        new TableRow({
          children: headers.map((h) => createHeaderCell(h)),
          tableHeader: true,
        }),
        ...rows.map((row) =>
          new TableRow({
            children: row.map((cell) => createCell(cell)),
          })
        ),
      ];
      children.push(
        new Table({
          width: { size: 100, type: WidthType.PERCENTAGE },
          borders: {
            top: { style: BorderStyle.SINGLE },
            bottom: { style: BorderStyle.SINGLE },
            left: { style: BorderStyle.SINGLE },
            right: { style: BorderStyle.SINGLE },
          },
          rows: tableRows,
        })
      );
    } else {
      children.push(
        new Paragraph({
          children: [new TextRun({ text: String(content), size: 22 })],
          spacing: { after: 200 },
        })
      );
    }
  };

  addSection('1. Project Overview', idd.projectOverview);

  const archData = tryParseJson(idd.learningArchitecture);
  if (Array.isArray(archData) && archData.length > 0) {
    const tableData = [
      ['Module', 'Duration', 'Description'],
      ...archData.map((r) => [
        r.module ?? r.title ?? r.name ?? '—',
        r.duration ?? r.seatTime ?? r.time ?? '',
        r.description ?? r.content ?? r.strategy ?? '—',
      ]),
    ];
    addSection('2. Learning Architecture', null, true, tableData);
  } else {
    addSection('2. Learning Architecture', idd.learningArchitecture);
  }

  const stratData = tryParseJson(idd.instructionalStrategy);
  if (Array.isArray(stratData) && stratData.length > 0) {
    const tableData = [
      ['Module', 'Strategy'],
      ...stratData.map((r) => [
        r.module ?? r.title ?? r.name ?? '—',
        r.strategy ?? r.description ?? r.content ?? '—',
      ]),
    ];
    addSection('3. Instructional Strategy', null, true, tableData);
  } else {
    addSection('3. Instructional Strategy', idd.instructionalStrategy);
  }

  addSection('4. Learner Journey Map', formatJsonForDoc(idd.learnerJourneyMapJson));
  addSection('5. Assessment Blueprint', formatJsonForDoc(idd.assessmentBlueprintJson));
  addSection('6. Content Gap Report', formatJsonForDoc(idd.contentGapReportJson));
  addSection('7. SME & Client Register', formatJsonForDoc(idd.smeClientRegisterJson));
  addSection('8. Accessibility & Localization', idd.accessibilityLocalization);
  addSection('9. Technical Delivery Notes', idd.technicalDeliveryNotes);

  const doc = new Document({
    sections: [
      {
        properties: {},
        children,
      },
    ],
  });

  const filename = `IDD_${sanitizeFilename(projectTitle)}_${uuidv4().slice(0, 8)}.docx`;
  const filePath = path.join(EXPORT_DIR, filename);
  const buffer = await Packer.toBuffer(doc);
  await fs.writeFile(filePath, buffer);

  return { filePath, filename };
}

/**
 * Export Storyboard to DOCX (table format)
 */
export async function exportStoryboardDocx(screens, projectTitle) {
  await ensureExportDir();

  const tableRows = [
    new TableRow({
      children: [
        createHeaderCell('Screen'),
        createHeaderCell('Title'),
        createHeaderCell('Type'),
        createHeaderCell('Bloom'),
        createHeaderCell('Time'),
        createHeaderCell('On-Screen Text'),
        createHeaderCell('Voice-Over Script'),
        createHeaderCell('Developer Notes'),
        createHeaderCell('Visual Design Notes'),
        createHeaderCell('Image Generation Prompt'),
        createHeaderCell('Image Alt Text'),
        createHeaderCell('Graphs or Tables'),
      ],
      tableHeader: true,
    }),
  ];

  for (const s of screens) {
    tableRows.push(
      new TableRow({
        children: [
          createCell(s.screenNo),
          createCell(s.screenTitle),
          createCell(s.screenType || '-'),
          createCell(s.bloomLevel || '-'),
          createCell(s.estimatedTimeSeconds ? `${s.estimatedTimeSeconds}s` : '-'),
          createCell(stripHtml(s.ostText || '') || '-'),
          createCell(stripHtml(s.voScript || '') || '-'),
          createCell(stripHtml(s.developerNotes || '') || '-'),
          createCell(stripHtml(s.visualDesignNotes || '') || '-'),
          createCell(stripHtml(s.imageGenerationPrompt || '') || '-'),
          createCell(stripHtml(s.imageAltText || '') || '-'),
          createCell(formatGraphsOrTablesForExport(s.graphsOrTablesPrompt || '') || '-'),
        ],
      })
    );
  }

  const table = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: {
      top: { style: BorderStyle.SINGLE },
      bottom: { style: BorderStyle.SINGLE },
      left: { style: BorderStyle.SINGLE },
      right: { style: BorderStyle.SINGLE },
    },
    rows: tableRows,
  });

  const doc = new Document({
    sections: [
      {
        properties: {},
        children: [
          new Paragraph({
            text: 'Storyboard',
            heading: HeadingLevel.TITLE,
            alignment: AlignmentType.CENTER,
            spacing: { after: 200 },
          }),
          new Paragraph({
            text: projectTitle,
            heading: HeadingLevel.HEADING_1,
            spacing: { after: 400 },
          }),
          table,
        ],
      },
    ],
  });

  const filename = `Storyboard_${sanitizeFilename(projectTitle)}_${uuidv4().slice(0, 8)}.docx`;
  const filePath = path.join(EXPORT_DIR, filename);
  const buffer = await Packer.toBuffer(doc);
  await fs.writeFile(filePath, buffer);

  return { filePath, filename };
}

/**
 * Export Mockup Screens to DOCX (specs with screen content)
 */
export async function exportMockupsDocx(specs, projectTitle) {
  await ensureExportDir();

  const tableRows = [
    new TableRow({
      children: [
        createHeaderCell('Screen'),
        createHeaderCell('Title'),
        createHeaderCell('Type'),
        createHeaderCell('On-Screen Text'),
        createHeaderCell('Image Prompt'),
        createHeaderCell('Image Alt'),
        createHeaderCell('Graphs/Tables'),
      ],
      tableHeader: true,
    }),
  ];

  for (const s of specs) {
    const screen = s.screen || {};
    tableRows.push(
      new TableRow({
        children: [
          createCell(screen.screenNo ?? s.screenNo ?? '-'),
          createCell(s.screenTitle ?? screen.screenTitle ?? '-'),
          createCell(s.screenType ?? screen.screenType ?? '-'),
          createCell(stripHtml(screen.ostText || '') || '-'),
          createCell(stripHtml(screen.imageGenerationPrompt || '') || '-'),
          createCell(stripHtml(screen.imageAltText || '') || '-'),
          createCell(formatGraphsOrTablesForExport(screen.graphsOrTablesPrompt || '') || '-'),
        ],
      })
    );
  }

  const table = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: {
      top: { style: BorderStyle.SINGLE },
      bottom: { style: BorderStyle.SINGLE },
      left: { style: BorderStyle.SINGLE },
      right: { style: BorderStyle.SINGLE },
    },
    rows: tableRows,
  });

  const doc = new Document({
    sections: [
      {
        properties: {},
        children: [
          new Paragraph({
            text: 'Mockup Screens',
            heading: HeadingLevel.TITLE,
            alignment: AlignmentType.CENTER,
            spacing: { after: 200 },
          }),
          new Paragraph({
            text: projectTitle,
            heading: HeadingLevel.HEADING_1,
            spacing: { after: 400 },
          }),
          table,
        ],
      },
    ],
  });

  const filename = `Mockups_${sanitizeFilename(projectTitle)}_${uuidv4().slice(0, 8)}.docx`;
  const filePath = path.join(EXPORT_DIR, filename);
  const buffer = await Packer.toBuffer(doc);
  await fs.writeFile(filePath, buffer);

  return { filePath, filename };
}

function toHex(color) {
  if (!color || typeof color !== 'string') return '363636';
  const c = color.trim().replace(/^#/, '');
  if (/^[0-9a-fA-F]{6}$/.test(c)) return c;
  const named = { black: '000000', white: 'FFFFFF', red: 'FF0000' };
  return named[c.toLowerCase()] || '363636';
}

/**
 * Export Mockup Screens to PowerPoint (.pptx) - one slide per mockup
 */
export async function exportMockupsPptx(specs, projectTitle, branding = {}) {
  await ensureExportDir();

  const primary = toHex(branding.primaryColor || '#3C1053');
  const secondary = toHex(branding.secondaryColor || '#44A5B8');
  const accent = toHex(branding.accentColor || '#F5A623');
  const textColor = toHex(branding.textColor || '#1F2937');
  const headerColor = toHex(branding.headerColor || '#111827');

  const pptx = new pptxgen();
  pptx.title = projectTitle;
  pptx.author = 'ID Platform';
  pptx.layout = 'LAYOUT_16x9';

  for (const s of specs) {
    const screen = s.screen || {};
    const st = String(screen.screenType || s.screenType || '').toLowerCase();
    const isTitleSlide = st.includes('intro') || st.includes('title');
    const screenTitle = screen.screenTitle ?? s.screenTitle ?? 'Slide';
    const headerTitle = projectTitle || screen?.module?.title || 'Course Title';
    const slide = pptx.addSlide();
    if (isTitleSlide) {
      drawPptTitleSlide(slide, {
        pptx,
        screenTitle,
        accent,
        secondary,
        headerColor,
      });
    } else {
      drawPptContentSlide(slide, {
        pptx,
        screen,
        screenTitle,
        headerTitle,
        primary,
        secondary,
        accent,
        headerColor,
        textColor,
      });
    }
  }

  const filename = `Mockups_${sanitizeFilename(projectTitle)}_${uuidv4().slice(0, 8)}.pptx`;
  const filePath = path.join(EXPORT_DIR, filename);
  const buffer = await pptx.write({ outputType: 'nodebuffer' });
  await fs.writeFile(filePath, buffer);

  return { filePath, filename };
}

function buildSlideBodyText(rawText, screenTitle) {
  const lines = String(rawText || '')
    .replace(/\r/g, '')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

  const normalizedTitle = String(screenTitle || '').trim().toLowerCase();
  const filtered = lines.filter((line, index) => {
    if (index > 3) return true;
    return line.toLowerCase() !== normalizedTitle;
  });

  const safeText = filtered.join('\n') || 'No content';
  const clipped = safeText.length > 1400 ? `${safeText.slice(0, 1397)}...` : safeText;
  const len = clipped.length;
  let fontSize = 14;
  if (len > 450) fontSize = 13;
  if (len > 700) fontSize = 12;
  if (len > 950) fontSize = 11;
  if (len > 1200) fontSize = 10;
  return { bodyText: clipped, fontSize };
}

function drawPptTitleSlide(slide, theme) {
  const { pptx, screenTitle, accent, secondary, headerColor } = theme;

  // Use ellipse (not rounded-rect) to match preview's organic curved shape.
  slide.addShape(pptx.ShapeType.ellipse, {
    x: 0.16,
    y: 0.22,
    w: 5.30,
    h: 5.10,
    fill: { color: accent },
    line: { color: accent, pt: 0 },
  });

  slide.addText(screenTitle, {
    x: 0.35,
    y: 2.7,
    w: 4.5,
    h: 1.1,
    fontSize: 20,
    bold: true,
    color: headerColor,
    fit: 'shrink',
    valign: 'mid',
  });

  slide.addShape(pptx.ShapeType.roundRect, {
    x: 6.1,
    y: 1.9,
    w: 3.3,
    h: 2.0,
    rectRadius: 0.03,
    fill: { color: 'FFFFFF', transparency: 0 },
    line: { color: 'D8D8D8', pt: 1 },
  });
  slide.addText('Featured Image', {
    x: 6.1,
    y: 2.9,
    w: 3.3,
    h: 0.25,
    fontSize: 10,
    color: '8A8A8A',
    align: 'center',
  });

  slide.addShape(pptx.ShapeType.roundRect, {
    x: 8.65,
    y: 5.02,
    w: 1.25,
    h: 0.23,
    rectRadius: 0.08,
    fill: { color: accent },
    line: { color: accent, pt: 0 },
  });
  slide.addText('Select START to begin', {
    x: 8.65,
    y: 5.055,
    w: 1.25,
    h: 0.16,
    fontSize: 7.5,
    bold: true,
    color: headerColor,
    align: 'center',
  });

  slide.addShape(pptx.ShapeType.roundRect, {
    x: 9.12,
    y: 5.30,
    w: 0.78,
    h: 0.28,
    rectRadius: 0.08,
    fill: { color: secondary },
    line: { color: secondary, pt: 0 },
  });
  slide.addText('START', {
    x: 9.12,
    y: 5.36,
    w: 0.78,
    h: 0.14,
    fontSize: 9,
    bold: true,
    color: 'FFFFFF',
    align: 'center',
  });
}

function drawPptContentSlide(slide, theme) {
  const { pptx, screen, screenTitle, headerTitle, primary, secondary, accent, headerColor, textColor } = theme;
  const ost = stripHtml(screen.ostText || '');
  const { bodyText, fontSize } = buildSlideBodyText(ost, screenTitle);

  slide.addShape(pptx.ShapeType.rect, {
    x: 0.2,
    y: 0.2,
    w: 9.0,
    h: 0.46,
    fill: { color: accent },
    line: { color: accent, pt: 0 },
  });
  slide.addText(headerTitle, {
    x: 0.35,
    y: 0.28,
    w: 8.4,
    h: 0.26,
    fontSize: 15,
    bold: true,
    color: headerColor,
    fit: 'shrink',
    valign: 'mid',
  });
  slide.addShape(pptx.ShapeType.rect, {
    x: 9.2,
    y: 0.2,
    w: 0.7,
    h: 0.46,
    fill: { color: primary },
    line: { color: primary, pt: 0 },
  });
  slide.addText('CC', {
    x: 9.2,
    y: 0.33,
    w: 0.7,
    h: 0.16,
    fontSize: 9,
    bold: true,
    color: 'FFFFFF',
    align: 'center',
  });

  slide.addText(screenTitle, {
    x: 0.45,
    y: 0.86,
    w: 4.9,
    h: 0.44,
    fontSize: 17,
    bold: true,
    color: headerColor,
    fit: 'shrink',
  });
  slide.addText(bodyText, {
    x: 0.45,
    y: 1.35,
    w: 4.9,
    h: 3.55,
    fontSize,
    color: textColor,
    breakLine: true,
    fit: 'shrink',
    valign: 'top',
    margin: 0.04,
    lineSpacingMultiple: 1.04,
  });

  slide.addShape(pptx.ShapeType.ellipse, {
    x: 6.0,
    y: 1.25,
    w: 3.45,
    h: 3.45,
    fill: { color: 'FFFFFF' },
    line: { color: primary, pt: 2 },
  });
  slide.addText('Image\n800x450px', {
    x: 6.2,
    y: 2.58,
    w: 3.05,
    h: 0.7,
    fontSize: 11,
    color: '999999',
    align: 'center',
    valign: 'mid',
  });

  slide.addShape(pptx.ShapeType.rect, {
    x: 0.2,
    y: 5.18,
    w: 9.7,
    h: 0.02,
    fill: { color: primary },
    line: { color: primary, pt: 0 },
  });
  slide.addShape(pptx.ShapeType.roundRect, {
    x: 0.55,
    y: 5.28,
    w: 1.0,
    h: 0.26,
    rectRadius: 0.09,
    fill: { color: primary },
    line: { color: primary, pt: 0 },
  });
  slide.addText('BACK', {
    x: 0.55,
    y: 5.35,
    w: 1.0,
    h: 0.12,
    fontSize: 9,
    bold: true,
    color: 'FFFFFF',
    align: 'center',
  });
  slide.addShape(pptx.ShapeType.roundRect, {
    x: 8.85,
    y: 5.28,
    w: 1.0,
    h: 0.26,
    rectRadius: 0.09,
    fill: { color: secondary },
    line: { color: secondary, pt: 0 },
  });
  slide.addText('NEXT', {
    x: 8.85,
    y: 5.35,
    w: 1.0,
    h: 0.12,
    fontSize: 9,
    bold: true,
    color: 'FFFFFF',
    align: 'center',
  });
}

function createHeaderCell(text) {
  return new TableCell({
    children: [
      new Paragraph({
        children: [new TextRun({ text, bold: true, size: 22 })],
      }),
    ],
    shading: { fill: 'E8E8E8' },
  });
}

function createCell(text) {
  const safe = String(text || '').slice(0, 5000);
  return new TableCell({
    children: [
      new Paragraph({
        children: [new TextRun({ text: safe, size: 20 })],
      }),
    ],
  });
}

function formatJsonForDoc(jsonStr) {
  if (!jsonStr) return '';
  try {
    const obj = typeof jsonStr === 'string' ? JSON.parse(jsonStr) : jsonStr;
    return JSON.stringify(obj, null, 2);
  } catch {
    return jsonStr;
  }
}

function formatGraphsOrTablesForExport(jsonStr) {
  if (!jsonStr) return '';
  try {
    const d = typeof jsonStr === 'string' ? JSON.parse(jsonStr) : jsonStr;
    if (!d || typeof d !== 'object' || !d.type) return jsonStr;
    if (d.type === 'table') {
      const h = (d.headers || []).join(' | ');
      const rows = (d.rows || []).map((r) => (Array.isArray(r) ? r : [r]).join(' | ')).join('\n');
      return (d.title ? d.title + '\n' : '') + (h ? h + '\n' : '') + rows;
    }
    if (d.type === 'bar') {
      const pairs = (d.labels || []).map((l, i) => `${l}: ${d.values?.[i] ?? 0}`).join(', ');
      return (d.title ? d.title + '\n' : '') + 'Bar chart: ' + pairs;
    }
    if (d.type === 'pie') {
      const pairs = (d.labels || []).map((l, i) => `${l}: ${d.values?.[i] ?? 0}%`).join(', ');
      return (d.title ? d.title + '\n' : '') + 'Pie chart: ' + pairs;
    }
    if (d.type === 'flowchart') return (d.title ? d.title + '\n' : '') + (d.mermaid || '');
    return jsonStr;
  } catch {
    return jsonStr;
  }
}

function sanitizeFilename(name) {
  return (name || 'export').replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 50);
}
