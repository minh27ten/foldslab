import { isSafeImageDataUrl, normalizeSvgDataUrlIfNeeded } from './svgUtils';
import type {
  CalloutVariant,
  ContentBlock,
  DividerStyle,
  DocumentFontId,
  FoldType,
  MapPin,
  PanelData,
  PanelId,
  PamphletProject,
  PaperFormatId,
  PaperFormatSpec,
  PaperLayoutKind,
  SpreadArtOverlay,
  StatblockField,
  ZineStyle,
  ZineThemeId,
} from './types';

let blockIdCounter = 0;

export function createBlockId(prefix: string): string {
  blockIdCounter += 1;
  return `${prefix}-${Date.now().toString(36)}-${blockIdCounter.toString(36)}`;
}

const MM_PER_INCH = 25.4;
const DPI_PRINT = 300;

export function mmToPx300(mm: number): number {
  return Math.round((mm / MM_PER_INCH) * DPI_PRINT);
}

export function mmToPdfPt(mm: number): number {
  return (mm / MM_PER_INCH) * 72;
}

function makeFormatSpec(
  id: PaperFormatId,
  label: string,
  shortLabel: string,
  layoutKind: PaperLayoutKind,
  sheetWidthMm: number,
  sheetHeightMm: number,
): PaperFormatSpec {
  const sheetWidthPx300 = mmToPx300(sheetWidthMm);
  const sheetHeightPx300 = mmToPx300(sheetHeightMm);
  const sheetCols: 2 | 3 = layoutKind === 'trifold' || layoutKind === 'onepage' ? 3 : 2;
  const isTrifold = layoutKind === 'trifold';
  const isDuplex = layoutKind === 'trifold' || layoutKind === 'bifold';
  const panelCount = layoutKind === 'trifold' ? 6 : layoutKind === 'bifold' ? 4 : layoutKind === 'onepage' ? 3 : 2;
  const panelWidthMm = sheetWidthMm / sheetCols;
  const panelHeightMm = sheetHeightMm;
  return {
    id,
    label,
    shortLabel,
    layoutKind,
    isTrifold,
    isDuplex,
    sheetCols,
    sheetWidthMm,
    sheetHeightMm,
    panelCount,
    sheetWidthPx300,
    sheetHeightPx300,
    panelWidthMm,
    panelHeightMm,
    panelWidthPx300: Math.round(sheetWidthPx300 / sheetCols),
    panelHeightPx300: sheetHeightPx300,
  };
}

export const PAPER_FORMATS: Record<PaperFormatId, PaperFormatSpec> = {
  'trifold-a4': makeFormatSpec(
    'trifold-a4',
    'Trifold A4 (297×210mm)',
    'TRIFOLD A4',
    'trifold',
    297,
    210,
  ),
  'trifold-letter': makeFormatSpec(
    'trifold-letter',
    'Trifold US Letter (279.4×215.9mm)',
    'TRIFOLD LETTER',
    'trifold',
    279.4,
    215.9,
  ),
  'bifold-a4': makeFormatSpec(
    'bifold-a4',
    'Bi-Fold A5 Booklet on A4 (297×210mm)',
    'BIFOLD A4',
    'bifold',
    297,
    210,
  ),
  'bifold-letter': makeFormatSpec(
    'bifold-letter',
    'Bi-Fold Booklet on US Letter (279.4×215.9mm)',
    'BIFOLD LETTER',
    'bifold',
    279.4,
    215.9,
  ),
  'onepage-a4': makeFormatSpec(
    'onepage-a4',
    'One-Page Landscape A4 (297×210mm)',
    'ONE-PAGE A4',
    'onepage',
    297,
    210,
  ),
  'onepage-letter': makeFormatSpec(
    'onepage-letter',
    'One-Page Landscape US Letter (279.4×215.9mm)',
    'ONE-PAGE LETTER',
    'onepage',
    279.4,
    215.9,
  ),
  'onepage-portrait-a4': makeFormatSpec(
    'onepage-portrait-a4',
    'One-Page Portrait A4 (210×297mm)',
    'PORTRAIT A4',
    'onepage-portrait',
    210,
    297,
  ),
  'onepage-portrait-letter': makeFormatSpec(
    'onepage-portrait-letter',
    'One-Page Portrait US Letter (215.9×279.4mm)',
    'PORTRAIT LETTER',
    'onepage-portrait',
    215.9,
    279.4,
  ),
};

export interface PanelPositionMeta {
  id: PanelId;
  readingLabel: string;
  trifoldPrintPosition: string;
  onePagePrintPosition: string;
  bifoldPrintPosition: string;
  portraitPrintPosition: string;
  trifoldSheet: 'outside' | 'inside';
  trifoldColumn: 0 | 1 | 2;
}

export const PANEL_METADATA: Record<PanelId, PanelPositionMeta> = {
  P1: {
    id: 'P1',
    readingLabel: 'P1 Front Cover',
    trifoldPrintPosition: 'Outside Right',
    onePagePrintPosition: 'Column 1 (Left)',
    bifoldPrintPosition: 'Outside Right (Cover)',
    portraitPrintPosition: 'Column 1 (Left)',
    trifoldSheet: 'outside',
    trifoldColumn: 2,
  },
  P2: {
    id: 'P2',
    readingLabel: 'P2 Inside Flap',
    trifoldPrintPosition: 'Outside Left',
    onePagePrintPosition: 'Column 2 (Center)',
    bifoldPrintPosition: 'Inside Left',
    portraitPrintPosition: 'Column 2 (Right)',
    trifoldSheet: 'outside',
    trifoldColumn: 0,
  },
  P3: {
    id: 'P3',
    readingLabel: 'P3 Inside Left',
    trifoldPrintPosition: 'Inside Left',
    onePagePrintPosition: 'Column 3 (Right)',
    bifoldPrintPosition: 'Inside Right',
    portraitPrintPosition: 'Unused (Portrait)',
    trifoldSheet: 'inside',
    trifoldColumn: 0,
  },
  P4: {
    id: 'P4',
    readingLabel: 'P4 Inside Center',
    trifoldPrintPosition: 'Inside Center',
    onePagePrintPosition: 'Unused (One-Page)',
    bifoldPrintPosition: 'Outside Left (Back)',
    portraitPrintPosition: 'Unused (Portrait)',
    trifoldSheet: 'inside',
    trifoldColumn: 1,
  },
  P5: {
    id: 'P5',
    readingLabel: 'P5 Inside Right',
    trifoldPrintPosition: 'Inside Right',
    onePagePrintPosition: 'Unused (One-Page)',
    bifoldPrintPosition: 'Unused (Bi-Fold)',
    portraitPrintPosition: 'Unused (Portrait)',
    trifoldSheet: 'inside',
    trifoldColumn: 2,
  },
  P6: {
    id: 'P6',
    readingLabel: 'P6 Back Cover',
    trifoldPrintPosition: 'Outside Center',
    onePagePrintPosition: 'Unused (One-Page)',
    bifoldPrintPosition: 'Unused (Bi-Fold)',
    portraitPrintPosition: 'Unused (Portrait)',
    trifoldSheet: 'outside',
    trifoldColumn: 1,
  },
};

// Print imposition orders:
// Trifold Outside: [P2 Flap | P6 Back | P1 Cover]
// Trifold Inside:  [P3 Left | P4 Center | P5 Right]
// Bi-Fold Outside: [P4 Back | P1 Cover]
// Bi-Fold Inside:  [P2 Left | P3 Right]
export const TRIFOLD_OUTSIDE_ORDER: [PanelId, PanelId, PanelId] = ['P2', 'P6', 'P1'];
export const TRIFOLD_INSIDE_ORDER: [PanelId, PanelId, PanelId] = ['P3', 'P4', 'P5'];
export const ONEPAGE_SHEET_ORDER: [PanelId, PanelId, PanelId] = ['P1', 'P2', 'P3'];
export const BIFOLD_OUTSIDE_ORDER: [PanelId, PanelId] = ['P4', 'P1'];
export const BIFOLD_INSIDE_ORDER: [PanelId, PanelId] = ['P2', 'P3'];
export const PORTRAIT_SHEET_ORDER: [PanelId, PanelId] = ['P1', 'P2'];
export const LOGICAL_TRIFOLD_ORDER: PanelId[] = ['P1', 'P2', 'P3', 'P4', 'P5', 'P6'];
export const LOGICAL_BIFOLD_ORDER: PanelId[] = ['P1', 'P2', 'P3', 'P4'];
export const LOGICAL_ONEPAGE_ORDER: PanelId[] = ['P1', 'P2', 'P3'];
export const LOGICAL_PORTRAIT_ORDER: PanelId[] = ['P1', 'P2'];

export function getActivePanelIds(format: PaperFormatId): PanelId[] {
  switch (PAPER_FORMATS[format].layoutKind) {
    case 'trifold':
      return LOGICAL_TRIFOLD_ORDER;
    case 'bifold':
      return LOGICAL_BIFOLD_ORDER;
    case 'onepage':
      return LOGICAL_ONEPAGE_ORDER;
    case 'onepage-portrait':
      return LOGICAL_PORTRAIT_ORDER;
  }
}

export function getPanelPrintPosition(
  panelId: PanelId,
  format: PaperFormatId,
): string {
  const meta = PANEL_METADATA[panelId];
  switch (PAPER_FORMATS[format].layoutKind) {
    case 'trifold':
      return meta.trifoldPrintPosition;
    case 'bifold':
      return meta.bifoldPrintPosition;
    case 'onepage':
      return meta.onePagePrintPosition;
    case 'onepage-portrait':
      return meta.portraitPrintPosition;
  }
}

export function getPanelReadingLabel(
  panelId: PanelId,
  format: PaperFormatId,
): string {
  const kind = PAPER_FORMATS[format].layoutKind;
  if (kind === 'onepage') {
    if (panelId === 'P1') return 'P1 Col 1 — Rules';
    if (panelId === 'P2') return 'P2 Col 2 — Tables';
    if (panelId === 'P3') return 'P3 Col 3 — Tracker';
  } else if (kind === 'onepage-portrait') {
    if (panelId === 'P1') return 'P1 Col 1 — Left';
    if (panelId === 'P2') return 'P2 Col 2 — Right';
  } else if (kind === 'bifold') {
    if (panelId === 'P1') return 'P1 Front Cover';
    if (panelId === 'P2') return 'P2 Inside Left';
    if (panelId === 'P3') return 'P3 Inside Right';
    if (panelId === 'P4') return 'P4 Back Cover';
  }
  return PANEL_METADATA[panelId].readingLabel;
}

export interface ZineThemePreset {
  id: ZineThemeId;
  name: string;
  tagline: string;
  paperColor: string;
  inkColor: string;
  accentColor: string;
  surfaceColor: string;
  defaultFont: DocumentFontId;
}

export const ZINE_THEMES: Record<ZineThemeId, ZineThemePreset> = {
  'zine-yellow': {
    id: 'zine-yellow',
    name: 'ZINE YELLOW',
    tagline: 'Signal Yellow / Stark White / Hot Pink',
    paperColor: '#FFFFFF',
    inkColor: '#000000',
    accentColor: '#FF2E93',
    surfaceColor: '#FFE600',
    defaultFont: 'space-mono',
  },
  'osr-ink': {
    id: 'osr-ink',
    name: 'OSR INK & PAPER',
    tagline: 'Off-White / Pure Ink / Blood Crimson',
    paperColor: '#F7F4EA',
    inkColor: '#111111',
    accentColor: '#C81D25',
    surfaceColor: '#E8E2D0',
    defaultFont: 'crimson-pro',
  },
  'orbital-terminal': {
    id: 'orbital-terminal',
    name: 'ORBITAL TERMINAL',
    tagline: 'Charcoal / Phosphor Green / Amber',
    paperColor: '#121417',
    inkColor: '#F2F2F2',
    accentColor: '#39FF14',
    surfaceColor: '#1F242B',
    defaultFont: 'space-mono',
  },
  'risograph-punk': {
    id: 'risograph-punk',
    name: 'RISOGRAPH PUNK',
    tagline: 'Cream / Electric Blue / Hot Pink',
    paperColor: '#FAF6E8',
    inkColor: '#0047FF',
    accentColor: '#FF2E93',
    surfaceColor: '#FFE8F3',
    defaultFont: 'dm-sans',
  },
  'parchment-crawl': {
    id: 'parchment-crawl',
    name: 'PARCHMENT CRAWL',
    tagline: 'Aged Sand / Deep Umber / Rust',
    paperColor: '#EFE4C8',
    inkColor: '#231914',
    accentColor: '#A63A24',
    surfaceColor: '#E1D1AC',
    defaultFont: 'crimson-pro',
  },
};

export interface FontPairingSpec {
  id: DocumentFontId;
  label: string;
  headingStack: string;
  bodyStack: string;
  monoStack: string;
}

export const FONT_PAIRINGS: Record<DocumentFontId, FontPairingSpec> = {
  'space-mono': {
    id: 'space-mono',
    label: 'Space Mono (Zine Mono)',
    headingStack: "'Space Mono', 'Cascadia Mono', Consolas, 'Courier New', monospace",
    bodyStack: "'Space Mono', 'Cascadia Mono', Consolas, 'Courier New', monospace",
    monoStack: "'Space Mono', 'Cascadia Mono', Consolas, monospace",
  },
  'crimson-pro': {
    id: 'crimson-pro',
    label: 'Crimson Pro (OSR Serif)',
    headingStack: "'Crimson Pro', Georgia, 'Palatino Linotype', 'Times New Roman', serif",
    bodyStack: "'Crimson Pro', Georgia, 'Palatino Linotype', 'Times New Roman', serif",
    monoStack: "'Space Mono', Consolas, monospace",
  },
  'dm-sans': {
    id: 'dm-sans',
    label: 'DM Sans (Modern Indie)',
    headingStack: "'DM Sans', 'Segoe UI', -apple-system, BlinkMacSystemFont, Helvetica, Arial, sans-serif",
    bodyStack: "'DM Sans', 'Segoe UI', -apple-system, BlinkMacSystemFont, Helvetica, Arial, sans-serif",
    monoStack: "'Space Mono', Consolas, monospace",
  },
};

const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;

export function sanitizeHexColor(input: unknown, fallback: string): string {
  if (typeof input === 'string' && HEX_COLOR_RE.test(input.trim())) {
    return input.trim().toUpperCase();
  }
  return fallback;
}

export function clampNumber(value: unknown, min: number, max: number, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.max(min, Math.min(max, value));
}

export const STATBLOCK_SYSTEM_PRESETS: Record<
  'osr' | 'mothership' | 'cairn' | 'mork-borg' | 'blades',
  { label: string; fields: StatblockField[] }
> = {
  osr: {
    label: 'OSR / 5E',
    fields: [],
  },
  mothership: {
    label: 'MOTHERSHIP',
    fields: [
      { label: 'COMBAT', value: '45' },
      { label: 'INSTINCT', value: '35' },
      { label: 'HITS', value: '2 (15)' },
      { label: 'WOUNDS', value: '2' },
    ],
  },
  cairn: {
    label: 'CAIRN',
    fields: [
      { label: 'HP', value: '6' },
      { label: 'ARMOR', value: '1' },
      { label: 'STR', value: '12' },
      { label: 'DEX', value: '10' },
      { label: 'WIL', value: '8' },
    ],
  },
  'mork-borg': {
    label: 'MÖRK BORG',
    fields: [
      { label: 'HP', value: '12' },
      { label: 'MORALE', value: '8' },
      { label: 'ARMOR', value: '-d2' },
      { label: 'DAMAGE', value: 'd6' },
    ],
  },
  blades: {
    label: 'BLADES',
    fields: [
      { label: 'TIER', value: 'II' },
      { label: 'THREAT', value: 'DANGEROUS' },
      { label: 'CLOCK', value: '6' },
      { label: 'SCALE', value: 'GANG' },
    ],
  },
};

export function createDefaultBlock(type: ContentBlock['type'], id: string): ContentBlock {
  switch (type) {
    case 'heading':
      return {
        id,
        type: 'heading',
        text: 'NEW SECTION',
        subtitle: '',
        variant: 'banner',
      };
    case 'body':
      return {
        id,
        type: 'body',
        text: 'Write **bold rules**, *flavor text*, or inline icons like {D6}, {HP}, {AC}, {SKULL}.',
      };
    case 'roll-table':
      return {
        id,
        type: 'roll-table',
        title: 'RANDOM ENCOUNTERS',
        die: 'd6',
        rows: [
          { roll: '1-2', result: 'Distant footsteps echo down the corridor.' },
          { roll: '3-4', result: 'A rusted lantern flickers with green flame.' },
          { roll: '5-6', result: 'Patrol arrives — roll reaction or ambush {SKULL}.' },
        ],
      };
    case 'statblock':
      return {
        id,
        type: 'statblock',
        name: 'CRYPT GUARDIAN',
        role: 'UNDEAD SENTINEL',
        hp: '14',
        ac: '15',
        attack: 'Halberd {D8}',
        morale: '10',
        abilities: '**Relentless:** Ignores first {SKULL} moral check. Vulnerable to holy fire.',
      };
    case 'tracker':
      return {
        id,
        type: 'tracker',
        title: 'THREAT CLOCK',
        kind: 'clock',
        total: 6,
        filled: 2,
        labels: ['Alert', 'Lockdown', 'Breach', 'Purge', 'Collapse', 'Doom'],
      };
    case 'art':
      return {
        id,
        type: 'art',
        caption: 'SECTOR SCHEMATIC',
        proceduralPreset: 'dungeon-map',
        imageDataUrl: null,
        fit: 'cover',
        zoom: 1,
        panX: 0,
        panY: 0,
        height: 170,
        filter: 'original',
      };
    case 'callout':
      return {
        id,
        type: 'callout',
        title: 'READ ALOUD',
        text: '*Cold mist curls over the threshold. Beyond the iron grate, a bell tolls once.*',
        variant: 'read-aloud',
      };
    case 'divider':
      return {
        id,
        type: 'divider',
        label: '',
        style: 'solid',
        height: 16,
      };
  }
}

export function createEmptyPanel(id: PanelId): PanelData {
  return {
    id,
    label: PANEL_METADATA[id].readingLabel,
    title: PANEL_METADATA[id].readingLabel.toUpperCase(),
    showHeaderBanner: id !== 'P1',
    blocks: [
      createDefaultBlock('body', `${id.toLowerCase()}-b1`),
    ],
  };
}

export const MAX_BLOCKS_PER_PANEL = 48;
export const MAX_ROLL_TABLE_ROWS = 24;
export const MAX_MAP_PINS = 24;

export interface ProjectValidationResult {
  ok: true;
  project: PamphletProject;
}

export interface ProjectValidationError {
  ok: false;
  error: string;
}

const VALID_FORMATS: PaperFormatId[] = [
  'trifold-a4',
  'trifold-letter',
  'bifold-a4',
  'bifold-letter',
  'onepage-a4',
  'onepage-letter',
  'onepage-portrait-a4',
  'onepage-portrait-letter',
];
const VALID_FOLDS: FoldType[] = ['c-fold', 'z-fold'];
const VALID_THEMES: ZineThemeId[] = [
  'zine-yellow',
  'osr-ink',
  'orbital-terminal',
  'risograph-punk',
  'parchment-crawl',
];
const VALID_FONTS: DocumentFontId[] = ['space-mono', 'crimson-pro', 'dm-sans'];
const VALID_DICE = ['d4', 'd6', 'd8', 'd10', 'd12', 'd20'] as const;
const VALID_TRACKERS = ['checkboxes', 'pips', 'clock'] as const;
const VALID_ART_PRESETS = ['dungeon-map', 'hex-grid', 'scifi-blueprint', 'iso-tower'] as const;
const VALID_FILTERS = ['original', 'bw-contrast', 'risograph', 'dither-1bit'] as const;
const VALID_CALLOUT_VARIANTS: CalloutVariant[] = ['read-aloud', 'warning', 'gm-note'];
const VALID_DIVIDER_STYLES: DividerStyle[] = ['solid', 'dashed', 'double', 'spacer'];

function sanitizeMapPins(rawPins: unknown): MapPin[] | undefined {
  if (!Array.isArray(rawPins)) return undefined;
  const out: MapPin[] = [];
  const seen = new Set<string>();
  for (let i = 0; i < rawPins.length && out.length < MAX_MAP_PINS; i++) {
    const item = rawPins[i];
    if (!item || typeof item !== 'object') continue;
    const pObj = item as Record<string, unknown>;
    const rawId = typeof pObj.id === 'string' && pObj.id.trim() ? pObj.id.trim().slice(0, 32) : `pin-${i + 1}`;
    if (seen.has(rawId)) continue;
    seen.add(rawId);
    const label = typeof pObj.label === 'string' && pObj.label.trim()
      ? pObj.label.trim().slice(0, 6)
      : String(out.length + 1).padStart(2, '0');
    out.push({
      id: rawId,
      label,
      x: Math.round(clampNumber(pObj.x, 0, 100, 50) * 10) / 10,
      y: Math.round(clampNumber(pObj.y, 0, 100, 50) * 10) / 10,
    });
  }
  return out.length > 0 ? out : undefined;
}

export function normalizeSpreadArtForFormat(
  spreadArt: SpreadArtOverlay | undefined,
  format: PaperFormatId,
): SpreadArtOverlay | undefined {
  if (!spreadArt) return undefined;
  const spec = PAPER_FORMATS[format];
  const side: SpreadArtOverlay['side'] = spec.isDuplex
    ? spreadArt.side === 'outside'
      ? 'outside'
      : 'inside'
    : 'onepage';
  const startCol: 0 | 1 = spec.sheetCols === 2 ? 0 : spreadArt.startCol === 1 ? 1 : 0;
  const colSpan: 2 | 3 =
    spec.sheetCols === 2 ? 2 : startCol === 1 ? 2 : spreadArt.colSpan === 3 ? 3 : 2;
  return {
    ...spreadArt,
    side,
    startCol,
    colSpan,
  };
}

function sanitizeSpreadArt(raw: unknown): SpreadArtOverlay | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const obj = raw as Record<string, unknown>;
  const side: SpreadArtOverlay['side'] =
    obj.side === 'outside' || obj.side === 'onepage' ? obj.side : 'inside';
  const preset = VALID_ART_PRESETS.includes(
    obj.proceduralPreset as (typeof VALID_ART_PRESETS)[number],
  )
    ? (obj.proceduralPreset as (typeof VALID_ART_PRESETS)[number])
    : 'dungeon-map';
  const filter = VALID_FILTERS.includes(obj.filter as (typeof VALID_FILTERS)[number])
    ? (obj.filter as (typeof VALID_FILTERS)[number])
    : 'original';
  const rawDataUrl = obj.imageDataUrl;
  const safeDataUrl = isSafeImageDataUrl(rawDataUrl)
    ? normalizeSvgDataUrlIfNeeded(rawDataUrl)
    : null;
  const pins = sanitizeMapPins(obj.pins);
  return {
    enabled: Boolean(obj.enabled),
    side,
    startCol: obj.startCol === 1 ? 1 : 0,
    colSpan: obj.colSpan === 3 ? 3 : 2,
    yPercent: Math.round(clampNumber(obj.yPercent, 0, 75, 45)),
    heightPercent: Math.round(clampNumber(obj.heightPercent, 20, 100, 48)),
    imageDataUrl: safeDataUrl,
    proceduralPreset: preset,
    fit: obj.fit === 'contain' ? 'contain' : 'cover',
    filter,
    opacity: Math.round(clampNumber(obj.opacity, 0.15, 1, 0.9) * 100) / 100,
    caption: typeof obj.caption === 'string' ? obj.caption.slice(0, 120) : '',
    ...(pins ? { pins } : {}),
  };
}

function sanitizeBlock(raw: unknown, fallbackId: string): ContentBlock | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const id = typeof obj.id === 'string' && obj.id.trim() ? obj.id.slice(0, 64) : fallbackId;
  const type = obj.type;

  if (type === 'heading') {
    return {
      id,
      type: 'heading',
      text: typeof obj.text === 'string' ? obj.text.slice(0, 140) : 'SECTION',
      subtitle: typeof obj.subtitle === 'string' ? obj.subtitle.slice(0, 140) : '',
      variant: obj.variant === 'underline' ? 'underline' : 'banner',
    };
  }
  if (type === 'body') {
    return {
      id,
      type: 'body',
      text: typeof obj.text === 'string' ? obj.text.slice(0, 4000) : '',
    };
  }
  if (type === 'roll-table') {
    const die = VALID_DICE.includes(obj.die as (typeof VALID_DICE)[number])
      ? (obj.die as (typeof VALID_DICE)[number])
      : 'd6';
    const rawRows = Array.isArray(obj.rows) ? obj.rows : [];
    const rows = rawRows
      .filter((r): r is Record<string, unknown> => Boolean(r && typeof r === 'object'))
      .slice(0, MAX_ROLL_TABLE_ROWS)
      .map((r, i) => ({
        roll: typeof r.roll === 'string' ? r.roll.slice(0, 16) : String(i + 1),
        result: typeof r.result === 'string' ? r.result.slice(0, 300) : '',
      }));
    return {
      id,
      type: 'roll-table',
      title: typeof obj.title === 'string' ? obj.title.slice(0, 100) : 'ROLL TABLE',
      die,
      rows: rows.length > 0 ? rows : [{ roll: '1', result: 'Empty entry' }],
    };
  }
  if (type === 'statblock') {
    const customStats = Array.isArray(obj.customStats)
      ? obj.customStats
          .filter((s): s is Record<string, unknown> => Boolean(s && typeof s === 'object'))
          .slice(0, 6)
          .map((s) => ({
            label: typeof s.label === 'string' ? s.label.slice(0, 16) : 'STAT',
            value: typeof s.value === 'string' ? s.value.slice(0, 32) : '-',
          }))
      : undefined;
    const hasValidCustom = customStats && customStats.length >= 2;
    return {
      id,
      type: 'statblock',
      name: typeof obj.name === 'string' ? obj.name.slice(0, 100) : 'CREATURE',
      role: typeof obj.role === 'string' ? obj.role.slice(0, 100) : 'ADVERSARY',
      hp: typeof obj.hp === 'string' ? obj.hp.slice(0, 24) : '10',
      ac: typeof obj.ac === 'string' ? obj.ac.slice(0, 24) : '12',
      attack: typeof obj.attack === 'string' ? obj.attack.slice(0, 48) : 'Strike d6',
      morale: typeof obj.morale === 'string' ? obj.morale.slice(0, 24) : '8',
      abilities: typeof obj.abilities === 'string' ? obj.abilities.slice(0, 800) : '',
      ...(hasValidCustom ? { customStats } : {}),
    };
  }
  if (type === 'tracker') {
    const kind = VALID_TRACKERS.includes(obj.kind as (typeof VALID_TRACKERS)[number])
      ? (obj.kind as (typeof VALID_TRACKERS)[number])
      : 'checkboxes';
    const rawTotal = Math.round(clampNumber(obj.total, 2, 16, 6));
    const total =
      kind === 'clock'
        ? rawTotal <= 4
          ? 4
          : rawTotal <= 6
            ? 6
            : 8
        : rawTotal;
    const filled = Math.round(clampNumber(obj.filled, 0, total, 0));
    const labels = Array.isArray(obj.labels)
      ? obj.labels.filter((l): l is string => typeof l === 'string').slice(0, 16).map((s) => s.slice(0, 40))
      : undefined;
    return {
      id,
      type: 'tracker',
      title: typeof obj.title === 'string' ? obj.title.slice(0, 100) : 'TRACKER',
      kind,
      total,
      filled,
      labels,
    };
  }
  if (type === 'art') {
    const preset = VALID_ART_PRESETS.includes(
      obj.proceduralPreset as (typeof VALID_ART_PRESETS)[number],
    )
      ? (obj.proceduralPreset as (typeof VALID_ART_PRESETS)[number])
      : 'dungeon-map';
    const filter = VALID_FILTERS.includes(obj.filter as (typeof VALID_FILTERS)[number])
      ? (obj.filter as (typeof VALID_FILTERS)[number])
      : 'original';
    const rawDataUrl = obj.imageDataUrl;
    const safeDataUrl = isSafeImageDataUrl(rawDataUrl)
      ? normalizeSvgDataUrlIfNeeded(rawDataUrl)
      : null;
    const pins = sanitizeMapPins(obj.pins);
    return {
      id,
      type: 'art',
      caption: typeof obj.caption === 'string' ? obj.caption.slice(0, 120) : '',
      proceduralPreset: preset,
      imageDataUrl: safeDataUrl,
      fit: obj.fit === 'contain' ? 'contain' : 'cover',
      zoom: clampNumber(obj.zoom, 0.5, 3, 1),
      panX: clampNumber(obj.panX, -100, 100, 0),
      panY: clampNumber(obj.panY, -100, 100, 0),
      height: Math.round(clampNumber(obj.height, 80, 320, 170)),
      filter,
      ...(pins ? { pins } : {}),
    };
  }
  if (type === 'callout') {
    const variant = VALID_CALLOUT_VARIANTS.includes(obj.variant as CalloutVariant)
      ? (obj.variant as CalloutVariant)
      : 'read-aloud';
    return {
      id,
      type: 'callout',
      title: typeof obj.title === 'string' ? obj.title.slice(0, 100) : 'READ ALOUD',
      text: typeof obj.text === 'string' ? obj.text.slice(0, 2000) : '',
      variant,
    };
  }
  if (type === 'divider') {
    const divStyle = VALID_DIVIDER_STYLES.includes(obj.style as DividerStyle)
      ? (obj.style as DividerStyle)
      : 'solid';
    return {
      id,
      type: 'divider',
      label: typeof obj.label === 'string' ? obj.label.slice(0, 40) : '',
      style: divStyle,
      height: Math.round(clampNumber(obj.height, 8, 48, 16)),
    };
  }
  return null;
}

export function validateAndSanitizeProject(
  raw: unknown,
): ProjectValidationResult | ProjectValidationError {
  if (!raw || typeof raw !== 'object') {
    return { ok: false, error: 'Project file must be a JSON object.' };
  }
  const obj = raw as Record<string, unknown>;
  if (typeof obj.title !== 'string' || !obj.title.trim()) {
    return { ok: false, error: 'Missing required string field: title.' };
  }
  if (!Array.isArray(obj.panels) || obj.panels.length < 2) {
    return { ok: false, error: 'Project must contain a valid panels array (at least 2 panels).' };
  }

  const format: PaperFormatId = VALID_FORMATS.includes(obj.format as PaperFormatId)
    ? (obj.format as PaperFormatId)
    : 'trifold-a4';

  const foldType: FoldType = VALID_FOLDS.includes(obj.foldType as FoldType)
    ? (obj.foldType as FoldType)
    : 'c-fold';

  const rawStyle = (obj.style && typeof obj.style === 'object'
    ? obj.style
    : {}) as Record<string, unknown>;

  const themeId: ZineThemeId = VALID_THEMES.includes(rawStyle.themeId as ZineThemeId)
    ? (rawStyle.themeId as ZineThemeId)
    : 'zine-yellow';
  const themePreset = ZINE_THEMES[themeId];

  const fontScaleVal =
    typeof rawStyle.fontScale === 'number' && Number.isFinite(rawStyle.fontScale)
      ? Math.round(clampNumber(rawStyle.fontScale, 0.8, 1.25, 1) * 100) / 100
      : undefined;
  const customFontIdVal =
    typeof rawStyle.customFontId === 'string' && rawStyle.customFontId.trim()
      ? rawStyle.customFontId.trim().slice(0, 64)
      : undefined;

  const style: ZineStyle = {
    themeId,
    paperColor: sanitizeHexColor(rawStyle.paperColor, themePreset.paperColor),
    inkColor: sanitizeHexColor(rawStyle.inkColor, themePreset.inkColor),
    accentColor: sanitizeHexColor(rawStyle.accentColor, themePreset.accentColor),
    surfaceColor: sanitizeHexColor(rawStyle.surfaceColor, themePreset.surfaceColor),
    fontFamily: VALID_FONTS.includes(rawStyle.fontFamily as DocumentFontId)
      ? (rawStyle.fontFamily as DocumentFontId)
      : themePreset.defaultFont,
    panelPadding: Math.round(clampNumber(rawStyle.panelPadding, 12, 34, 20)),
    borderWeight: Math.round(clampNumber(rawStyle.borderWeight, 1, 4, 2)),
    lowInk: Boolean(rawStyle.lowInk),
    ...(fontScaleVal !== undefined && fontScaleVal !== 1 ? { fontScale: fontScaleVal } : {}),
    ...(customFontIdVal ? { customFontId: customFontIdVal } : {}),
  };

  // Build canonical 6-panel array so switching between formats never loses panels
  const panelById = new Map<PanelId, PanelData>();
  for (const item of obj.panels) {
    if (!item || typeof item !== 'object') continue;
    const pObj = item as Record<string, unknown>;
    const pid = pObj.id as PanelId;
    if (!LOGICAL_TRIFOLD_ORDER.includes(pid)) continue;
    const rawBlocks = Array.isArray(pObj.blocks) ? pObj.blocks.slice(0, MAX_BLOCKS_PER_PANEL) : [];
    const blocks: ContentBlock[] = [];
    const seenBlockIds = new Set<string>();
    rawBlocks.forEach((b, idx) => {
      const sanitized = sanitizeBlock(b, `${pid.toLowerCase()}-blk-${idx + 1}`);
      if (sanitized) {
        let uniqueId = sanitized.id;
        if (seenBlockIds.has(uniqueId)) {
          let suffix = 2;
          while (true) {
            const suffixStr = `-${suffix}`;
            const candidate = `${sanitized.id.slice(0, 64 - suffixStr.length)}${suffixStr}`;
            if (!seenBlockIds.has(candidate)) {
              uniqueId = candidate;
              break;
            }
            suffix++;
          }
        }
        seenBlockIds.add(uniqueId);
        blocks.push(uniqueId === sanitized.id ? sanitized : { ...sanitized, id: uniqueId });
      }
    });
    const safeBgColor =
      typeof pObj.bgColor === 'string' && HEX_COLOR_RE.test(pObj.bgColor.trim())
        ? pObj.bgColor.trim().toUpperCase()
        : undefined;
    const safeInkColor =
      typeof pObj.inkColor === 'string' && HEX_COLOR_RE.test(pObj.inkColor.trim())
        ? pObj.inkColor.trim().toUpperCase()
        : undefined;
    const safeBgImg = isSafeImageDataUrl(pObj.bgImageDataUrl)
      ? normalizeSvgDataUrlIfNeeded(pObj.bgImageDataUrl)
      : undefined;
    const safeBgOpacity =
      typeof pObj.bgImageOpacity === 'number' && Number.isFinite(pObj.bgImageOpacity)
        ? Math.round(clampNumber(pObj.bgImageOpacity, 0.1, 1, 0.35) * 100) / 100
        : undefined;
    panelById.set(pid, {
      id: pid,
      label: typeof pObj.label === 'string' ? pObj.label.slice(0, 60) : PANEL_METADATA[pid].readingLabel,
      title: typeof pObj.title === 'string' ? pObj.title.slice(0, 90) : PANEL_METADATA[pid].readingLabel,
      showHeaderBanner: typeof pObj.showHeaderBanner === 'boolean' ? pObj.showHeaderBanner : pid !== 'P1',
      blocks,
      ...(safeBgColor ? { bgColor: safeBgColor } : {}),
      ...(safeInkColor ? { inkColor: safeInkColor } : {}),
      ...(safeBgImg ? { bgImageDataUrl: safeBgImg } : {}),
      ...(safeBgOpacity !== undefined ? { bgImageOpacity: safeBgOpacity } : {}),
    });
  }

  const panels: PanelData[] = LOGICAL_TRIFOLD_ORDER.map(
    (pid) => panelById.get(pid) ?? createEmptyPanel(pid),
  );

  if (panelById.size < 2) {
    return {
      ok: false,
      error: 'Project must contain at least 2 valid panels with IDs P1–P6.',
    };
  }

  const spreadArt = normalizeSpreadArtForFormat(sanitizeSpreadArt(obj.spreadArt), format);

  return {
    ok: true,
    project: {
      version: '0.1',
      id: typeof obj.id === 'string' && obj.id.trim() ? obj.id.slice(0, 64) : `proj-${Date.now()}`,
      title: obj.title.trim().slice(0, 120),
      subtitle: typeof obj.subtitle === 'string' ? obj.subtitle.slice(0, 160) : '',
      author: typeof obj.author === 'string' ? obj.author.slice(0, 80) : 'Indie Creator',
      format,
      foldType,
      style,
      panels,
      ...(spreadArt ? { spreadArt } : {}),
      updatedAt:
        typeof obj.updatedAt === 'string' &&
        obj.updatedAt.length <= 64 &&
        Number.isFinite(Date.parse(obj.updatedAt))
          ? obj.updatedAt
          : new Date().toISOString(),
    },
  };
}
