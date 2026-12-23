export type PaperFormatId =
  | 'trifold-a4'
  | 'trifold-letter'
  | 'onepage-a4'
  | 'onepage-letter'
  | 'onepage-portrait-a4'
  | 'onepage-portrait-letter'
  | 'bifold-a4'
  | 'bifold-letter';

export type PaperLayoutKind = 'trifold' | 'onepage' | 'onepage-portrait' | 'bifold';

export type FoldType = 'c-fold' | 'z-fold';

export type StageMode = '2d' | '3d';

export type View2DMode = 'spread' | 'single';

export type InspectorTab = 'content' | 'art' | 'style';

export type DocumentFontId = 'space-mono' | 'crimson-pro' | 'dm-sans';

export type ZineThemeId =
  | 'zine-yellow'
  | 'osr-ink'
  | 'orbital-terminal'
  | 'risograph-punk'
  | 'parchment-crawl';

export type HeadingVariant = 'banner' | 'underline';

export type DieType = 'd4' | 'd6' | 'd8' | 'd10' | 'd12' | 'd20';

export type TrackerKind = 'checkboxes' | 'pips' | 'clock';

export type ProceduralArtPreset =
  | 'dungeon-map'
  | 'hex-grid'
  | 'scifi-blueprint'
  | 'iso-tower';

export type ImageFitMode = 'cover' | 'contain';

export type ZineImageFilter =
  | 'original'
  | 'bw-contrast'
  | 'risograph'
  | 'dither-1bit';

export type BlockType =
  | 'heading'
  | 'body'
  | 'roll-table'
  | 'statblock'
  | 'tracker'
  | 'art'
  | 'callout'
  | 'divider';

export interface BaseBlock {
  id: string;
  type: BlockType;
}

export interface HeadingBlock extends BaseBlock {
  type: 'heading';
  text: string;
  subtitle?: string;
  variant: HeadingVariant;
}

export interface BodyBlock extends BaseBlock {
  type: 'body';
  text: string;
}

export interface RollTableRow {
  roll: string;
  result: string;
}

export interface RollTableBlock extends BaseBlock {
  type: 'roll-table';
  title: string;
  die: DieType;
  rows: RollTableRow[];
}

export interface StatblockField {
  label: string;
  value: string;
}

export interface StatblockBlock extends BaseBlock {
  type: 'statblock';
  name: string;
  role: string;
  hp: string;
  ac: string;
  attack: string;
  morale: string;
  abilities: string;
  customStats?: StatblockField[];
}

export interface TrackerBlock extends BaseBlock {
  type: 'tracker';
  title: string;
  kind: TrackerKind;
  total: number;
  filled: number;
  labels?: string[];
}

export interface MapPin {
  id: string;
  label: string;
  x: number; // 0..100 (% inside artwork box)
  y: number; // 0..100 (% inside artwork box)
}

export interface ArtBlock extends BaseBlock {
  type: 'art';
  caption: string;
  proceduralPreset: ProceduralArtPreset;
  imageDataUrl: string | null;
  fit: ImageFitMode;
  zoom: number;
  panX: number;
  panY: number;
  height: number; // In canonical panel units (80..320)
  filter: ZineImageFilter;
  pins?: MapPin[];
}

export type CalloutVariant = 'read-aloud' | 'warning' | 'gm-note';

export interface CalloutBlock extends BaseBlock {
  type: 'callout';
  title: string;
  text: string;
  variant: CalloutVariant;
}

export type DividerStyle = 'solid' | 'dashed' | 'double' | 'spacer';

export interface DividerBlock extends BaseBlock {
  type: 'divider';
  label?: string;
  style: DividerStyle;
  height: number; // 8..48 canonical units
}

export type ContentBlock =
  | HeadingBlock
  | BodyBlock
  | RollTableBlock
  | StatblockBlock
  | TrackerBlock
  | ArtBlock
  | CalloutBlock
  | DividerBlock;

export type PanelId = 'P1' | 'P2' | 'P3' | 'P4' | 'P5' | 'P6';

export interface PanelData {
  id: PanelId;
  label: string;
  title: string;
  showHeaderBanner: boolean;
  blocks: ContentBlock[];
  bgColor?: string;
  inkColor?: string;
  bgImageDataUrl?: string | null;
  bgImageOpacity?: number;
}

export interface ZineStyle {
  themeId: ZineThemeId;
  paperColor: string;
  inkColor: string;
  accentColor: string;
  surfaceColor: string;
  fontFamily: DocumentFontId;
  panelPadding: number; // Canonical units (12..34)
  borderWeight: number; // Canonical units (1..4)
  lowInk: boolean;
  fontScale?: number; // 0.8..1.25 (default 1)
  customFontId?: string;
}

export interface SpreadArtOverlay {
  enabled: boolean;
  side: 'inside' | 'outside' | 'onepage';
  startCol: 0 | 1;
  colSpan: 2 | 3;
  yPercent: number; // 0..75
  heightPercent: number; // 20..100
  imageDataUrl: string | null;
  proceduralPreset: ProceduralArtPreset;
  fit: ImageFitMode;
  filter: ZineImageFilter;
  opacity: number; // 0.15..1
  caption: string;
  pins?: MapPin[];
}

export interface PamphletProject {
  version: '0.1';
  id: string;
  title: string;
  subtitle: string;
  author: string;
  format: PaperFormatId;
  foldType: FoldType;
  style: ZineStyle;
  panels: PanelData[];
  spreadArt?: SpreadArtOverlay;
  updatedAt: string;
}

export interface PaperFormatSpec {
  id: PaperFormatId;
  label: string;
  shortLabel: string;
  layoutKind: PaperLayoutKind;
  isTrifold: boolean;
  isDuplex: boolean;
  sheetCols: 2 | 3;
  sheetWidthMm: number;
  sheetHeightMm: number;
  panelCount: number;
  sheetWidthPx300: number;
  sheetHeightPx300: number;
  panelWidthMm: number;
  panelHeightMm: number;
  panelWidthPx300: number;
  panelHeightPx300: number;
}

export interface VisualGuideOptions {
  showFoldLines: boolean;
  showGuides: boolean;
  lowInkOverride?: boolean;
}

export interface SavedSlotSummary {
  slotId: string;
  title: string;
  format: PaperFormatId;
  savedAt: string;
}
