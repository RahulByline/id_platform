/**
 * DOCX and PPTX Export Service - IDD, Storyboard, and Mockup exports
 */

import pptxgen from 'pptxgenjs';
import { execFile } from 'child_process';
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
  const logoPath = typeof branding.logoPath === 'string' ? branding.logoPath : '';
  const logoPlacement = String(branding.logoPlacement || 'top-left').toLowerCase();
  const fontFace = branding.primaryFont ? String(branding.primaryFont).trim() : undefined;
  const pptTheme = branding.pptTheme || {};
  const coverFlatSide = pptTheme?.cover?.coverFlatSide || 'left';
  let coverTitleShiftX = Number(pptTheme?.cover?.coverTitleShiftX || 0);
  if (coverTitleShiftX === 0 && coverFlatSide === 'right') coverTitleShiftX = 0.18;
  const bulletStyleOverride = pptTheme?.bulletStyle || null;
  const imageFrameOverride = pptTheme?.imageFrame || null;

  const pptx = new pptxgen();
  const deckTitle = resolvePptDeckTitle(projectTitle, specs);
  pptx.title = deckTitle;
  pptx.author = 'ID Platform';
  pptx.layout = 'LAYOUT_16x9';

  for (const s of specs) {
    const screen = s.screen || {};
    const spec = tryParseJson(s.specJson || '') || {};
    const st = String(screen.screenType || s.screenType || '').toLowerCase();
    const isTitleSlide = st.includes('intro') || st.includes('title');
    const screenTitle = screen.screenTitle ?? s.screenTitle ?? 'Slide';
    const headerTitle = (screen?.module?.title || deckTitle || 'Course Title').trim();
    const moduleNo = screen?.module?.moduleNo ?? null;
    const slide = pptx.addSlide();
    if (isTitleSlide) {
      drawPptTitleSlide(slide, {
        pptx,
        screenTitle,
        moduleNo,
        accent,
        secondary,
        headerColor,
        logoPath,
        logoPlacement,
        fontFace,
        coverFlatSide,
        coverTitleShiftX,
      });
    } else {
      await drawPptContentSlide(slide, {
        pptx,
        screen,
        spec,
        screenTitle,
        headerTitle,
        moduleNo,
        primary,
        secondary,
        accent,
        headerColor,
        textColor,
        logoPath,
        logoPlacement,
        fontFace,
        bulletStyleOverride,
        imageFrameOverride,
      });
    }
  }

  const filename = `Mockups_${sanitizeFilename(deckTitle)}_${uuidv4().slice(0, 8)}.pptx`;
  const filePath = path.join(EXPORT_DIR, filename);
  const buffer = await pptx.write({ outputType: 'nodebuffer' });
  await fs.writeFile(filePath, buffer);

  return { filePath, filename };
}

async function convertPptxToPdfWindows(pptxPath) {
  if (process.platform !== 'win32') {
    throw new Error('PDF conversion is supported only on Windows (PowerPoint COM automation).');
  }
  const pdfPath = String(pptxPath).replace(/\.pptx$/i, '.pdf');
  const escapedPptx = String(pptxPath).replace(/'/g, "''");
  const escapedPdf = String(pdfPath).replace(/'/g, "''");

  // Use PowerPoint COM automation (requires desktop PowerPoint installed).
  const psScript = `
    $ErrorActionPreference = 'Stop';
    $pptxPath = '${escapedPptx}';
    $pdfPath = '${escapedPdf}';

    if (Test-Path $pdfPath) { Remove-Item -Force $pdfPath }
    $ppt = $null;
    $pres = $null;
    try {
      $ppt = New-Object -ComObject PowerPoint.Application;
      # PowerPoint 12.0 (and some installs) reject Visible=0 and DisplayAlerts=0.
      # Use enum value for "none" and allow a window to avoid E_FAIL on Open().
      try { $ppt.Visible = 1 } catch {}
      $pres = $ppt.Presentations.Open($pptxPath, $true, $true, $true);
      $pres.SaveAs($pdfPath, 32);  # 32 = ppSaveAsPDF
    } finally {
      if ($pres -ne $null) { try { $pres.Close() } catch {} }
      if ($ppt -ne $null) { try { $ppt.Quit() } catch {} }
      try {
        if ($pres -ne $null) { [void][System.Runtime.InteropServices.Marshal]::ReleaseComObject($pres) }
        if ($ppt -ne $null) { [void][System.Runtime.InteropServices.Marshal]::ReleaseComObject($ppt) }
      } catch {}
    }
  `;

  const encoded = Buffer.from(psScript, 'utf16le').toString('base64');
  await new Promise((resolve, reject) => {
    execFile(
      'powershell.exe',
      [
        '-STA',
        '-NoProfile',
        '-ExecutionPolicy',
        'Bypass',
        '-EncodedCommand',
        encoded,
      ],
      { windowsHide: true },
      (err, stdout, stderr) => {
        if (err) {
          reject(
            new Error(
              `PowerPoint to PDF conversion failed: ${err.message || String(err)} ${
                stderr ? String(stderr).slice(0, 600) : ''
              }`
            )
          );
          return;
        }
        resolve({ stdout, stderr });
      }
    );
  });

  const exists = await fs
    .access(pdfPath)
    .then(() => true)
    .catch(() => false);
  if (!exists) {
    throw new Error('PowerPoint conversion finished but PDF file was not created.');
  }

  return pdfPath;
}

/**
 * Export Mockup Screens to PDF (one page per slide).
 * Implementation: generate PPTX first, then convert PPTX -> PDF using PowerPoint COM automation.
 */
export async function exportMockupsPdf(specs, projectTitle, branding = {}) {
  const { filePath: pptxPath } = await exportMockupsPptx(specs, projectTitle, branding);
  const pdfPath = await convertPptxToPdfWindows(pptxPath);
  const filename = path.basename(pdfPath);
  return { filePath: pdfPath, filename };
}

function resolvePptDeckTitle(projectTitle, specs = []) {
  const raw = String(projectTitle || '').trim();
  const looksUntitled = !raw || /^untitled project$/i.test(raw);
  if (!looksUntitled) return raw;
  const dotZero = specs.find((s) => String(s?.screen?.screenNo || s?.screenNo || '').endsWith('.0'));
  const dotZeroTitle = String(dotZero?.screen?.screenTitle || dotZero?.screenTitle || '').trim();
  if (dotZeroTitle) return dotZeroTitle;
  const anyTitle = specs.find((s) => String(s?.screen?.screenTitle || s?.screenTitle || '').trim());
  return String(anyTitle?.screen?.screenTitle || anyTitle?.screenTitle || raw || 'Project').trim();
}

function buildSlideBodyText(rawText, screenTitle, bulletStyle = null) {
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

  // Do not truncate body text for PPT export; rely on shrink-to-fit.
  // This keeps all slide content visible by reducing font size when needed.
  const bulletChar = bulletStyle === 'checkmark' ? '✓' : bulletStyle === 'diamond' ? '◆' : null;
  const normalizedLines = bulletChar
    ? filtered.map((line) => {
        const clean = String(line || '').trim();
        const hasBullet =
          /^[•\-*✓◆]\s/.test(clean) || clean.startsWith('•') || clean.startsWith('-') || clean.startsWith('*') || clean.startsWith('✓') || clean.startsWith('◆');
        if (!hasBullet) return clean;
        const stripped = clean.replace(/^[•\-*✓◆]\s*/, '');
        return `${bulletChar} ${stripped}`;
      })
    : filtered;

  const safeText = normalizedLines.join('\n') || 'No content';
  const len = safeText.length;
  const lineCount = normalizedLines.length;
  let fontSize = 14;
  if (len > 350) fontSize = 13;
  if (len > 600) fontSize = 12;
  if (len > 850) fontSize = 11;
  if (len > 1050) fontSize = 10;
  if (len > 1400 || lineCount > 18) fontSize = 9;
  if (len > 1900 || lineCount > 24) fontSize = 8;
  if (len > 2400 || lineCount > 30) fontSize = 7;
  return { bodyText: safeText, fontSize, lineCount };
}

function fitFontSizeToBox({ textLines, initialFontSize, boxHeightInInches, minFontSize = 7 }) {
  // pptxgenjs uses inches for layout, so convert to points for a rough calculation.
  // We approximate line-height as ~1.15x font size (scaled by lineSpacingMultiple later).
  const lineCount = Math.max(1, Array.isArray(textLines) ? textLines.length : 1);
  const boxHeightPoints = Math.max(1, boxHeightInInches) * 72;

  // Start with a conservative lineSpacingMultiple.
  const lineSpacingMultiple = initialFontSize <= 8 ? 0.92 : initialFontSize <= 9 ? 0.96 : 1.02;
  const approxLineHeightPoints = initialFontSize * 1.15 * lineSpacingMultiple;
  const neededPoints = lineCount * approxLineHeightPoints;

  if (neededPoints <= boxHeightPoints) return { fontSize: initialFontSize, lineSpacingMultiple };

  const ratio = boxHeightPoints / neededPoints;
  const nextFont = Math.max(minFontSize, Math.floor(initialFontSize * ratio));
  // If we reduced font size, also slightly reduce spacing for readability.
  const nextSpacing = nextFont <= 8 ? 0.90 : nextFont <= 9 ? 0.94 : 1.00;
  return { fontSize: nextFont, lineSpacingMultiple: nextSpacing };
}

function drawPptTitleSlide(slide, theme) {
  const { pptx, screenTitle, moduleNo, accent, secondary, headerColor, logoPath, logoPlacement, fontFace, coverFlatSide, coverTitleShiftX = 0 } = theme;

  // Title shape style: semi-circle with flat cut on the left,
  // circular edge on the right, fully inside slide bounds.
  slide.addShape(pptx.ShapeType.ellipse, {
    x: 0.0,
    y: 0.18,
    w: 6.25,
    h: 5.35,
    fill: { color: accent },
    line: { color: accent, pt: 0 },
  });
  // Mask a strip to create a flat cut while keeping all geometry inside the slide canvas.
  const maskX = coverFlatSide === 'right' ? 5.10 : 0.0;
  slide.addShape(pptx.ShapeType.rect, {
    x: maskX,
    y: 0.18,
    w: 1.15,
    h: 5.35,
    fill: { color: 'FFFFFF' },
    line: { color: 'FFFFFF', pt: 0 },
  });

  if (moduleNo != null) {
    slide.addText(`MODULE ${moduleNo}`, {
      x: 1.44 + coverTitleShiftX,
      y: 2.36,
      w: 4.2,
      h: 0.2,
      fontSize: 13,
      bold: true,
      color: headerColor,
      fontFace,
    });
  }

  slide.addText(screenTitle, {
    x: 1.39 + coverTitleShiftX,
    y: moduleNo != null ? 2.62 : 2.74,
    w: 4.4,
    h: 1.1,
    fontSize: 20,
    bold: true,
    color: headerColor,
    fit: 'shrink',
    valign: 'mid',
    fontFace,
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
    fontFace,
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
    fontFace,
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
    fontFace,
  });

  addPptLogo(slide, { logoPath, logoPlacement });
}

async function drawPptContentSlide(slide, theme) {
  const {
    pptx,
    screen,
    spec,
    screenTitle,
    headerTitle,
    moduleNo,
    primary,
    secondary,
    accent,
    headerColor,
    textColor,
    logoPath,
    logoPlacement,
    bulletStyleOverride = null,
    imageFrameOverride = null,
    fontFace,
  } = theme;
  const logoPlacementText = String(logoPlacement || 'top-left').toLowerCase();
  const logoOnRight = logoPlacementText.includes('right');
  const logoOnCenter = logoPlacementText.includes('center');
  const screenTypeRaw = String(screen?.screenType || '').toLowerCase();
  const isFunFactSlide =
    screenTypeRaw.includes('fun fact') || screenTypeRaw.includes('fun_fact') || screenTypeRaw === 'funfact';
  const ost = stripHtml(screen.ostText || '');
  const resolvedBulletStyle = spec?.bulletStyle || bulletStyleOverride || null;
  const { bodyText, fontSize, lineCount } = buildSlideBodyText(ost, screenTitle, resolvedBulletStyle);
  const graphsData = tryParseJson(screen.graphsOrTablesPrompt || '');
  const hasGraphs = !!(graphsData && graphsData.type);
  const layout = spec?.layout || 'content';
  const hasImage = !!String(screen.imageGenerationPrompt || '').trim();
  const imageFrame = imageFrameOverride || spec?.imageFrame || (layout === 'topic' || (layout === 'contentWithTitle' && hasGraphs) ? 'rectangular' : 'circular');
  const showMediaColumn = hasImage || (layout === 'contentWithTitle' && hasGraphs);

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
    w: logoOnCenter ? 6.7 : logoOnRight ? 7.2 : 8.4,
    h: 0.26,
    fontSize: 15,
    bold: true,
    color: headerColor,
    fit: 'shrink',
    valign: 'mid',
    fontFace,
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
    fontFace,
  });
  if (moduleNo != null) {
    // Keep module badge outside header on top-right area, and avoid logo overlap.
    const moduleBadgeX = logoOnRight ? 7.45 : 8.25;
    slide.addShape(pptx.ShapeType.roundRect, {
      x: moduleBadgeX,
      y: 0.02,
      w: 0.9,
      h: 0.18,
      rectRadius: 0.05,
      fill: { color: 'FFFFFF', transparency: 8 },
      line: { color: 'D8D8D8', pt: 0.5 },
    });
    slide.addText(`MODULE ${moduleNo}`, {
      x: moduleBadgeX + 0.02,
      y: 0.06,
      w: 0.86,
      h: 0.11,
      fontSize: 6.5,
      bold: true,
      color: '777777',
      align: 'center',
      fontFace,
    });
  }
  addPptLogo(slide, { logoPath, logoPlacement, context: 'content-header' });

  if (isFunFactSlide) {
    drawPptFunFactSlide(slide, {
      pptx,
      screen,
      screenTitle,
      primary,
      secondary,
      accent,
      headerColor,
      textColor,
    });
    return;
  }

  // Match preview header variants
  let contentStartY = 1.0;
  if (layout === 'topic') {
    slide.addShape(pptx.ShapeType.roundRect, {
      x: 0.35,
      y: 0.72,
      w: 4.2,
      h: 0.28,
      rectRadius: 0.05,
      fill: { color: accent },
      line: { color: accent, pt: 0 },
    });
    slide.addText(screenTitle, {
      x: 0.45,
      y: 0.79,
      w: 4.0,
      h: 0.12,
      fontSize: 10,
      bold: true,
      color: headerColor,
      fit: 'shrink',
      fontFace,
    });
    contentStartY = 1.12;
  } else if (layout === 'contentWithTitle') {
    slide.addShape(pptx.ShapeType.rect, {
      x: 0.2,
      y: 0.68,
      w: 9.7,
      h: 0.30,
      fill: { color: secondary },
      line: { color: secondary, pt: 0 },
    });
    slide.addText(screenTitle, {
      x: 0.35,
      y: 0.755,
      w: 9.3,
      h: 0.14,
      fontSize: 12,
      bold: true,
      color: 'FFFFFF',
      fit: 'shrink',
      fontFace,
    });
    contentStartY = 1.08;
  } else {
    slide.addText(screenTitle, {
      x: 0.45,
      y: 0.86,
      w: 8.95,
      h: 0.30,
      fontSize: 17,
      bold: true,
      color: headerColor,
      fit: 'shrink',
      fontFace,
    });
    contentStartY = 1.24;
  }

  const hasBottomGraph = hasGraphs && layout !== 'contentWithTitle';
  const graphH = hasBottomGraph ? 1.5 : 0;
  const topContentH = Math.max(0.8, 5.1 - contentStartY - graphH);

  const renderTopicPointBoxes = ({ x, y, w, h }) => {
    const lines = String(bodyText || '')
      .split('\n')
      .map((l) => String(l || '').trim())
      .filter(Boolean);

    const isBulletLine = (line) => /^[•\-*✓◆]\s/.test(line) || line.startsWith('•') || line.startsWith('-') || line.startsWith('*') || line.startsWith('✓') || line.startsWith('◆');
    const stripBullet = (line) => String(line || '').replace(/^[•\-*✓◆]\s*/, '');

    // Split into top text (non-bullets) and bullet points (boxed).
    const bulletItems = lines.filter((l) => isBulletLine(l)).map((l) => ({ clean: stripBullet(l) }));
    const nonBulletLines = lines.filter((l) => !isBulletLine(l)).map((l) => stripBullet(l));

    let cursorY = y + 0.10;

    // Render ALL non-bullet lines as ONE fitted text block to avoid overlap when lines wrap.
    // This covers headings + numbered activity lists etc.
    const topText = nonBulletLines.join('\n').trim();
    if (topText) {
      const topLines = topText.split('\n').map((l) => l.trim()).filter(Boolean);
      const maxTopH = Math.min(1.55, Math.max(0.55, 0.18 * topLines.length + 0.25));
      const fittedTop = fitFontSizeToBox({
        textLines: topLines,
        initialFontSize: 13,
        boxHeightInInches: maxTopH,
        minFontSize: 9,
      });
      slide.addText(topText, {
        x: x + 0.14,
        y: cursorY,
        w: w - 0.28,
        h: maxTopH,
        fontSize: fittedTop.fontSize,
        bold: true,
        color: headerColor,
        breakLine: true,
        fit: 'shrink',
        valign: 'top',
        margin: 0.01,
        lineSpacingMultiple: fittedTop.lineSpacingMultiple,
        fontFace,
      });
      cursorY += maxTopH + 0.10;
    }

    const bulletCount = Math.max(1, bulletItems.length);
    const remainingH = Math.max(0.25, y + h - cursorY - 0.08);
    const gap = 0.065;
    const rawBoxH = (remainingH - gap * (bulletCount - 1)) / bulletCount;
    const boxH = Math.max(0.22, Math.min(0.52, rawBoxH));
    const boxFont = boxH <= 0.26 ? 8.5 : boxH <= 0.32 ? 9.5 : boxH <= 0.40 ? 10 : 11;

    const bulletPrefix = resolvedBulletStyle === 'diamond' ? '◆' : resolvedBulletStyle === 'checkmark' ? '✓' : '•';
    const points = bulletItems.length ? bulletItems : [{ clean: 'Point 1' }, { clean: 'Point 2' }, { clean: 'Point 3' }];

    for (let i = 0; i < points.length; i++) {
      const py = cursorY + i * (boxH + gap);
      if (py + boxH > y + h) break;

      slide.addShape(pptx.ShapeType.roundRect, {
        x: x + 0.10,
        y: py,
        w: w - 0.20,
        h: boxH,
        rectRadius: 0.06,
        fill: { color: 'FFFFFF' },
        // Match preview: borderColor `${secondary}60`
        line: { color: `${secondary}60`, pt: 1 },
        shadow: { type: 'outer', color: `${secondary}20`, blur: 0.5, angle: 45, distance: 0.5, opacity: 0.08 },
      });

      slide.addText(`${bulletPrefix} ${points[i].clean}`, {
        x: x + 0.22,
        y: py + 0.05,
        w: w - 0.44,
        h: boxH - 0.09,
        fontSize: boxFont,
        color: textColor,
        fit: 'shrink',
        valign: 'mid',
        fontFace,
      });
    }
  };

  if (showMediaColumn) {
    const leftX = 0.35;
    const leftW = 5.25;
    const rightX = 5.75;
    const rightW = 4.0;

    if (layout === 'topic') {
      // Topic layout: render each bullet point inside its own container box (matches preview).
      slide.addShape(pptx.ShapeType.roundRect, {
        x: leftX,
        y: contentStartY,
        w: leftW,
        h: topContentH,
        rectRadius: 0.04,
        fill: { color: 'FFFFFF' },
        line: { color: 'E2E2E2', pt: 1 },
      });
      renderTopicPointBoxes({ x: leftX, y: contentStartY, w: leftW, h: topContentH });
    } else {
      // text area
      slide.addShape(pptx.ShapeType.roundRect, {
        x: leftX,
        y: contentStartY,
        w: leftW,
        h: topContentH,
        rectRadius: 0.04,
        fill: { color: 'FFFFFF' },
        line: { color: 'E2E2E2', pt: 1 },
      });
      slide.addText(bodyText, {
        x: leftX + 0.14,
        y: contentStartY + 0.12,
        w: leftW - 0.28,
        h: Math.max(0.2, topContentH - 0.18),
        fontSize: (() => {
          const textLines = String(bodyText || '')
            .split('\n')
            .map((l) => String(l || '').trim())
            .filter(Boolean);
          const fitted = fitFontSizeToBox({
            textLines,
            initialFontSize: fontSize || 10,
            boxHeightInInches: Math.max(0.2, topContentH - 0.18),
          });
          return fitted.fontSize;
        })(),
        color: textColor,
        breakLine: true,
        fit: 'shrink',
        valign: 'top',
        margin: 0.01,
        lineSpacingMultiple: (() => {
          const textLines = String(bodyText || '')
            .split('\n')
            .map((l) => String(l || '').trim())
            .filter(Boolean);
          const fitted = fitFontSizeToBox({
            textLines,
            initialFontSize: fontSize || 10,
            boxHeightInInches: Math.max(0.2, topContentH - 0.18),
          });
          return fitted.lineSpacingMultiple;
        })(),
        fontFace,
      });
    }

    if (layout === 'contentWithTitle' && hasGraphs) {
      await drawPptGraphBlock(slide, {
        pptx,
        data: graphsData,
        x: rightX,
        y: contentStartY,
        w: rightW,
        h: topContentH,
        primary,
        secondary,
        accent,
        headerColor,
        textColor,
        fontFace,
      });
    } else {
      if (imageFrame === 'circular') {
        slide.addShape(pptx.ShapeType.ellipse, {
          x: rightX + 0.25,
          y: contentStartY + 0.05,
          w: rightW - 0.5,
          h: topContentH - 0.1,
          fill: { color: 'FFFFFF' },
          line: { color: primary, pt: 2 },
        });
      } else {
        slide.addShape(pptx.ShapeType.roundRect, {
          x: rightX + 0.08,
          y: contentStartY + 0.08,
          w: rightW - 0.16,
          h: topContentH - 0.16,
          rectRadius: 0.03,
          fill: { color: 'FFFFFF' },
          line: { color: 'D8D8D8', pt: 1, dash: 'dash' },
        });
      }
      slide.addText('Image\n800x450px', {
        x: rightX + 0.25,
        y: contentStartY + (topContentH * 0.42),
        w: rightW - 0.5,
        h: 0.45,
        fontSize: 10,
        color: '999999',
        align: 'center',
        valign: 'mid',
      });
    }
  } else {
    // full-width content when no image/media (preview behavior)
    slide.addShape(pptx.ShapeType.roundRect, {
      x: 0.35,
      y: contentStartY,
      w: 9.4,
      h: topContentH,
      rectRadius: 0.04,
      fill: { color: 'FFFFFF' },
      line: { color: 'E2E2E2', pt: 1 },
    });
    slide.addText(bodyText, {
      x: 0.5,
      y: contentStartY + 0.14,
      w: 9.1,
      h: topContentH - 0.28,
      fontSize,
      color: textColor,
      breakLine: true,
      fit: 'shrink',
      valign: 'top',
      margin: 0.02,
      lineSpacingMultiple: 1.04,
      fontFace,
    });
  }

  if (hasBottomGraph) {
    await drawPptGraphBlock(slide, {
      pptx,
      data: graphsData,
      x: 0.35,
      y: 5.1 - graphH,
      w: 9.4,
      h: graphH - 0.02,
      primary,
      secondary,
      accent,
      headerColor,
      textColor,
      fontFace,
    });
  }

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
    fontFace,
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
    fontFace,
  });
}

function addPptLogo(slide, opts = {}) {
  const logoPath = String(opts.logoPath || '').trim();
  if (!logoPath) return;
  const placement = String(opts.logoPlacement || 'top-left').toLowerCase();
  const context = String(opts.context || '').toLowerCase();
  const inContentHeader = context === 'content-header';
  const w = inContentHeader ? 1.05 : 1.15;
  const h = inContentHeader ? 0.28 : 0.42;
  let x = 0.30;
  if (placement.includes('center')) x = inContentHeader ? 4.45 : 4.45;
  else if (placement.includes('right')) x = inContentHeader ? 7.95 : 8.55;
  const y = inContentHeader ? 0.24 : 0.08;
  try {
    slide.addImage({ path: logoPath, x, y, w, h });
  } catch (e) {
    logger.warn('PPT logo render failed:', e?.message);
  }
}

function drawPptFunFactSlide(slide, theme) {
  const { pptx, screen, screenTitle, primary, secondary, accent, headerColor, textColor } = theme;
  const ost = stripHtml(screen?.ostText || '');
  const factText = ost
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
    .join(' ')
    .trim() || String(screenTitle || 'Interesting fun fact').trim();

  // Body background area below header (matches preview emphasis area).
  slide.addShape(pptx.ShapeType.roundRect, {
    x: 0.2,
    y: 0.72,
    w: 9.7,
    h: 4.72,
    rectRadius: 0.05,
    fill: { color: 'FFFFFF' },
    line: { color: 'ECECEC', pt: 0.5 },
  });

  // Top-left "Fun Fact" badge.
  slide.addShape(pptx.ShapeType.roundRect, {
    x: 0.55,
    y: 0.86,
    w: 1.25,
    h: 0.34,
    rectRadius: 0.06,
    fill: { color: accent },
    line: { color: accent, pt: 0 },
  });
  slide.addText('Fun Fact', {
    x: 0.55,
    y: 0.955,
    w: 1.25,
    h: 0.14,
    fontSize: 10,
    bold: true,
    color: headerColor,
    align: 'center',
  });

  // Center callout card.
  slide.addShape(pptx.ShapeType.roundRect, {
    x: 1.15,
    y: 1.45,
    w: 7.8,
    h: 2.95,
    rectRadius: 0.12,
    fill: { color: 'FFFFFF' },
    line: { color: secondary, pt: 1.25 },
    shadow: { type: 'outer', color: primary, blur: 2, angle: 45, distance: 1, opacity: 0.2 },
  });

  slide.addText('“', {
    x: 1.35,
    y: 1.68,
    w: 7.4,
    h: 0.35,
    fontSize: 40,
    bold: true,
    color: primary,
    align: 'center',
  });

  const textLength = factText.length;
  let factFontSize = 23;
  if (textLength > 220) factFontSize = 19;
  if (textLength > 340) factFontSize = 16;
  if (textLength > 520) factFontSize = 14;

  slide.addText(factText, {
    x: 1.5,
    y: 2.05,
    w: 7.1,
    h: 1.6,
    fontSize: factFontSize,
    bold: true,
    color: headerColor || textColor,
    align: 'center',
    valign: 'mid',
    fit: 'shrink',
  });

  slide.addText('”', {
    x: 1.35,
    y: 3.55,
    w: 7.4,
    h: 0.35,
    fontSize: 40,
    bold: true,
    color: primary,
    align: 'center',
  });

  // Bottom-right pill.
  slide.addShape(pptx.ShapeType.roundRect, {
    x: 8.0,
    y: 4.9,
    w: 1.65,
    h: 0.36,
    rectRadius: 0.18,
    fill: { color: secondary },
    line: { color: secondary, pt: 0 },
  });
  slide.addText('DID YOU KNOW?', {
    x: 8.02,
    y: 5.01,
    w: 1.61,
    h: 0.14,
    fontSize: 8.5,
    bold: true,
    color: 'FFFFFF',
    align: 'center',
  });
}

async function drawPptGraphBlock(slide, opts) {
  const { pptx, data, x, y, w, h, primary, secondary, headerColor, textColor, accent, fontFace } = opts;
  const type = String(data?.type || '').toLowerCase();

  slide.addShape(pptx.ShapeType.roundRect, {
    x,
    y,
    w,
    h,
    rectRadius: 0.08,
    fill: { color: 'FFFFFF' },
    line: { color: `${secondary}55`, pt: 1 },
  });

  if (data?.title) {
    slide.addText(String(data.title).slice(0, 120), {
      x: x + 0.15,
      y: y + 0.12,
      w: w - 0.3,
      h: 0.2,
      fontSize: 11,
      bold: true,
      color: headerColor,
      fontFace,
    });
  }

  if (type === 'flowchart') {
    const pngData = await fetchMermaidPngDataUri(data?.mermaid || '');
    if (pngData) {
      // Use rendered Mermaid image to match preview diagram structure exactly.
      slide.addImage({
        data: pngData,
        x: x + 0.18,
        y: y + 0.38,
        w: w - 0.36,
        h: h - 0.5,
      });
      return;
    }
    drawPptFlowchart(slide, {
      pptx,
      mermaid: data?.mermaid || '',
      x: x + 0.25,
      y: y + 0.45,
      w: w - 0.5,
      h: h - 0.6,
      primary,
      textColor,
    });
    return;
  }

  if (type === 'bar' && Array.isArray(data?.labels) && Array.isArray(data?.values)) {
    const labels = data.labels.slice(0, 6);
    const values = data.values.slice(0, 6).map((v) => Number(v) || 0);
    const max = Math.max(1, ...values);
    labels.forEach((label, i) => {
      const yy = y + 0.45 + i * 0.45;
      slide.addText(String(label).slice(0, 20), {
        x: x + 0.2,
        y: yy + 0.05,
        w: 1.2,
        h: 0.2,
        fontSize: 8,
        color: textColor,
        fontFace,
      });
      slide.addShape(pptx.ShapeType.roundRect, {
        x: x + 1.45,
        y: yy,
        w: ((w - 1.8) * values[i]) / max,
        h: 0.22,
        rectRadius: 0.02,
        fill: { color: i % 2 === 0 ? secondary : primary },
        line: { color: 'FFFFFF', pt: 0 },
      });
    });
    return;
  }

  if (type === 'table') {
    const headers = Array.isArray(data?.headers) ? data.headers.map((v) => String(v ?? '').trim()) : [];
    const bodyRows = Array.isArray(data?.rows) ? data.rows : [];
    const normalizedRows = bodyRows
      .map((r) => (Array.isArray(r) ? r : [r]).map((c) => String(c ?? '').trim()))
      .filter((r) => r.length > 0)
      .slice(0, 12);

    const colCount = Math.max(
      1,
      headers.length || normalizedRows.reduce((m, r) => Math.max(m, r.length), 0)
    );

    const headerRow =
      headers.length > 0
        ? headers.slice(0, colCount)
        : Array.from({ length: colCount }, (_, i) => `Column ${i + 1}`);

    const headerFill = secondary || accent || 'D9E5E8';
    const bodyFill = 'FFFFFF';
    const maxCellChars =
      colCount >= 6 ? 14 : colCount === 5 ? 16 : colCount === 4 ? 22 : colCount === 3 ? 28 : 38;
    const compactText = (t, limit) => {
      const s = String(t ?? '').replace(/\s+/g, ' ').trim();
      if (!s) return '';
      if (s.length <= limit) return s;
      return s.slice(0, Math.max(0, limit - 1)).trimEnd() + '…';
    };

    const headerCells = headerRow.map((t) => ({
      text: compactText(t, Math.min(maxCellChars, 22)),
      options: {
        fill: headerFill,
        color: 'FFFFFF',
        bold: true,
        fontFace,
        valign: 'middle',
      },
    }));
    const bodyCells = normalizedRows.map((r) =>
      r.slice(0, colCount).map((t) => ({
        text: compactText(t, maxCellChars),
        options: {
          fill: bodyFill,
          color: textColor,
          fontFace,
          valign: 'middle',
        },
      }))
    );
    let rows = [headerCells, ...bodyCells];

    // Strict fit: compute available area inside the graph block so the table never
    // overlaps footer or other slide elements.
    const titleH = data?.title ? 0.24 : 0;
    const tableX = x + 0.16;
    const tableY = y + 0.20 + titleH;
    const tableW = w - 0.32;
    const tableH = Math.max(0.55, h - 0.28 - titleH);

    // Row sizing: keep everything inside tableH.
    const minRowH = 0.15;
    const maxRowH = 0.28;
    const maxRowsFit = Math.max(2, Math.floor(tableH / minRowH));
    if (rows.length > maxRowsFit) {
      rows = rows.slice(0, maxRowsFit);
    }
    const rowH = Math.max(minRowH, Math.min(maxRowH, tableH / Math.max(1, rows.length)));

    // Font sizing: smaller for dense tables.
    let tableFontSize = 8.5;
    if (colCount >= 6) tableFontSize = 6.6;
    else if (colCount === 5) tableFontSize = 7.2;
    else if (colCount === 4) tableFontSize = 7.8;
    if (rows.length >= 10) tableFontSize = Math.max(6.4, tableFontSize - 0.8);
    if (rows.length >= 12) tableFontSize = Math.max(6.2, tableFontSize - 0.6);

    // addTable provides real tabular structure in PPT, matching preview intent.
    slide.addTable(rows, {
      x: tableX,
      y: tableY,
      w: tableW,
      h: tableH,
      rowH,
      margin: 0.02,
      fontSize: tableFontSize,
      color: textColor,
      border: { type: 'solid', color: `${secondary}55`, pt: 1 },
      fill: 'FFFFFF',
      valign: 'middle',
      autoFit: true,
    });
    return;
  }

  // pie / unknown fallback
  const txt = formatGraphsOrTablesForExport(data).slice(0, 1800);
  slide.addText(txt || 'Graph/Table', {
    x: x + 0.2,
    y: y + 0.42,
    w: w - 0.4,
    h: h - 0.52,
    fontSize: 9,
    color: textColor,
    breakLine: true,
    fit: 'shrink',
    valign: 'top',
    fontFace,
  });
}

async function fetchMermaidPngDataUri(mermaidText) {
  const text = String(mermaidText || '').trim();
  if (!text) return null;
  try {
    // Mermaid Ink renders the exact Mermaid graph to image.
    const encoded = Buffer.from(text, 'utf8').toString('base64url');
    const url = `https://mermaid.ink/img/${encoded}?type=png&bgColor=white`;
    const res = await fetch(url);
    if (!res.ok) return null;
    const arr = await res.arrayBuffer();
    const b64 = Buffer.from(arr).toString('base64');
    return `data:image/png;base64,${b64}`;
  } catch (e) {
    logger.warn('Mermaid image fetch failed, falling back to simple flowchart:', e?.message);
    return null;
  }
}

function drawPptFlowchart(slide, opts) {
  const { pptx, mermaid, x, y, w, h, primary, textColor } = opts;
  const steps = extractFlowchartSteps(mermaid);
  const count = Math.max(1, Math.min(steps.length, 6));
  const boxW = Math.min(2.2, w * 0.52);
  const gap = Math.max(0.12, (h - count * 0.45) / Math.max(1, count - 1));
  const startX = x + (w - boxW) / 2;

  for (let i = 0; i < count; i++) {
    const yy = y + i * (0.45 + gap);
    slide.addShape(pptx.ShapeType.roundRect, {
      x: startX,
      y: yy,
      w: boxW,
      h: 0.45,
      rectRadius: 0.04,
      fill: { color: 'FFFFFF' },
      line: { color: 'AFAFAF', pt: 1 },
    });
    slide.addText(steps[i], {
      x: startX + 0.06,
      y: yy + 0.13,
      w: boxW - 0.12,
      h: 0.2,
      fontSize: 9,
      color: textColor,
      align: 'center',
      fit: 'shrink',
    });
    if (i < count - 1) {
      const y1 = yy + 0.45;
      const y2 = yy + 0.45 + gap - 0.03;
      slide.addShape(pptx.ShapeType.line, {
        x: startX + boxW / 2,
        y: y1,
        w: 0,
        h: Math.max(0.02, y2 - y1),
        line: { color: primary, pt: 1.2, beginArrowType: 'none', endArrowType: 'triangle' },
      });
    }
  }
}

function extractFlowchartSteps(mermaidText) {
  const raw = String(mermaidText || '');
  const labels = [];
  const push = (v) => {
    const t = String(v || '').replace(/["'`]/g, '').trim();
    if (!t) return;
    if (!labels.includes(t)) labels.push(t);
  };
  // capture labels like A[Start], B(Prep), C{Decision}
  const bracketMatches = raw.matchAll(/[\[\(\{]([^\]\)\}]{1,80})[\]\)\}]/g);
  for (const m of bracketMatches) push(m[1]);
  // capture arrows like A-->B where labels may be plain words
  const arrowMatches = raw.matchAll(/([A-Za-z0-9 _-]{2,40})\s*--?>\s*([A-Za-z0-9 _-]{2,40})/g);
  for (const m of arrowMatches) {
    push(m[1]);
    push(m[2]);
  }
  if (!labels.length) {
    return ['Start', 'Preparation', 'Process', 'Finish'];
  }
  return labels.slice(0, 6);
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
