import { jsPDF } from 'jspdf';
import type { ConceptExplanation, ExplanationStyle } from '../types';

function styleDisplayLabel(style: ExplanationStyle): string {
  if (style === 'simple') return 'Super Simple';
  if (style === 'analogy') return 'Everyday Analogy';
  return 'Exam Ready';
}

function sanitizePdfText(text: string): string {
  return text
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, '--')
    .replace(/\u2026/g, '...')
    .replace(/\u2022/g, '-')
    .replace(/\u2192/g, '->')
    .replace(/\u00B7/g, '|')
    .replace(/[^\x20-\x7E\xA0-\xFF\n\r]/g, '');
}

function slugifyFileName(value: string): string {
  const cleaned = value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return cleaned || 'explanation';
}

function renderExplanationSection(
  doc: jsPDF,
  explanation: ConceptExplanation,
  sessionTitle: string,
  sessionSubject: string,
  startY: number
): number {
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 18;
  const contentWidth = pageWidth - marginX * 2;
  const bottomLimit = pageHeight - 20;
  let y = startY;

  const ensureSpace = (neededMm: number) => {
    if (y + neededMm > bottomLimit) {
      doc.addPage();
      y = 20;
    }
  };

  const writeWrapped = (
    rawText: string,
    x: number,
    maxWidth: number,
    lineHeight: number,
    fontSize: number,
    fontStyle: 'normal' | 'bold',
    color: [number, number, number]
  ) => {
    doc.setFont('helvetica', fontStyle);
    doc.setFontSize(fontSize);
    doc.setTextColor(color[0], color[1], color[2]);
    const lines = doc.splitTextToSize(sanitizePdfText(rawText), maxWidth);
    lines.forEach((line: string) => {
      ensureSpace(lineHeight + 2);
      doc.text(line, x, y);
      y += lineHeight;
    });
  };

  // Header metadata
  const langLabel =
    explanation.language === 'roman_urdu' ? 'Roman Urdu' : 'Simple English';
  const metaLine = `${sessionTitle}  |  ${sessionSubject}  |  ${styleDisplayLabel(explanation.style)}  |  ${langLabel}`;
  writeWrapped(metaLine, marginX, contentWidth, 5, 9, 'normal', [100, 116, 139]);
  y += 1.5;

  // Concept title
  writeWrapped(
    explanation.conceptTitle,
    marginX,
    contentWidth,
    8.5,
    18,
    'bold',
    [15, 23, 42]
  );
  y += 2;

  // Hairline rule
  doc.setDrawColor(226, 232, 240);
  doc.setLineWidth(0.35);
  doc.line(marginX, y, pageWidth - marginX, y);
  y += 7;

  // The Core Idea
  writeWrapped(
    'The Core Idea',
    marginX,
    contentWidth,
    6,
    11,
    'bold',
    [15, 23, 42]
  );
  y += 0.5;
  writeWrapped(
    explanation.coreIdea,
    marginX,
    contentWidth,
    5.8,
    10.5,
    'normal',
    [51, 65, 85]
  );
  y += 5;

  // Everyday Analogy Box
  if (explanation.everydayAnalogy) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10.5);
    const analogyLines = doc.splitTextToSize(
      sanitizePdfText(explanation.everydayAnalogy),
      contentWidth - 10
    );
    const boxHeight = 10 + analogyLines.length * 5.6;
    ensureSpace(boxHeight + 4);

    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(226, 232, 240);
    doc.roundedRect(marginX, y - 1, contentWidth, boxHeight, 2.5, 2.5, 'FD');

    y += 5;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(29, 78, 216);
    doc.text('Everyday Analogy', marginX + 5, y);
    y += 5.5;

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10.5);
    doc.setTextColor(30, 41, 59);
    analogyLines.forEach((line: string) => {
      doc.text(line, marginX + 5, y);
      y += 5.6;
    });
    y += 5;
  }

  // Step-by-Step Breakdown
  if (explanation.stepByStep.length > 0) {
    ensureSpace(14);
    writeWrapped(
      'Step-by-Step Breakdown',
      marginX,
      contentWidth,
      6,
      11,
      'bold',
      [15, 23, 42]
    );
    y += 1;

    explanation.stepByStep.forEach((step, idx) => {
      const prefix = `${String(idx + 1).padStart(2, '0')}.`;
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(10.5);
      const stepLines = doc.splitTextToSize(
        sanitizePdfText(step),
        contentWidth - 11
      );
      ensureSpace(stepLines.length * 5.6 + 3);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9.5);
      doc.setTextColor(100, 116, 139);
      doc.text(prefix, marginX, y);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(10.5);
      doc.setTextColor(51, 65, 85);
      stepLines.forEach((line: string) => {
        doc.text(line, marginX + 10, y);
        y += 5.6;
      });
      y += 1.8;
    });
    y += 3;
  }

  // Exam Tip
  if (explanation.examTip) {
    ensureSpace(16);
    writeWrapped(
      'Common Mistake & Exam Tip',
      marginX,
      contentWidth,
      6,
      11,
      'bold',
      [15, 23, 42]
    );
    y += 0.5;
    writeWrapped(
      explanation.examTip,
      marginX,
      contentWidth,
      5.6,
      10,
      'normal',
      [51, 65, 85]
    );
    y += 5;
  }

  // Quick Self-Check
  if (explanation.quickCheck?.question) {
    ensureSpace(20);
    writeWrapped(
      'Quick Self-Check',
      marginX,
      contentWidth,
      6,
      11,
      'bold',
      [15, 23, 42]
    );
    y += 0.5;
    writeWrapped(
      `Q: ${explanation.quickCheck.question}`,
      marginX,
      contentWidth,
      5.6,
      10,
      'bold',
      [30, 41, 59]
    );
    y += 1;
    writeWrapped(
      `Answer: ${explanation.quickCheck.answer}`,
      marginX,
      contentWidth,
      5.6,
      10,
      'normal',
      [51, 65, 85]
    );
    y += 4;
  }

  return y;
}

function addPageFooters(doc: jsPDF): void {
  const totalPages = doc.getNumberOfPages();
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 18;

  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.25);
    doc.line(marginX, pageHeight - 14, pageWidth - marginX, pageHeight - 14);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(148, 163, 184);
    doc.text('Parhai -- Personal AI Teacher', marginX, pageHeight - 9);
    doc.text(
      `Page ${i} of ${totalPages}`,
      pageWidth - marginX,
      pageHeight - 9,
      { align: 'right' }
    );
  }
}

export function exportExplanationToPdf(
  explanation: ConceptExplanation,
  sessionTitle: string,
  sessionSubject: string
): void {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  renderExplanationSection(doc, explanation, sessionTitle, sessionSubject, 20);
  addPageFooters(doc);
  const filename = `parhai-${slugifyFileName(explanation.conceptTitle)}.pdf`;
  doc.save(filename);
}

export function exportAllExplanationsToPdf(
  explanations: ConceptExplanation[],
  sessionTitle: string,
  sessionSubject: string
): void {
  if (explanations.length === 0) return;
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  explanations.forEach((item, index) => {
    if (index > 0) {
      doc.addPage();
    }
    renderExplanationSection(doc, item, sessionTitle, sessionSubject, 20);
  });
  addPageFooters(doc);
  const filename = `parhai-${slugifyFileName(sessionTitle)}-explanations.pdf`;
  doc.save(filename);
}
