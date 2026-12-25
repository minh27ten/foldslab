import { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Columns3, Square } from 'lucide-react';
import {
  getActivePanelIds,
  getPanelPrintPosition,
  getPanelReadingLabel,
  PAPER_FORMATS,
} from '../core/presets';
import {
  getSheetPanelOrder,
  renderPanelToContext,
  renderSpreadToCanvas,
  resolvePanelSpreadSlice,
  type SheetSide,
} from '../core/panelRenderer';
import type {
  FoldType,
  PamphletProject,
  PanelId,
  StageMode,
  View2DMode,
  VisualGuideOptions,
} from '../core/types';
import { FoldPreview3D } from './FoldPreview3D';
import { QuickStartCard } from './QuickStartCard';

interface CenterStageProps {
  project: PamphletProject;
  stageMode: StageMode;
  view2DMode: View2DMode;
  selectedPanelId: PanelId;
  guides: VisualGuideOptions;
  customIcons?: Record<string, string>;
  customFontFamily?: string;
  fontTick?: number;
  onChangeView2DMode: (mode: View2DMode) => void;
  onSelectPanel: (panelId: PanelId) => void;
  onChangeFoldType: (foldType: FoldType) => void;
  onNotify?: (msg: string) => void;
  showQuickStart?: boolean;
  onDismissQuickStart?: () => void;
}

type ZoomOption = 'fit' | 50 | 75 | 100 | 125 | 150;
const ZOOM_OPTIONS: ZoomOption[] = ['fit', 50, 75, 100, 125, 150];

interface SpreadSheetCanvasProps {
  project: PamphletProject;
  side: SheetSide;
  label: string;
  selectedPanelId: PanelId;
  guides: VisualGuideOptions;
  customIcons?: Record<string, string>;
  customFontFamily?: string;
  fontTick?: number;
  zoom: ZoomOption;
  onSelectPanel: (panelId: PanelId) => void;
}

function SpreadSheetCanvas({
  project,
  side,
  label,
  selectedPanelId,
  guides,
  customIcons,
  customFontFamily,
  fontTick = 0,
  zoom,
  onSelectPanel,
}: SpreadSheetCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const projectRef = useRef(project);
  projectRef.current = project;
  const [imgTick, setImgTick] = useState(0);
  const spec = PAPER_FORMATS[project.format];
  const aspect = spec.sheetWidthMm / spec.sheetHeightMm;
  const order = getSheetPanelOrder(side, project.format);
  const p0 = project.panels.find((p) => p.id === order[0]);
  const p1 = project.panels.find((p) => p.id === order[1]);
  const p2 = order[2] ? project.panels.find((p) => p.id === order[2]) : undefined;
  const selectedOnSide: PanelId | null =
    selectedPanelId && order.includes(selectedPanelId) ? selectedPanelId : null;

  // High-res deterministic internal canvas dimensions (1260px for 3-col, 960px for 2-col)
  const internalW = order.length === 2 ? 960 : 1260;
  const internalH = Math.round(internalW / aspect);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    if (canvas.width !== internalW || canvas.height !== internalH) {
      canvas.width = internalW;
      canvas.height = internalH;
    }
    renderSpreadToCanvas({
      project: projectRef.current,
      side,
      canvas,
      selectedPanelId: selectedOnSide,
      guides,
      customIcons,
      customFontFamily,
      onImageLoaded: () => setImgTick((t) => t + 1),
    });
  }, [
    p0,
    p1,
    p2,
    project.format,
    project.foldType,
    project.style,
    project.spreadArt,
    side,
    selectedOnSide,
    guides.showFoldLines,
    guides.showGuides,
    guides.lowInkOverride,
    customIcons,
    customFontFamily,
    fontTick,
    internalW,
    internalH,
    imgTick,
  ]);

  const handleCanvasClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width <= 0) return;
    const relX = (e.clientX - rect.left) / rect.width;
    const colIdx = Math.max(0, Math.min(order.length - 1, Math.floor(relX * order.length)));
    onSelectPanel(order[colIdx]);
  };

  const baseMaxW = spec.layoutKind === 'onepage-portrait' ? 620 : 820;
  const baseZoomW = spec.layoutKind === 'onepage-portrait' ? 560 : 740;
  const displayStyle: React.CSSProperties =
    zoom === 'fit'
      ? { width: '100%', maxWidth: `${baseMaxW}px`, height: 'auto' }
      : { width: `${Math.round((baseZoomW * zoom) / 100)}px`, height: 'auto' };

  return (
    <div
      data-testid={`sheet-${side}`}
      className={`flex flex-col items-center ${zoom === 'fit' ? 'w-full' : 'w-fit'}`}
    >
      <div
        style={{ width: zoom === 'fit' ? '100%' : displayStyle.width, maxWidth: zoom === 'fit' ? `${baseMaxW}px` : undefined }}
        className="flex items-center justify-between gap-2 mb-1.5"
      >
        <span className="border-2 border-black bg-black text-[#FFE600] px-2 py-0.5 text-[10px] font-bold">
          {label}
        </span>
        <div className="flex items-center gap-1">
          {order.map((pid) => (
            <button
              key={pid}
              type="button"
              aria-pressed={selectedPanelId === pid}
              onClick={() => onSelectPanel(pid)}
              className={`border-2 border-black px-1.5 py-0.5 text-[10px] font-bold cursor-pointer ${
                selectedPanelId === pid
                  ? 'bg-[#FF2E93] text-black bg-pink-focus'
                  : 'bg-white text-black hover:bg-[#FFE600]'
              }`}
            >
              {pid}
            </button>
          ))}
        </div>
      </div>

      <div className="border-4 border-black bg-white brutal-shadow-lg inline-block" style={displayStyle}>
        <canvas
          ref={canvasRef}
          data-testid={`spread-canvas-${side}`}
          onClick={handleCanvasClick}
          className="block w-full h-auto cursor-pointer"
          title="Click any panel to select it for editing"
        />
      </div>
    </div>
  );
}

interface SinglePanelCanvasProps {
  project: PamphletProject;
  panelId: PanelId;
  guides: VisualGuideOptions;
  customIcons?: Record<string, string>;
  customFontFamily?: string;
  fontTick?: number;
  zoom: ZoomOption;
  onSelectPanel: (panelId: PanelId) => void;
}

function SinglePanelCanvas({
  project,
  panelId,
  guides,
  customIcons,
  customFontFamily,
  fontTick = 0,
  zoom,
  onSelectPanel,
}: SinglePanelCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [imgTick, setImgTick] = useState(0);
  const spec = PAPER_FORMATS[project.format];
  const panel = project.panels.find((p) => p.id === panelId) ?? project.panels[0];
  const activeIds = getActivePanelIds(project.format);
  const currentIdx = activeIds.indexOf(panel.id);

  const internalW = 630;
  const internalH = Math.round(internalW * (spec.panelHeightMm / spec.panelWidthMm));

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    if (canvas.width !== internalW || canvas.height !== internalH) {
      canvas.width = internalW;
      canvas.height = internalH;
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    renderPanelToContext(ctx, 0, 0, {
      panel,
      style: project.style,
      width: internalW,
      height: internalH,
      selected: false,
      showGuides: guides.showGuides,
      showOverflowWarning: true,
      lowInkOverride: guides.lowInkOverride,
      customIcons,
      customFontFamily,
      spreadOverlaySlice: resolvePanelSpreadSlice(project, panel.id),
      onImageLoaded: () => setImgTick((t) => t + 1),
    });
  }, [panel, project, guides, customIcons, customFontFamily, fontTick, internalW, internalH, imgTick]);

  const targetWidth =
    zoom === 'fit' ? 380 : Math.round((360 * zoom) / 100);

  const prevPanel = () => {
    const nextIdx = (currentIdx - 1 + activeIds.length) % activeIds.length;
    onSelectPanel(activeIds[nextIdx]);
  };

  const nextPanel = () => {
    const nextIdx = (currentIdx + 1) % activeIds.length;
    onSelectPanel(activeIds[nextIdx]);
  };

  return (
    <div className="flex flex-col items-center gap-3">
      <div className="flex items-center gap-2 border-2 border-black bg-white px-2.5 py-1.5 brutal-shadow-sm">
        <button
          type="button"
          onClick={prevPanel}
          aria-label="Previous panel"
          className="brutal-btn bg-[#FFE600] text-black p-1"
        >
          <ChevronLeft className="w-3.5 h-3.5" aria-hidden="true" />
        </button>
        <div className="text-center px-2">
          <div className="text-xs font-bold">
            {getPanelReadingLabel(panel.id, project.format)}
          </div>
          <div className="text-[10px] font-bold">
            Physical Print Position: {getPanelPrintPosition(panel.id, project.format)}
          </div>
        </div>
        <button
          type="button"
          onClick={nextPanel}
          aria-label="Next panel"
          className="brutal-btn bg-[#FFE600] text-black p-1"
        >
          <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
        </button>
      </div>

      <div
        className="border-4 border-black bg-white brutal-shadow-lg"
        style={{ width: `${targetWidth}px`, maxWidth: '100%' }}
      >
        <canvas
          ref={canvasRef}
          data-testid="single-panel-canvas"
          className="block w-full h-auto"
        />
      </div>
    </div>
  );
}

export function CenterStage({
  project,
  stageMode,
  view2DMode,
  selectedPanelId,
  guides,
  customIcons,
  customFontFamily,
  fontTick = 0,
  onChangeView2DMode,
  onSelectPanel,
  onChangeFoldType,
  onNotify,
  showQuickStart = false,
  onDismissQuickStart,
}: CenterStageProps) {
  const [zoom, setZoom] = useState<ZoomOption>('fit');
  const spec = PAPER_FORMATS[project.format];

  if (stageMode === '3d') {
    return (
      <main className="order-1 lg:order-2 flex-1 min-w-0 min-h-[540px] lg:min-h-0 shrink-0 lg:shrink drafting-grid flex flex-col overflow-hidden">
        {showQuickStart && onDismissQuickStart && (
          <QuickStartCard onDismiss={onDismissQuickStart} />
        )}
        <FoldPreview3D
          project={project}
          lowInk={Boolean(guides.lowInkOverride)}
          customIcons={customIcons}
          customFontFamily={customFontFamily}
          fontTick={fontTick}
          onChangeFoldType={onChangeFoldType}
          onSelectPanel={onSelectPanel}
          onNotify={onNotify}
        />
      </main>
    );
  }

  return (
    <main className="order-1 lg:order-2 flex-1 min-w-0 min-h-[520px] lg:min-h-0 shrink-0 lg:shrink drafting-grid flex flex-col overflow-hidden">
      {/* 2D Stage Sub-Toolbar */}
      <div className="bg-white border-b-4 border-black px-3 py-2 flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 flex-wrap">
          <div role="group" aria-label="2D Layout View" className="flex border-2 border-black">
            <button
              type="button"
              onClick={() => onChangeView2DMode('spread')}
              aria-pressed={view2DMode === 'spread'}
              className={`px-2.5 py-1 text-[10px] font-bold flex items-center gap-1 border-r-2 border-black cursor-pointer whitespace-nowrap ${
                view2DMode === 'spread'
                  ? 'bg-[#FFE600] text-black'
                  : 'bg-white text-black hover:bg-[#FFF6B3]'
              }`}
            >
              <Columns3 className="w-3.5 h-3.5" aria-hidden="true" />
              PRINT SPREAD
            </button>
            <button
              type="button"
              onClick={() => onChangeView2DMode('single')}
              aria-pressed={view2DMode === 'single'}
              className={`px-2.5 py-1 text-[10px] font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap ${
                view2DMode === 'single'
                  ? 'bg-[#FFE600] text-black'
                  : 'bg-white text-black hover:bg-[#FFF6B3]'
              }`}
            >
              <Square className="w-3 h-3" aria-hidden="true" />
              SINGLE PANEL
            </button>
          </div>

          <span className="text-[10px] font-bold border-2 border-black bg-[#FFF6B3] px-2 py-1 tabular-nums whitespace-nowrap">
            {spec.sheetWidthMm}×{spec.sheetHeightMm}mm · {spec.sheetWidthPx300}×{spec.sheetHeightPx300}px @ 300 DPI
          </span>
        </div>

        {/* Zoom Controls */}
        <div role="group" aria-label="Canvas Zoom" className="flex items-center gap-1">
          <span className="text-[10px] font-bold mr-1">ZOOM:</span>
          {ZOOM_OPTIONS.map((opt) => (
            <button
              key={String(opt)}
              type="button"
              onClick={() => setZoom(opt)}
              aria-pressed={zoom === opt}
              className={`border-2 border-black px-1.5 py-0.5 text-[10px] font-bold cursor-pointer tabular-nums ${
                zoom === opt
                  ? 'bg-black text-[#FFE600]'
                  : 'bg-white text-black hover:bg-[#FFE600]'
              }`}
            >
              {opt === 'fit' ? 'FIT' : `${opt}%`}
            </button>
          ))}
        </div>
      </div>

      {showQuickStart && onDismissQuickStart && (
        <QuickStartCard onDismiss={onDismissQuickStart} />
      )}

      {/* Scrollable Drafting Canvas Area */}
      <div className="flex-1 overflow-auto p-5">
        {view2DMode === 'single' ? (
          <div className="w-fit min-w-full min-h-full flex items-start justify-center pb-8">
            <SinglePanelCanvas
              project={project}
              panelId={selectedPanelId}
              guides={guides}
              customIcons={customIcons}
              customFontFamily={customFontFamily}
              fontTick={fontTick}
              zoom={zoom}
              onSelectPanel={onSelectPanel}
            />
          </div>
        ) : spec.layoutKind === 'trifold' ? (
          <div className="w-fit min-w-full flex flex-col items-center gap-7 pb-10">
            <SpreadSheetCanvas
              project={project}
              side="outside"
              label="SHEET A — OUTSIDE SPREAD [P2 FLAP | P6 BACK | P1 COVER]"
              selectedPanelId={selectedPanelId}
              guides={guides}
              customIcons={customIcons}
              customFontFamily={customFontFamily}
              fontTick={fontTick}
              zoom={zoom}
              onSelectPanel={onSelectPanel}
            />
            <SpreadSheetCanvas
              project={project}
              side="inside"
              label="SHEET B — INSIDE SPREAD [P3 LEFT | P4 CENTER | P5 RIGHT]"
              selectedPanelId={selectedPanelId}
              guides={guides}
              customIcons={customIcons}
              customFontFamily={customFontFamily}
              fontTick={fontTick}
              zoom={zoom}
              onSelectPanel={onSelectPanel}
            />
          </div>
        ) : spec.layoutKind === 'bifold' ? (
          <div className="w-fit min-w-full flex flex-col items-center gap-7 pb-10">
            <SpreadSheetCanvas
              project={project}
              side="outside"
              label="SHEET A — BI-FOLD OUTSIDE [P4 BACK | P1 COVER]"
              selectedPanelId={selectedPanelId}
              guides={guides}
              customIcons={customIcons}
              customFontFamily={customFontFamily}
              fontTick={fontTick}
              zoom={zoom}
              onSelectPanel={onSelectPanel}
            />
            <SpreadSheetCanvas
              project={project}
              side="inside"
              label="SHEET B — BI-FOLD INSIDE [P2 LEFT | P3 RIGHT]"
              selectedPanelId={selectedPanelId}
              guides={guides}
              customIcons={customIcons}
              customFontFamily={customFontFamily}
              fontTick={fontTick}
              zoom={zoom}
              onSelectPanel={onSelectPanel}
            />
          </div>
        ) : (
          <div className="w-fit min-w-full flex flex-col items-center gap-6 pb-10">
            <SpreadSheetCanvas
              project={project}
              side="onepage"
              label={
                spec.layoutKind === 'onepage-portrait'
                  ? 'ONE-PAGE PORTRAIT — [P1 COL 1 | P2 COL 2]'
                  : 'ONE-PAGE SHEET — [P1 COL 1 | P2 COL 2 | P3 COL 3]'
              }
              selectedPanelId={selectedPanelId}
              guides={guides}
              customIcons={customIcons}
              customFontFamily={customFontFamily}
              fontTick={fontTick}
              zoom={zoom}
              onSelectPanel={onSelectPanel}
            />
          </div>
        )}
      </div>
    </main>
  );
}
