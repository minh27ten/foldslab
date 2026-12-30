import { dataUrlToBytes } from './binaryUtils';
import {
  BIFOLD_INSIDE_ORDER,
  BIFOLD_OUTSIDE_ORDER,
  clampNumber,
  FONT_PAIRINGS,
  normalizeSpreadArtForFormat,
  ONEPAGE_SHEET_ORDER,
  PAPER_FORMATS,
  PORTRAIT_SHEET_ORDER,
  TRIFOLD_INSIDE_ORDER,
  TRIFOLD_OUTSIDE_ORDER,
} from './presets';
import {
  RPG_TOKENS,
  drawProceduralArt,
  drawRpgToken,
  type RpgTokenType,
} from './proceduralArt';
import type {
  ArtBlock,
  BodyBlock,
  CalloutBlock,
  ContentBlock,
  DividerBlock,
  FoldType,
  HeadingBlock,
  MapPin,
  PamphletProject,
  PanelData,
  PanelId,
  PaperFormatId,
  RollTableBlock,
  SpreadArtOverlay,
  StatblockBlock,
  TrackerBlock,
  VisualGuideOptions,
  ZineImageFilter,
  ZineStyle,
} from './types';

export const REF_PANEL_WIDTH = 420;

export interface InlineToken {
  kind: 'text' | 'icon' | 'custom-icon';
  text?: string;
  bold?: boolean;
  italic?: boolean;
  icon?: RpgTokenType;
  customKey?: string;
  customUrl?: string;
}

const TOKEN_SET = new Set<string>(RPG_TOKENS);

/**
 * Pure parser for inline **bold**, *italic*, and {D6}/{D8}/{SKULL}/custom RPG vector tokens.
 */
export function tokenizeInlineRichText(
  input: string,
  customIcons?: Record<string, string>,
): InlineToken[] {
  const result: InlineToken[] = [];
  const regex = /(\*\*[^*]+\*\*|\*[^*]+\*|\{[A-Z0-9_]+\})/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  const pushIconOrLiteral = (rawToken: string, bold?: boolean, italic?: boolean) => {
    const code = rawToken.slice(1, -1);
    if (TOKEN_SET.has(code)) {
      result.push({ kind: 'icon', icon: code as RpgTokenType });
    } else if (customIcons && Object.prototype.hasOwnProperty.call(customIcons, code)) {
      result.push({ kind: 'custom-icon', customKey: code, customUrl: customIcons[code] });
    } else {
      result.push({
        kind: 'text',
        text: rawToken,
        ...(bold !== undefined ? { bold } : {}),
        ...(italic !== undefined ? { italic } : {}),
      });
    }
  };

  const pushFormattedSegment = (seg: string, bold?: boolean, italic?: boolean) => {
    const iconRe = /(\{[A-Z0-9_]+\})/g;
    let segLast = 0;
    let im: RegExpExecArray | null;
    while ((im = iconRe.exec(seg)) !== null) {
      if (im.index > segLast) {
        result.push({ kind: 'text', text: seg.slice(segLast, im.index), bold, italic });
      }
      pushIconOrLiteral(im[0], bold, italic);
      segLast = iconRe.lastIndex;
    }
    if (segLast < seg.length) {
      result.push({ kind: 'text', text: seg.slice(segLast), bold, italic });
    }
  };

  while ((match = regex.exec(input)) !== null) {
    if (match.index > lastIndex) {
      result.push({ kind: 'text', text: input.slice(lastIndex, match.index) });
    }
    const raw = match[0];
    if (raw.startsWith('**') && raw.endsWith('**') && raw.length > 4) {
      pushFormattedSegment(raw.slice(2, -2), true, undefined);
    } else if (raw.startsWith('*') && raw.endsWith('*') && raw.length > 2) {
      pushFormattedSegment(raw.slice(1, -1), undefined, true);
    } else if (raw.startsWith('{') && raw.endsWith('}')) {
      pushIconOrLiteral(raw);
    }
    lastIndex = regex.lastIndex;
  }

  if (lastIndex < input.length) {
    result.push({ kind: 'text', text: input.slice(lastIndex) });
  }

  return result;
}

interface EffectivePalette {
  paper: string;
  ink: string;
  accent: string;
  surface: string;
  onInk: string;
  onAccent: string;
  accentOnInk: string;
  isLowInk: boolean;
}

function linearChannel(c: number): number {
  return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

function hexLuminance(hex: string): number {
  const clean = hex.replace('#', '');
  if (clean.length < 6) return 0;
  const r = linearChannel(parseInt(clean.slice(0, 2), 16) / 255);
  const g = linearChannel(parseInt(clean.slice(2, 4), 16) / 255);
  const b = linearChannel(parseInt(clean.slice(4, 6), 16) / 255);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrastRatio(hexA: string, hexB: string): number {
  const l1 = hexLuminance(hexA);
  const l2 = hexLuminance(hexB);
  const hi = Math.max(l1, l2);
  const lo = Math.min(l1, l2);
  return (hi + 0.05) / (lo + 0.05);
}

export interface SpreadOverlayColors {
  foldStroke: string;
  foldBadgeBg: string;
  foldBadgeBorder: string;
  foldBadgeInk: string;
  cropMarkStroke: string;
}

export function getSpreadOverlayColors(
  style: ZineStyle,
  lowInkOverride?: boolean,
): SpreadOverlayColors {
  const isLowInk = lowInkOverride ?? style.lowInk;
  if (isLowInk) {
    return {
      foldStroke: '#000000',
      foldBadgeBg: '#FFFFFF',
      foldBadgeBorder: '#000000',
      foldBadgeInk: '#000000',
      cropMarkStroke: '#000000',
    };
  }
  return {
    foldStroke: '#FF2E93',
    foldBadgeBg: '#FFE600',
    foldBadgeBorder: '#000000',
    foldBadgeInk: '#000000',
    cropMarkStroke: hexLuminance(style.paperColor) < 0.25 ? '#FFFFFF' : '#000000',
  };
}

/**
 * Resolves per-corner crop mark stroke colors (`[TL, TR, BL, BR]`) against corner panel `bgColor` overrides.
 */
export function getCornerCropMarkColors(
  project: PamphletProject,
  side: SheetSide,
  lowInkOverride?: boolean,
  rotate180 = false,
): [string, string, string, string] {
  const isLowInk = lowInkOverride ?? project.style.lowInk;
  if (isLowInk) {
    return ['#000000', '#000000', '#000000', '#000000'];
  }
  const order = getSheetPanelOrder(side, project.format);
  const leftPid = order[0];
  const rightPid = order[order.length - 1];
  const leftPanel = project.panels.find((p) => p.id === leftPid);
  const rightPanel = project.panels.find((p) => p.id === rightPid);
  const leftBg = leftPanel?.bgColor || project.style.paperColor;
  const rightBg = rightPanel?.bgColor || project.style.paperColor;
  const leftMark = hexLuminance(leftBg) < 0.25 ? '#FFFFFF' : '#000000';
  const rightMark = hexLuminance(rightBg) < 0.25 ? '#FFFFFF' : '#000000';
  return rotate180
    ? [rightMark, leftMark, rightMark, leftMark]
    : [leftMark, rightMark, leftMark, rightMark];
}

function mixHexColors(hexA: string, hexB: string, ratioB: number): string {
  const [r1, g1, b1] = parseRgb(hexA);
  const [r2, g2, b2] = parseRgb(hexB);
  const t = Math.max(0, Math.min(1, ratioB));
  const toHex = (v: number) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0').toUpperCase();
  return `#${toHex(r1 + (r2 - r1) * t)}${toHex(g1 + (g2 - g1) * t)}${toHex(b1 + (b2 - b1) * t)}`;
}

export function getEffectivePalette(
  style: ZineStyle,
  lowInkOverride?: boolean,
  panel?: Pick<PanelData, 'bgColor' | 'inkColor'>,
): EffectivePalette {
  const isLowInk = lowInkOverride ?? style.lowInk;
  if (isLowInk) {
    return {
      paper: '#FFFFFF',
      ink: '#000000',
      accent: '#D9D9D9',
      surface: '#F4F4F4',
      onInk: '#FFFFFF',
      onAccent: '#000000',
      accentOnInk: '#D9D9D9',
      isLowInk: true,
    };
  }
  const paper = panel?.bgColor || style.paperColor;
  const ink = panel?.inkColor
    ? panel.inkColor
    : panel?.bgColor
      ? contrastRatio(style.inkColor, panel.bgColor) >= 4.5
        ? style.inkColor
        : hexLuminance(panel.bgColor) < 0.25
          ? '#FFFFFF'
          : '#000000'
      : style.inkColor;
  let surface = style.surfaceColor;
  if (panel?.bgColor || panel?.inkColor) {
    if (contrastRatio(ink, surface) < 4.5) {
      const shifted = mixHexColors(paper, ink, hexLuminance(paper) < 0.25 ? 0.14 : 0.1);
      if (contrastRatio(ink, shifted) >= 4.5) {
        surface = shifted;
      } else if (contrastRatio(ink, paper) >= 4.5) {
        surface = paper;
      } else {
        surface = hexLuminance(ink) > 0.35 ? '#1F242B' : '#F4F4F4';
      }
    }
  }
  const onInk = hexLuminance(ink) > 0.35 ? '#000000' : '#FFFFFF';
  const onAccent = hexLuminance(style.accentColor) > 0.32 ? '#000000' : '#FFFFFF';
  const accentOnInk =
    contrastRatio(style.accentColor, ink) >= 3.5 ? style.accentColor : onInk;
  return {
    paper,
    ink,
    accent: style.accentColor,
    surface,
    onInk,
    onAccent,
    accentOnInk,
    isLowInk: false,
  };
}

// Bounded LRU image cache for synchronous redraws and async export preloading
const MAX_IMAGE_CACHE = 96;
const MAX_ART_RENDER_CACHE = 16;
interface ImageCacheEntry {
  cacheId: number;
  img: HTMLImageElement;
  listeners: Set<() => void>;
}
let nextImageCacheId = 1;
const imageCache = new Map<string, ImageCacheEntry>();
const artRenderCache = new Map<string, HTMLCanvasElement>();

export function clearImageCache(): void {
  imageCache.clear();
  artRenderCache.clear();
  nextImageCacheId = 1;
}

export function getCachedImage(
  dataUrl: string,
  onLoad?: () => void,
): HTMLImageElement | null {
  if (typeof Image === 'undefined' || !dataUrl) return null;
  const existing = imageCache.get(dataUrl);
  if (existing) {
    // Refresh LRU order
    imageCache.delete(dataUrl);
    imageCache.set(dataUrl, existing);
    if (existing.img.complete) {
      if (existing.img.naturalWidth > 0 && existing.img.naturalHeight > 0) return existing.img;
      // Broken image - evict so retries remain possible
      imageCache.delete(dataUrl);
      return null;
    }
    if (onLoad) existing.listeners.add(onLoad);
    return null;
  }

  const img = new Image();
  const entry: ImageCacheEntry = {
    cacheId: nextImageCacheId++,
    img,
    listeners: new Set(onLoad ? [onLoad] : []),
  };

  img.addEventListener('load', () => {
    const callbacks = Array.from(entry.listeners);
    entry.listeners.clear();
    for (const cb of callbacks) cb();
  });
  img.addEventListener('error', () => {
    entry.listeners.clear();
    if (imageCache.get(dataUrl) === entry) {
      imageCache.delete(dataUrl);
    }
  });

  imageCache.set(dataUrl, entry);
  if (imageCache.size > MAX_IMAGE_CACHE) {
    const oldestKey = imageCache.keys().next().value;
    if (oldestKey !== undefined) imageCache.delete(oldestKey);
  }
  img.src = dataUrl;
  return img.complete && img.naturalWidth > 0 && img.naturalHeight > 0 ? img : null;
}

/**
 * Awaits decoding of all uploaded artwork & custom icon images in a project prior to PNG/PDF export.
 */
export async function preloadProjectImages(
  project: PamphletProject,
  customIcons?: Record<string, string>,
  timeoutMs = 4000,
): Promise<void> {
  if (typeof Image === 'undefined') return;
  const urls = new Set<string>();
  for (const panel of project.panels) {
    if (panel.bgImageDataUrl) {
      urls.add(panel.bgImageDataUrl);
    }
    for (const blk of panel.blocks) {
      if (blk.type === 'art' && blk.imageDataUrl) {
        urls.add(blk.imageDataUrl);
      }
    }
  }
  if (project.spreadArt?.enabled && project.spreadArt.imageDataUrl) {
    urls.add(project.spreadArt.imageDataUrl);
  }
  if (customIcons) {
    for (const url of Object.values(customIcons)) {
      if (url) urls.add(url);
    }
  }
  if (urls.size === 0) return;

  await Promise.all(
    Array.from(urls).map(
      (url) =>
        new Promise<void>((resolve) => {
          const cached = getCachedImage(url);
          if (cached) {
            resolve();
            return;
          }
          const entry = imageCache.get(url);
          if (!entry) {
            resolve();
            return;
          }
          let done = false;
          const finish = () => {
            if (!done) {
              done = true;
              clearTimeout(timer);
              resolve();
            }
          };
          const timer = setTimeout(finish, timeoutMs);
          entry.listeners.add(finish);
          entry.img.addEventListener('error', finish, { once: true });
        }),
    ),
  );
}

// 4x4 Bayer ordered dithering threshold matrix (0..15)
const BAYER_4X4 = [
  0, 8, 2, 10,
  12, 4, 14, 6,
  3, 11, 1, 9,
  15, 7, 13, 5,
];

function parseRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  return [
    parseInt(clean.slice(0, 2), 16) || 0,
    parseInt(clean.slice(2, 4), 16) || 0,
    parseInt(clean.slice(4, 6), 16) || 0,
  ];
}

function applyZineFilterToCanvas(
  canvas: HTMLCanvasElement,
  filter: ZineImageFilter,
  palette: EffectivePalette,
): void {
  if (filter === 'original') return;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return;
  const w = canvas.width;
  const h = canvas.height;
  if (w <= 0 || h <= 0) return;

  const imgData = ctx.getImageData(0, 0, w, h);
  const data = imgData.data;
  const inkIsDarker = hexLuminance(palette.ink) <= hexLuminance(palette.paper);
  const [darkR, darkG, darkB] = parseRgb(inkIsDarker ? palette.ink : palette.paper);
  const [lightR, lightG, lightB] = parseRgb(inkIsDarker ? palette.paper : palette.ink);
  const [accR, accG, accB] = parseRgb(palette.accent);

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx = (y * w + x) * 4;
      const lum = 0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2];

      if (filter === 'bw-contrast') {
        const contrasted = Math.max(0, Math.min(255, (lum - 128) * 1.75 + 128));
        const v = contrasted > 132 ? 255 : contrasted < 75 ? 0 : Math.round(contrasted);
        data[idx] = v;
        data[idx + 1] = v;
        data[idx + 2] = v;
      } else if (filter === 'risograph') {
        if (lum < 85) {
          data[idx] = darkR;
          data[idx + 1] = darkG;
          data[idx + 2] = darkB;
        } else if (lum < 178) {
          data[idx] = accR;
          data[idx + 1] = accG;
          data[idx + 2] = accB;
        } else {
          data[idx] = lightR;
          data[idx + 1] = lightG;
          data[idx + 2] = lightB;
        }
      } else if (filter === 'dither-1bit') {
        const threshold = ((BAYER_4X4[(y & 3) * 4 + (x & 3)] + 0.5) / 16) * 255;
        const isDark = lum < threshold;
        data[idx] = isDark ? darkR : lightR;
        data[idx + 1] = isDark ? darkG : lightG;
        data[idx + 2] = isDark ? darkB : lightB;
      }
    }
  }
  ctx.putImageData(imgData, 0, 0);
}

interface DrawAtom {
  kind: 'word' | 'icon' | 'custom-icon';
  text?: string;
  bold?: boolean;
  italic?: boolean;
  icon?: RpgTokenType;
  customUrl?: string;
  width: number;
}

function breakLongWord(
  ctx: CanvasRenderingContext2D,
  word: string,
  bold: boolean | undefined,
  italic: boolean | undefined,
  usableW: number,
): DrawAtom[] {
  const pieces: DrawAtom[] = [];
  let buf = '';
  for (const ch of word) {
    const next = buf + ch;
    const w = ctx.measureText(next).width;
    if (w > usableW && buf.length > 0) {
      pieces.push({ kind: 'word', text: buf, bold, italic, width: ctx.measureText(buf).width });
      buf = ch;
    } else {
      buf = next;
    }
  }
  if (buf) {
    pieces.push({ kind: 'word', text: buf, bold, italic, width: ctx.measureText(buf).width });
  }
  return pieces;
}

function measureAndDrawRichText(
  ctx: CanvasRenderingContext2D,
  rawText: string,
  x: number,
  startY: number,
  maxWidth: number,
  fontSize: number,
  lineHeight: number,
  fontStack: string,
  palette: EffectivePalette,
  dryRun = false,
  customIcons?: Record<string, string>,
  onImageLoaded?: () => void,
): number {
  const paragraphs = rawText.split('\n');
  let y = startY;

  for (let pIdx = 0; pIdx < paragraphs.length; pIdx++) {
    let para = paragraphs[pIdx];
    const trimmed = para.trim();
    if (!trimmed) {
      y += lineHeight * 0.55;
      continue;
    }

    let isBullet = false;
    if (trimmed.startsWith('- ') || trimmed.startsWith('• ')) {
      isBullet = true;
      para = trimmed.slice(2);
    }

    const indent = isBullet ? fontSize * 1.15 : 0;
    const usableW = Math.max(40, maxWidth - indent);
    const tokens = tokenizeInlineRichText(para, customIcons);
    const atoms: DrawAtom[] = [];
    const iconSize = fontSize * 1.05;

    for (let tIdx = 0; tIdx < tokens.length; tIdx++) {
      const tok = tokens[tIdx];
      const nextTok = tokens[tIdx + 1];
      const tightenPunct = Boolean(nextTok?.text && /^[.,;:!?)]/.test(nextTok.text));
      const iconPad = tightenPunct ? 0 : fontSize * 0.22;
      if (tok.kind === 'icon' && tok.icon) {
        atoms.push({ kind: 'icon', icon: tok.icon, width: iconSize + iconPad });
      } else if (tok.kind === 'custom-icon' && tok.customUrl) {
        atoms.push({
          kind: 'custom-icon',
          customUrl: tok.customUrl,
          width: iconSize + iconPad,
        });
      } else if (tok.text) {
        const parts = tok.text.split(/(\s+)/);
        ctx.font = `${tok.italic ? 'italic ' : ''}${tok.bold ? '700 ' : '400 '}${fontSize}px ${fontStack}`;
        for (const part of parts) {
          if (!part) continue;
          const w = ctx.measureText(part).width;
          if (w > usableW && !/^\s+$/.test(part)) {
            atoms.push(...breakLongWord(ctx, part, tok.bold, tok.italic, usableW));
          } else {
            atoms.push({
              kind: 'word',
              text: part,
              bold: tok.bold,
              italic: tok.italic,
              width: w,
            });
          }
        }
      }
    }

    const lines: DrawAtom[][] = [];
    let currentLine: DrawAtom[] = [];
    let currentW = 0;

    for (const atom of atoms) {
      const isSpace = atom.kind === 'word' && /^\s+$/.test(atom.text ?? '');
      if (currentLine.length === 0 && isSpace) continue;

      if (currentW + atom.width > usableW && currentLine.length > 0) {
        lines.push(currentLine);
        currentLine = isSpace ? [] : [atom];
        currentW = isSpace ? 0 : atom.width;
      } else {
        currentLine.push(atom);
        currentW += atom.width;
      }
    }
    if (currentLine.length > 0) lines.push(currentLine);

    for (let lIdx = 0; lIdx < lines.length; lIdx++) {
      if (!dryRun) {
        if (isBullet && lIdx === 0) {
          const bSize = Math.max(4, fontSize * 0.36);
          ctx.fillStyle = palette.accent;
          ctx.fillRect(x + 1, y + fontSize * 0.32, bSize, bSize);
          ctx.strokeStyle = palette.ink;
          ctx.lineWidth = Math.max(1, fontSize * 0.09);
          ctx.strokeRect(x + 1, y + fontSize * 0.32, bSize, bSize);
        }
        let cursorX = x + indent;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'top';
        for (const atom of lines[lIdx]) {
          if (atom.kind === 'icon' && atom.icon) {
            drawRpgToken(
              ctx,
              atom.icon,
              cursorX,
              y + (lineHeight - iconSize) * 0.25,
              iconSize,
              palette.ink,
              palette.accent,
              palette.paper,
            );
            cursorX += atom.width;
          } else if (atom.kind === 'custom-icon' && atom.customUrl) {
            const iy = y + (lineHeight - iconSize) * 0.25;
            const img = getCachedImage(atom.customUrl, onImageLoaded);
            if (img) {
              ctx.drawImage(img, cursorX, iy, iconSize, iconSize);
            } else {
              ctx.strokeStyle = palette.ink;
              ctx.lineWidth = 1;
              ctx.strokeRect(cursorX, iy, iconSize, iconSize);
            }
            cursorX += atom.width;
          } else if (atom.text) {
            ctx.font = `${atom.italic ? 'italic ' : ''}${atom.bold ? '700 ' : '400 '}${fontSize}px ${fontStack}`;
            ctx.fillStyle = palette.ink;
            ctx.fillText(atom.text, cursorX, y);
            cursorX += atom.width;
          }
        }
      }
      y += lineHeight;
    }

    if (pIdx < paragraphs.length - 1) {
      y += isBullet ? lineHeight * 0.16 : lineHeight * 0.32;
    }
  }

  return y;
}

export interface SpreadOverlaySlice {
  overlay: SpreadArtOverlay;
  sheetCols: number;
  colIdx: number;
}

export interface RenderPanelOptions {
  panel: PanelData;
  style: ZineStyle;
  width: number;
  height: number;
  selected?: boolean;
  showGuides?: boolean;
  showOverflowWarning?: boolean;
  lowInkOverride?: boolean;
  customIcons?: Record<string, string>;
  customFontFamily?: string;
  headerBadgeOverride?: string;
  spreadOverlaySlice?: SpreadOverlaySlice;
  onImageLoaded?: () => void;
}

function buildFontStacks(
  style: ZineStyle,
  customFontFamily?: string,
): { headingStack: string; bodyStack: string; monoStack: string } {
  const base = FONT_PAIRINGS[style.fontFamily];
  if (!customFontFamily) return base;
  const escaped = customFontFamily.replace(/'/g, '');
  return {
    headingStack: `'${escaped}', ${base.headingStack}`,
    bodyStack: `'${escaped}', ${base.bodyStack}`,
    monoStack: base.monoStack,
  };
}

function drawCoverImage(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  x: number,
  y: number,
  w: number,
  h: number,
  fit: 'cover' | 'contain' = 'cover',
  zoom = 1,
  panX = 0,
  panY = 0,
): void {
  if (img.naturalWidth <= 0 || img.naturalHeight <= 0) return;
  const imgRatio = img.naturalWidth / img.naturalHeight;
  const boxRatio = w / h;
  let drawW = w;
  let drawH = h;
  if (fit === 'cover') {
    if (imgRatio > boxRatio) {
      drawH = h;
      drawW = h * imgRatio;
    } else {
      drawW = w;
      drawH = w / imgRatio;
    }
  } else {
    if (imgRatio > boxRatio) {
      drawW = w;
      drawH = w / imgRatio;
    } else {
      drawH = h;
      drawW = h * imgRatio;
    }
  }
  drawW *= zoom;
  drawH *= zoom;
  const dx = x + (w - drawW) / 2 + (panX / 100) * (w * 0.5);
  const dy = y + (h - drawH) / 2 + (panY / 100) * (h * 0.5);
  ctx.drawImage(img, dx, dy, drawW, drawH);
}

function drawMapPins(
  ctx: CanvasRenderingContext2D,
  pins: readonly MapPin[] | undefined,
  x: number,
  y: number,
  w: number,
  h: number,
  palette: EffectivePalette,
  monoStack: string,
  bw: number,
): void {
  if (!pins || pins.length === 0) return;
  const radius = 10;
  for (const pin of pins) {
    const px = x + (clampNumber(pin.x, 0, 100, 50) / 100) * w;
    const py = y + (clampNumber(pin.y, 0, 100, 50) / 100) * h;
    const lbl = (pin.label || '01').toUpperCase().slice(0, 6);
    const pillW = Math.max(20, lbl.length * 6.5 + 8);
    const pillH = radius * 2;
    const rx = Math.max(x + 2, Math.min(x + w - pillW - 2, px - pillW / 2));
    const ry = Math.max(y + 2, Math.min(y + h - pillH - 2, py - pillH / 2));

    ctx.fillStyle = palette.ink;
    ctx.fillRect(rx + 2, ry + 2, pillW, pillH);
    ctx.fillStyle = palette.accent;
    ctx.fillRect(rx, ry, pillW, pillH);
    ctx.strokeStyle = palette.ink;
    ctx.lineWidth = Math.max(1.5, bw * 0.85);
    ctx.strokeRect(rx, ry, pillW, pillH);

    ctx.fillStyle = palette.onAccent;
    ctx.font = `700 10px ${monoStack}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(lbl, rx + pillW / 2, ry + pillH / 2 + 0.5, pillW - 4);
  }
}

function renderArtworkSurfaceToCanvas(
  opts: {
    imageDataUrl: string | null;
    proceduralPreset: ArtBlock['proceduralPreset'];
    fit: 'cover' | 'contain';
    zoom: number;
    panX: number;
    panY: number;
    filter: ZineImageFilter;
    offW: number;
    offH: number;
    palette: EffectivePalette;
    onImageLoaded?: () => void;
  },
): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const {
    imageDataUrl,
    proceduralPreset,
    fit,
    zoom,
    panX,
    panY,
    filter,
    offW,
    offH,
    palette,
    onImageLoaded,
  } = opts;
  const loadedImg = imageDataUrl ? getCachedImage(imageDataUrl, onImageLoaded) : null;
  const imgCacheId = imageDataUrl ? imageCache.get(imageDataUrl)?.cacheId : undefined;
  const canCache = !imageDataUrl || (loadedImg !== null && imgCacheId !== undefined);
  const cacheKey = canCache
    ? [
        imgCacheId !== undefined ? `img:${imgCacheId}` : `proc:${proceduralPreset}`,
        fit,
        zoom,
        panX,
        panY,
        offW,
        offH,
        filter,
        palette.paper,
        palette.ink,
        palette.accent,
        palette.surface,
        palette.onAccent,
        palette.isLowInk ? '1' : '0',
      ].join('|')
    : null;

  const cachedCanvas = cacheKey ? artRenderCache.get(cacheKey) : undefined;
  if (cachedCanvas && cacheKey) {
    artRenderCache.delete(cacheKey);
    artRenderCache.set(cacheKey, cachedCanvas);
    return cachedCanvas;
  }

  const off = document.createElement('canvas');
  off.width = offW;
  off.height = offH;
  const octx = off.getContext(
    '2d',
    filter !== 'original' ? { willReadFrequently: true } : undefined,
  );
  if (!octx) return null;

  octx.fillStyle = palette.surface;
  octx.fillRect(0, 0, offW, offH);

  if (imageDataUrl) {
    if (loadedImg && loadedImg.naturalWidth > 0 && loadedImg.naturalHeight > 0) {
      drawCoverImage(octx, loadedImg, 0, 0, offW, offH, fit, zoom, panX, panY);
    }
  } else {
    drawProceduralArt(octx, proceduralPreset, offW, offH, {
      paper: palette.paper,
      ink: palette.ink,
      accent: palette.accent,
      surface: palette.surface,
      onAccent: palette.onAccent,
      lowInk: palette.isLowInk,
    });
  }

  if (filter !== 'original') {
    applyZineFilterToCanvas(off, filter, palette);
  }

  if (cacheKey) {
    artRenderCache.set(cacheKey, off);
    if (artRenderCache.size > MAX_ART_RENDER_CACHE) {
      const oldestKey = artRenderCache.keys().next().value;
      if (oldestKey !== undefined) artRenderCache.delete(oldestKey);
    }
  }
  return off;
}

function drawSpreadArtRegion(
  ctx: CanvasRenderingContext2D,
  overlay: SpreadArtOverlay,
  targetX: number,
  targetY: number,
  targetW: number,
  targetH: number,
  palette: EffectivePalette,
  fonts: { headingStack: string; bodyStack: string; monoStack: string },
  bw: number,
  canvasScale: number,
  onImageLoaded?: () => void,
): void {
  if (!overlay.enabled) return;
  const capH = overlay.caption.trim() ? 20 : 0;
  const artH = Math.max(40, targetH - capH);
  const offScale = Math.min(2.5, Math.max(1, canvasScale));
  const offW = Math.max(160, Math.round(targetW * offScale));
  const offH = Math.max(80, Math.round(artH * offScale));

  const surface = renderArtworkSurfaceToCanvas({
    imageDataUrl: overlay.imageDataUrl,
    proceduralPreset: overlay.proceduralPreset,
    fit: overlay.fit,
    zoom: 1,
    panX: 0,
    panY: 0,
    filter: overlay.filter,
    offW,
    offH,
    palette,
    onImageLoaded,
  });

  ctx.save();
  ctx.globalAlpha = clampNumber(overlay.opacity, 0.15, 1, 0.9);
  if (surface) {
    ctx.drawImage(surface, targetX, targetY, targetW, artH);
  }
  ctx.globalAlpha = 1;

  if (capH > 0) {
    ctx.fillStyle = palette.ink;
    ctx.fillRect(targetX, targetY + artH, targetW, capH);
    ctx.fillStyle = palette.onInk;
    ctx.font = `700 10px ${fonts.monoStack}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(
      overlay.caption.toUpperCase(),
      targetX + 8,
      targetY + artH + capH / 2 + 0.5,
      targetW - 16,
    );
  }

  ctx.strokeStyle = palette.ink;
  ctx.lineWidth = bw;
  ctx.strokeRect(targetX, targetY, targetW, artH + capH);
  drawMapPins(ctx, overlay.pins, targetX, targetY, targetW, artH, palette, fonts.monoStack, bw);
  ctx.restore();
}

function drawPanelEditorOverlays(
  ctx: CanvasRenderingContext2D,
  offsetX: number,
  offsetY: number,
  opts: RenderPanelOptions,
  contentEndY: number,
  refH: number,
): void {
  const { panel, style, width, height, selected, showGuides } = opts;
  const fonts = buildFontStacks(style, opts.customFontFamily);
  const scale = width / REF_PANEL_WIDTH;
  const pad = style.panelPadding;
  const contentW = REF_PANEL_WIDTH - pad * 2;
  const warnOverflow = opts.showOverflowWarning ?? Boolean(showGuides || selected);
  const hasOverflow = contentEndY > refH - pad + 4 && warnOverflow;
  if (!hasOverflow && !showGuides && !selected) return;

  ctx.save();
  ctx.translate(offsetX, offsetY);
  ctx.beginPath();
  ctx.rect(0, 0, width, height);
  ctx.clip();
  ctx.scale(scale, scale);

  if (hasOverflow) {
    ctx.fillStyle = '#FF2E93';
    ctx.fillRect(pad, refH - 22, contentW, 18);
    ctx.strokeStyle = '#000000';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(pad, refH - 22, contentW, 18);
    ctx.fillStyle = '#000000';
    ctx.font = `700 10px ${fonts.monoStack}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('▼ CONTENT OVERFLOWS SAFE AREA', REF_PANEL_WIDTH / 2, refH - 13);
  }

  // Safe Margin & Bleed Guides (100% Neo-Brutalist palette)
  if (showGuides) {
    ctx.save();
    ctx.strokeStyle = '#FF2E93';
    ctx.lineWidth = 1.4;
    ctx.setLineDash([5, 4]);
    ctx.strokeRect(pad, pad, contentW, refH - pad * 2);

    // Subtle panel reading tag in top-right guide corner
    ctx.setLineDash([]);
    ctx.fillStyle = '#FFE600';
    ctx.fillRect(REF_PANEL_WIDTH - 48, 4, 44, 16);
    ctx.strokeStyle = '#000000';
    ctx.lineWidth = 1.2;
    ctx.strokeRect(REF_PANEL_WIDTH - 48, 4, 44, 16);
    ctx.fillStyle = '#000000';
    ctx.font = `700 10px ${fonts.monoStack}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(panel.id, REF_PANEL_WIDTH - 26, 12);
    ctx.restore();
  }

  // Active selection frame (in 2D edit stage)
  if (selected) {
    ctx.save();
    ctx.strokeStyle = '#FF2E93';
    ctx.lineWidth = 5;
    ctx.strokeRect(2.5, 2.5, REF_PANEL_WIDTH - 5, refH - 5);
    ctx.restore();
  }

  ctx.restore();
}

function renderPanelCore(
  ctx: CanvasRenderingContext2D,
  offsetX: number,
  offsetY: number,
  opts: RenderPanelOptions,
  skipEditorOverlays: boolean,
): { contentEndY: number; refH: number } {
  const {
    panel,
    style,
    width,
    height,
    lowInkOverride,
    customIcons,
    customFontFamily,
    headerBadgeOverride,
    spreadOverlaySlice,
    onImageLoaded,
  } = opts;
  const palette = getEffectivePalette(style, lowInkOverride, panel);
  const fonts = buildFontStacks(style, customFontFamily);
  const fontScale = clampNumber(style.fontScale ?? 1, 0.8, 1.25, 1);

  const scale = width / REF_PANEL_WIDTH;
  const refH = height / scale;

  ctx.save();
  ctx.translate(offsetX, offsetY);
  ctx.beginPath();
  ctx.rect(0, 0, width, height);
  ctx.clip();

  // Scale into canonical panel coordinate space (width = 420)
  ctx.scale(scale, scale);

  // Paper background
  ctx.fillStyle = palette.paper;
  ctx.fillRect(0, 0, REF_PANEL_WIDTH, refH);

  // Optional per-panel background artwork (cover fill + adjustable opacity)
  if (!palette.isLowInk && panel.bgImageDataUrl) {
    const bgImg = getCachedImage(panel.bgImageDataUrl, onImageLoaded);
    if (bgImg) {
      ctx.save();
      ctx.globalAlpha = clampNumber(panel.bgImageOpacity ?? 0.35, 0.1, 1, 0.35);
      drawCoverImage(ctx, bgImg, 0, 0, REF_PANEL_WIDTH, refH, 'cover', 1, 0, 0);
      ctx.restore();
    }
  }

  // Outer panel hairline frame if borderWeight >= 2
  const pad = style.panelPadding;
  const bw = style.borderWeight;
  const contentW = REF_PANEL_WIDTH - pad * 2;
  let cursorY = pad;

  // Optional Panel Header Banner
  if (panel.showHeaderBanner && panel.title.trim()) {
    const bannerH = 34;
    // Hard offset shadow
    ctx.fillStyle = palette.accent;
    ctx.fillRect(pad + 3, cursorY + 3, contentW, bannerH);

    ctx.fillStyle = palette.ink;
    ctx.fillRect(pad, cursorY, contentW, bannerH);
    ctx.strokeStyle = palette.ink;
    ctx.lineWidth = bw;
    ctx.strokeRect(pad, cursorY, contentW, bannerH);

    // Panel ID mini square
    ctx.fillStyle = palette.accent;
    ctx.fillRect(pad, cursorY, 34, bannerH);
    ctx.strokeStyle = palette.ink;
    ctx.strokeRect(pad, cursorY, 34, bannerH);
    ctx.fillStyle = palette.onAccent;
    ctx.font = `700 ${Math.round(13 * fontScale * 10) / 10}px ${fonts.monoStack}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(headerBadgeOverride ?? panel.id, pad + 17, cursorY + bannerH / 2 + 0.5, 30);

    // Banner title
    ctx.fillStyle = palette.onInk;
    ctx.font = `700 ${Math.round(14 * fontScale * 10) / 10}px ${fonts.headingStack}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    const titleStr = panel.title.toUpperCase();
    ctx.fillText(titleStr, pad + 44, cursorY + bannerH / 2 + 0.5, contentW - 52);

    cursorY += bannerH + 14;
  }

  // Render content blocks sequentially
  for (const block of panel.blocks) {
    cursorY = renderBlock(
      ctx,
      block,
      pad,
      cursorY,
      contentW,
      bw,
      fonts,
      palette,
      scale,
      fontScale,
      customIcons,
      onImageLoaded,
    );
    cursorY += 14;
  }

  // Optional sliced multi-panel spread art when rendering single panels / 3D faces / PDFs
  if (spreadOverlaySlice && spreadOverlaySlice.overlay.enabled) {
    const { overlay, sheetCols, colIdx } = spreadOverlaySlice;
    const spanEnd = Math.min(sheetCols, overlay.startCol + overlay.colSpan);
    if (colIdx >= overlay.startCol && colIdx < spanEnd) {
      const spanCols = spanEnd - overlay.startCol;
      const fullW = REF_PANEL_WIDTH * spanCols;
      const relOffset = colIdx - overlay.startCol;
      const boxY = (clampNumber(overlay.yPercent, 0, 75, 45) / 100) * refH;
      const boxH = Math.min(
        refH - boxY,
        (clampNumber(overlay.heightPercent, 20, 100, 48) / 100) * refH,
      );
      const spreadPalette = getEffectivePalette(style, lowInkOverride);
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, REF_PANEL_WIDTH, refH);
      ctx.clip();
      drawSpreadArtRegion(
        ctx,
        overlay,
        -relOffset * REF_PANEL_WIDTH,
        boxY,
        fullW,
        boxH,
        spreadPalette,
        fonts,
        bw,
        scale,
        onImageLoaded,
      );
      ctx.restore();
    }
  }

  ctx.restore();

  const contentEndY = panel.blocks.length > 0 ? cursorY - 14 : cursorY;
  if (!skipEditorOverlays) {
    drawPanelEditorOverlays(ctx, offsetX, offsetY, opts, contentEndY, refH);
  }
  return { contentEndY, refH };
}

/**
 * Deterministically renders a single panel onto a Canvas2D context at (offsetX, offsetY, width, height).
 */
export function renderPanelToContext(
  ctx: CanvasRenderingContext2D,
  offsetX: number,
  offsetY: number,
  opts: RenderPanelOptions,
): void {
  renderPanelCore(ctx, offsetX, offsetY, opts, false);
}

function renderBlock(
  ctx: CanvasRenderingContext2D,
  block: ContentBlock,
  x: number,
  y: number,
  w: number,
  bw: number,
  fonts: { headingStack: string; bodyStack: string; monoStack: string },
  palette: EffectivePalette,
  canvasScale: number,
  fontScale: number,
  customIcons?: Record<string, string>,
  onImageLoaded?: () => void,
): number {
  switch (block.type) {
    case 'heading':
      return renderHeadingBlock(ctx, block, x, y, w, bw, fonts, palette, fontScale);
    case 'body':
      return renderBodyBlock(ctx, block, x, y, w, fonts, palette, fontScale, customIcons, onImageLoaded);
    case 'roll-table':
      return renderRollTableBlock(
        ctx,
        block,
        x,
        y,
        w,
        bw,
        fonts,
        palette,
        fontScale,
        customIcons,
        onImageLoaded,
      );
    case 'statblock':
      return renderStatblockBlock(
        ctx,
        block,
        x,
        y,
        w,
        bw,
        fonts,
        palette,
        fontScale,
        customIcons,
        onImageLoaded,
      );
    case 'tracker':
      return renderTrackerBlock(ctx, block, x, y, w, bw, fonts, palette, fontScale);
    case 'art':
      return renderArtBlock(ctx, block, x, y, w, bw, fonts, palette, canvasScale, onImageLoaded);
    case 'callout':
      return renderCalloutBlock(
        ctx,
        block,
        x,
        y,
        w,
        bw,
        fonts,
        palette,
        fontScale,
        customIcons,
        onImageLoaded,
      );
    case 'divider':
      return renderDividerBlock(ctx, block, x, y, w, bw, fonts, palette);
  }
}

function renderHeadingBlock(
  ctx: CanvasRenderingContext2D,
  block: HeadingBlock,
  x: number,
  y: number,
  w: number,
  bw: number,
  fonts: { headingStack: string; bodyStack: string; monoStack: string },
  palette: EffectivePalette,
  fontScale: number,
): number {
  const hasSub = Boolean(block.subtitle && block.subtitle.trim());

  if (block.variant === 'banner') {
    const titleSize = Math.round(20 * fontScale * 10) / 10;
    const subSize = Math.round(11 * fontScale * 10) / 10;
    const lineStep = Math.round(24 * fontScale);
    // Wrap title lines if long
    ctx.font = `700 ${titleSize}px ${fonts.headingStack}`;
    const words = (block.text || 'UNTITLED').split(/\s+/);
    const lines: string[] = [];
    let cur = '';
    for (const wd of words) {
      const test = cur ? `${cur} ${wd}` : wd;
      if (ctx.measureText(test).width > w - 24 && cur) {
        lines.push(cur);
        cur = wd;
      } else {
        cur = test;
      }
    }
    if (cur) lines.push(cur);

    const boxH = 16 + lines.length * lineStep + (hasSub ? Math.round(18 * fontScale) : 0);

    // Hard shadow
    ctx.fillStyle = palette.accent;
    ctx.fillRect(x + 4, y + 4, w, boxH);

    ctx.fillStyle = palette.ink;
    ctx.fillRect(x, y, w, boxH);
    ctx.strokeStyle = palette.ink;
    ctx.lineWidth = bw;
    ctx.strokeRect(x, y, w, boxH);

    ctx.fillStyle = palette.onInk;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    let ty = y + 9;
    for (const ln of lines) {
      ctx.font = `700 ${titleSize}px ${fonts.headingStack}`;
      ctx.fillText(ln, x + 12, ty, w - 24);
      ty += lineStep;
    }

    if (hasSub) {
      ctx.fillStyle = palette.accentOnInk;
      ctx.font = `700 ${subSize}px ${fonts.monoStack}`;
      ctx.fillText(block.subtitle!.toUpperCase(), x + 12, ty + 1, w - 24);
    }
    return y + boxH + 4;
  } else {
    // Underline variant
    const titleSize = Math.round(16 * fontScale * 10) / 10;
    const subSize = Math.round(10.5 * fontScale * 10) / 10;
    const titleLineStep = Math.round(20 * fontScale);
    ctx.fillStyle = palette.ink;
    ctx.font = `700 ${titleSize}px ${fonts.headingStack}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    const words = (block.text || 'SECTION').toUpperCase().split(/\s+/);
    const lines: string[] = [];
    let cur = '';
    for (const wd of words) {
      const test = cur ? `${cur} ${wd}` : wd;
      if (ctx.measureText(test).width > w && cur) {
        lines.push(cur);
        cur = wd;
      } else {
        cur = test;
      }
    }
    if (cur) lines.push(cur);
    let cy = y;
    for (const ln of lines) {
      ctx.fillText(ln, x, cy, w);
      cy += titleLineStep;
    }
    if (hasSub) {
      ctx.font = `700 ${subSize}px ${fonts.monoStack}`;
      ctx.fillText(block.subtitle!, x, cy, w);
      cy += Math.round(15 * fontScale);
    }
    // Thick ink + accent rule
    ctx.fillStyle = palette.ink;
    ctx.fillRect(x, cy, w, Math.max(2.5, bw + 1));
    ctx.fillStyle = palette.accent;
    ctx.fillRect(x, cy, Math.min(72, w * 0.25), Math.max(2.5, bw + 1));
    return cy + 6;
  }
}

function renderBodyBlock(
  ctx: CanvasRenderingContext2D,
  block: BodyBlock,
  x: number,
  y: number,
  w: number,
  fonts: { headingStack: string; bodyStack: string; monoStack: string },
  palette: EffectivePalette,
  fontScale: number,
  customIcons?: Record<string, string>,
  onImageLoaded?: () => void,
): number {
  return measureAndDrawRichText(
    ctx,
    block.text,
    x,
    y,
    w,
    Math.round(13.2 * fontScale * 10) / 10,
    Math.round(19.2 * fontScale * 10) / 10,
    fonts.bodyStack,
    palette,
    false,
    customIcons,
    onImageLoaded,
  );
}

function renderRollTableBlock(
  ctx: CanvasRenderingContext2D,
  block: RollTableBlock,
  x: number,
  y: number,
  w: number,
  bw: number,
  fonts: { headingStack: string; bodyStack: string; monoStack: string },
  palette: EffectivePalette,
  fontScale: number,
  customIcons?: Record<string, string>,
  onImageLoaded?: () => void,
): number {
  const headerH = Math.round(24 * Math.max(1, fontScale));
  const rollColW = 54;
  const resultColW = w - rollColW;
  const headerFontSize = Math.round(11.5 * fontScale * 10) / 10;
  const bodySize = Math.round(12 * fontScale * 10) / 10;
  const bodyLine = Math.round(16.5 * fontScale * 10) / 10;

  // Header bar
  ctx.fillStyle = palette.ink;
  ctx.fillRect(x, y, w, headerH);
  ctx.strokeStyle = palette.ink;
  ctx.lineWidth = bw;
  ctx.strokeRect(x, y, w, headerH);

  // Die badge on left
  ctx.fillStyle = palette.accent;
  ctx.fillRect(x, y, rollColW, headerH);
  ctx.strokeRect(x, y, rollColW, headerH);
  ctx.fillStyle = palette.onAccent;
  ctx.font = `700 ${headerFontSize}px ${fonts.monoStack}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(block.die.toUpperCase(), x + rollColW / 2, y + headerH / 2 + 0.5);

  // Table Title
  ctx.fillStyle = palette.onInk;
  ctx.font = `700 ${headerFontSize}px ${fonts.headingStack}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText((block.title || 'ROLL TABLE').toUpperCase(), x + rollColW + 8, y + headerH / 2 + 0.5, resultColW - 14);

  let rowY = y + headerH;

  block.rows.forEach((row, idx) => {
    const measuredEnd = measureAndDrawRichText(
      ctx,
      row.result,
      x + rollColW + 8,
      rowY + 6,
      resultColW - 14,
      bodySize,
      bodyLine,
      fonts.bodyStack,
      palette,
      true,
      customIcons,
      onImageLoaded,
    );
    const rowH = Math.max(25, measuredEnd - rowY + 5);

    // Zebra background
    ctx.fillStyle = idx % 2 === 1 ? palette.surface : palette.paper;
    ctx.fillRect(x, rowY, w, rowH);

    // Borders
    ctx.strokeStyle = palette.ink;
    ctx.lineWidth = Math.max(1, bw * 0.75);
    ctx.strokeRect(x, rowY, w, rowH);
    ctx.beginPath();
    ctx.moveTo(x + rollColW, rowY);
    ctx.lineTo(x + rollColW, rowY + rowH);
    ctx.stroke();

    // Roll number
    ctx.fillStyle = palette.ink;
    ctx.font = `700 ${bodySize}px ${fonts.monoStack}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(row.roll, x + rollColW / 2, rowY + rowH / 2 + 0.5, rollColW - 8);

    // Result rich text
    measureAndDrawRichText(
      ctx,
      row.result,
      x + rollColW + 8,
      rowY + 6,
      resultColW - 14,
      bodySize,
      bodyLine,
      fonts.bodyStack,
      palette,
      false,
      customIcons,
      onImageLoaded,
    );

    rowY += rowH;
  });

  // Outer crisp border
  ctx.strokeStyle = palette.ink;
  ctx.lineWidth = bw;
  ctx.strokeRect(x, y, w, rowY - y);

  return rowY;
}

function drawCenteredInlineStatValue(
  ctx: CanvasRenderingContext2D,
  rawVal: string,
  cx: number,
  baselineBottomY: number,
  maxWidth: number,
  fontSize: number,
  fontStack: string,
  palette: EffectivePalette,
  customIcons?: Record<string, string>,
  onImageLoaded?: () => void,
): void {
  const val = rawVal || '-';
  const tokens = tokenizeInlineRichText(val, customIcons);
  const hasRichFormatting = tokens.some((t) => t.kind !== 'text' || t.bold || t.italic);
  const baseFont = `700 ${fontSize}px ${fontStack}`;
  ctx.font = baseFont;
  if (!hasRichFormatting) {
    ctx.fillStyle = palette.ink;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.fillText(val, cx, baselineBottomY, maxWidth);
    return;
  }

  const iconSize = Math.round(fontSize * 1.05 * 10) / 10;
  const parts = tokens.map((tok) => {
    if (tok.kind === 'icon' || tok.kind === 'custom-icon') {
      return { tok, width: iconSize + 2 };
    }
    const text = tok.text ?? '';
    ctx.font = `${tok.italic ? 'italic ' : ''}700 ${fontSize}px ${fontStack}`;
    return { tok, width: ctx.measureText(text).width };
  });
  const totalW = parts.reduce((sum, p) => sum + p.width, 0);
  const drawScale = totalW > maxWidth && totalW > 0 ? maxWidth / totalW : 1;

  ctx.save();
  let curX = cx - (totalW * drawScale) / 2;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'bottom';
  for (const part of parts) {
    const w = part.width * drawScale;
    if (part.tok.kind === 'icon' && part.tok.icon) {
      const sz = iconSize * drawScale;
      drawRpgToken(
        ctx,
        part.tok.icon,
        curX,
        baselineBottomY - sz - 1,
        sz,
        palette.ink,
        palette.accent,
        palette.paper,
      );
    } else if (part.tok.kind === 'custom-icon' && part.tok.customUrl) {
      const sz = iconSize * drawScale;
      const img = getCachedImage(part.tok.customUrl, onImageLoaded);
      if (img) {
        ctx.drawImage(img, curX, baselineBottomY - sz - 1, sz, sz);
      }
    } else if (part.tok.text) {
      ctx.font = `${part.tok.italic ? 'italic ' : ''}700 ${fontSize}px ${fontStack}`;
      ctx.fillStyle = palette.ink;
      ctx.fillText(part.tok.text, curX, baselineBottomY, w + 1);
    }
    curX += w;
  }
  ctx.restore();
}

function renderStatblockBlock(
  ctx: CanvasRenderingContext2D,
  block: StatblockBlock,
  x: number,
  y: number,
  w: number,
  bw: number,
  fonts: { headingStack: string; bodyStack: string; monoStack: string },
  palette: EffectivePalette,
  fontScale: number,
  customIcons?: Record<string, string>,
  onImageLoaded?: () => void,
): number {
  const headH = Math.round(34 * Math.max(1, fontScale));
  const stats =
    block.customStats && block.customStats.length >= 2
      ? block.customStats.slice(0, 6).map((s) => ({
          k: (s.label || 'STAT').toUpperCase(),
          v: s.value || '-',
        }))
      : [
          { k: 'HP', v: block.hp },
          { k: 'AC / ARM', v: block.ac },
          { k: 'ATTACK', v: block.attack },
          { k: 'MORALE', v: block.morale },
        ];
  const statRows = stats.length > 4 ? 2 : 1;
  const rowH = Math.round(34 * Math.max(1, fontScale));
  const statsH = rowH * statRows;
  const abSize = Math.round(11 * fontScale * 10) / 10;
  const abLine = Math.round(15.5 * fontScale * 10) / 10;
  const nameSize = Math.round(13.5 * fontScale * 10) / 10;
  const roleSize = Math.max(10, Math.round(10 * fontScale * 10) / 10);
  const statLblSize = Math.max(10, Math.round(10 * fontScale * 10) / 10);
  const statValSize = Math.round(11 * fontScale * 10) / 10;

  const abEnd = block.abilities.trim()
    ? measureAndDrawRichText(
        ctx,
        block.abilities,
        x + 10,
        y + headH + statsH + 8,
        w - 20,
        abSize,
        abLine,
        fonts.bodyStack,
        palette,
        true,
        customIcons,
        onImageLoaded,
      )
    : y + headH + statsH + 4;
  const totalH = abEnd - y + 6;

  // Hard offset shadow
  ctx.fillStyle = palette.ink;
  ctx.fillRect(x + 3, y + 3, w, totalH);

  // Body surface
  ctx.fillStyle = palette.paper;
  ctx.fillRect(x, y, w, totalH);

  // Inverted header
  ctx.fillStyle = palette.ink;
  ctx.fillRect(x, y, w, headH);
  ctx.fillStyle = palette.onInk;
  ctx.font = `700 ${nameSize}px ${fonts.headingStack}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText((block.name || 'ADVERSARY').toUpperCase(), x + 10, y + 5, w - 20);
  ctx.fillStyle = palette.accentOnInk;
  ctx.font = `700 ${roleSize}px ${fonts.monoStack}`;
  ctx.fillText((block.role || '').toUpperCase(), x + 10, y + Math.round(headH * 0.6), w - 20);

  // Stat strip (1 row for 2-4 fields, 2 rows for 5-6 fields)
  const statsY = y + headH;
  const colsPerRow = statRows === 1 ? stats.length : Math.ceil(stats.length / 2);

  ctx.fillStyle = palette.surface;
  ctx.fillRect(x, statsY, w, statsH);

  stats.forEach((st, idx) => {
    const rIdx = Math.floor(idx / colsPerRow);
    const cIdx = idx % colsPerRow;
    const rowCols =
      rIdx === statRows - 1 && statRows > 1 ? stats.length - rIdx * colsPerRow : colsPerRow;
    const cellW = w / Math.max(1, rowCols);
    const sx = x + cIdx * cellW;
    const sy = statsY + rIdx * rowH;

    ctx.strokeStyle = palette.ink;
    ctx.lineWidth = Math.max(1, bw * 0.75);
    ctx.strokeRect(sx, sy, cellW, rowH);

    ctx.fillStyle = palette.ink;
    ctx.font = `700 ${statLblSize}px ${fonts.monoStack}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillText(st.k, sx + cellW / 2, sy + 4, cellW - 6);

    drawCenteredInlineStatValue(
      ctx,
      st.v,
      sx + cellW / 2,
      sy + rowH - 5,
      cellW - 6,
      statValSize,
      fonts.monoStack,
      palette,
      customIcons,
      onImageLoaded,
    );
  });

  // Abilities
  if (block.abilities.trim()) {
    measureAndDrawRichText(
      ctx,
      block.abilities,
      x + 10,
      statsY + statsH + 8,
      w - 20,
      abSize,
      abLine,
      fonts.bodyStack,
      palette,
      false,
      customIcons,
      onImageLoaded,
    );
  }

  // Outer heavy frame
  ctx.strokeStyle = palette.ink;
  ctx.lineWidth = bw;
  ctx.strokeRect(x, y, w, totalH);

  return y + totalH + 3;
}

/**
 * Formats clock segment labels into 1 line (<= 4 labels) or 2 balanced lines (5..segments labels).
 */
export function formatClockLegendLines(labels: readonly string[], segments: number): string[] {
  const clean = labels
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, Math.max(1, segments));
  if (clean.length === 0) return [];
  if (clean.length <= 4) return [clean.join(' · ')];
  const splitAt = Math.ceil(clean.length / 2);
  return [clean.slice(0, splitAt).join(' · '), clean.slice(splitAt).join(' · ')];
}

function renderTrackerBlock(
  ctx: CanvasRenderingContext2D,
  block: TrackerBlock,
  x: number,
  y: number,
  w: number,
  bw: number,
  fonts: { headingStack: string; bodyStack: string; monoStack: string },
  palette: EffectivePalette,
  fontScale = 1,
): number {
  const total = Math.max(2, Math.min(16, block.total));
  const filled = Math.max(0, Math.min(total, block.filled));

  const cleanLabels = (block.labels ?? []).map((s) => s.trim()).filter(Boolean);

  if (block.kind === 'clock') {
    const clockR = 32;
    const segments = total <= 4 ? 4 : total <= 6 ? 6 : 8;
    const clockFilled = Math.min(filled, segments);
    const clkTitleSize = Math.round(12 * fontScale * 10) / 10;
    const clkSegSize = Math.round(10.5 * fontScale * 10) / 10;
    const clkLegendSize = Math.round(10 * fontScale * 10) / 10;
    const legendLines = formatClockLegendLines(cleanLabels, segments);
    const titleY = y + 10;
    const segY = titleY + Math.round(clkTitleSize + 5);
    const legendStartY = segY + Math.round(clkSegSize + 6);
    const legendStep = Math.round(clkLegendSize + 4);
    const boxH = Math.max(
      82,
      clockR * 2 + 22,
      legendLines.length > 0
        ? (legendStartY - y) + legendLines.length * legendStep + 10
        : (legendStartY - y) + 6,
    );

    ctx.fillStyle = palette.surface;
    ctx.fillRect(x, y, w, boxH);
    ctx.strokeStyle = palette.ink;
    ctx.lineWidth = bw;
    ctx.strokeRect(x, y, w, boxH);

    const cx = x + 16 + clockR;
    const cy = y + boxH / 2;

    // Draw clock wedges
    for (let i = 0; i < segments; i++) {
      const a0 = -Math.PI / 2 + (i * Math.PI * 2) / segments;
      const a1 = -Math.PI / 2 + ((i + 1) * Math.PI * 2) / segments;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.arc(cx, cy, clockR, a0, a1);
      ctx.closePath();
      ctx.fillStyle = i < clockFilled ? palette.accent : palette.paper;
      ctx.fill();
      ctx.strokeStyle = palette.ink;
      ctx.lineWidth = Math.max(1.5, bw);
      ctx.stroke();
    }

    // Right side text info
    const tx = cx + clockR + 16;
    const tw = w - (tx - x) - 10;
    ctx.fillStyle = palette.ink;
    ctx.font = `700 ${clkTitleSize}px ${fonts.headingStack}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText((block.title || 'PROGRESS CLOCK').toUpperCase(), tx, titleY, tw);

    ctx.font = `700 ${clkSegSize}px ${fonts.monoStack}`;
    ctx.fillText(`${clockFilled} / ${segments} SEGMENTS`, tx, segY, tw);

    // Small tick legend (supports up to 8 clock labels across 2 balanced lines)
    if (legendLines.length > 0) {
      ctx.font = `400 ${clkLegendSize}px ${fonts.bodyStack}`;
      legendLines.forEach((line, idx) => {
        ctx.fillText(line, tx, legendStartY + idx * legendStep, tw);
      });
    }

    return y + boxH;
  }

  // Checkboxes or Pips
  const headerH = 22;
  const cols = block.kind === 'checkboxes' && cleanLabels.length > 0 ? 2 : Math.min(total, 8);
  const rows = Math.ceil(total / cols);
  const rowH = block.kind === 'checkboxes' && cleanLabels.length > 0 ? 22 : 24;
  const boxH = headerH + rows * rowH + 10;

  ctx.fillStyle = palette.paper;
  ctx.fillRect(x, y, w, boxH);
  ctx.strokeStyle = palette.ink;
  ctx.lineWidth = bw;
  ctx.strokeRect(x, y, w, boxH);

  // Header strip
  const trHeaderSize = Math.round(11 * fontScale * 10) / 10;
  const trLabelSize = Math.round(10.5 * fontScale * 10) / 10;
  ctx.fillStyle = palette.ink;
  ctx.fillRect(x, y, w, headerH);
  ctx.fillStyle = palette.onInk;
  ctx.font = `700 ${trHeaderSize}px ${fonts.monoStack}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText((block.title || 'TRACKER').toUpperCase(), x + 8, y + headerH / 2 + 0.5, w - 58);
  ctx.textAlign = 'right';
  ctx.fillStyle = palette.accentOnInk;
  ctx.fillText(`${filled}/${total}`, x + w - 8, y + headerH / 2 + 0.5);

  const innerY = y + headerH + 6;
  const colW = (w - 16) / cols;

  for (let i = 0; i < total; i++) {
    const r = Math.floor(i / cols);
    const c = i % cols;
    const ix = x + 8 + c * colW;
    const iy = innerY + r * rowH;
    const isFilled = i < filled;

    if (block.kind === 'pips') {
      // Diamond pip
      const px = ix + colW / 2;
      const py = iy + rowH / 2;
      const pr = 7;
      ctx.beginPath();
      ctx.moveTo(px, py - pr);
      ctx.lineTo(px + pr, py);
      ctx.lineTo(px, py + pr);
      ctx.lineTo(px - pr, py);
      ctx.closePath();
      ctx.fillStyle = isFilled ? palette.accent : palette.paper;
      ctx.fill();
      ctx.strokeStyle = palette.ink;
      ctx.lineWidth = Math.max(1.5, bw * 0.85);
      ctx.stroke();
    } else {
      // Sharp square checkbox
      const boxS = 13;
      const bx = ix + 2;
      const by = iy + (rowH - boxS) / 2;
      ctx.fillStyle = isFilled ? palette.accent : palette.paper;
      ctx.fillRect(bx, by, boxS, boxS);
      ctx.strokeStyle = palette.ink;
      ctx.lineWidth = Math.max(1.5, bw * 0.85);
      ctx.strokeRect(bx, by, boxS, boxS);
      if (isFilled) {
        ctx.strokeStyle = palette.onAccent;
        ctx.beginPath();
        ctx.moveTo(bx + 2, by + 2);
        ctx.lineTo(bx + boxS - 2, by + boxS - 2);
        ctx.moveTo(bx + boxS - 2, by + 2);
        ctx.lineTo(bx + 2, by + boxS - 2);
        ctx.stroke();
      }
      const lbl = cleanLabels[i];
      if (lbl) {
        ctx.fillStyle = palette.ink;
        ctx.font = `400 ${trLabelSize}px ${fonts.bodyStack}`;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(lbl, bx + boxS + 6, iy + rowH / 2 + 0.5, colW - boxS - 12);
      }
    }
  }

  return y + boxH;
}

function renderCalloutBlock(
  ctx: CanvasRenderingContext2D,
  block: CalloutBlock,
  x: number,
  y: number,
  w: number,
  bw: number,
  fonts: { headingStack: string; bodyStack: string; monoStack: string },
  palette: EffectivePalette,
  fontScale: number,
  customIcons?: Record<string, string>,
  onImageLoaded?: () => void,
): number {
  const titleText = (block.title || (block.variant === 'warning' ? 'WARNING' : block.variant === 'gm-note' ? 'GM NOTE' : 'READ ALOUD')).toUpperCase();
  const bodySize = Math.round(12 * fontScale * 10) / 10;
  const bodyLine = Math.round(17 * fontScale * 10) / 10;
  const padX = block.variant === 'read-aloud' ? 16 : 10;
  const headerH = block.variant === 'warning' ? 22 : 18;
  const textStartY = y + headerH + 8;

  const measuredEnd = block.text.trim()
    ? measureAndDrawRichText(
        ctx,
        block.text,
        x + padX,
        textStartY,
        w - padX - 10,
        bodySize,
        bodyLine,
        fonts.bodyStack,
        palette,
        true,
        customIcons,
        onImageLoaded,
      )
    : textStartY + bodyLine;
  const boxH = Math.max(headerH + 22, measuredEnd - y + 8);

  if (block.variant === 'read-aloud') {
    ctx.fillStyle = palette.surface;
    ctx.fillRect(x, y, w, boxH);
    ctx.fillStyle = palette.accent;
    ctx.fillRect(x, y, 7, boxH);
    ctx.strokeStyle = palette.ink;
    ctx.lineWidth = bw;
    ctx.strokeRect(x, y, w, boxH);
    ctx.fillStyle = palette.ink;
    ctx.font = `700 10px ${fonts.monoStack}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(`» ${titleText}`, x + padX, y + 6, w - padX - 10);
  } else if (block.variant === 'warning') {
    ctx.fillStyle = palette.ink;
    ctx.fillRect(x + 3, y + 3, w, boxH);
    ctx.fillStyle = palette.paper;
    ctx.fillRect(x, y, w, boxH);
    ctx.fillStyle = palette.accent;
    ctx.fillRect(x, y, w, headerH);
    ctx.strokeStyle = palette.ink;
    ctx.lineWidth = bw;
    ctx.strokeRect(x, y, w, boxH);
    ctx.beginPath();
    ctx.moveTo(x, y + headerH);
    ctx.lineTo(x + w, y + headerH);
    ctx.stroke();
    ctx.fillStyle = palette.onAccent;
    ctx.font = `700 10.5px ${fonts.monoStack}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(`! ${titleText}`, x + 10, y + headerH / 2 + 0.5, w - 20);
  } else {
    // gm-note
    ctx.fillStyle = palette.surface;
    ctx.fillRect(x, y, w, boxH);
    ctx.save();
    ctx.strokeStyle = palette.ink;
    ctx.lineWidth = Math.max(1.5, bw * 0.9);
    ctx.setLineDash([5, 3]);
    ctx.strokeRect(x, y, w, boxH);
    ctx.restore();
    ctx.font = `700 10px ${fonts.monoStack}`;
    const measuredBadgeW = Math.ceil(ctx.measureText(titleText).width) + 14;
    const badgeW = Math.min(w - 16, Math.max(76, measuredBadgeW));
    ctx.fillStyle = palette.ink;
    ctx.fillRect(x + 8, y + 6, badgeW, 15);
    ctx.fillStyle = palette.onInk;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(titleText, x + 13, y + 13.5, Math.max(20, badgeW - 10));
  }

  if (block.text.trim()) {
    measureAndDrawRichText(
      ctx,
      block.text,
      x + padX,
      textStartY,
      w - padX - 10,
      bodySize,
      bodyLine,
      fonts.bodyStack,
      palette,
      false,
      customIcons,
      onImageLoaded,
    );
  }

  return y + boxH + (block.variant === 'warning' ? 3 : 0);
}

function renderDividerBlock(
  ctx: CanvasRenderingContext2D,
  block: DividerBlock,
  x: number,
  y: number,
  w: number,
  bw: number,
  fonts: { headingStack: string; bodyStack: string; monoStack: string },
  palette: EffectivePalette,
): number {
  const h = clampNumber(block.height, 8, 48, 16);
  if (block.style === 'spacer') {
    return y + h;
  }
  const lbl = (block.label ?? '').trim();
  const effectiveH = lbl ? Math.max(16, h) : h;
  const midY = y + effectiveH / 2;
  ctx.save();
  ctx.strokeStyle = palette.ink;
  ctx.lineWidth = Math.max(1.5, bw);
  if (block.style === 'dashed') {
    ctx.setLineDash([6, 4]);
    ctx.beginPath();
    ctx.moveTo(x, midY);
    ctx.lineTo(x + w, midY);
    ctx.stroke();
  } else if (block.style === 'double') {
    ctx.beginPath();
    ctx.moveTo(x, midY - 2.5);
    ctx.lineTo(x + w, midY - 2.5);
    ctx.moveTo(x, midY + 2.5);
    ctx.lineTo(x + w, midY + 2.5);
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.moveTo(x, midY);
    ctx.lineTo(x + w, midY);
    ctx.stroke();
  }
  ctx.restore();

  if (lbl) {
    ctx.font = `700 10px ${fonts.monoStack}`;
    const tw = Math.min(w - 24, ctx.measureText(lbl.toUpperCase()).width + 14);
    const lx = x + (w - tw) / 2;
    ctx.fillStyle = palette.surface;
    ctx.fillRect(lx, midY - 8, tw, 16);
    ctx.strokeStyle = palette.ink;
    ctx.lineWidth = Math.max(1, bw * 0.75);
    ctx.strokeRect(lx, midY - 8, tw, 16);
    ctx.fillStyle = palette.ink;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(lbl.toUpperCase(), x + w / 2, midY + 0.5, tw - 6);
  }
  return y + effectiveH;
}

function renderArtBlock(
  ctx: CanvasRenderingContext2D,
  block: ArtBlock,
  x: number,
  y: number,
  w: number,
  bw: number,
  fonts: { headingStack: string; bodyStack: string; monoStack: string },
  palette: EffectivePalette,
  canvasScale: number,
  onImageLoaded?: () => void,
): number {
  const artH = Math.max(80, Math.min(320, block.height));
  const hasCaption = Boolean(block.caption && block.caption.trim());
  const capH = hasCaption ? 20 : 0;
  const totalH = artH + capH;

  // Render art onto an offscreen canvas up to 3x scale for sharp 300 DPI print exports
  const offScale = Math.min(3, Math.max(1, canvasScale));
  const offW = Math.max(120, Math.round(w * offScale));
  const offH = Math.max(80, Math.round(artH * offScale));

  const off = renderArtworkSurfaceToCanvas({
    imageDataUrl: block.imageDataUrl,
    proceduralPreset: block.proceduralPreset,
    fit: block.fit,
    zoom: block.zoom,
    panX: block.panX,
    panY: block.panY,
    filter: block.filter,
    offW,
    offH,
    palette,
    onImageLoaded,
  });
  if (off) {
    ctx.drawImage(off, x, y, w, artH);
  }

  // Optional numbered room/POI map pins inside the artwork viewport
  drawMapPins(ctx, block.pins, x, y, w, artH, palette, fonts.monoStack, bw);

  // Caption bar
  if (hasCaption) {
    ctx.fillStyle = palette.ink;
    ctx.fillRect(x, y + artH, w, capH);
    ctx.fillStyle = palette.onInk;
    ctx.font = `700 10px ${fonts.monoStack}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(block.caption.toUpperCase(), x + 8, y + artH + capH / 2 + 0.5, w - 16);
  }

  // Crisp heavy frame
  ctx.strokeStyle = palette.ink;
  ctx.lineWidth = bw;
  ctx.strokeRect(x, y, w, totalH);

  return y + totalH;
}

export type SheetSide = 'outside' | 'inside' | 'onepage';

export function getTrifoldFoldDirection(
  foldType: FoldType,
  side: 'outside' | 'inside',
  col: 1 | 2,
): 'valley' | 'mountain' {
  if (foldType === 'z-fold') {
    return col === 1 ? 'valley' : 'mountain';
  }
  return side === 'inside' ? 'valley' : 'mountain';
}

export function getSheetPanelOrder(
  side: SheetSide,
  format: PaperFormatId = 'trifold-a4',
): PanelId[] {
  const kind = PAPER_FORMATS[format].layoutKind;
  if (kind === 'bifold') {
    return side === 'inside' ? BIFOLD_INSIDE_ORDER : BIFOLD_OUTSIDE_ORDER;
  }
  if (kind === 'onepage-portrait') {
    return PORTRAIT_SHEET_ORDER;
  }
  if (kind === 'onepage') {
    return ONEPAGE_SHEET_ORDER;
  }
  if (side === 'outside') return TRIFOLD_OUTSIDE_ORDER;
  if (side === 'inside') return TRIFOLD_INSIDE_ORDER;
  return ONEPAGE_SHEET_ORDER;
}

export interface RenderSpreadOptions {
  project: PamphletProject;
  side: SheetSide;
  canvas: HTMLCanvasElement;
  selectedPanelId?: PanelId | null;
  guides: VisualGuideOptions;
  customIcons?: Record<string, string>;
  customFontFamily?: string;
  onImageLoaded?: () => void;
}

/**
 * Renders a full 2- or 3-panel print sheet (Outside, Inside, or One-Page) with optional fold lines, safe margins, spread artwork, and crop marks.
 */
export function renderSpreadToCanvas(opts: RenderSpreadOptions): void {
  const { project, side, canvas, selectedPanelId, guides, customIcons, customFontFamily, onImageLoaded } = opts;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const w = canvas.width;
  const h = canvas.height;
  const order = getSheetPanelOrder(side, project.format);
  const spec = PAPER_FORMATS[project.format];
  const panelW = w / order.length;
  const panelMap = new Map<PanelId, PanelData>(project.panels.map((p) => [p.id, p]));

  ctx.clearRect(0, 0, w, h);

  const renderedPanels: {
    colIdx: number;
    panelOpts: RenderPanelOptions;
    contentEndY: number;
    refH: number;
  }[] = [];

  order.forEach((pid, colIdx) => {
    const panel = panelMap.get(pid);
    if (!panel) return;
    const panelOpts: RenderPanelOptions = {
      panel,
      style: project.style,
      width: panelW,
      height: h,
      selected: selectedPanelId === pid,
      showGuides: guides.showGuides,
      lowInkOverride: guides.lowInkOverride,
      customIcons,
      customFontFamily,
      onImageLoaded,
    };
    const { contentEndY, refH } = renderPanelCore(ctx, colIdx * panelW, 0, panelOpts, true);
    renderedPanels.push({ colIdx, panelOpts, contentEndY, refH });
  });

  // Multi-panel panoramic spread art / map overlay
  const spreadOverlay = normalizeSpreadArtForFormat(project.spreadArt, project.format);
  if (spreadOverlay?.enabled && spreadOverlay.side === side) {
    const overlay = spreadOverlay;
    const startCol = Math.max(0, Math.min(order.length - 1, overlay.startCol));
    const spanCols = Math.max(1, Math.min(order.length - startCol, overlay.colSpan));
    const scale = panelW / REF_PANEL_WIDTH;
    const targetX = startCol * panelW;
    const targetW = spanCols * panelW;
    const targetY = (clampNumber(overlay.yPercent, 0, 75, 45) / 100) * h;
    const targetH = Math.min(
      h - targetY,
      (clampNumber(overlay.heightPercent, 20, 100, 48) / 100) * h,
    );
    const palette = getEffectivePalette(project.style, guides.lowInkOverride);
    const fonts = buildFontStacks(project.style, customFontFamily);

    ctx.save();
    ctx.scale(scale, scale);
    drawSpreadArtRegion(
      ctx,
      overlay,
      targetX / scale,
      targetY / scale,
      targetW / scale,
      targetH / scale,
      palette,
      fonts,
      project.style.borderWeight,
      scale,
      onImageLoaded,
    );
    ctx.restore();
  }

  for (const item of renderedPanels) {
    drawPanelEditorOverlays(
      ctx,
      item.colIdx * panelW,
      0,
      item.panelOpts,
      item.contentEndY,
      item.refH,
    );
  }

  const overlayColors = getSpreadOverlayColors(project.style, guides.lowInkOverride);

  // Fold / column divider lines
  if (guides.showFoldLines) {
    ctx.save();
    const lw = Math.max(1.5, w * 0.0018);
    ctx.strokeStyle = overlayColors.foldStroke;
    ctx.lineWidth = lw;
    ctx.setLineDash([lw * 5, lw * 4]);
    for (let col = 1; col < order.length; col++) {
      const fx = Math.round(col * panelW);
      ctx.beginPath();
      ctx.moveTo(fx, 0);
      ctx.lineTo(fx, h);
      ctx.stroke();

      if (spec.isDuplex && side !== 'onepage') {
        const badgeW = Math.max(46, w * 0.045);
        const badgeH = Math.max(16, h * 0.022);
        ctx.setLineDash([]);
        ctx.fillStyle = overlayColors.foldBadgeBg;
        ctx.fillRect(fx - badgeW / 2, 4, badgeW, badgeH);
        ctx.strokeStyle = overlayColors.foldBadgeBorder;
        ctx.lineWidth = Math.max(1.2, lw * 0.8);
        ctx.strokeRect(fx - badgeW / 2, 4, badgeW, badgeH);
        ctx.fillStyle = overlayColors.foldBadgeInk;
        ctx.font = `700 ${Math.max(10, Math.round(badgeH * 0.62))}px 'Space Mono', Consolas, monospace`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        const foldDir = spec.isTrifold
          ? getTrifoldFoldDirection(project.foldType, side, col as 1 | 2)
          : side === 'inside'
            ? 'valley'
            : 'mountain';
        const foldMark = foldDir === 'valley' ? '▲ FOLD' : '▼ FOLD';
        ctx.fillText(foldMark, fx, 4 + badgeH / 2 + 0.5);
        ctx.strokeStyle = overlayColors.foldStroke;
        ctx.lineWidth = lw;
        ctx.setLineDash([lw * 5, lw * 4]);
      }
    }
    ctx.restore();
  }

  // Crop marks on corners if guides active
  if (guides.showGuides) {
    ctx.save();
    const mark = Math.max(12, w * 0.015);
    const cornerColors = getCornerCropMarkColors(project, side, guides.lowInkOverride, false);
    ctx.lineWidth = Math.max(1.5, w * 0.0015);
    const corners: [number, number, number, number][] = [
      [0, 0, 1, 1],
      [w, 0, -1, 1],
      [0, h, 1, -1],
      [w, h, -1, -1],
    ];
    corners.forEach(([cx, cy, sx, sy], idx) => {
      ctx.strokeStyle = cornerColors[idx];
      ctx.beginPath();
      ctx.moveTo(cx + sx * 2, cy + sy * mark);
      ctx.lineTo(cx + sx * 2, cy + sy * 2);
      ctx.lineTo(cx + sx * mark, cy + sy * 2);
      ctx.stroke();
    });
    ctx.restore();
  }
}

/**
 * Generates high-resolution 300 DPI PNG Data URL for a print sheet.
 * Always suppresses editor-only safe-margin/overflow badges (`showGuides: false`).
 */
export function exportSpreadPng300(
  project: PamphletProject,
  side: SheetSide,
  guides: VisualGuideOptions,
  customIcons?: Record<string, string>,
  customFontFamily?: string,
): string {
  const spec = PAPER_FORMATS[project.format];
  const canvas = document.createElement('canvas');
  canvas.width = spec.sheetWidthPx300;
  canvas.height = spec.sheetHeightPx300;
  renderSpreadToCanvas({
    project,
    side,
    canvas,
    selectedPanelId: null,
    guides: {
      showFoldLines: guides.showFoldLines,
      showGuides: false,
      lowInkOverride: guides.lowInkOverride,
    },
    customIcons,
    customFontFamily,
  });
  return canvas.toDataURL('image/png');
}

/**
 * Generates a 300 DPI PNG Blob for a print sheet using `canvas.toBlob` to avoid base64 memory spikes.
 */
export async function exportSpreadPng300BlobAsync(
  project: PamphletProject,
  side: SheetSide,
  guides: VisualGuideOptions,
  customIcons?: Record<string, string>,
  customFontFamily?: string,
): Promise<Blob> {
  const spec = PAPER_FORMATS[project.format];
  const canvas = document.createElement('canvas');
  canvas.width = spec.sheetWidthPx300;
  canvas.height = spec.sheetHeightPx300;
  renderSpreadToCanvas({
    project,
    side,
    canvas,
    selectedPanelId: null,
    guides: {
      showFoldLines: guides.showFoldLines,
      showGuides: false,
      lowInkOverride: guides.lowInkOverride,
    },
    customIcons,
    customFontFamily,
  });
  const blob = await new Promise<Blob | null>((resolve) => {
    canvas.toBlob((b) => resolve(b), 'image/png');
  });
  if (blob) return blob;
  const bytes = dataUrlToBytes(canvas.toDataURL('image/png'));
  return new Blob([bytes as unknown as BlobPart], { type: 'image/png' });
}

export function resolvePanelSpreadSlice(
  project: PamphletProject,
  panelId: PanelId,
): SpreadOverlaySlice | undefined {
  const overlay = normalizeSpreadArtForFormat(project.spreadArt, project.format);
  if (!overlay?.enabled) return undefined;
  const spec = PAPER_FORMATS[project.format];
  const side: SheetSide = spec.isDuplex
    ? overlay.side === 'outside'
      ? 'outside'
      : 'inside'
    : 'onepage';
  if (overlay.side !== side) return undefined;
  const order = getSheetPanelOrder(side, project.format);
  const colIdx = order.indexOf(panelId);
  if (colIdx < 0) return undefined;
  return {
    overlay,
    sheetCols: order.length,
    colIdx,
  };
}

/**
 * Renders a single logical panel to an offscreen canvas (used by 3D Fold textures & PDF export).
 */
export function renderSinglePanelCanvas(
  project: PamphletProject,
  panelId: PanelId,
  width: number,
  height: number,
  lowInkOverride?: boolean,
  customIcons?: Record<string, string>,
  customFontFamily?: string,
): HTMLCanvasElement {
  const panel = project.panels.find((p) => p.id === panelId) ?? project.panels[0];
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    renderPanelToContext(ctx, 0, 0, {
      panel,
      style: project.style,
      width,
      height,
      selected: false,
      showGuides: false,
      lowInkOverride,
      customIcons,
      customFontFamily,
      spreadOverlaySlice: resolvePanelSpreadSlice(project, panel.id),
    });
  }
  return canvas;
}
