import * as pdfjsLib from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import {
  parseFrenchPayslipText,
  type ParsedPayslipResult,
} from '../../shared/payslipParser';

pdfjsLib.GlobalWorkerOptions.workerSrc = workerUrl;

async function extractTextFromPdfFile(file: File): Promise<string> {
  const buffer = await file.arrayBuffer();
  const loadingTask = pdfjsLib.getDocument({ data: new Uint8Array(buffer) });
  const pdf = await loadingTask.promise;
  const pageTexts: string[] = [];

  for (let pageNum = 1; pageNum <= pdf.numPages; pageNum++) {
    const page = await pdf.getPage(pageNum);
    const content = await page.getTextContent();
    let lastY: number | null = null;
    const lines: string[] = [];
    let currentLine = '';

    for (const item of content.items) {
      if (!('str' in item)) continue;
      const y = Array.isArray(item.transform) ? Math.round(item.transform[5]) : null;
      if (lastY !== null && y !== null && Math.abs(y - lastY) > 4) {
        if (currentLine.trim()) lines.push(currentLine.trim());
        currentLine = item.str;
      } else {
        currentLine += (currentLine && item.str ? ' ' : '') + item.str;
      }
      if (y !== null) lastY = y;
    }
    if (currentLine.trim()) lines.push(currentLine.trim());
    pageTexts.push(lines.join('\n'));
  }

  return pageTexts.join('\n');
}

export async function parsePayslipPdfInBrowser(
  file: File,
  declarant: 1 | 2
): Promise<ParsedPayslipResult> {
  try {
    const text = await extractTextFromPdfFile(file);
    return parseFrenchPayslipText(text, {
      declarant,
      fileName: file.name,
    });
  } catch (err) {
    return {
      entry: {
        id: `pdf-err-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        declarant,
        month: new Date().getMonth() + 1,
        year: new Date().getFullYear(),
        label: file.name,
        grossSalary: 0,
        netImposable: 0,
        cumulNetImposable: null,
        pasWithheld: 0,
        cumulPasWithheld: null,
        pasRate: null,
        netPaid: 0,
        exemptOvertime: 0,
        source: 'pdf',
        fileName: file.name,
      },
      confidence: 'low',
      warnings: [
        `Impossible de lire le PDF (${file.name}) : ${
          err instanceof Error ? err.message : 'PDF protégé ou scanné'
        }. Saisissez les montants manuellement.`,
      ],
      detectedFields: [],
    };
  }
}
