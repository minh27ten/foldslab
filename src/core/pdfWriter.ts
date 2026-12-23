import { APP_VERSION } from './edition';
import { preloadProjectImages, renderSinglePanelCanvas } from './panelRenderer';
import { getActivePanelIds, mmToPdfPt, PAPER_FORMATS } from './presets';
import type { PamphletProject } from './types';

export interface PdfJpegPage {
  jpegBytes: Uint8Array;
  pixelWidth: number;
  pixelHeight: number;
  pageWidthPt: number;
  pageHeightPt: number;
}

const textEncoder = new TextEncoder();

function concatBytes(chunks: Uint8Array[]): Uint8Array {
  let total = 0;
  for (const c of chunks) total += c.length;
  const out = new Uint8Array(total);
  let offset = 0;
  for (const c of chunks) {
    out.set(c, offset);
    offset += c.length;
  }
  return out;
}

/**
 * Encodes a string as an ASCII PDF literal if pure ASCII, or as a UTF-16BE BOM hex string `<FEFF...>`.
 */
export function encodePdfTextString(input: string): string {
  const trimmed = Array.from(input).slice(0, 120).join('');
  let isAscii = true;
  for (let i = 0; i < trimmed.length; i++) {
    const code = trimmed.charCodeAt(i);
    if (code < 0x20 || code > 0x7e) {
      isAscii = false;
      break;
    }
  }
  if (isAscii) {
    const escaped = trimmed.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
    return `(${escaped})`;
  }
  let hex = 'FEFF';
  for (let i = 0; i < trimmed.length; i++) {
    hex += trimmed.charCodeAt(i).toString(16).toUpperCase().padStart(4, '0');
  }
  return `<${hex}>`;
}

/**
 * Decodes a data:image/jpeg;base64,... URL into raw Uint8Array bytes without external deps.
 */
export function dataUrlToBytes(dataUrl: string): Uint8Array {
  const comma = dataUrl.indexOf(',');
  const base64 = comma >= 0 ? dataUrl.slice(comma + 1) : dataUrl;
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

/**
 * Zero-dependency standards-compliant PDF 1.4 binary writer embedding JPEG pages.
 * Generates exact xref byte offsets so Chrome, Preview, Acrobat, and offline readers open cleanly.
 */
export function writePdfFromJpegs(pages: PdfJpegPage[], title = 'FoldSlab Zine'): Uint8Array {
  if (pages.length === 0) {
    throw new Error('Cannot generate PDF with zero pages.');
  }

  for (let i = 0; i < pages.length; i++) {
    const pg = pages[i];
    if (!Number.isInteger(pg.pixelWidth) || pg.pixelWidth <= 0 || !Number.isInteger(pg.pixelHeight) || pg.pixelHeight <= 0) {
      throw new Error(`Invalid pixel dimensions for PDF page ${i + 1}.`);
    }
    if (!Number.isFinite(pg.pageWidthPt) || pg.pageWidthPt <= 0 || !Number.isFinite(pg.pageHeightPt) || pg.pageHeightPt <= 0) {
      throw new Error(`Invalid PDF point dimensions for page ${i + 1}.`);
    }
    if (pg.jpegBytes.length < 2 || pg.jpegBytes[0] !== 0xff || pg.jpegBytes[1] !== 0xd8) {
      throw new Error(`Invalid JPEG stream for PDF page ${i + 1}.`);
    }
  }

  const chunks: Uint8Array[] = [];
  let cursor = 0;

  const pushStr = (s: string) => {
    const b = textEncoder.encode(s);
    chunks.push(b);
    cursor += b.length;
  };

  const pushBytes = (b: Uint8Array) => {
    chunks.push(b);
    cursor += b.length;
  };

  pushStr('%PDF-1.4\n');
  pushBytes(new Uint8Array([0x25, 0xe2, 0xe3, 0xcf, 0xd3, 0x0a]));

  const totalObjects = 3 + pages.length * 3;
  const offsets: number[] = new Array(totalObjects + 1).fill(0);

  const encodedTitle = encodePdfTextString(title || 'FoldSlab Zine');

  // 1: Catalog
  offsets[1] = cursor;
  pushStr('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');

  // 2: Pages
  const kidsRefs = pages.map((_, i) => `${4 + i * 3} 0 R`).join(' ');
  offsets[2] = cursor;
  pushStr(`2 0 obj\n<< /Type /Pages /Kids [ ${kidsRefs} ] /Count ${pages.length} >>\nendobj\n`);

  // 3: Info
  offsets[3] = cursor;
  pushStr(
    `3 0 obj\n<< /Title ${encodedTitle} /Creator (FoldSlab v${APP_VERSION} Offline Workbench) /Producer (FoldSlab PDF 1.4 Writer) >>\nendobj\n`,
  );

  // Pages + Images + Content streams
  pages.forEach((pg, i) => {
    const pageObj = 4 + i * 3;
    const imgObj = 5 + i * 3;
    const cntObj = 6 + i * 3;
    const pw = pg.pageWidthPt.toFixed(2);
    const ph = pg.pageHeightPt.toFixed(2);

    offsets[pageObj] = cursor;
    pushStr(
      `${pageObj} 0 obj\n` +
        `<< /Type /Page /Parent 2 0 R /MediaBox [ 0 0 ${pw} ${ph} ] ` +
        `/Resources << /XObject << /Im0 ${imgObj} 0 R >> >> /Contents ${cntObj} 0 R >>\n` +
        `endobj\n`,
    );

    offsets[imgObj] = cursor;
    pushStr(
      `${imgObj} 0 obj\n` +
        `<< /Type /XObject /Subtype /Image /Width ${pg.pixelWidth} /Height ${pg.pixelHeight} ` +
        `/ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${pg.jpegBytes.length} >>\n` +
        `stream\n`,
    );
    pushBytes(pg.jpegBytes);
    pushStr('\nendstream\nendobj\n');

    const streamCmd = `q\n${pw} 0 0 ${ph} 0 0 cm\n/Im0 Do\nQ\n`;
    const streamBytes = textEncoder.encode(streamCmd);
    offsets[cntObj] = cursor;
    pushStr(`${cntObj} 0 obj\n<< /Length ${streamBytes.length} >>\nstream\n`);
    pushBytes(streamBytes);
    pushStr('endstream\nendobj\n');
  });

  const xrefOffset = cursor;
  pushStr(`xref\n0 ${totalObjects + 1}\n`);
  pushStr('0000000000 65535 f \n');
  for (let id = 1; id <= totalObjects; id++) {
    const offStr = String(offsets[id]).padStart(10, '0');
    pushStr(`${offStr} 00000 n \n`);
  }

  pushStr(
    `trailer\n<< /Size ${totalObjects + 1} /Root 1 0 R /Info 3 0 R >>\n` +
      `startxref\n${xrefOffset}\n%%EOF\n`,
  );

  return concatBytes(chunks);
}

/**
 * Exports all active panels in Logical Reading Order (P1 -> P2 -> ... -> P6) as raw PDF bytes.
 */
export function buildReaderPdfBytes(
  project: PamphletProject,
  customIcons?: Record<string, string>,
  customFontFamily?: string,
): Uint8Array {
  const spec = PAPER_FORMATS[project.format];
  const panelIds = getActivePanelIds(project.format);

  const renderW = Math.round(spec.panelWidthPx300 * 0.72);
  const renderH = Math.round(spec.panelHeightPx300 * 0.72);
  const pageWidthPt = mmToPdfPt(spec.panelWidthMm);
  const pageHeightPt = mmToPdfPt(spec.panelHeightMm);

  const pages: PdfJpegPage[] = panelIds.map((pid) => {
    const canvas = renderSinglePanelCanvas(
      project,
      pid,
      renderW,
      renderH,
      undefined,
      customIcons,
      customFontFamily,
    );
    const dataUrl = canvas.toDataURL('image/jpeg', 0.92);
    return {
      jpegBytes: dataUrlToBytes(dataUrl),
      pixelWidth: renderW,
      pixelHeight: renderH,
      pageWidthPt,
      pageHeightPt,
    };
  });

  return writePdfFromJpegs(pages, project.title);
}

/**
 * Encodes a Canvas2D surface to JPEG bytes asynchronously using `canvas.toBlob`
 * to avoid synchronous base64 serialization and `atob()` spikes.
 */
export async function canvasToJpegBytesAsync(
  canvas: HTMLCanvasElement,
  quality = 0.92,
): Promise<Uint8Array> {
  if (typeof canvas.toBlob === 'function') {
    const blob = await new Promise<Blob | null>((resolve) => {
      canvas.toBlob((b) => resolve(b), 'image/jpeg', quality);
    });
    if (blob && blob.size > 0) {
      const bytes = new Uint8Array(await blob.arrayBuffer());
      if (bytes.length >= 2 && bytes[0] === 0xff && bytes[1] === 0xd8) {
        return bytes;
      }
      throw new Error('Canvas JPEG encoding failed or produced non-JPEG output.');
    }
  }
  const bytes = dataUrlToBytes(canvas.toDataURL('image/jpeg', quality));
  if (bytes.length < 2 || bytes[0] !== 0xff || bytes[1] !== 0xd8) {
    throw new Error('Canvas JPEG encoding failed or produced non-JPEG output.');
  }
  return bytes;
}

/**
 * Exports all active panels in Logical Reading Order (P1 -> P2 -> ... -> P6) as raw PDF bytes asynchronously.
 */
export async function buildReaderPdfBytesAsync(
  project: PamphletProject,
  customIcons?: Record<string, string>,
  customFontFamily?: string,
): Promise<Uint8Array> {
  await preloadProjectImages(project, customIcons);
  const spec = PAPER_FORMATS[project.format];
  const panelIds = getActivePanelIds(project.format);

  const renderW = Math.round(spec.panelWidthPx300 * 0.72);
  const renderH = Math.round(spec.panelHeightPx300 * 0.72);
  const pageWidthPt = mmToPdfPt(spec.panelWidthMm);
  const pageHeightPt = mmToPdfPt(spec.panelHeightMm);

  const pages: PdfJpegPage[] = [];
  for (const pid of panelIds) {
    const canvas = renderSinglePanelCanvas(
      project,
      pid,
      renderW,
      renderH,
      undefined,
      customIcons,
      customFontFamily,
    );
    pages.push({
      jpegBytes: await canvasToJpegBytesAsync(canvas, 0.92),
      pixelWidth: renderW,
      pixelHeight: renderH,
      pageWidthPt,
      pageHeightPt,
    });
  }

  return writePdfFromJpegs(pages, project.title);
}

/**
 * Synchronous Reader PDF Blob helper.
 */
export function buildReaderPdfBlob(
  project: PamphletProject,
  customIcons?: Record<string, string>,
  customFontFamily?: string,
): Blob {
  const pdfBytes = buildReaderPdfBytes(project, customIcons, customFontFamily);
  return new Blob([pdfBytes as unknown as BlobPart], { type: 'application/pdf' });
}

/**
 * Async Reader PDF Blob helper that preloads all artwork and custom icon images first.
 */
export async function buildReaderPdfBlobAsync(
  project: PamphletProject,
  customIcons?: Record<string, string>,
  customFontFamily?: string,
): Promise<Blob> {
  const pdfBytes = await buildReaderPdfBytesAsync(project, customIcons, customFontFamily);
  return new Blob([pdfBytes as unknown as BlobPart], { type: 'application/pdf' });
}
