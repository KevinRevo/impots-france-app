import {
  parseFrenchPayslipText,
  type ParsedPayslipResult,
} from '../../shared/payslipParser';
import {
  parseFrenchTaxNoticeText,
  type ParsedTaxNotice,
} from '../../shared/taxNoticeParser';

let pdfjsConfigured = false;

async function getPdfJs() {
  const pdfjsLib = await import('pdfjs-dist');
  if (!pdfjsConfigured) {
    const workerMod = await import('pdfjs-dist/build/pdf.worker.min.mjs?url');
    pdfjsLib.GlobalWorkerOptions.workerSrc = workerMod.default;
    pdfjsConfigured = true;
  }
  return pdfjsLib;
}

async function runFrenchOcrOnSource(
  source: HTMLCanvasElement | File,
  onProgress?: (label: string) => void
): Promise<string> {
  onProgress?.('Chargement du moteur OCR français (local dans votre navigateur)…');
  const { createWorker } = await import('tesseract.js');
  const worker = await createWorker('fra', undefined, {
    logger: (m) => {
      if (m.status === 'recognizing text' && typeof m.progress === 'number') {
        onProgress?.(`Reconnaissance optique (OCR) : ${Math.round(m.progress * 100)} %`);
      }
    },
  });
  try {
    const { data } = await worker.recognize(source);
    return data.text ?? '';
  } finally {
    await worker.terminate();
  }
}

async function extractTextFromPdfOrImage(
  file: File,
  onProgress?: (label: string) => void
): Promise<{ text: string; usedOcr: boolean }> {
  const isImage = file.type.startsWith('image/') || /\.(png|jpe?g|webp)$/i.test(file.name);
  if (isImage) {
    const text = await runFrenchOcrOnSource(file, onProgress);
    return { text, usedOcr: true };
  }

  onProgress?.(`Lecture du PDF ${file.name}…`);
  const pdfjsLib = await getPdfJs();
  const buffer = await file.arrayBuffer();
  const pdf = await pdfjsLib.getDocument({ data: new Uint8Array(buffer) }).promise;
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

  const combinedText = pageTexts.join('\n').trim();

  // Si très peu de texte (PDF scanné), bascule automatique sur l'OCR français
  if (combinedText.length < 80 && pdf.numPages >= 1 && typeof document !== 'undefined') {
    onProgress?.(`PDF scanné détecté (${file.name}) : lancement de l’OCR français…`);
    const page1 = await pdf.getPage(1);
    const viewport = page1.getViewport({ scale: 2.0 });
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(viewport.width);
    canvas.height = Math.round(viewport.height);
    const ctx = canvas.getContext('2d');
    if (ctx) {
      await page1.render({ canvasContext: ctx, viewport, canvas }).promise;
      const ocrText = await runFrenchOcrOnSource(canvas, onProgress);
      return { text: ocrText, usedOcr: true };
    }
  }

  return { text: combinedText, usedOcr: false };
}

export async function parsePayslipFileInBrowser(
  file: File,
  declarant: 1 | 2,
  onProgress?: (label: string) => void
): Promise<ParsedPayslipResult & { usedOcr: boolean }> {
  try {
    const { text, usedOcr } = await extractTextFromPdfOrImage(file, onProgress);
    const parsed = parseFrenchPayslipText(text, {
      declarant,
      fileName: file.name,
    });
    if (usedOcr) {
      parsed.warnings.unshift(
        'Document scanné ou photographié lu par reconnaissance optique (OCR) : vérifiez bien chaque montant avant de valider.'
      );
    }
    return { ...parsed, usedOcr };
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
        `Impossible de lire le document (${file.name}) : ${
          err instanceof Error ? err.message : 'PDF protégé ou illisible'
        }. Saisissez les montants manuellement.`,
      ],
      detectedFields: [],
      usedOcr: false,
    };
  }
}

export async function parseTaxNoticeFileInBrowser(
  file: File,
  onProgress?: (label: string) => void
): Promise<ParsedTaxNotice> {
  const { text } = await extractTextFromPdfOrImage(file, onProgress);
  return parseFrenchTaxNoticeText(text);
}
