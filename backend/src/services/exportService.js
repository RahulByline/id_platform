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
    const ost = stripHtml(screen.ostText || '');
    const ostLines = ost.split('\n').filter(Boolean);
    const screenTitle = screen.screenTitle ?? s.screenTitle ?? 'Slide';
    const headerTitle = projectTitle || 'Course Title';

    const slide = pptx.addSlide();

    // Header bar (accent) - full width, ~0.5" height
    slide.addShape(pptx.ShapeType.rect, {
      x: 0,
      y: 0,
      w: '100%',
      h: 0.5,
      fill: { color: accent },
    });
    slide.addText(headerTitle, {
      x: 0.3,
      y: 0.1,
      w: 7,
      h: 0.35,
      fontSize: 18,
      bold: true,
      color: headerColor,
      valign: 'middle',
    });

    // Icon bar (primary) - right side of header
    slide.addShape(pptx.ShapeType.rect, {
      x: 9.2,
      y: 0,
      w: 0.8,
      h: 0.5,
      fill: { color: primary },
    });
    slide.addText('🔊 CC 🏠', {
      x: 9.3,
      y: 0.12,
      w: 0.6,
      h: 0.3,
      fontSize: 10,
      color: 'FFFFFF',
      align: 'center',
    });

    // Content area - left column (text)
    const contentText = ostLines.length > 0 ? ostLines.join('\n') : 'No content';
    slide.addText(contentText, {
      x: 0.5,
      y: 0.7,
      w: 5,
      h: 3.5,
      fontSize: 14,
      color: textColor,
      valign: 'top',
    });

    // Slide title in content area
    slide.addText(screenTitle, {
      x: 0.5,
      y: 0.55,
      w: 5,
      h: 0.4,
      fontSize: 16,
      bold: true,
      color: headerColor,
    });

    // Image placeholder - circular (ellipse) on right, primary border
    slide.addShape(pptx.ShapeType.ellipse, {
      x: 6,
      y: 1.2,
      w: 3.5,
      h: 3.5,
      fill: { color: 'F8F8F8' },
      line: { color: primary, pt: 2 },
    });
    slide.addText('Image\n800×450px', {
      x: 6.2,
      y: 2.4,
      w: 3.1,
      h: 0.8,
      fontSize: 12,
      color: '999999',
      align: 'center',
      valign: 'middle',
    });

    // Footer bar - primary border line
    slide.addShape(pptx.ShapeType.rect, {
      x: 0,
      y: 5.4,
      w: '100%',
      h: 0.02,
      fill: { color: primary },
    });

    // BACK and NEXT buttons (pill-shaped)
    slide.addShape(pptx.ShapeType.roundRect, {
      x: 0.5,
      y: 5.5,
      w: 1,
      h: 0.35,
      fill: { color: primary },
      rectRadius: 0.2,
    });
    slide.addText('BACK', {
      x: 0.5,
      y: 5.52,
      w: 1,
      h: 0.3,
      fontSize: 11,
      bold: true,
      color: 'FFFFFF',
      align: 'center',
      valign: 'middle',
    });
    slide.addShape(pptx.ShapeType.roundRect, {
      x: 8.5,
      y: 5.5,
      w: 1,
      h: 0.35,
      fill: { color: secondary },
      rectRadius: 0.2,
    });
    slide.addText('NEXT', {
      x: 8.5,
      y: 5.52,
      w: 1,
      h: 0.3,
      fontSize: 11,
      bold: true,
      color: 'FFFFFF',
      align: 'center',
      valign: 'middle',
    });
  }

  const filename = `Mockups_${sanitizeFilename(projectTitle)}_${uuidv4().slice(0, 8)}.pptx`;
  const filePath = path.join(EXPORT_DIR, filename);
  const buffer = await pptx.write({ outputType: 'nodebuffer' });
  await fs.writeFile(filePath, buffer);

  return { filePath, filename };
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
