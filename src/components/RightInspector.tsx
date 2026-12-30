import { useEffect, useRef, useState } from 'react';
import { Dices, Image as ImageIcon, MapPin as MapPinIcon, Plus, Trash2, Upload } from 'lucide-react';
import {
  MAX_CUSTOM_FONTS,
  validateCustomFontFile,
  type CustomFontEntry,
} from '../core/customFonts';
import {
  MAX_CUSTOM_ICONS,
  sanitizeCustomIconKey,
  type CustomIconEntry,
} from '../core/customIcons';
import { rollOnTable, type TableRollOutcome } from '../core/diceRoller';
import {
  createBlockId,
  FONT_PAIRINGS,
  getPanelPrintPosition,
  getPanelReadingLabel,
  MAX_MAP_PINS,
  MAX_ROLL_TABLE_ROWS,
  PAPER_FORMATS,
  STATBLOCK_SYSTEM_PRESETS,
  ZINE_THEMES,
} from '../core/presets';
import { RPG_TOKENS } from '../core/proceduralArt';
import {
  diagnoseUnsafeSvgDataUrl,
  isAllowedImageUploadFile,
  isSafeImageDataUrl,
  MAX_IMAGE_FILE_BYTES,
  normalizeDataUrlMimeFromFilename,
  normalizeSvgDataUrlIfNeeded,
} from '../core/svgUtils';
import type {
  ArtBlock,
  CalloutVariant,
  ContentBlock,
  DieType,
  DividerStyle,
  DocumentFontId,
  ImageFitMode,
  InspectorTab,
  MapPin,
  PamphletProject,
  PanelData,
  PanelId,
  ProceduralArtPreset,
  SpreadArtOverlay,
  TrackerKind,
  ZineImageFilter,
  ZineStyle,
  ZineThemeId,
} from '../core/types';

interface RightInspectorProps {
  project: PamphletProject;
  panel: PanelData;
  selectedBlockId: string | null;
  activeTab: InspectorTab;
  customIcons: CustomIconEntry[];
  customFonts: CustomFontEntry[];
  onChangeTab: (tab: InspectorTab) => void;
  onSelectBlock: (blockId: string) => void;
  onUpdatePanel: (
    patch: Partial<PanelData>,
    coalesceKey?: string,
    panelIdOverride?: PanelId,
  ) => void;
  onUpdateBlock: (
    blockId: string,
    updater: (block: ContentBlock) => ContentBlock,
    coalesceKey?: string,
    panelIdOverride?: PanelId,
  ) => void;
  onUpdateSpreadArt: (
    spreadArt:
      | SpreadArtOverlay
      | undefined
      | ((prev: SpreadArtOverlay | undefined) => SpreadArtOverlay | undefined),
    coalesceKey?: string,
  ) => void;
  onAddArtBlock: () => void;
  onAddCustomIcon: (key: string, dataUrl: string) => void;
  onRemoveCustomIcon: (key: string) => void;
  onAddCustomFont: (filename: string, dataUrl: string) => void;
  onRemoveCustomFont: (fontId: string) => void;
  onUpdateStyle: (patch: Partial<ZineStyle>, coalesceKey?: string) => void;
  onApplyTheme: (themeId: ZineThemeId) => void;
  onUpdateProjectMeta: (
    patch: Partial<Pick<PamphletProject, 'title' | 'subtitle' | 'author'>>,
    coalesceKey?: string,
  ) => void;
  onNotify: (message: string) => void;
  className?: string;
}

const DIE_OPTIONS: DieType[] = ['d4', 'd6', 'd8', 'd10', 'd12', 'd20'];

const PROCEDURAL_PRESETS: { id: ProceduralArtPreset; label: string }[] = [
  { id: 'dungeon-map', label: 'Dungeon Rooms Map' },
  { id: 'hex-grid', label: 'Hex Wilderness Grid' },
  { id: 'scifi-blueprint', label: 'Sci-Fi Ship Blueprint' },
  { id: 'iso-tower', label: 'Isometric Tower' },
];

const FILTER_OPTIONS: { id: ZineImageFilter; label: string }[] = [
  { id: 'original', label: 'Original' },
  { id: 'bw-contrast', label: 'High-Contrast B&W' },
  { id: 'risograph', label: 'Risograph Ink Tint' },
  { id: 'dither-1bit', label: '1-Bit Stipple/Dither' },
];

const THEME_IDS: ZineThemeId[] = [
  'zine-yellow',
  'osr-ink',
  'orbital-terminal',
  'risograph-punk',
  'parchment-crawl',
];

const FONT_IDS: DocumentFontId[] = ['space-mono', 'crimson-pro', 'dm-sans'];

export function RightInspector({
  project,
  panel,
  selectedBlockId,
  activeTab,
  customIcons,
  customFonts,
  onChangeTab,
  onSelectBlock,
  onUpdatePanel,
  onUpdateBlock,
  onUpdateSpreadArt,
  onAddArtBlock,
  onAddCustomIcon,
  onRemoveCustomIcon,
  onAddCustomFont,
  onRemoveCustomFont,
  onUpdateStyle,
  onApplyTheme,
  onUpdateProjectMeta,
  onNotify,
  className = '',
}: RightInspectorProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const bgFileInputRef = useRef<HTMLInputElement | null>(null);
  const spreadFileInputRef = useRef<HTMLInputElement | null>(null);
  const iconFileInputRef = useRef<HTMLInputElement | null>(null);
  const fontFileInputRef = useRef<HTMLInputElement | null>(null);
  const tabBtnRefs = useRef<Partial<Record<InspectorTab, HTMLButtonElement | null>>>({});
  const [customIconKeyInput, setCustomIconKeyInput] = useState('TORCH');
  const [lastRollResult, setLastRollResult] = useState<TableRollOutcome | null>(null);

  const selectedBlock =
    panel.blocks.find((b) => b.id === selectedBlockId) ?? panel.blocks[0] ?? null;

  const rollTableResetKey =
    selectedBlock?.type === 'roll-table'
      ? `${selectedBlock.die}:${selectedBlock.rows.length}:${selectedBlock.rows.map((r) => `${r.roll}|${r.result}`).join('\n')}`
      : '';

  useEffect(() => {
    setLastRollResult(null);
  }, [selectedBlockId, panel.id, rollTableResetKey]);

  const [trackerTotalDraft, setTrackerTotalDraft] = useState('6');
  const trackerBlockId = selectedBlock?.type === 'tracker' ? selectedBlock.id : null;
  const trackerBlockTotal = selectedBlock?.type === 'tracker' ? selectedBlock.total : null;
  useEffect(() => {
    if (trackerBlockTotal !== null) {
      setTrackerTotalDraft(String(trackerBlockTotal));
    }
  }, [trackerBlockId, trackerBlockTotal]);

  const artBlocks = panel.blocks.filter((b): b is ArtBlock => b.type === 'art');
  const activeArtBlock: ArtBlock | null =
    selectedBlock?.type === 'art' ? selectedBlock : artBlocks[0] ?? null;

  const handleUploadImage = (file: File, targetArtId: string) => {
    if (!isAllowedImageUploadFile(file)) {
      onNotify('Unsupported file type. Upload PNG, JPG, WebP, GIF, AVIF, BMP, or safe SVG.');
      return;
    }
    if (file.size > MAX_IMAGE_FILE_BYTES) {
      onNotify('Image exceeds 4 MB offline limit. Resize or optimize before uploading.');
      return;
    }
    const targetPanelId = panel.id;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result !== 'string') return;
      const rawUrl = normalizeDataUrlMimeFromFilename(reader.result, file.name);
      const unsafeReason = diagnoseUnsafeSvgDataUrl(rawUrl);
      if (unsafeReason) {
        onNotify(unsafeReason);
        return;
      }
      if (!isSafeImageDataUrl(rawUrl)) {
        onNotify('Image failed offline data-URL safety validation.');
        return;
      }
      const safeUrl = normalizeSvgDataUrlIfNeeded(rawUrl, 1200);
      onUpdateBlock(
        targetArtId,
        (blk) => (blk.type === 'art' ? { ...blk, imageDataUrl: safeUrl } : blk),
        undefined,
        targetPanelId,
      );
      onNotify(`Loaded artwork: ${file.name}`);
    };
    reader.onerror = () => {
      onNotify(`Could not read "${file.name}" from disk.`);
    };
    reader.readAsDataURL(file);
  };

  const handleUploadCustomIcon = (file: File) => {
    if (!isAllowedImageUploadFile(file)) {
      onNotify('Icon must be PNG, JPG, WebP, GIF, AVIF, BMP, or safe SVG.');
      return;
    }
    if (file.size > 512 * 1024) {
      onNotify('Custom icon file must be <= 512 KB.');
      return;
    }
    const key = sanitizeCustomIconKey(customIconKeyInput);
    if (key.length < 2) {
      onNotify('Enter an icon key (2–12 letters/digits, e.g. TORCH) first.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result !== 'string') return;
      const rawUrl = normalizeDataUrlMimeFromFilename(reader.result, file.name);
      const unsafeReason = diagnoseUnsafeSvgDataUrl(rawUrl);
      if (unsafeReason) {
        onNotify(unsafeReason);
        return;
      }
      if (!isSafeImageDataUrl(rawUrl)) {
        onNotify('Icon image failed offline safety validation.');
        return;
      }
      const safeUrl = normalizeSvgDataUrlIfNeeded(rawUrl, 128);
      onAddCustomIcon(key, safeUrl);
    };
    reader.onerror = () => {
      onNotify(`Could not read icon "${file.name}".`);
    };
    reader.readAsDataURL(file);
  };

  const handleUploadSafeImageAndRun = (
    file: File,
    onLoaded: (safeUrl: string) => void,
    successMsg: string,
  ) => {
    if (!isAllowedImageUploadFile(file)) {
      onNotify('Unsupported file type. Upload PNG, JPG, WebP, GIF, AVIF, BMP, or safe SVG.');
      return;
    }
    if (file.size > MAX_IMAGE_FILE_BYTES) {
      onNotify('Image exceeds 4 MB offline limit. Resize or optimize before uploading.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result !== 'string') return;
      const rawUrl = normalizeDataUrlMimeFromFilename(reader.result, file.name);
      const unsafeReason = diagnoseUnsafeSvgDataUrl(rawUrl);
      if (unsafeReason) {
        onNotify(unsafeReason);
        return;
      }
      if (!isSafeImageDataUrl(rawUrl)) {
        onNotify('Image failed offline data-URL safety validation.');
        return;
      }
      const safeUrl = normalizeSvgDataUrlIfNeeded(rawUrl, 1200);
      onLoaded(safeUrl);
      onNotify(successMsg);
    };
    reader.onerror = () => onNotify(`Could not read "${file.name}" from disk.`);
    reader.readAsDataURL(file);
  };

  const handleUploadCustomFont = (file: File) => {
    const check = validateCustomFontFile(file);
    if (!check.ok) {
      onNotify(check.error);
      return;
    }
    if (customFonts.length >= MAX_CUSTOM_FONTS) {
      onNotify(`Maximum ${MAX_CUSTOM_FONTS} custom fonts reached. Delete one first.`);
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result !== 'string') return;
      onAddCustomFont(file.name, reader.result);
    };
    reader.onerror = () => onNotify(`Could not read font "${file.name}".`);
    reader.readAsDataURL(file);
  };

  const spec = PAPER_FORMATS[project.format];
  const spreadArt: SpreadArtOverlay = project.spreadArt ?? {
    enabled: false,
    side: spec.isDuplex ? 'inside' : 'onepage',
    startCol: 0,
    colSpan: spec.sheetCols === 2 ? 2 : 3,
    yPercent: 45,
    heightPercent: 48,
    imageDataUrl: null,
    proceduralPreset: 'dungeon-map',
    fit: 'cover',
    filter: 'original',
    opacity: 0.9,
    caption: 'PANORAMIC SPREAD MAP',
  };

  const tabOrder: InspectorTab[] = ['content', 'art', 'style'];
  const handleTabKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>, idx: number) => {
    let nextTab: InspectorTab | null = null;
    if (e.key === 'ArrowRight') {
      nextTab = tabOrder[(idx + 1) % tabOrder.length];
    } else if (e.key === 'ArrowLeft') {
      nextTab = tabOrder[(idx - 1 + tabOrder.length) % tabOrder.length];
    } else if (e.key === 'Home') {
      nextTab = tabOrder[0];
    } else if (e.key === 'End') {
      nextTab = tabOrder[tabOrder.length - 1];
    }
    if (nextTab) {
      e.preventDefault();
      onChangeTab(nextTab);
      tabBtnRefs.current[nextTab]?.focus();
    }
  };

  return (
    <aside
      aria-label="Panel Inspector"
      className={`w-full lg:w-[340px] shrink-0 bg-white border-t-4 lg:border-t-0 lg:border-l-4 border-black flex flex-col overflow-hidden ${className}`}
    >
      {/* Inspector Tab Bar */}
      <div
        role="tablist"
        aria-label="Inspector Sections"
        className="grid grid-cols-3 border-b-4 border-black shrink-0"
      >
        {(
          [
            { id: 'content', label: 'CONTENT' },
            { id: 'art', label: 'ART & MAP' },
            { id: 'style', label: 'STYLE' },
          ] as { id: InspectorTab; label: string }[]
        ).map((tab, idx) => {
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              ref={(el) => {
                tabBtnRefs.current[tab.id] = el;
              }}
              id={`inspector-tab-${tab.id}`}
              type="button"
              role="tab"
              aria-selected={isActive}
              aria-controls={`inspector-panel-${tab.id}`}
              tabIndex={isActive ? 0 : -1}
              onClick={() => onChangeTab(tab.id)}
              onKeyDown={(e) => handleTabKeyDown(e, idx)}
              className={`inset-focus py-2.5 text-[11px] font-bold tracking-wider cursor-pointer whitespace-nowrap ${
                idx < 2 ? 'border-r-2 border-black' : ''
              } ${
                isActive
                  ? 'bg-[#FFE600] text-black'
                  : 'bg-white text-black hover:bg-[#FFF6B3]'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Scrollable Tab Body */}
      <div
        id={`inspector-panel-${activeTab}`}
        role="tabpanel"
        tabIndex={0}
        aria-labelledby={`inspector-tab-${activeTab}`}
        className="flex-1 overflow-y-auto p-3 space-y-4 inset-focus"
      >
        {/* ================= CONTENT TAB ================= */}
        {activeTab === 'content' && (
          <>
            {/* Panel Header Controls */}
            <div className="border-2 border-black bg-[#FFF6B3] p-2.5 brutal-shadow-sm space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-bold bg-black text-[#FFE600] px-1.5 py-0.5">
                  {getPanelReadingLabel(panel.id, project.format).toUpperCase()}
                </span>
                <span className="text-[10px] font-bold">
                  {getPanelPrintPosition(panel.id, project.format)}
                </span>
              </div>

              <div>
                <label
                  htmlFor="panel-title-input"
                  className="block text-[10px] font-bold mb-1"
                >
                  PANEL BANNER TITLE
                </label>
                <input
                  id="panel-title-input"
                  type="text"
                  maxLength={90}
                  value={panel.title}
                  onChange={(e) => onUpdatePanel({ title: e.target.value }, `panel:${panel.id}:title`)}
                  className="w-full border-2 border-black bg-white px-2 py-1 text-xs font-bold"
                />
              </div>

              <label className="flex items-center gap-2 text-[11px] font-bold cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={panel.showHeaderBanner}
                  onChange={(e) =>
                    onUpdatePanel({ showHeaderBanner: e.target.checked })
                  }
                  className="w-4 h-4 accent-black"
                />
                SHOW PANEL HEADER BANNER
              </label>

              {/* Per-Panel Background & Ink Override */}
              <div className="border-t-2 border-black pt-2 space-y-1.5">
                <span className="block text-[10px] font-bold tracking-wider">
                  PANEL SURFACE OVERRIDE (COVER / SPREAD)
                </span>
                <div className="grid grid-cols-2 gap-1.5">
                  <div className="border-2 border-black bg-white px-1.5 py-1 flex items-center justify-between gap-1">
                    <span className="text-[10px] font-bold">BG</span>
                    <div className="flex items-center gap-1">
                      <input
                        type="color"
                        aria-label={`Panel ${panel.id} background color`}
                        value={panel.bgColor ?? project.style.paperColor}
                        onChange={(e) =>
                          onUpdatePanel(
                            { bgColor: e.target.value.toUpperCase() },
                            `panel:${panel.id}:bgColor`,
                          )
                        }
                        className="w-6 h-4 border border-black bg-transparent cursor-pointer"
                      />
                      {panel.bgColor && (
                        <button
                          type="button"
                          onClick={() => onUpdatePanel({ bgColor: undefined })}
                          className="min-w-[24px] min-h-[24px] flex items-center justify-center border border-black bg-[#FFE600] px-1 text-[10px] font-bold cursor-pointer"
                          title="Reset panel background to theme default"
                        >
                          RST
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="border-2 border-black bg-white px-1.5 py-1 flex items-center justify-between gap-1">
                    <span className="text-[10px] font-bold">INK</span>
                    <div className="flex items-center gap-1">
                      <input
                        type="color"
                        aria-label={`Panel ${panel.id} ink color`}
                        value={panel.inkColor ?? project.style.inkColor}
                        onChange={(e) =>
                          onUpdatePanel(
                            { inkColor: e.target.value.toUpperCase() },
                            `panel:${panel.id}:inkColor`,
                          )
                        }
                        className="w-6 h-4 border border-black bg-transparent cursor-pointer"
                      />
                      {panel.inkColor && (
                        <button
                          type="button"
                          onClick={() => onUpdatePanel({ inkColor: undefined })}
                          className="min-w-[24px] min-h-[24px] flex items-center justify-center border border-black bg-[#FFE600] px-1 text-[10px] font-bold cursor-pointer"
                          title="Reset panel ink to auto-contrast"
                        >
                          RST
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-1.5">
                  <input
                    ref={bgFileInputRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/gif,image/avif,image/bmp,image/svg+xml,.bmp,.svg"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) {
                        const targetPanelId = panel.id;
                        const fallbackOpacity = panel.bgImageOpacity ?? 0.35;
                        handleUploadSafeImageAndRun(
                          f,
                          (safeUrl) =>
                            onUpdatePanel(
                              {
                                bgImageDataUrl: safeUrl,
                                bgImageOpacity: fallbackOpacity,
                              },
                              undefined,
                              targetPanelId,
                            ),
                          `Set ${targetPanelId} background artwork`,
                        );
                      }
                      e.target.value = '';
                    }}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => bgFileInputRef.current?.click()}
                    className="brutal-btn flex-1 bg-white hover:bg-[#FFE600] px-2 py-1 text-[10px] font-bold inline-flex items-center justify-center gap-1"
                  >
                    <Upload className="w-3 h-3" aria-hidden="true" />
                    {panel.bgImageDataUrl ? 'CHANGE BG IMAGE' : 'FULL-BLEED BG IMAGE'}
                  </button>
                  {panel.bgImageDataUrl && (
                    <button
                      type="button"
                      onClick={() => onUpdatePanel({ bgImageDataUrl: null })}
                      className="brutal-btn bg-white hover:bg-[#FF2E93] px-2 py-1 text-[10px] font-bold"
                    >
                      CLEAR
                    </button>
                  )}
                </div>

                {panel.bgImageDataUrl && (
                  <div>
                    <div className="flex justify-between text-[10px] font-bold mb-0.5">
                      <label htmlFor="panel-bg-opacity">BG IMAGE OPACITY</label>
                      <span className="tabular-nums">
                        {Math.round((panel.bgImageOpacity ?? 0.35) * 100)}%
                      </span>
                    </div>
                    <input
                      id="panel-bg-opacity"
                      type="range"
                      min={10}
                      max={100}
                      step={5}
                      value={Math.round((panel.bgImageOpacity ?? 0.35) * 100)}
                      onChange={(e) =>
                        onUpdatePanel(
                          { bgImageOpacity: Number(e.target.value) / 100 },
                          `panel:${panel.id}:bgOp`,
                        )
                      }
                      className="brutal-range w-full"
                    />
                    {!activeArtBlock.imageDataUrl && (
                      <p className="text-[10px] mt-1 font-bold">
                        Upload an image above to enable zoom and pan.
                      </p>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* Block Editor */}
            {!selectedBlock ? (
              <div className="border-2 border-dashed border-black bg-white p-4 text-xs text-center">
                Select or add a block in <strong>[02] BLOCKS</strong> to edit it here.
              </div>
            ) : (
              <div className="border-2 border-black bg-white p-3 brutal-shadow space-y-3">
                <div className="flex items-center justify-between border-b-2 border-black pb-2">
                  <span className="text-[10px] font-bold bg-[#FFE600] border border-black px-1.5 py-0.5">
                    EDITING: {selectedBlock.type.toUpperCase()}
                  </span>
                  <span className="text-[10px] font-bold">
                    {panel.id} · #{panel.blocks.findIndex((b) => b.id === selectedBlock.id) + 1}
                  </span>
                </div>

                {/* HEADING EDITOR */}
                {selectedBlock.type === 'heading' && (
                  <div className="space-y-2.5">
                    <div>
                      <label htmlFor="blk-hdg-text" className="block text-[10px] font-bold mb-1">
                        HEADING TEXT
                      </label>
                      <input
                        id="blk-hdg-text"
                        type="text"
                        maxLength={140}
                        value={selectedBlock.text}
                        onChange={(e) =>
                          onUpdateBlock(
                            selectedBlock.id,
                            (b) => (b.type === 'heading' ? { ...b, text: e.target.value } : b),
                            `blk:${selectedBlock.id}:hdg-text`,
                          )
                        }
                        className="w-full border-2 border-black bg-white px-2 py-1.5 text-xs font-bold"
                      />
                    </div>
                    <div>
                      <label htmlFor="blk-hdg-sub" className="block text-[10px] font-bold mb-1">
                        SUBTITLE / KICKER (OPTIONAL)
                      </label>
                      <input
                        id="blk-hdg-sub"
                        type="text"
                        maxLength={140}
                        value={selectedBlock.subtitle ?? ''}
                        onChange={(e) =>
                          onUpdateBlock(
                            selectedBlock.id,
                            (b) => (b.type === 'heading' ? { ...b, subtitle: e.target.value } : b),
                            `blk:${selectedBlock.id}:hdg-sub`,
                          )
                        }
                        className="w-full border-2 border-black bg-white px-2 py-1 text-xs"
                      />
                    </div>
                    <div>
                      <span className="block text-[10px] font-bold mb-1">HEADING STYLE</span>
                      <div role="group" aria-label="Heading Style" className="grid grid-cols-2 gap-1.5">
                        {(['banner', 'underline'] as const).map((variant) => (
                          <button
                            key={variant}
                            type="button"
                            aria-pressed={selectedBlock.variant === variant}
                            onClick={() =>
                              onUpdateBlock(selectedBlock.id, (b) =>
                                b.type === 'heading' ? { ...b, variant } : b,
                              )
                            }
                            className={`brutal-btn py-1 text-[10px] font-bold ${
                              selectedBlock.variant === variant
                                ? 'bg-[#FF2E93] text-black bg-pink-focus'
                                : 'bg-white text-black'
                            }`}
                          >
                            {variant === 'banner' ? 'INVERTED BANNER' : 'HEAVY UNDERLINE'}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                )}

                {/* BODY TEXT EDITOR */}
                {selectedBlock.type === 'body' && (
                  <div className="space-y-2.5">
                    <div>
                      <label htmlFor="blk-body-text" className="block text-[10px] font-bold mb-1">
                        RICH ZINE TEXT (**bold**, *italic*, - bullets)
                      </label>
                      <textarea
                        id="blk-body-text"
                        rows={7}
                        maxLength={4000}
                        value={selectedBlock.text}
                        onChange={(e) =>
                          onUpdateBlock(
                            selectedBlock.id,
                            (b) => (b.type === 'body' ? { ...b, text: e.target.value } : b),
                            `blk:${selectedBlock.id}:body`,
                          )
                        }
                        className="w-full border-2 border-black bg-white p-2 text-xs leading-relaxed"
                      />
                    </div>
                  </div>
                )}

                {/* ROLL TABLE EDITOR */}
                {selectedBlock.type === 'roll-table' && (
                  <div className="space-y-2.5">
                    <div className="grid grid-cols-[1fr_72px] gap-2">
                      <div>
                        <label htmlFor="blk-rt-title" className="block text-[10px] font-bold mb-1">
                          TABLE TITLE
                        </label>
                        <input
                          id="blk-rt-title"
                          type="text"
                          maxLength={100}
                          value={selectedBlock.title}
                          onChange={(e) =>
                            onUpdateBlock(
                              selectedBlock.id,
                              (b) => (b.type === 'roll-table' ? { ...b, title: e.target.value } : b),
                              `blk:${selectedBlock.id}:rt-title`,
                            )
                          }
                          className="w-full border-2 border-black bg-white px-2 py-1 text-xs font-bold"
                        />
                      </div>
                      <div>
                        <label htmlFor="blk-rt-die" className="block text-[10px] font-bold mb-1">
                          DIE
                        </label>
                        <select
                          id="blk-rt-die"
                          value={selectedBlock.die}
                          onChange={(e) =>
                            onUpdateBlock(selectedBlock.id, (b) =>
                              b.type === 'roll-table'
                                ? { ...b, die: e.target.value as DieType }
                                : b,
                            )
                          }
                          className="w-full border-2 border-black bg-white px-1.5 py-1 text-xs font-bold"
                        >
                          {DIE_OPTIONS.map((d) => (
                            <option key={d} value={d}>
                              {d.toUpperCase()}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <span className="block text-[10px] font-bold">TABLE ROWS</span>
                      {selectedBlock.rows.map((row, idx) => (
                        <div key={idx} className="flex items-start gap-1">
                          <input
                            type="text"
                            maxLength={16}
                            aria-label={`Row ${idx + 1} Roll`}
                            value={row.roll}
                            onChange={(e) =>
                              onUpdateBlock(
                                selectedBlock.id,
                                (b) => {
                                  if (b.type !== 'roll-table') return b;
                                  const nextRows = b.rows.map((r, i) =>
                                    i === idx ? { ...r, roll: e.target.value } : r,
                                  );
                                  return { ...b, rows: nextRows };
                                },
                                `blk:${selectedBlock.id}:rt-roll:${idx}`,
                              )
                            }
                            className="w-12 border-2 border-black bg-[#FFF6B3] px-1 py-1 text-[11px] font-bold text-center shrink-0"
                          />
                          <textarea
                            rows={2}
                            maxLength={300}
                            aria-label={`Row ${idx + 1} Result`}
                            value={row.result}
                            onChange={(e) =>
                              onUpdateBlock(
                                selectedBlock.id,
                                (b) => {
                                  if (b.type !== 'roll-table') return b;
                                  const nextRows = b.rows.map((r, i) =>
                                    i === idx ? { ...r, result: e.target.value } : r,
                                  );
                                  return { ...b, rows: nextRows };
                                },
                                `blk:${selectedBlock.id}:rt-res:${idx}`,
                              )
                            }
                            className="flex-1 border-2 border-black bg-white px-1.5 py-1 text-[11px] leading-snug min-w-0 resize-y"
                          />
                          <button
                            type="button"
                            aria-label={`Delete row ${idx + 1}`}
                            disabled={selectedBlock.rows.length <= 1}
                            onClick={() =>
                              onUpdateBlock(selectedBlock.id, (b) => {
                                if (b.type !== 'roll-table' || b.rows.length <= 1) return b;
                                return { ...b, rows: b.rows.filter((_, i) => i !== idx) };
                              })
                            }
                            className="min-w-[24px] min-h-[24px] flex items-center justify-center border-2 border-black bg-white enabled:hover:bg-[#FF2E93] p-1 cursor-pointer disabled:bg-[#FFF6B3] disabled:border-dashed disabled:cursor-not-allowed"
                          >
                            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      ))}
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <button
                          type="button"
                          disabled={selectedBlock.rows.length >= MAX_ROLL_TABLE_ROWS}
                          onClick={() =>
                            onUpdateBlock(selectedBlock.id, (b) => {
                              if (b.type !== 'roll-table' || b.rows.length >= MAX_ROLL_TABLE_ROWS) return b;
                              return {
                                ...b,
                                rows: [
                                  ...b.rows,
                                  { roll: String(b.rows.length + 1), result: 'New roll outcome...' },
                                ],
                              };
                            })
                          }
                          className="brutal-btn bg-[#FFE600] text-black px-2.5 py-1 text-[10px] font-bold inline-flex items-center gap-1"
                        >
                          <Plus className="w-3 h-3" aria-hidden="true" />
                          {selectedBlock.rows.length >= MAX_ROLL_TABLE_ROWS
                            ? `MAX ${MAX_ROLL_TABLE_ROWS} ROWS`
                            : 'ADD ROW'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setLastRollResult(rollOnTable(selectedBlock))}
                          className="brutal-btn bg-[#FF2E93] bg-pink-focus text-black px-2.5 py-1 text-[10px] font-bold inline-flex items-center gap-1"
                        >
                          <Dices className="w-3 h-3" aria-hidden="true" />
                          ROLL {selectedBlock.die.toUpperCase()}
                        </button>
                      </div>
                      {lastRollResult && (
                        <div className="border-2 border-black bg-[#FFF6B3] p-2 text-[10px]">
                          <div className="font-bold">
                            ROLLED {lastRollResult.dieValue} (ROW {lastRollResult.rollLabel}):
                          </div>
                          <div className="mt-0.5 break-words">{lastRollResult.result}</div>
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* STATBLOCK EDITOR */}
                {selectedBlock.type === 'statblock' && (
                  <div className="space-y-2">
                    <div>
                      <span className="block text-[10px] font-bold mb-1">
                        SYSTEM STAT PRESET
                      </span>
                      <div className="flex flex-wrap gap-1">
                        {(Object.keys(STATBLOCK_SYSTEM_PRESETS) as (keyof typeof STATBLOCK_SYSTEM_PRESETS)[]).map(
                          (sysKey) => {
                            const sys = STATBLOCK_SYSTEM_PRESETS[sysKey];
                            const custom = selectedBlock.customStats;
                            const isActivePreset =
                              sysKey === 'osr'
                                ? !custom?.length
                                : Boolean(
                                    custom &&
                                      custom.length === sys.fields.length &&
                                      custom.every(
                                        (f, i) =>
                                          f.label.trim().toUpperCase() ===
                                          sys.fields[i].label.toUpperCase(),
                                      ),
                                  );
                            return (
                              <button
                                key={sysKey}
                                type="button"
                                aria-pressed={isActivePreset}
                                onClick={() =>
                                  onUpdateBlock(selectedBlock.id, (b) =>
                                    b.type === 'statblock'
                                      ? {
                                          ...b,
                                          customStats:
                                            sys.fields.length >= 2
                                              ? sys.fields.map((f) => ({ ...f }))
                                              : undefined,
                                        }
                                      : b,
                                  )
                                }
                                className={`border-2 border-black px-1.5 py-0.5 text-[10px] font-bold cursor-pointer ${
                                  isActivePreset ? 'bg-[#FFE600]' : 'bg-white hover:bg-[#FFF6B3]'
                                }`}
                              >
                                {sys.label}
                              </button>
                            );
                          },
                        )}
                      </div>
                    </div>

                    <div>
                      <label htmlFor="blk-sb-name" className="block text-[10px] font-bold mb-0.5">
                        CREATURE / NPC NAME
                      </label>
                      <input
                        id="blk-sb-name"
                        type="text"
                        maxLength={100}
                        value={selectedBlock.name}
                        onChange={(e) =>
                          onUpdateBlock(
                            selectedBlock.id,
                            (b) => (b.type === 'statblock' ? { ...b, name: e.target.value } : b),
                            `blk:${selectedBlock.id}:sb-name`,
                          )
                        }
                        className="w-full border-2 border-black bg-white px-2 py-1 text-xs font-bold"
                      />
                    </div>
                    <div>
                      <label htmlFor="blk-sb-role" className="block text-[10px] font-bold mb-0.5">
                        ROLE / TYPE
                      </label>
                      <input
                        id="blk-sb-role"
                        type="text"
                        maxLength={100}
                        value={selectedBlock.role}
                        onChange={(e) =>
                          onUpdateBlock(
                            selectedBlock.id,
                            (b) => (b.type === 'statblock' ? { ...b, role: e.target.value } : b),
                            `blk:${selectedBlock.id}:sb-role`,
                          )
                        }
                        className="w-full border-2 border-black bg-white px-2 py-1 text-xs"
                      />
                    </div>

                    {selectedBlock.customStats && selectedBlock.customStats.length >= 2 ? (
                      <div className="border-2 border-black bg-[#FFF6B3] p-2 space-y-1.5">
                        <div className="flex items-center justify-between">
                          <span className="text-[10px] font-bold">
                            CUSTOM STAT FIELDS ({selectedBlock.customStats.length}/6)
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              onUpdateBlock(selectedBlock.id, (b) =>
                                b.type === 'statblock' ? { ...b, customStats: undefined } : b,
                              )
                            }
                            className="border border-black bg-white px-1.5 py-0.5 text-[10px] font-bold cursor-pointer hover:bg-[#FFE600]"
                          >
                            USE CLASSIC 4
                          </button>
                        </div>
                        {selectedBlock.customStats.map((st, idx) => (
                          <div key={idx} className="flex items-center gap-1">
                            <input
                              type="text"
                              maxLength={16}
                              aria-label={`Stat ${idx + 1} label`}
                              value={st.label}
                              onChange={(e) =>
                                onUpdateBlock(
                                  selectedBlock.id,
                                  (b) => {
                                    if (b.type !== 'statblock' || !b.customStats) return b;
                                    return {
                                      ...b,
                                      customStats: b.customStats.map((item, i) =>
                                        i === idx ? { ...item, label: e.target.value } : item,
                                      ),
                                    };
                                  },
                                  `blk:${selectedBlock.id}:sb-cl:${idx}`,
                                )
                              }
                              className="w-20 border-2 border-black bg-white px-1.5 py-1 text-[10px] font-bold uppercase shrink-0"
                            />
                            <input
                              type="text"
                              maxLength={32}
                              aria-label={`Stat ${idx + 1} value`}
                              value={st.value}
                              onChange={(e) =>
                                onUpdateBlock(
                                  selectedBlock.id,
                                  (b) => {
                                    if (b.type !== 'statblock' || !b.customStats) return b;
                                    return {
                                      ...b,
                                      customStats: b.customStats.map((item, i) =>
                                        i === idx ? { ...item, value: e.target.value } : item,
                                      ),
                                    };
                                  },
                                  `blk:${selectedBlock.id}:sb-cv:${idx}`,
                                )
                              }
                              className="flex-1 min-w-0 border-2 border-black bg-white px-1.5 py-1 text-[11px] font-bold"
                            />
                            <button
                              type="button"
                              aria-label={`Remove stat field ${idx + 1}`}
                              disabled={selectedBlock.customStats!.length <= 2}
                              onClick={() =>
                                onUpdateBlock(selectedBlock.id, (b) => {
                                  if (b.type !== 'statblock' || !b.customStats || b.customStats.length <= 2) {
                                    return b;
                                  }
                                  return {
                                    ...b,
                                    customStats: b.customStats.filter((_, i) => i !== idx),
                                  };
                                })
                              }
                              className="border-2 border-black bg-white enabled:hover:bg-[#FF2E93] p-1 cursor-pointer disabled:bg-[#FFF6B3] disabled:border-dashed disabled:cursor-not-allowed"
                            >
                              <Trash2 className="w-3 h-3" aria-hidden="true" />
                            </button>
                          </div>
                        ))}
                        <button
                          type="button"
                          disabled={selectedBlock.customStats.length >= 6}
                          onClick={() =>
                            onUpdateBlock(selectedBlock.id, (b) => {
                              if (b.type !== 'statblock' || !b.customStats || b.customStats.length >= 6) {
                                return b;
                              }
                              return {
                                ...b,
                                customStats: [
                                  ...b.customStats,
                                  { label: `STAT ${b.customStats.length + 1}`, value: '10' },
                                ],
                              };
                            })
                          }
                          className="brutal-btn bg-[#FFE600] px-2 py-0.5 text-[10px] font-bold inline-flex items-center gap-1"
                        >
                          <Plus className="w-3 h-3" aria-hidden="true" />
                          ADD STAT FIELD
                        </button>
                      </div>
                    ) : (
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label htmlFor="blk-sb-hp" className="block text-[10px] font-bold mb-0.5">
                          HP
                        </label>
                        <input
                          id="blk-sb-hp"
                          type="text"
                          maxLength={24}
                          value={selectedBlock.hp}
                          onChange={(e) =>
                            onUpdateBlock(
                              selectedBlock.id,
                              (b) => (b.type === 'statblock' ? { ...b, hp: e.target.value } : b),
                              `blk:${selectedBlock.id}:sb-hp`,
                            )
                          }
                          className="w-full border-2 border-black bg-white px-2 py-1 text-xs font-bold"
                        />
                      </div>
                      <div>
                        <label htmlFor="blk-sb-ac" className="block text-[10px] font-bold mb-0.5">
                          AC / ARMOR
                        </label>
                        <input
                          id="blk-sb-ac"
                          type="text"
                          maxLength={24}
                          value={selectedBlock.ac}
                          onChange={(e) =>
                            onUpdateBlock(
                              selectedBlock.id,
                              (b) => (b.type === 'statblock' ? { ...b, ac: e.target.value } : b),
                              `blk:${selectedBlock.id}:sb-ac`,
                            )
                          }
                          className="w-full border-2 border-black bg-white px-2 py-1 text-xs font-bold"
                        />
                      </div>
                      <div>
                        <label htmlFor="blk-sb-atk" className="block text-[10px] font-bold mb-0.5">
                          ATTACK
                        </label>
                        <input
                          id="blk-sb-atk"
                          type="text"
                          maxLength={48}
                          value={selectedBlock.attack}
                          onChange={(e) =>
                            onUpdateBlock(
                              selectedBlock.id,
                              (b) => (b.type === 'statblock' ? { ...b, attack: e.target.value } : b),
                              `blk:${selectedBlock.id}:sb-atk`,
                            )
                          }
                          className="w-full border-2 border-black bg-white px-2 py-1 text-xs font-bold"
                        />
                      </div>
                      <div>
                        <label htmlFor="blk-sb-mor" className="block text-[10px] font-bold mb-0.5">
                          MORALE / SAVE
                        </label>
                        <input
                          id="blk-sb-mor"
                          type="text"
                          maxLength={24}
                          value={selectedBlock.morale}
                          onChange={(e) =>
                            onUpdateBlock(
                              selectedBlock.id,
                              (b) => (b.type === 'statblock' ? { ...b, morale: e.target.value } : b),
                              `blk:${selectedBlock.id}:sb-mor`,
                            )
                          }
                          className="w-full border-2 border-black bg-white px-2 py-1 text-xs font-bold"
                        />
                      </div>
                    </div>
                    )}
                    <div>
                      <label htmlFor="blk-sb-ab" className="block text-[10px] font-bold mb-0.5">
                        SPECIAL ABILITIES (SUPPORTS **BOLD** &amp; TOKENS)
                      </label>
                      <textarea
                        id="blk-sb-ab"
                        rows={4}
                        maxLength={800}
                        value={selectedBlock.abilities}
                        onChange={(e) =>
                          onUpdateBlock(
                            selectedBlock.id,
                            (b) => (b.type === 'statblock' ? { ...b, abilities: e.target.value } : b),
                            `blk:${selectedBlock.id}:sb-ab`,
                          )
                        }
                        className="w-full border-2 border-black bg-white p-2 text-xs"
                      />
                    </div>
                  </div>
                )}

                {/* TRACKER / CLOCK EDITOR */}
                {selectedBlock.type === 'tracker' && (
                  <div className="space-y-2.5">
                    <div>
                      <label htmlFor="blk-tr-title" className="block text-[10px] font-bold mb-1">
                        TRACKER TITLE
                      </label>
                      <input
                        id="blk-tr-title"
                        type="text"
                        maxLength={100}
                        value={selectedBlock.title}
                        onChange={(e) =>
                          onUpdateBlock(
                            selectedBlock.id,
                            (b) => (b.type === 'tracker' ? { ...b, title: e.target.value } : b),
                            `blk:${selectedBlock.id}:tr-title`,
                          )
                        }
                        className="w-full border-2 border-black bg-white px-2 py-1 text-xs font-bold"
                      />
                    </div>
                    <div>
                      <span className="block text-[10px] font-bold mb-1">TRACKER STYLE</span>
                      <div role="group" aria-label="Tracker Style" className="grid grid-cols-3 gap-1">
                        {(['checkboxes', 'pips', 'clock'] as TrackerKind[]).map((kind) => (
                          <button
                            key={kind}
                            type="button"
                            aria-pressed={selectedBlock.kind === kind}
                            onClick={() =>
                              onUpdateBlock(selectedBlock.id, (b) => {
                                if (b.type !== 'tracker') return b;
                                const nextTotal =
                                  kind === 'clock'
                                    ? b.total <= 4
                                      ? 4
                                      : b.total <= 6
                                        ? 6
                                        : 8
                                    : b.total;
                                return {
                                  ...b,
                                  kind,
                                  total: nextTotal,
                                  filled: Math.min(b.filled, nextTotal),
                                };
                              })
                            }
                            className={`brutal-btn py-1 text-[10px] font-bold ${
                              selectedBlock.kind === kind
                                ? 'bg-[#FF2E93] text-black bg-pink-focus'
                                : 'bg-white text-black'
                            }`}
                          >
                            {kind.toUpperCase()}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        {selectedBlock.kind === 'clock' ? (
                          <span className="block text-[10px] font-bold mb-1">SLICES (4/6/8)</span>
                        ) : (
                          <label htmlFor="blk-tr-total" className="block text-[10px] font-bold mb-1">
                            TOTAL COUNT
                          </label>
                        )}
                        {selectedBlock.kind === 'clock' ? (
                          <div role="group" aria-label="Clock Slices" className="grid grid-cols-3 gap-1">
                            {[4, 6, 8].map((n) => (
                              <button
                                key={n}
                                type="button"
                                aria-pressed={selectedBlock.total === n}
                                onClick={() =>
                                  onUpdateBlock(selectedBlock.id, (b) =>
                                    b.type === 'tracker'
                                      ? { ...b, total: n, filled: Math.min(b.filled, n) }
                                      : b,
                                  )
                                }
                                className={`brutal-btn py-1 text-xs font-bold ${
                                  selectedBlock.total === n ? 'bg-[#FFE600]' : 'bg-white'
                                }`}
                              >
                                {n}
                              </button>
                            ))}
                          </div>
                        ) : (
                          <input
                            id="blk-tr-total"
                            type="number"
                            min={2}
                            max={16}
                            value={trackerTotalDraft}
                            onChange={(e) => {
                              const raw = e.target.value;
                              setTrackerTotalDraft(raw);
                              if (raw.trim() === '') return;
                              const parsed = Number(raw);
                              if (!Number.isFinite(parsed) || parsed < 2 || parsed > 16) return;
                              const nextTotal = Math.round(parsed);
                              onUpdateBlock(
                                selectedBlock.id,
                                (b) =>
                                  b.type === 'tracker'
                                    ? { ...b, total: nextTotal, filled: Math.min(b.filled, nextTotal) }
                                    : b,
                                `block-tracker-total:${selectedBlock.id}`,
                              );
                            }}
                            onBlur={() => {
                              const trimmed = trackerTotalDraft.trim();
                              const parsed = trimmed === '' ? Number.NaN : Number(trimmed);
                              if (!Number.isFinite(parsed)) {
                                setTrackerTotalDraft(String(selectedBlock.total));
                                return;
                              }
                              const snapped = Math.max(2, Math.min(16, Math.round(parsed)));
                              setTrackerTotalDraft(String(snapped));
                              if (snapped !== selectedBlock.total) {
                                onUpdateBlock(
                                  selectedBlock.id,
                                  (b) =>
                                    b.type === 'tracker'
                                      ? { ...b, total: snapped, filled: Math.min(b.filled, snapped) }
                                      : b,
                                  `block-tracker-total:${selectedBlock.id}`,
                                );
                              }
                            }}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.currentTarget.blur();
                              }
                            }}
                            className="w-full border-2 border-black bg-white px-2 py-1 text-xs font-bold tabular-nums"
                          />
                        )}
                      </div>

                      <div>
                        <span className="block text-[10px] font-bold mb-1">
                          FILLED ({selectedBlock.filled}/{selectedBlock.total})
                        </span>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            aria-label="Decrease filled count"
                            onClick={() =>
                              onUpdateBlock(selectedBlock.id, (b) =>
                                b.type === 'tracker'
                                  ? { ...b, filled: Math.max(0, b.filled - 1) }
                                  : b,
                              )
                            }
                            className="brutal-btn bg-white px-2.5 py-1 text-xs font-bold"
                          >
                            -
                          </button>
                          <button
                            type="button"
                            aria-label="Increase filled count"
                            onClick={() =>
                              onUpdateBlock(selectedBlock.id, (b) =>
                                b.type === 'tracker'
                                  ? { ...b, filled: Math.min(b.total, b.filled + 1) }
                                  : b,
                              )
                            }
                            className="brutal-btn bg-[#FFE600] px-2.5 py-1 text-xs font-bold"
                          >
                            +
                          </button>
                        </div>
                      </div>
                    </div>

                    {selectedBlock.kind !== 'pips' && (
                      <div>
                        <label htmlFor="blk-tr-labels" className="block text-[10px] font-bold mb-1">
                          ITEM LABELS (ONE PER LINE)
                        </label>
                        <textarea
                          id="blk-tr-labels"
                          rows={4}
                          value={(selectedBlock.labels ?? []).join('\n')}
                          onChange={(e) => {
                            const lines = e.target.value.split('\n').slice(0, 16);
                            onUpdateBlock(
                              selectedBlock.id,
                              (b) => (b.type === 'tracker' ? { ...b, labels: lines } : b),
                              `blk:${selectedBlock.id}:tr-labels`,
                            );
                          }}
                          onBlur={(e) => {
                            const cleaned = e.target.value
                              .split('\n')
                              .map((s) => s.trim())
                              .filter(Boolean)
                              .slice(0, 16);
                            const currentLabels = selectedBlock.labels ?? [];
                            if (
                              cleaned.length === currentLabels.length &&
                              cleaned.every((v, i) => v === currentLabels[i])
                            ) {
                              return;
                            }
                            onUpdateBlock(
                              selectedBlock.id,
                              (b) => (b.type === 'tracker' ? { ...b, labels: cleaned } : b),
                              `blk:${selectedBlock.id}:tr-labels`,
                            );
                          }}
                          className="w-full border-2 border-black bg-white p-1.5 text-xs"
                        />
                      </div>
                    )}
                  </div>
                )}

                {/* ART BLOCK QUICK EDITOR */}
                {selectedBlock.type === 'art' && (
                  <div className="space-y-2.5">
                    <div>
                      <label htmlFor="blk-art-cap" className="block text-[10px] font-bold mb-1">
                        ART / MAP CAPTION
                      </label>
                      <input
                        id="blk-art-cap"
                        type="text"
                        maxLength={120}
                        value={selectedBlock.caption}
                        onChange={(e) =>
                          onUpdateBlock(
                            selectedBlock.id,
                            (b) => (b.type === 'art' ? { ...b, caption: e.target.value } : b),
                            `blk:${selectedBlock.id}:art-cap`,
                          )
                        }
                        className="w-full border-2 border-black bg-white px-2 py-1 text-xs font-bold"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => onChangeTab('art')}
                      className="brutal-btn bg-pink-focus bg-[#FF2E93] text-black w-full py-2 text-xs font-bold flex items-center justify-center gap-1.5"
                    >
                      <ImageIcon className="w-3.5 h-3.5" aria-hidden="true" />
                      OPEN ART, UPLOAD &amp; ZINE FILTERS
                    </button>
                  </div>
                )}

                {/* CALLOUT BOX EDITOR */}
                {selectedBlock.type === 'callout' && (
                  <div className="space-y-2.5">
                    <div>
                      <span className="block text-[10px] font-bold mb-1">CALLOUT VARIANT</span>
                      <div role="group" aria-label="Callout Variant" className="grid grid-cols-3 gap-1">
                        {(
                          [
                            { id: 'read-aloud', label: 'READ-ALOUD' },
                            { id: 'warning', label: 'WARNING' },
                            { id: 'gm-note', label: 'GM NOTE' },
                          ] as { id: CalloutVariant; label: string }[]
                        ).map((v) => (
                          <button
                            key={v.id}
                            type="button"
                            aria-pressed={selectedBlock.variant === v.id}
                            onClick={() =>
                              onUpdateBlock(selectedBlock.id, (b) =>
                                b.type === 'callout' ? { ...b, variant: v.id } : b,
                              )
                            }
                            className={`brutal-btn py-1 text-[10px] font-bold ${
                              selectedBlock.variant === v.id
                                ? 'bg-[#FF2E93] text-black bg-pink-focus'
                                : 'bg-white text-black'
                            }`}
                          >
                            {v.label}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div>
                      <label htmlFor="blk-co-title" className="block text-[10px] font-bold mb-1">
                        CALLOUT TITLE
                      </label>
                      <input
                        id="blk-co-title"
                        type="text"
                        maxLength={100}
                        value={selectedBlock.title}
                        onChange={(e) =>
                          onUpdateBlock(
                            selectedBlock.id,
                            (b) => (b.type === 'callout' ? { ...b, title: e.target.value } : b),
                            `blk:${selectedBlock.id}:co-title`,
                          )
                        }
                        className="w-full border-2 border-black bg-white px-2 py-1 text-xs font-bold"
                      />
                    </div>
                    <div>
                      <label htmlFor="blk-co-text" className="block text-[10px] font-bold mb-1">
                        CALLOUT TEXT (**bold**, *italic*, {`{TOKEN}`})
                      </label>
                      <textarea
                        id="blk-co-text"
                        rows={5}
                        maxLength={2000}
                        value={selectedBlock.text}
                        onChange={(e) =>
                          onUpdateBlock(
                            selectedBlock.id,
                            (b) => (b.type === 'callout' ? { ...b, text: e.target.value } : b),
                            `blk:${selectedBlock.id}:co-text`,
                          )
                        }
                        className="w-full border-2 border-black bg-white p-2 text-xs leading-relaxed"
                      />
                    </div>
                  </div>
                )}

                {/* DIVIDER / SPACER EDITOR */}
                {selectedBlock.type === 'divider' && (
                  <div className="space-y-2.5">
                    <div>
                      <span className="block text-[10px] font-bold mb-1">DIVIDER STYLE</span>
                      <div role="group" aria-label="Divider Style" className="grid grid-cols-4 gap-1">
                        {(['solid', 'dashed', 'double', 'spacer'] as DividerStyle[]).map((st) => (
                          <button
                            key={st}
                            type="button"
                            aria-pressed={selectedBlock.style === st}
                            onClick={() =>
                              onUpdateBlock(selectedBlock.id, (b) =>
                                b.type === 'divider' ? { ...b, style: st } : b,
                              )
                            }
                            className={`brutal-btn py-1 text-[10px] font-bold ${
                              selectedBlock.style === st
                                ? 'bg-[#FFE600] text-black'
                                : 'bg-white text-black'
                            }`}
                          >
                            {st.toUpperCase()}
                          </button>
                        ))}
                      </div>
                    </div>
                    {selectedBlock.style !== 'spacer' && (
                      <div>
                        <label htmlFor="blk-div-lbl" className="block text-[10px] font-bold mb-1">
                          CENTER LABEL (OPTIONAL)
                        </label>
                        <input
                          id="blk-div-lbl"
                          type="text"
                          maxLength={40}
                          value={selectedBlock.label ?? ''}
                          onChange={(e) =>
                            onUpdateBlock(
                              selectedBlock.id,
                              (b) => (b.type === 'divider' ? { ...b, label: e.target.value } : b),
                              `blk:${selectedBlock.id}:div-lbl`,
                            )
                          }
                          className="w-full border-2 border-black bg-white px-2 py-1 text-xs font-bold"
                        />
                      </div>
                    )}
                    <div>
                      <div className="flex justify-between text-[10px] font-bold mb-1">
                        <label htmlFor="blk-div-h">VERTICAL HEIGHT</label>
                        <span className="tabular-nums">{selectedBlock.height}px</span>
                      </div>
                      <input
                        id="blk-div-h"
                        type="range"
                        min={8}
                        max={48}
                        value={selectedBlock.height}
                        onChange={(e) =>
                          onUpdateBlock(
                            selectedBlock.id,
                            (b) =>
                              b.type === 'divider' ? { ...b, height: Number(e.target.value) } : b,
                            `blk:${selectedBlock.id}:div-h`,
                          )
                        }
                        className="brutal-range w-full"
                      />
                    </div>
                  </div>
                )}

                {/* Shared Built-In RPG {TOKEN} Picker for Body, Callout & Statblock */}
                {(selectedBlock.type === 'body' ||
                  selectedBlock.type === 'callout' ||
                  selectedBlock.type === 'statblock') && (
                  <div>
                    <span className="block text-[10px] font-bold mb-1">
                      INSERT INLINE RPG VECTOR TOKEN
                    </span>
                    <div className="grid grid-cols-3 gap-1">
                      {RPG_TOKENS.map((tok) => (
                        <button
                          key={tok}
                          type="button"
                          onClick={() =>
                            onUpdateBlock(selectedBlock.id, (b) => {
                              if (b.type === 'body' || b.type === 'callout') {
                                return {
                                  ...b,
                                  text: `${b.text}${!b.text || b.text.endsWith(' ') ? '' : ' '}{${tok}}`,
                                };
                              }
                              if (b.type === 'statblock') {
                                return {
                                  ...b,
                                  abilities: `${b.abilities}${!b.abilities || b.abilities.endsWith(' ') ? '' : ' '}{${tok}}`,
                                };
                              }
                              return b;
                            })
                          }
                          className="brutal-btn bg-[#FFF6B3] hover:bg-[#FFE600] py-1 text-[10px] font-bold"
                        >
                          {`{${tok}}`}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* Shared Custom {ICON} Library for Body, Callout, Roll Table & Statblock */}
                {(selectedBlock.type === 'body' ||
                  selectedBlock.type === 'callout' ||
                  selectedBlock.type === 'roll-table' ||
                  selectedBlock.type === 'statblock') && (
                  <div className="border-2 border-black bg-[#FFF6B3] p-2 space-y-1.5">
                    <span className="block text-[10px] font-bold">
                      CUSTOM {`{ICON}`} LIBRARY ({customIcons.length}/16)
                    </span>
                    {customIcons.length > 0 && (
                      <div className="flex flex-wrap gap-1">
                        {customIcons.map((ico) => (
                          <div
                            key={ico.key}
                            className="inline-flex items-center border-2 border-black bg-white"
                          >
                            <button
                              type="button"
                              onClick={() => {
                                if (selectedBlock.type === 'body') {
                                  onUpdateBlock(selectedBlock.id, (b) =>
                                    b.type === 'body'
                                      ? {
                                          ...b,
                                          text: `${b.text}${!b.text || b.text.endsWith(' ') ? '' : ' '}{${ico.key}}`,
                                        }
                                      : b,
                                  );
                                } else if (selectedBlock.type === 'callout') {
                                  onUpdateBlock(selectedBlock.id, (b) =>
                                    b.type === 'callout'
                                      ? {
                                          ...b,
                                          text: `${b.text}${!b.text || b.text.endsWith(' ') ? '' : ' '}{${ico.key}}`,
                                        }
                                      : b,
                                  );
                                } else if (selectedBlock.type === 'statblock') {
                                  onUpdateBlock(selectedBlock.id, (b) =>
                                    b.type === 'statblock'
                                      ? {
                                          ...b,
                                          abilities: `${b.abilities}${b.abilities.endsWith(' ') || !b.abilities ? '' : ' '}{${ico.key}}`,
                                        }
                                      : b,
                                  );
                                } else if (navigator.clipboard?.writeText) {
                                  void navigator.clipboard
                                    .writeText(`{${ico.key}}`)
                                    .then(() =>
                                      onNotify(`Copied {${ico.key}}: paste into any row result or stat value.`),
                                    )
                                    .catch(() =>
                                      onNotify(`Type {${ico.key}} into any row result or stat value.`),
                                    );
                                } else {
                                  onNotify(`Type {${ico.key}} into any row result or stat value.`);
                                }
                              }}
                              className="px-1.5 py-0.5 text-[10px] font-bold inline-flex items-center gap-1 hover:bg-[#FFE600] cursor-pointer"
                            >
                              <img src={ico.dataUrl} alt="" className="w-3.5 h-3.5 object-contain" />
                              {`{${ico.key}}`}
                            </button>
                            <button
                              type="button"
                              aria-label={`Delete custom icon ${ico.key}`}
                              onClick={() => onRemoveCustomIcon(ico.key)}
                              className="min-w-[24px] min-h-[24px] flex items-center justify-center border-l border-black px-1 py-0.5 hover:bg-[#FF2E93] cursor-pointer"
                            >
                              <Trash2 className="w-3 h-3" aria-hidden="true" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                    <div className="flex items-center gap-1">
                      <input
                        ref={iconFileInputRef}
                        type="file"
                        accept="image/png,image/jpeg,image/webp,image/gif,image/avif,image/bmp,image/svg+xml,.bmp,.svg"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (f) handleUploadCustomIcon(f);
                          e.target.value = '';
                        }}
                        className="hidden"
                      />
                      <input
                        type="text"
                        aria-label="Custom icon token key"
                        value={customIconKeyInput}
                        onChange={(e) => setCustomIconKeyInput(sanitizeCustomIconKey(e.target.value))}
                        placeholder="KEY"
                        className="w-24 border-2 border-black bg-white px-1.5 py-1 text-[10px] font-bold uppercase"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const key = sanitizeCustomIconKey(customIconKeyInput);
                          if (key.length < 2) {
                            onNotify('Enter an icon key (2–12 letters/digits, e.g. TORCH) first.');
                            return;
                          }
                          if ((RPG_TOKENS as readonly string[]).includes(key)) {
                            onNotify(`{${key}} is reserved by a built-in RPG vector icon.`);
                            return;
                          }
                          if (
                            customIcons.length >= MAX_CUSTOM_ICONS &&
                            !customIcons.some((c) => c.key === key)
                          ) {
                            onNotify(
                              `Maximum ${MAX_CUSTOM_ICONS} custom icons reached. Delete one first.`,
                            );
                            return;
                          }
                          iconFileInputRef.current?.click();
                        }}
                        className="brutal-btn flex-1 bg-white hover:bg-[#FFE600] px-2 py-1 text-[10px] font-bold inline-flex items-center justify-center gap-1"
                      >
                        <Upload className="w-3 h-3" aria-hidden="true" />
                        UPLOAD {`{ICON}`}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </>
        )}

        {/* ================= ART & MAP TAB ================= */}
        {activeTab === 'art' && (
          <div className="space-y-3">
            {!activeArtBlock ? (
              <div className="border-2 border-black bg-[#FFF6B3] p-4 brutal-shadow-sm text-center space-y-2.5">
                <p className="text-xs font-bold">
                  Panel {panel.id} currently has no ART / MAP BOX block.
                </p>
                <button
                  type="button"
                  onClick={onAddArtBlock}
                  className="brutal-btn bg-pink-focus bg-[#FF2E93] text-black px-3 py-2 text-xs font-bold inline-flex items-center gap-1.5"
                >
                  <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                  ADD ART / MAP BOX TO {panel.id}
                </button>
              </div>
            ) : (
              <>
                {artBlocks.length > 1 && (
                  <div className="border-2 border-black bg-[#FFF6B3] p-2">
                    <span className="block text-[10px] font-bold mb-1">SELECT ART BLOCK</span>
                    <div className="flex flex-wrap gap-1">
                      {artBlocks.map((ab, idx) => (
                        <button
                          key={ab.id}
                          type="button"
                          aria-pressed={ab.id === activeArtBlock.id}
                          onClick={() => onSelectBlock(ab.id)}
                          className={`border-2 border-black px-2 py-0.5 text-[10px] font-bold cursor-pointer ${
                            ab.id === activeArtBlock.id ? 'bg-[#FFE600]' : 'bg-white'
                          }`}
                        >
                          ART #{idx + 1}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* Upload Local Artwork */}
                <div className="border-2 border-black bg-white p-3 brutal-shadow-sm space-y-2">
                  <h3 className="text-[11px] font-bold bg-[#FFE600] border border-black inline-block px-1.5 py-0.5">
                    LOCAL ARTWORK UPLOAD
                  </h3>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/gif,image/avif,image/bmp,image/svg+xml,.bmp,.svg"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) handleUploadImage(f, activeArtBlock.id);
                      e.target.value = '';
                    }}
                    className="hidden"
                  />
                  <div
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={(e) => {
                      e.preventDefault();
                      const f = e.dataTransfer.files?.[0];
                      if (f) handleUploadImage(f, activeArtBlock.id);
                    }}
                    className="border-2 border-dashed border-black bg-[#FFF6B3] p-3 text-center space-y-2"
                  >
                    <p className="text-[10px] font-bold">
                      DROP PNG / JPG / WEBP / GIF / AVIF / BMP / SVG HERE
                    </p>
                    <div className="flex items-center justify-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="brutal-btn bg-[#FF2E93] bg-pink-focus text-black px-2.5 py-1.5 text-[10px] font-bold inline-flex items-center gap-1"
                      >
                        <Upload className="w-3 h-3" aria-hidden="true" />
                        UPLOAD IMAGE
                      </button>
                      {activeArtBlock.imageDataUrl && (
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateBlock(activeArtBlock.id, (b) =>
                              b.type === 'art' ? { ...b, imageDataUrl: null } : b,
                            )
                          }
                          className="brutal-btn bg-white text-black px-2 py-1.5 text-[10px] font-bold"
                        >
                          USE VECTOR
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                {/* Procedural Vector Art Presets */}
                <div className="border-2 border-black bg-white p-3 brutal-shadow-sm space-y-2">
                  <h3 className="text-[11px] font-bold bg-[#FFE600] border border-black inline-block px-1.5 py-0.5">
                    PROCEDURAL CANVAS VECTOR ART
                  </h3>
                  <div className="grid grid-cols-2 gap-1.5">
                    {PROCEDURAL_PRESETS.map((pr) => {
                      const active =
                        !activeArtBlock.imageDataUrl &&
                        activeArtBlock.proceduralPreset === pr.id;
                      return (
                        <button
                          key={pr.id}
                          type="button"
                          aria-pressed={active}
                          onClick={() =>
                            onUpdateBlock(activeArtBlock.id, (b) =>
                              b.type === 'art'
                                ? { ...b, imageDataUrl: null, proceduralPreset: pr.id }
                                : b,
                            )
                          }
                          className={`brutal-btn p-1.5 text-[10px] font-bold text-left ${
                            active
                              ? 'bg-[#FF2E93] text-black bg-pink-focus'
                              : 'bg-white text-black hover:bg-[#FFF6B3]'
                          }`}
                        >
                          {pr.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Zine Print Filter */}
                <div className="border-2 border-black bg-white p-3 brutal-shadow-sm space-y-2">
                  <h3 className="text-[11px] font-bold bg-[#FFE600] border border-black inline-block px-1.5 py-0.5">
                    ZINE PRINT FILTER
                  </h3>
                  <div role="group" aria-label="Zine Print Filter" className="grid grid-cols-2 gap-1.5">
                    {FILTER_OPTIONS.map((flt) => (
                      <button
                        key={flt.id}
                        type="button"
                        aria-pressed={activeArtBlock.filter === flt.id}
                        onClick={() =>
                          onUpdateBlock(activeArtBlock.id, (b) =>
                            b.type === 'art' ? { ...b, filter: flt.id } : b,
                          )
                        }
                        className={`brutal-btn p-1.5 text-[10px] font-bold ${
                          activeArtBlock.filter === flt.id
                            ? 'bg-black text-[#FFE600]'
                            : 'bg-white text-black hover:bg-[#FFF6B3]'
                        }`}
                      >
                        {flt.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Framing Controls */}
                <div className="border-2 border-black bg-white p-3 brutal-shadow-sm space-y-2.5">
                  <h3 className="text-[11px] font-bold bg-[#FFE600] border border-black inline-block px-1.5 py-0.5">
                    FRAMING &amp; CROP
                  </h3>

                  <div>
                    <label htmlFor="art-caption-in" className="block text-[10px] font-bold mb-1">
                      CAPTION
                    </label>
                    <input
                      id="art-caption-in"
                      type="text"
                      maxLength={120}
                      value={activeArtBlock.caption}
                      onChange={(e) =>
                        onUpdateBlock(
                          activeArtBlock.id,
                          (b) => (b.type === 'art' ? { ...b, caption: e.target.value } : b),
                          `blk:${activeArtBlock.id}:art-cap`,
                        )
                      }
                      className="w-full border-2 border-black bg-white px-2 py-1 text-xs font-bold"
                    />
                  </div>

                  <div>
                    <span className="block text-[10px] font-bold mb-1">
                      IMAGE FIT{!activeArtBlock.imageDataUrl ? ' (UPLOAD IMAGE TO ENABLE)' : ''}
                    </span>
                    <div role="group" aria-label="Image Fit" className="grid grid-cols-2 gap-1.5">
                      {(['cover', 'contain'] as ImageFitMode[]).map((fit) => (
                        <button
                          key={fit}
                          type="button"
                          disabled={!activeArtBlock.imageDataUrl}
                          aria-pressed={activeArtBlock.fit === fit}
                          onClick={() =>
                            onUpdateBlock(activeArtBlock.id, (b) =>
                              b.type === 'art' ? { ...b, fit } : b,
                            )
                          }
                          className={`brutal-btn py-1 text-[10px] font-bold ${
                            activeArtBlock.fit === fit ? 'bg-[#FFE600]' : 'bg-white'
                          }`}
                        >
                          {fit.toUpperCase()}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <div className="flex justify-between text-[10px] font-bold mb-1">
                      <label htmlFor="art-height-slider">BOX HEIGHT</label>
                      <span className="tabular-nums">{activeArtBlock.height}px</span>
                    </div>
                    <input
                      id="art-height-slider"
                      type="range"
                      min={80}
                      max={320}
                      value={activeArtBlock.height}
                      onChange={(e) =>
                        onUpdateBlock(
                          activeArtBlock.id,
                          (b) => (b.type === 'art' ? { ...b, height: Number(e.target.value) } : b),
                          `blk:${activeArtBlock.id}:art-h`,
                        )
                      }
                      className="brutal-range w-full"
                    />
                    {!activeArtBlock.imageDataUrl && (
                      <p className="text-[10px] mt-1 font-bold">
                        Upload an image above to enable zoom and pan.
                      </p>
                    )}
                  </div>

                  <div>
                    <div className="flex justify-between text-[10px] font-bold mb-1">
                      <label htmlFor="art-zoom-slider">IMAGE ZOOM</label>
                      <span className="tabular-nums">{Math.round(activeArtBlock.zoom * 100)}%</span>
                    </div>
                    <input
                      id="art-zoom-slider"
                      type="range"
                      min={50}
                      max={300}
                      disabled={!activeArtBlock.imageDataUrl}
                      value={Math.round(activeArtBlock.zoom * 100)}
                      onChange={(e) =>
                        onUpdateBlock(
                          activeArtBlock.id,
                          (b) =>
                            b.type === 'art' ? { ...b, zoom: Number(e.target.value) / 100 } : b,
                          `blk:${activeArtBlock.id}:art-zoom`,
                        )
                      }
                      className="brutal-range w-full"
                    />
                    {!activeArtBlock.imageDataUrl && (
                      <p className="text-[10px] mt-1 font-bold">
                        Upload an image above to enable zoom and pan.
                      </p>
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <div className="flex justify-between text-[10px] font-bold mb-1">
                        <label htmlFor="art-panx">PAN X</label>
                        <span className="tabular-nums">{activeArtBlock.panX}</span>
                      </div>
                      <input
                        id="art-panx"
                        type="range"
                        min={-100}
                        max={100}
                        disabled={!activeArtBlock.imageDataUrl}
                        value={activeArtBlock.panX}
                        onChange={(e) =>
                          onUpdateBlock(
                            activeArtBlock.id,
                            (b) => (b.type === 'art' ? { ...b, panX: Number(e.target.value) } : b),
                            `blk:${activeArtBlock.id}:art-panx`,
                          )
                        }
                        className="brutal-range w-full"
                      />
                    </div>
                    <div>
                      <div className="flex justify-between text-[10px] font-bold mb-1">
                        <label htmlFor="art-pany">PAN Y</label>
                        <span className="tabular-nums">{activeArtBlock.panY}</span>
                      </div>
                      <input
                        id="art-pany"
                        type="range"
                        min={-100}
                        max={100}
                        disabled={!activeArtBlock.imageDataUrl}
                        value={activeArtBlock.panY}
                        onChange={(e) =>
                          onUpdateBlock(
                            activeArtBlock.id,
                            (b) => (b.type === 'art' ? { ...b, panY: Number(e.target.value) } : b),
                            `blk:${activeArtBlock.id}:art-pany`,
                          )
                        }
                        className="brutal-range w-full"
                      />
                    </div>
                  </div>
                </div>

                {/* Map Pins / Room Keys */}
                <div className="border-2 border-black bg-white p-3 brutal-shadow-sm space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-[11px] font-bold bg-[#FFE600] border border-black inline-block px-1.5 py-0.5">
                      MAP PINS / ROOM KEYS ({(activeArtBlock.pins ?? []).length}/{MAX_MAP_PINS})
                    </h3>
                    <button
                      type="button"
                      disabled={(activeArtBlock.pins ?? []).length >= MAX_MAP_PINS}
                      onClick={() =>
                        onUpdateBlock(activeArtBlock.id, (b) => {
                          if (b.type !== 'art') return b;
                          const prev = b.pins ?? [];
                          if (prev.length >= MAX_MAP_PINS) return b;
                          const nextNum = String(prev.length + 1).padStart(2, '0');
                          const nextPin: MapPin = {
                            id: createBlockId('pin'),
                            label: nextNum,
                            x: 20 + ((prev.length * 17) % 65),
                            y: 20 + ((prev.length * 23) % 65),
                          };
                          return { ...b, pins: [...prev, nextPin] };
                        })
                      }
                      className="brutal-btn bg-[#FFE600] px-2 py-0.5 text-[10px] font-bold inline-flex items-center gap-1"
                    >
                      <MapPinIcon className="w-3 h-3" aria-hidden="true" />
                      ADD PIN
                    </button>
                  </div>
                  {(activeArtBlock.pins ?? []).length === 0 ? (
                    <p className="text-[10px] border border-dashed border-black bg-[#FFF6B3] p-2">
                      Add numbered pins (<code>01</code>, <code>02</code>, <code>BOSS</code>) to label rooms directly on this map.
                    </p>
                  ) : (
                    <div className="space-y-1.5">
                      {(activeArtBlock.pins ?? []).map((pin, pIdx) => (
                        <div key={pin.id} className="border border-black bg-[#FFF6B3] p-1.5 space-y-1">
                          <div className="flex items-center gap-1">
                            <input
                              type="text"
                              maxLength={6}
                              aria-label={`Pin ${pIdx + 1} label`}
                              value={pin.label}
                              onChange={(e) =>
                                onUpdateBlock(
                                  activeArtBlock.id,
                                  (b) =>
                                    b.type === 'art' && b.pins
                                      ? {
                                          ...b,
                                          pins: b.pins.map((item) =>
                                            item.id === pin.id
                                              ? { ...item, label: e.target.value }
                                              : item,
                                          ),
                                        }
                                      : b,
                                  `blk:${activeArtBlock.id}:pin-l:${pin.id}`,
                                )
                              }
                              className="w-16 border-2 border-black bg-white px-1.5 py-0.5 text-[10px] font-bold uppercase text-center"
                            />
                            <span className="text-[10px] font-bold tabular-nums flex-1">
                              X:{Math.round(pin.x)}% Y:{Math.round(pin.y)}%
                            </span>
                            <button
                              type="button"
                              aria-label={`Delete pin ${pin.label}`}
                              onClick={() =>
                                onUpdateBlock(activeArtBlock.id, (b) =>
                                  b.type === 'art' && b.pins
                                    ? {
                                        ...b,
                                        pins: b.pins.filter((item) => item.id !== pin.id),
                                      }
                                    : b,
                                )
                              }
                              className="min-w-[24px] min-h-[24px] flex items-center justify-center border border-black bg-white hover:bg-[#FF2E93] p-0.5 cursor-pointer"
                            >
                              <Trash2 className="w-3 h-3" aria-hidden="true" />
                            </button>
                          </div>
                          <div className="grid grid-cols-2 gap-1.5">
                            <input
                              type="range"
                              min={0}
                              max={100}
                              aria-label={`Pin ${pin.label} X`}
                              value={Math.round(pin.x)}
                              onChange={(e) =>
                                onUpdateBlock(
                                  activeArtBlock.id,
                                  (b) =>
                                    b.type === 'art' && b.pins
                                      ? {
                                          ...b,
                                          pins: b.pins.map((item) =>
                                            item.id === pin.id
                                              ? { ...item, x: Number(e.target.value) }
                                              : item,
                                          ),
                                        }
                                      : b,
                                  `blk:${activeArtBlock.id}:pin-x:${pin.id}`,
                                )
                              }
                              className="brutal-range w-full"
                            />
                            <input
                              type="range"
                              min={0}
                              max={100}
                              aria-label={`Pin ${pin.label} Y`}
                              value={Math.round(pin.y)}
                              onChange={(e) =>
                                onUpdateBlock(
                                  activeArtBlock.id,
                                  (b) =>
                                    b.type === 'art' && b.pins
                                      ? {
                                          ...b,
                                          pins: b.pins.map((item) =>
                                            item.id === pin.id
                                              ? { ...item, y: Number(e.target.value) }
                                              : item,
                                          ),
                                        }
                                      : b,
                                  `blk:${activeArtBlock.id}:pin-y:${pin.id}`,
                                )
                              }
                              className="brutal-range w-full"
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </>
            )}

            {/* Panoramic Multi-Panel Spread Map / Art Overlay */}
            <div className="border-2 border-black bg-white p-3 brutal-shadow-sm space-y-2">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-[11px] font-bold bg-[#FFE600] border border-black inline-block px-1.5 py-0.5">
                  PANORAMIC SPREAD MAP
                </h3>
                <label className="flex items-center gap-1.5 text-[10px] font-bold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={spreadArt.enabled}
                    onChange={(e) => {
                      const checked = e.target.checked;
                      onUpdateSpreadArt((prev) => {
                        const base = prev ?? spreadArt;
                        return {
                          ...base,
                          enabled: checked,
                          side: spec.isDuplex
                            ? base.side === 'onepage'
                              ? 'inside'
                              : base.side
                            : 'onepage',
                        };
                      });
                    }}
                    className="w-4 h-4 accent-black"
                  />
                  ENABLE
                </label>
              </div>
              <p className="text-[10px] leading-snug">
                Span a single map or illustration seamlessly across 2–3 panels on a print sheet.
              </p>

              {spreadArt.enabled && (
                <div className="space-y-2 pt-1 border-t-2 border-black">
                  <div className="grid grid-cols-2 gap-1.5">
                    <div>
                      <label htmlFor="sp-side" className="block text-[10px] font-bold mb-0.5">
                        SHEET SIDE
                      </label>
                      <select
                        id="sp-side"
                        value={spec.isDuplex ? (spreadArt.side === 'outside' ? 'outside' : 'inside') : 'onepage'}
                        disabled={!spec.isDuplex}
                        onChange={(e) =>
                          onUpdateSpreadArt((prev) => ({
                            ...(prev ?? spreadArt),
                            side: e.target.value as SpreadArtOverlay['side'],
                          }))
                        }
                        className="w-full border-2 border-black bg-white px-1.5 py-1 text-[10px] font-bold disabled:bg-[#FFF6B3] disabled:border-dashed disabled:cursor-not-allowed"
                      >
                        {spec.isDuplex ? (
                          <>
                            <option value="inside">INSIDE SPREAD</option>
                            <option value="outside">OUTSIDE SPREAD</option>
                          </>
                        ) : (
                          <option value="onepage">ONE-PAGE SHEET</option>
                        )}
                      </select>
                    </div>
                    <div>
                      <label htmlFor="sp-span" className="block text-[10px] font-bold mb-0.5">
                        PANEL SPAN
                      </label>
                      <select
                        id="sp-span"
                        value={
                          spec.sheetCols === 2
                            ? '0-2'
                            : `${spreadArt.startCol}-${spreadArt.colSpan}`
                        }
                        disabled={spec.sheetCols === 2}
                        onChange={(e) => {
                          const [sc, sp] = e.target.value.split('-').map(Number);
                          onUpdateSpreadArt((prev) => ({
                            ...(prev ?? spreadArt),
                            startCol: sc === 1 ? 1 : 0,
                            colSpan: sp === 3 ? 3 : 2,
                          }));
                        }}
                        className="w-full border-2 border-black bg-white px-1.5 py-1 text-[10px] font-bold disabled:bg-[#FFF6B3] disabled:border-dashed disabled:cursor-not-allowed"
                      >
                        {spec.sheetCols === 2 ? (
                          <option value="0-2">COLS 1–2 (FULL)</option>
                        ) : (
                          <>
                            <option value="0-3">COLS 1–3 (FULL)</option>
                            <option value="0-2">COLS 1–2 (LEFT)</option>
                            <option value="1-2">COLS 2–3 (RIGHT)</option>
                          </>
                        )}
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-1.5">
                    <div>
                      <div className="flex justify-between text-[10px] font-bold">
                        <label htmlFor="sp-top">TOP</label>
                        <span>{spreadArt.yPercent}%</span>
                      </div>
                      <input
                        id="sp-top"
                        type="range"
                        min={0}
                        max={75}
                        value={spreadArt.yPercent}
                        onChange={(e) => {
                          const yPercent = Number(e.target.value);
                          onUpdateSpreadArt(
                            (prev) => ({ ...(prev ?? spreadArt), yPercent }),
                            'spread:y',
                          );
                        }}
                        className="brutal-range w-full"
                      />
                    </div>
                    <div>
                      <div className="flex justify-between text-[10px] font-bold">
                        <label htmlFor="sp-h">HEIGHT</label>
                        <span>{spreadArt.heightPercent}%</span>
                      </div>
                      <input
                        id="sp-h"
                        type="range"
                        min={20}
                        max={100}
                        value={spreadArt.heightPercent}
                        onChange={(e) => {
                          const heightPercent = Number(e.target.value);
                          onUpdateSpreadArt(
                            (prev) => ({ ...(prev ?? spreadArt), heightPercent }),
                            'spread:h',
                          );
                        }}
                        className="brutal-range w-full"
                      />
                    </div>
                    <div>
                      <div className="flex justify-between text-[10px] font-bold">
                        <label htmlFor="sp-op">OPACITY</label>
                        <span>{Math.round(spreadArt.opacity * 100)}%</span>
                      </div>
                      <input
                        id="sp-op"
                        type="range"
                        min={15}
                        max={100}
                        step={5}
                        value={Math.round(spreadArt.opacity * 100)}
                        onChange={(e) => {
                          const opacity = Number(e.target.value) / 100;
                          onUpdateSpreadArt(
                            (prev) => ({ ...(prev ?? spreadArt), opacity }),
                            'spread:op',
                          );
                        }}
                        className="brutal-range w-full"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-1.5">
                    <div>
                      <label htmlFor="sp-preset" className="block text-[10px] font-bold mb-0.5">
                        VECTOR PRESET
                      </label>
                      <select
                        id="sp-preset"
                        value={spreadArt.imageDataUrl ? '__custom__' : spreadArt.proceduralPreset}
                        onChange={(e) => {
                          if (e.target.value === '__custom__') return;
                          onUpdateSpreadArt((prev) => ({
                            ...(prev ?? spreadArt),
                            imageDataUrl: null,
                            proceduralPreset: e.target.value as ProceduralArtPreset,
                          }));
                        }}
                        className="w-full border-2 border-black bg-white px-1 py-1 text-[10px] font-bold"
                      >
                        {spreadArt.imageDataUrl && (
                          <option value="__custom__" disabled>
                            CUSTOM IMAGE UPLOADED
                          </option>
                        )}
                        {PROCEDURAL_PRESETS.map((pr) => (
                          <option key={pr.id} value={pr.id}>
                            {pr.label}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label htmlFor="sp-fit" className="block text-[10px] font-bold mb-0.5">
                        IMAGE FIT
                      </label>
                      <select
                        id="sp-fit"
                        disabled={!spreadArt.imageDataUrl}
                        value={spreadArt.fit}
                        onChange={(e) =>
                          onUpdateSpreadArt((prev) => ({
                            ...(prev ?? spreadArt),
                            fit: e.target.value as ImageFitMode,
                          }))
                        }
                        className="w-full border-2 border-black bg-white px-1 py-1 text-[10px] font-bold disabled:bg-[#FFF6B3] disabled:border-dashed disabled:cursor-not-allowed"
                      >
                        <option value="cover">COVER</option>
                        <option value="contain">CONTAIN</option>
                      </select>
                    </div>
                    <div>
                      <label htmlFor="sp-filter" className="block text-[10px] font-bold mb-0.5">
                        PRINT FILTER
                      </label>
                      <select
                        id="sp-filter"
                        value={spreadArt.filter}
                        onChange={(e) =>
                          onUpdateSpreadArt((prev) => ({
                            ...(prev ?? spreadArt),
                            filter: e.target.value as ZineImageFilter,
                          }))
                        }
                        className="w-full border-2 border-black bg-white px-1 py-1 text-[10px] font-bold"
                      >
                        {FILTER_OPTIONS.map((flt) => (
                          <option key={flt.id} value={flt.id}>
                            {flt.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <input
                    ref={spreadFileInputRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/gif,image/avif,image/bmp,image/svg+xml,.bmp,.svg"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) {
                        handleUploadSafeImageAndRun(
                          f,
                          (safeUrl) =>
                            onUpdateSpreadArt((prev) => ({
                              ...(prev ?? spreadArt),
                              imageDataUrl: safeUrl,
                            })),
                          `Loaded spread artwork: ${f.name}`,
                        );
                      }
                      e.target.value = '';
                    }}
                    className="hidden"
                  />
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => spreadFileInputRef.current?.click()}
                      className="brutal-btn flex-1 bg-[#FFE600] px-2 py-1 text-[10px] font-bold inline-flex items-center justify-center gap-1"
                    >
                      <Upload className="w-3 h-3" aria-hidden="true" />
                      UPLOAD SPREAD MAP
                    </button>
                    {spreadArt.imageDataUrl && (
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateSpreadArt((prev) => ({
                            ...(prev ?? spreadArt),
                            imageDataUrl: null,
                          }))
                        }
                        className="brutal-btn bg-white px-2 py-1 text-[10px] font-bold"
                      >
                        VECTOR
                      </button>
                    )}
                  </div>
                  <input
                    type="text"
                    maxLength={120}
                    aria-label="Spread map caption"
                    placeholder="Spread map caption (optional)"
                    value={spreadArt.caption}
                    onChange={(e) => {
                      const caption = e.target.value;
                      onUpdateSpreadArt(
                        (prev) => ({ ...(prev ?? spreadArt), caption }),
                        'spread:cap',
                      );
                    }}
                    className="w-full border-2 border-black bg-white px-2 py-1 text-[10px] font-bold"
                  />
                </div>
              )}
            </div>
          </div>
        )}

        {/* ================= STYLE TAB ================= */}
        {activeTab === 'style' && (
          <div className="space-y-3">
            {/* Project Metadata */}
            <div className="border-2 border-black bg-[#FFF6B3] p-2.5 space-y-2">
              <div>
                <label htmlFor="proj-title-in" className="block text-[10px] font-bold mb-1">
                  PROJECT TITLE (FOR EXPORTS)
                </label>
                <input
                  id="proj-title-in"
                  type="text"
                  maxLength={120}
                  value={project.title}
                  onChange={(e) => onUpdateProjectMeta({ title: e.target.value }, 'proj:title')}
                  onBlur={(e) => {
                    if (!e.target.value.trim()) {
                      onUpdateProjectMeta({ title: 'UNTITLED ZINE' }, 'proj:title');
                    }
                  }}
                  className="w-full border-2 border-black bg-white px-2 py-1 text-xs font-bold"
                />
              </div>
              <div>
                <label htmlFor="proj-subtitle-in" className="block text-[10px] font-bold mb-1">
                  SUBTITLE / TAGLINE
                </label>
                <input
                  id="proj-subtitle-in"
                  type="text"
                  maxLength={160}
                  value={project.subtitle}
                  onChange={(e) =>
                    onUpdateProjectMeta({ subtitle: e.target.value }, 'proj:subtitle')
                  }
                  className="w-full border-2 border-black bg-white px-2 py-1 text-xs"
                />
              </div>
              <div>
                <label htmlFor="proj-author-in" className="block text-[10px] font-bold mb-1">
                  AUTHOR / PUBLISHER
                </label>
                <input
                  id="proj-author-in"
                  type="text"
                  maxLength={80}
                  value={project.author}
                  onChange={(e) => onUpdateProjectMeta({ author: e.target.value }, 'proj:author')}
                  className="w-full border-2 border-black bg-white px-2 py-1 text-xs"
                />
              </div>
            </div>

            {/* 5 One-Click Zine Themes */}
            <div className="border-2 border-black bg-white p-3 brutal-shadow-sm space-y-2">
              <h3 className="text-[11px] font-bold bg-[#FFE600] border border-black inline-block px-1.5 py-0.5">
                ONE-CLICK ZINE THEMES
              </h3>
              <div className="space-y-1.5">
                {THEME_IDS.map((tid) => {
                  const th = ZINE_THEMES[tid];
                  const isActive =
                    project.style.themeId === tid &&
                    project.style.paperColor.toUpperCase() === th.paperColor.toUpperCase() &&
                    project.style.inkColor.toUpperCase() === th.inkColor.toUpperCase() &&
                    project.style.accentColor.toUpperCase() === th.accentColor.toUpperCase() &&
                    project.style.surfaceColor.toUpperCase() === th.surfaceColor.toUpperCase();
                  return (
                    <button
                      key={tid}
                      type="button"
                      aria-pressed={isActive}
                      onClick={() => onApplyTheme(tid)}
                      className={`brutal-btn w-full p-2 text-left flex items-center justify-between gap-2 ${
                        isActive ? 'bg-[#FFE600]' : 'bg-white hover:bg-[#FFF6B3]'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="text-[11px] font-bold leading-tight">{th.name}</div>
                        <div className="text-[10px] leading-tight">{th.tagline}</div>
                      </div>
                      <div className="flex items-center shrink-0 border-2 border-black">
                        <span
                          className="w-3.5 h-4 block border-r border-black"
                          title={`Paper: ${th.paperColor}`}
                          style={{ backgroundColor: th.paperColor }}
                        />
                        <span
                          className="w-3.5 h-4 block border-r border-black"
                          title={`Ink: ${th.inkColor}`}
                          style={{ backgroundColor: th.inkColor }}
                        />
                        <span
                          className="w-3.5 h-4 block border-r border-black"
                          title={`Surface: ${th.surfaceColor}`}
                          style={{ backgroundColor: th.surfaceColor }}
                        />
                        <span
                          className="w-3.5 h-4 block"
                          title={`Accent: ${th.accentColor}`}
                          style={{ backgroundColor: th.accentColor }}
                        />
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Custom Color Pickers */}
            <div className="border-2 border-black bg-white p-3 brutal-shadow-sm space-y-2">
              <h3 className="text-[11px] font-bold bg-[#FFE600] border border-black inline-block px-1.5 py-0.5">
                CUSTOM PALETTE
              </h3>
              <div className="grid grid-cols-2 gap-2">
                {(
                  [
                    { key: 'paperColor', label: 'PAPER' },
                    { key: 'inkColor', label: 'INK' },
                    { key: 'accentColor', label: 'ACCENT' },
                    { key: 'surfaceColor', label: 'SURFACE' },
                  ] as const
                ).map(({ key, label }) => (
                  <label
                    key={key}
                    className="border-2 border-black bg-[#FFF6B3] px-2 py-1.5 flex items-center justify-between gap-1 cursor-pointer"
                  >
                    <span className="text-[10px] font-bold">{label}</span>
                    <input
                      type="color"
                      value={project.style[key]}
                      onChange={(e) =>
                        onUpdateStyle({ [key]: e.target.value.toUpperCase() }, `style:color:${key}`)
                      }
                      className="w-7 h-5 border border-black bg-transparent cursor-pointer"
                    />
                  </label>
                ))}
              </div>
            </div>

            {/* Font Pairing */}
            <div className="border-2 border-black bg-white p-3 brutal-shadow-sm space-y-2">
              <h3 className="text-[11px] font-bold bg-[#FFE600] border border-black inline-block px-1.5 py-0.5">
                DOCUMENT FONT FAMILY
              </h3>
              <div className="space-y-1.5">
                {(() => {
                  const hasResolvedCustomFont = Boolean(
                    project.style.customFontId &&
                      customFonts.some((cf) => cf.id === project.style.customFontId),
                  );
                  return FONT_IDS.map((fid) => {
                    const isActive = !hasResolvedCustomFont && project.style.fontFamily === fid;
                    return (
                      <button
                        key={fid}
                        type="button"
                        aria-pressed={isActive}
                        onClick={() =>
                          onUpdateStyle({ fontFamily: fid, customFontId: undefined })
                        }
                        className={`brutal-btn w-full px-2.5 py-1.5 text-left text-[11px] font-bold ${
                          isActive
                            ? 'bg-[#FF2E93] text-black bg-pink-focus'
                            : 'bg-white text-black hover:bg-[#FFF6B3]'
                        }`}
                      >
                        {FONT_PAIRINGS[fid].label}
                      </button>
                    );
                  });
                })()}
              </div>

              {/* Custom Font Upload (.woff2 / .ttf / .otf) */}
              <div className="border-t-2 border-black pt-2 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-bold">
                    CUSTOM FONTS ({customFonts.length}/{MAX_CUSTOM_FONTS})
                  </span>
                  <input
                    ref={fontFileInputRef}
                    type="file"
                    accept=".woff2,.ttf,.otf"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) handleUploadCustomFont(f);
                      e.target.value = '';
                    }}
                    className="hidden"
                  />
                  <button
                    type="button"
                    disabled={customFonts.length >= MAX_CUSTOM_FONTS}
                    onClick={() => fontFileInputRef.current?.click()}
                    className="brutal-btn bg-[#FFE600] px-2 py-0.5 text-[10px] font-bold inline-flex items-center gap-1"
                  >
                    <Upload className="w-3 h-3" aria-hidden="true" />
                    UPLOAD FONT
                  </button>
                </div>
                {customFonts.map((cf) => {
                  const active = project.style.customFontId === cf.id;
                  return (
                    <div key={cf.id} className="flex items-center gap-1">
                      <button
                        type="button"
                        aria-pressed={active}
                        onClick={() => onUpdateStyle({ customFontId: cf.id })}
                        className={`brutal-btn flex-1 min-w-0 px-2 py-1 text-left text-[10px] font-bold truncate ${
                          active
                            ? 'bg-[#FF2E93] text-black bg-pink-focus'
                            : 'bg-[#FFF6B3] text-black'
                        }`}
                      >
                        {cf.name} ({cf.format})
                      </button>
                      <button
                        type="button"
                        aria-label={`Delete custom font ${cf.name}`}
                        onClick={() => onRemoveCustomFont(cf.id)}
                        className="border-2 border-black bg-white hover:bg-[#FF2E93] p-1 cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" aria-hidden="true" />
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Layout Metrics & Low-Ink */}
            <div className="border-2 border-black bg-white p-3 brutal-shadow-sm space-y-2.5">
              <h3 className="text-[11px] font-bold bg-[#FFE600] border border-black inline-block px-1.5 py-0.5">
                LAYOUT &amp; PLAYTEST
              </h3>

              <div>
                <div className="flex justify-between text-[10px] font-bold mb-1">
                  <label htmlFor="style-fontscale-slider">FONT SCALE</label>
                  <span className="tabular-nums">
                    {Math.round((project.style.fontScale ?? 1) * 100)}%
                  </span>
                </div>
                <input
                  id="style-fontscale-slider"
                  type="range"
                  min={80}
                  max={125}
                  step={5}
                  value={Math.round((project.style.fontScale ?? 1) * 100)}
                  onChange={(e) =>
                    onUpdateStyle(
                      { fontScale: Number(e.target.value) / 100 },
                      'style:fontScale',
                    )
                  }
                  className="brutal-range w-full"
                />
              </div>

              <div>
                <div className="flex justify-between text-[10px] font-bold mb-1">
                  <label htmlFor="style-pad-slider">PANEL PADDING</label>
                  <span className="tabular-nums">{project.style.panelPadding}px</span>
                </div>
                <input
                  id="style-pad-slider"
                  type="range"
                  min={12}
                  max={34}
                  value={project.style.panelPadding}
                  onChange={(e) =>
                    onUpdateStyle({ panelPadding: Number(e.target.value) }, 'style:pad')
                  }
                  className="brutal-range w-full"
                />
              </div>

              <div>
                <span className="block text-[10px] font-bold mb-1">BORDER WEIGHT</span>
                <div role="group" aria-label="Border Weight" className="grid grid-cols-4 gap-1">
                  {[1, 2, 3, 4].map((w) => (
                    <button
                      key={w}
                      type="button"
                      aria-pressed={project.style.borderWeight === w}
                      onClick={() => onUpdateStyle({ borderWeight: w })}
                      className={`brutal-btn py-1 text-[10px] font-bold tabular-nums ${
                        project.style.borderWeight === w
                          ? 'bg-black text-[#FFE600]'
                          : 'bg-white text-black'
                      }`}
                    >
                      {w}PX
                    </button>
                  ))}
                </div>
              </div>

              <label className="flex items-center gap-2 border-2 border-black bg-[#FFF6B3] p-2 text-[11px] font-bold cursor-pointer">
                <input
                  type="checkbox"
                  checked={project.style.lowInk}
                  onChange={(e) => onUpdateStyle({ lowInk: e.target.checked })}
                  className="w-4 h-4 accent-black"
                />
                LOW-INK PLAYTEST MODE (B&amp;W)
              </label>
            </div>
          </div>
        )}
      </div>
    </aside>
  );
}
