import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

interface PdfTextItem {
  str: string;
  transform: number[];
  hasEOL?: boolean;
}

export async function extractTextFromPdf(file: File): Promise<string> {
  const buffer = await file.arrayBuffer();
  const loadingTask = pdfjsLib.getDocument({ data: new Uint8Array(buffer) });
  const pdf = await loadingTask.promise;

  const pages: string[] = [];

  for (let pageNum = 1; pageNum <= pdf.numPages; pageNum++) {
    const page = await pdf.getPage(pageNum);
    const content = await page.getTextContent();

    // Group items by Y coordinate so screenplay line breaks stay intact
    const rowMap = new Map<number, { x: number; text: string }[]>();

    for (const rawItem of content.items) {
      if (!('str' in rawItem)) continue;
      const item = rawItem as PdfTextItem;
      if (!item.str) continue;
      const y = Math.round(item.transform[5] / 3) * 3;
      const x = item.transform[4];
      const existing = rowMap.get(y);
      if (existing) {
        existing.push({ x, text: item.str });
      } else {
        rowMap.set(y, [{ x, text: item.str }]);
      }
    }

    const sortedYs = Array.from(rowMap.keys()).sort((a, b) => b - a);
    const lines: string[] = [];
    let prevY: number | null = null;

    for (const y of sortedYs) {
      if (prevY !== null && prevY - y > 18) {
        lines.push('');
      }
      const row = rowMap.get(y)!.sort((a, b) => a.x - b.x);
      const lineText = row
        .map((r) => r.text)
        .join(' ')
        .replace(/\s+/g, ' ')
        .trim();
      if (lineText) {
        lines.push(lineText);
      }
      prevY = y;
    }

    pages.push(lines.join('\n'));
  }

  return pages.join('\n\n').trim();
}
