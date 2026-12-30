import { useEffect, useMemo, useRef, useState } from 'react';
import { Camera, FlipHorizontal2, RotateCcw } from 'lucide-react';
import {
  exportFoldMockup3DPngBlobAsync,
  type Mockup3DBackground,
} from '../core/mockup3dExporter';
import { getActivePanelIds, PAPER_FORMATS } from '../core/presets';
import { renderPanelToContext, resolvePanelSpreadSlice } from '../core/panelRenderer';
import type { FoldType, PamphletProject, PanelData, PanelId, ZineStyle } from '../core/types';

interface FoldPreview3DProps {
  project: PamphletProject;
  selectedPanelId?: PanelId;
  lowInk: boolean;
  customIcons?: Record<string, string>;
  customFontFamily?: string;
  fontTick?: number;
  onChangeFoldType: (foldType: FoldType) => void;
  onSelectPanel: (panelId: PanelId) => void;
  onNotify?: (msg: string) => void;
}

interface LeafFaceCanvasProps {
  project: PamphletProject;
  panel: PanelData | null;
  style: ZineStyle;
  projectTitle: string;
  lowInk: boolean;
  customIcons?: Record<string, string>;
  customFontFamily?: string;
  fontTick?: number;
  width: number;
  height: number;
  isBackPlate?: boolean;
}

function LeafFaceCanvas({
  project,
  panel,
  style,
  projectTitle,
  lowInk,
  customIcons,
  customFontFamily,
  fontTick = 0,
  width,
  height,
  isBackPlate,
}: LeafFaceCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [imgTick, setImgTick] = useState(0);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const cw = Math.round(width * dpr);
    const ch = Math.round(height * dpr);
    if (canvas.width !== cw || canvas.height !== ch) {
      canvas.width = cw;
      canvas.height = ch;
    }

    if (panel) {
      renderPanelToContext(ctx, 0, 0, {
        panel,
        style,
        width: cw,
        height: ch,
        selected: false,
        showGuides: false,
        lowInkOverride: lowInk,
        customIcons,
        customFontFamily,
        spreadOverlaySlice: resolvePanelSpreadSlice(project, panel.id),
        onImageLoaded: () => setImgTick((t) => t + 1),
      });
    } else if (isBackPlate) {
      ctx.fillStyle = lowInk ? '#FFFFFF' : style.paperColor;
      ctx.fillRect(0, 0, cw, ch);
      ctx.strokeStyle = lowInk ? '#000000' : style.inkColor;
      ctx.lineWidth = 4 * dpr;
      ctx.strokeRect(12 * dpr, 12 * dpr, cw - 24 * dpr, ch - 24 * dpr);
      ctx.fillStyle = lowInk ? '#000000' : style.inkColor;
      ctx.font = `700 ${12 * dpr}px 'Space Mono', Consolas, monospace`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('ONE-PAGE BLANK BACK', cw / 2, ch / 2 - 10 * dpr);
      ctx.font = `400 ${10 * dpr}px 'Space Mono', Consolas, monospace`;
      ctx.fillText(projectTitle.toUpperCase(), cw / 2, ch / 2 + 10 * dpr, cw - 40 * dpr);
    }
  }, [project, panel, style, projectTitle, lowInk, customIcons, customFontFamily, fontTick, width, height, isBackPlate, imgTick]);

  return (
    <canvas
      ref={canvasRef}
      style={{ width: `${width}px`, height: `${height}px` }}
      className="block w-full h-full select-none pointer-events-none"
    />
  );
}

const FOLD_PRESETS = [
  { id: 'flat', label: 'FLAT', pct: 0, rx: -8, ry: 0 },
  { id: 'standing', label: 'STANDING DISPLAY', pct: 46, rx: -14, ry: -24 },
  { id: 'half', label: 'HALF-OPEN', pct: 68, rx: -12, ry: -20 },
  { id: 'closed', label: 'CLOSED', pct: 100, rx: -8, ry: -14 },
] as const;

export function FoldPreview3D({
  project,
  selectedPanelId,
  lowInk,
  customIcons,
  customFontFamily,
  fontTick = 0,
  onChangeFoldType,
  onSelectPanel,
  onNotify,
}: FoldPreview3DProps) {
  const [foldPercent, setFoldPercent] = useState<number>(46);
  const [rotX, setRotX] = useState<number>(-14);
  const [rotY, setRotY] = useState<number>(-24);
  const [mockupBg, setMockupBg] = useState<Mockup3DBackground>('butter');
  const [exporting3d, setExporting3d] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const dragRef = useRef<{ startX: number; startY: number; baseRx: number; baseRy: number } | null>(
    null,
  );
  const stageRef = useRef<HTMLDivElement | null>(null);
  const [stageSize, setStageSize] = useState<{ w: number; h: number }>({ w: 720, h: 520 });

  useEffect(() => {
    const el = stageRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect;
      if (!rect || rect.width <= 0 || rect.height <= 0) return;
      setStageSize((prev) =>
        Math.abs(prev.w - rect.width) < 1 && Math.abs(prev.h - rect.height) < 1
          ? prev
          : { w: rect.width, h: rect.height },
      );
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const spec = PAPER_FORMATS[project.format];
  const isTwoCol = spec.sheetCols === 2;
  const canFold = spec.layoutKind !== 'onepage-portrait';
  const panelAspect = spec.panelHeightMm / spec.panelWidthMm;
  const maxWByWidth = Math.floor((stageSize.w - 36) / (isTwoCol ? 2.25 : 3.12));
  const maxWByHeight = Math.floor((stageSize.h - 96) / panelAspect);
  const leafW = Math.max(108, Math.min(isTwoCol ? 245 : 205, maxWByWidth, maxWByHeight));
  const leafH = Math.round(leafW * panelAspect);

  const panelById = useMemo(
    () => new Map<PanelId, PanelData>(project.panels.map((p) => [p.id, p])),
    [project.panels],
  );

  // Physical Leaf-to-Logical Panel mapping
  const leftFront = spec.isTrifold ? panelById.get('P3') ?? null : panelById.get('P1') ?? null;
  const centerFront = spec.isTrifold ? panelById.get('P4') ?? null : panelById.get('P2') ?? null;
  const rightFront = spec.isTrifold ? panelById.get('P5') ?? null : panelById.get('P3') ?? null;

  const leftBack = spec.isTrifold ? panelById.get('P1') ?? null : null;
  const centerBack = spec.isTrifold ? panelById.get('P6') ?? null : null;
  const rightBack = spec.isTrifold ? panelById.get('P2') ?? null : null;

  const bifoldLeftFront = panelById.get('P2') ?? null;
  const bifoldLeftBack = panelById.get('P1') ?? null;
  const bifoldRightFront = panelById.get('P3') ?? null;
  const bifoldRightBack = panelById.get('P4') ?? null;

  const portraitLeftFront = panelById.get('P1') ?? null;
  const portraitRightFront = panelById.get('P2') ?? null;

  const t = foldPercent / 100;
  const leftAngle = t * 176.5;
  const rightAngle = project.foldType === 'c-fold' ? -t * 178.5 : t * 177;
  const leftZLift = project.foldType === 'c-fold' ? t * 7.5 : t * 2.0;
  const bifoldAngle = t * 88;
  const creaseShade = Math.sin(t * Math.PI * 0.5) * 0.22;
  const creaseChannel = Math.max(0, Math.min(255, Math.round(255 * (1 - creaseShade))));
  const creaseFillHex = `#${creaseChannel.toString(16).padStart(2, '0').repeat(3)}`;
  const creaseInnerChannel = Math.max(0, Math.min(255, Math.round(255 * (1 - creaseShade * 0.85))));
  const creaseInnerFillHex = `#${creaseInnerChannel.toString(16).padStart(2, '0').repeat(3)}`;

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    setIsDragging(true);
    dragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      baseRx: rotX,
      baseRy: rotY,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current) return;
    const dx = e.clientX - dragRef.current.startX;
    const dy = e.clientY - dragRef.current.startY;
    setRotY(dragRef.current.baseRy + dx * 0.45);
    setRotX(Math.max(-65, Math.min(65, dragRef.current.baseRx - dy * 0.35)));
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    setIsDragging(false);
    dragRef.current = null;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  };

  const applyPreset = (preset: (typeof FOLD_PRESETS)[number]) => {
    setFoldPercent(preset.pct);
    setRotX(preset.rx);
    setRotY(preset.ry);
  };

  const handleFlipSide = () => {
    setRotY((prev) => prev + 180);
  };

  const handleResetView = () => {
    setFoldPercent(46);
    setRotX(-14);
    setRotY(-24);
  };

  const handleExport3dPng = async () => {
    if (exporting3d) return;
    setExporting3d(true);
    try {
      const blob = await exportFoldMockup3DPngBlobAsync({
        project,
        foldPercent: spec.layoutKind === 'onepage-portrait' ? 0 : foldPercent,
        rotX,
        rotY,
        lowInk,
        background: mockupBg,
        customIcons,
        customFontFamily,
      });
      const slug =
        project.title
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-|-$/g, '') || 'foldslab';
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${slug}-3d-mockup.png`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.setTimeout(() => URL.revokeObjectURL(url), 15000);
      onNotify?.(`Exported 3D Fold Mockup PNG (${mockupBg.toUpperCase()} BG)!`);
    } catch (err) {
      onNotify?.(`3D PNG export failed: ${err instanceof Error ? err.message : 'Unknown error'}`);
    } finally {
      setExporting3d(false);
    }
  };

  const normalizedY = (((rotY % 360) + 360) % 360);
  const viewingBack = normalizedY > 90 && normalizedY < 270;

  return (
    <div
      data-testid="fold-preview-3d"
      data-fold-percent={canFold ? foldPercent : 0}
      data-fold-type={project.foldType}
      className="flex-1 flex flex-col h-full min-h-[340px] lg:min-h-[500px] relative overflow-hidden"
    >
      {/* Top Controls Bar */}
      <div className="bg-white border-b-4 border-black px-2.5 py-1.5 flex flex-wrap items-center justify-between gap-1.5 z-10">
        <div className="flex items-center gap-1.5 flex-wrap">
          <span className="text-[10px] font-bold bg-[#FFE600] border-2 border-black px-1.5 py-0.5">
            {spec.layoutKind === 'bifold'
              ? 'BI-FOLD BOOKLET'
              : spec.layoutKind === 'onepage-portrait'
                ? 'PORTRAIT SHEET'
                : 'FOLD TYPE'}
          </span>
          {!isTwoCol && (
            <div role="group" aria-label="Fold Type" className="flex border-2 border-black">
              <button
                type="button"
                onClick={() => onChangeFoldType('c-fold')}
                aria-pressed={project.foldType === 'c-fold'}
                className={`px-2.5 py-1 text-[10px] font-bold border-r-2 border-black cursor-pointer whitespace-nowrap ${
                  project.foldType === 'c-fold'
                    ? 'bg-[#FF2E93] text-black bg-pink-focus'
                    : 'bg-white text-black hover:bg-[#FFF6B3]'
                }`}
              >
                C-FOLD (LETTER)
              </button>
              <button
                type="button"
                onClick={() => onChangeFoldType('z-fold')}
                aria-pressed={project.foldType === 'z-fold'}
                className={`px-2.5 py-1 text-[10px] font-bold cursor-pointer whitespace-nowrap ${
                  project.foldType === 'z-fold'
                    ? 'bg-[#FF2E93] text-black bg-pink-focus'
                    : 'bg-white text-black hover:bg-[#FFF6B3]'
                }`}
              >
                Z-FOLD (ACCORDION)
              </button>
            </div>
          )}
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          {FOLD_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              disabled={!canFold}
              aria-pressed={canFold ? foldPercent === preset.pct : preset.pct === 0}
              onClick={() => applyPreset(preset)}
              className={`brutal-btn px-2 py-1 text-[10px] font-bold whitespace-nowrap ${
                (canFold ? foldPercent === preset.pct : preset.pct === 0)
                  ? 'bg-[#FFE600] text-black'
                  : 'bg-white text-black hover:bg-[#FFF6B3]'
              }`}
            >
              {preset.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          <button
            type="button"
            onClick={handleFlipSide}
            className="brutal-btn bg-pink-focus bg-[#FF2E93] text-black px-2 py-1 text-[10px] font-bold flex items-center gap-1 whitespace-nowrap"
          >
            <FlipHorizontal2 className="w-3.5 h-3.5" aria-hidden="true" />
            FLIP SIDE
          </button>
          <button
            type="button"
            onClick={handleResetView}
            aria-label="Reset 3D Orbit"
            className="brutal-btn bg-white text-black px-2 py-1 text-[10px] font-bold flex items-center gap-1 whitespace-nowrap"
          >
            <RotateCcw className="w-3 h-3" aria-hidden="true" />
            RESET
          </button>
          <select
            aria-label="3D Mockup Background"
            value={mockupBg}
            onChange={(e) => setMockupBg(e.target.value as Mockup3DBackground)}
            className="h-7 border-2 border-black bg-white px-1.5 text-[10px] font-bold cursor-pointer"
          >
            <option value="transparent">BG: TRANSPARENT</option>
            <option value="butter">BG: BUTTER GRID</option>
            <option value="white">BG: WHITE</option>
            <option value="yellow">BG: SIGNAL YELLOW</option>
          </select>
          <button
            type="button"
            disabled={exporting3d}
            onClick={() => void handleExport3dPng()}
            className="brutal-btn bg-[#FFE600] text-black px-2 py-1 text-[10px] font-bold flex items-center gap-1 whitespace-nowrap"
          >
            <Camera className="w-3.5 h-3.5" aria-hidden="true" />
            {exporting3d ? 'RENDERING...' : 'EXPORT 3D PNG'}
          </button>
        </div>
      </div>

      {/* Interactive 3D Viewport */}
      <div
        ref={stageRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        className={`flex-1 flex items-center justify-center relative select-none touch-none ${
          isDragging ? 'cursor-grabbing' : 'cursor-grab'
        }`}
        style={{ perspective: '1700px' }}
      >
        {/* Top-left orientation hint */}
        <div className="absolute top-3 left-3 z-10 pointer-events-none flex items-center gap-2">
          <span className="border-2 border-black bg-white px-2 py-1 text-[10px] font-bold brutal-shadow-sm">
            DRAG TO ORBIT · {viewingBack ? 'OUTSIDE FACING' : 'INSIDE FACING'}
          </span>
          <span className="border-2 border-black bg-[#FFE600] px-2 py-1 text-[10px] font-bold brutal-shadow-sm tabular-nums">
            {canFold ? `FOLD: ${foldPercent}%` : 'FLAT SHEET'}
          </span>
        </div>

        {/* 3D Paper Model Rig */}
        {isTwoCol ? (
          <div
            style={{
              width: `${leafW * 2}px`,
              height: `${leafH}px`,
              position: 'relative',
              transformStyle: 'preserve-3d',
              transform: `rotateX(${rotX}deg) rotateY(${rotY}deg)`,
              transition: isDragging ? 'none' : 'transform 260ms cubic-bezier(0.16, 1, 0.3, 1)',
            }}
          >
            {/* LEFT LEAF (Bi-Fold P2/P1 or Portrait P1/Blank) */}
            <div
              style={{
                position: 'absolute',
                top: 0,
                left: 0,
                width: `${leafW}px`,
                height: `${leafH}px`,
                transformOrigin: 'right center',
                transformStyle: 'preserve-3d',
                transform: `rotateY(${spec.layoutKind === 'bifold' ? bifoldAngle : 0}deg)`,
                transition: 'transform 160ms ease-out',
              }}
            >
              <div
                className="absolute inset-0 border-2 border-black bg-white"
                style={{ backfaceVisibility: 'hidden', transform: 'translateZ(0.8px)' }}
              >
                <LeafFaceCanvas
                  project={project}
                  panel={spec.layoutKind === 'bifold' ? bifoldLeftFront : portraitLeftFront}
                  style={project.style}
                  projectTitle={project.title}
                  lowInk={lowInk}
                  customIcons={customIcons}
                  customFontFamily={customFontFamily}
                  fontTick={fontTick}
                  width={leafW}
                  height={leafH}
                />
                {spec.layoutKind === 'bifold' && creaseShade > 0.02 && (
                  <div
                    className="absolute top-0 bottom-0 right-0 w-1.5 pointer-events-none"
                    style={{ backgroundColor: creaseFillHex }}
                  />
                )}
              </div>
              <div
                className="absolute inset-0 border-2 border-black bg-white"
                style={{ backfaceVisibility: 'hidden', transform: 'rotateY(180deg) translateZ(0.8px)' }}
              >
                <LeafFaceCanvas
                  project={project}
                  panel={spec.layoutKind === 'bifold' ? bifoldLeftBack : null}
                  style={project.style}
                  projectTitle={project.title}
                  lowInk={lowInk}
                  customIcons={customIcons}
                  customFontFamily={customFontFamily}
                  fontTick={fontTick}
                  width={leafW}
                  height={leafH}
                  isBackPlate={spec.layoutKind !== 'bifold'}
                />
              </div>
            </div>

            {/* RIGHT LEAF (Bi-Fold P3/P4 or Portrait P2/Blank) */}
            <div
              style={{
                position: 'absolute',
                top: 0,
                left: `${leafW}px`,
                width: `${leafW}px`,
                height: `${leafH}px`,
                transformOrigin: 'left center',
                transformStyle: 'preserve-3d',
                transform: `rotateY(${spec.layoutKind === 'bifold' ? -bifoldAngle : 0}deg)`,
                transition: 'transform 160ms ease-out',
              }}
            >
              <div
                className="absolute inset-0 border-2 border-black bg-white"
                style={{ backfaceVisibility: 'hidden', transform: 'translateZ(0.8px)' }}
              >
                <LeafFaceCanvas
                  project={project}
                  panel={spec.layoutKind === 'bifold' ? bifoldRightFront : portraitRightFront}
                  style={project.style}
                  projectTitle={project.title}
                  lowInk={lowInk}
                  customIcons={customIcons}
                  customFontFamily={customFontFamily}
                  fontTick={fontTick}
                  width={leafW}
                  height={leafH}
                />
                {spec.layoutKind === 'bifold' && creaseShade > 0.02 && (
                  <div
                    className="absolute top-0 bottom-0 left-0 w-1.5 pointer-events-none"
                    style={{ backgroundColor: creaseFillHex }}
                  />
                )}
              </div>
              <div
                className="absolute inset-0 border-2 border-black bg-white"
                style={{ backfaceVisibility: 'hidden', transform: 'rotateY(180deg) translateZ(0.8px)' }}
              >
                <LeafFaceCanvas
                  project={project}
                  panel={spec.layoutKind === 'bifold' ? bifoldRightBack : null}
                  style={project.style}
                  projectTitle={project.title}
                  lowInk={lowInk}
                  customIcons={customIcons}
                  customFontFamily={customFontFamily}
                  fontTick={fontTick}
                  width={leafW}
                  height={leafH}
                  isBackPlate={spec.layoutKind !== 'bifold'}
                />
              </div>
            </div>
          </div>
        ) : (
        <div
          style={{
            width: `${leafW}px`,
            height: `${leafH}px`,
            position: 'relative',
            transformStyle: 'preserve-3d',
            transform: `rotateX(${rotX}deg) rotateY(${rotY}deg)`,
            transition: isDragging ? 'none' : 'transform 260ms cubic-bezier(0.16, 1, 0.3, 1)',
          }}
        >
          {/* CENTER LEAF (Inside P4 / Outside P6) */}
          <div
            style={{
              position: 'absolute',
              inset: 0,
              transformStyle: 'preserve-3d',
            }}
          >
            {/* Front Face (Inside Center P4) */}
            <div
              className="absolute inset-0 border-2 border-black bg-white"
              style={{
                backfaceVisibility: 'hidden',
                transform: 'translateZ(0.8px)',
              }}
            >
              <LeafFaceCanvas
                project={project}
                panel={centerFront}
                style={project.style}
                projectTitle={project.title}
                lowInk={lowInk}
                customIcons={customIcons}
                customFontFamily={customFontFamily}
                fontTick={fontTick}
                width={leafW}
                height={leafH}
              />
            </div>

            {/* Back Face (Outside Center P6 Back Cover) */}
            <div
              className="absolute inset-0 border-2 border-black bg-white"
              style={{
                backfaceVisibility: 'hidden',
                transform: 'rotateY(180deg) translateZ(0.8px)',
              }}
            >
              <LeafFaceCanvas
                project={project}
                panel={centerBack}
                style={project.style}
                projectTitle={project.title}
                lowInk={lowInk}
                customIcons={customIcons}
                customFontFamily={customFontFamily}
                fontTick={fontTick}
                width={leafW}
                height={leafH}
                isBackPlate={!spec.isTrifold}
              />
            </div>

            {/* LEFT LEAF (Hinged at Center Left Edge - Inside P3 / Outside P1 Front Cover) */}
            <div
              style={{
                position: 'absolute',
                top: 0,
                left: `${-leafW}px`,
                width: `${leafW}px`,
                height: `${leafH}px`,
                transformOrigin: 'right center',
                transformStyle: 'preserve-3d',
                transform: `translateZ(${leftZLift}px) rotateY(${leftAngle}deg)`,
                transition: 'transform 160ms ease-out',
              }}
            >
              {/* Front Face (Inside Left P3) */}
              <div
                className="absolute inset-0 border-2 border-black bg-white"
                style={{
                  backfaceVisibility: 'hidden',
                  transform: 'translateZ(0.8px)',
                }}
              >
                <LeafFaceCanvas
                  project={project}
                  panel={leftFront}
                  style={project.style}
                  projectTitle={project.title}
                  lowInk={lowInk}
                  customIcons={customIcons}
                  customFontFamily={customFontFamily}
                  fontTick={fontTick}
                  width={leafW}
                  height={leafH}
                />
                {/* Solid blended crease seam strip (zero transparency/gradients) */}
                {creaseShade > 0.02 && (
                  <div
                    className="absolute top-0 bottom-0 right-0 w-1.5 pointer-events-none"
                    style={{ backgroundColor: creaseFillHex }}
                  />
                )}
              </div>

              {/* Back Face (Outside Right = P1 Front Cover!) */}
              <div
                className="absolute inset-0 border-2 border-black bg-white"
                style={{
                  backfaceVisibility: 'hidden',
                  transform: 'rotateY(180deg) translateZ(0.8px)',
                }}
              >
                <LeafFaceCanvas
                  project={project}
                  panel={leftBack}
                  style={project.style}
                  projectTitle={project.title}
                  lowInk={lowInk}
                  customIcons={customIcons}
                  customFontFamily={customFontFamily}
                  fontTick={fontTick}
                  width={leafW}
                  height={leafH}
                  isBackPlate={!spec.isTrifold}
                />
                {creaseShade > 0.02 && (
                  <div
                    className="absolute top-0 bottom-0 left-0 w-1.5 pointer-events-none"
                    style={{ backgroundColor: creaseInnerFillHex }}
                  />
                )}
              </div>
            </div>

            {/* RIGHT LEAF (Hinged at Center Right Edge - Inside P5 / Outside P2 Inside Flap) */}
            <div
              style={{
                position: 'absolute',
                top: 0,
                left: `${leafW}px`,
                width: `${leafW}px`,
                height: `${leafH}px`,
                transformOrigin: 'left center',
                transformStyle: 'preserve-3d',
                transform: `rotateY(${rightAngle}deg)`,
                transition: 'transform 160ms ease-out',
              }}
            >
              {/* Front Face (Inside Right P5) */}
              <div
                className="absolute inset-0 border-2 border-black bg-white"
                style={{
                  backfaceVisibility: 'hidden',
                  transform: 'translateZ(0.8px)',
                }}
              >
                <LeafFaceCanvas
                  project={project}
                  panel={rightFront}
                  style={project.style}
                  projectTitle={project.title}
                  lowInk={lowInk}
                  customIcons={customIcons}
                  customFontFamily={customFontFamily}
                  fontTick={fontTick}
                  width={leafW}
                  height={leafH}
                />
                {creaseShade > 0.02 && (
                  <div
                    className="absolute top-0 bottom-0 left-0 w-1.5 pointer-events-none"
                    style={{ backgroundColor: creaseFillHex }}
                  />
                )}
              </div>

              {/* Back Face (Outside Left = P2 Inside Flap!) */}
              <div
                className="absolute inset-0 border-2 border-black bg-white"
                style={{
                  backfaceVisibility: 'hidden',
                  transform: 'rotateY(180deg) translateZ(0.8px)',
                }}
              >
                <LeafFaceCanvas
                  project={project}
                  panel={rightBack}
                  style={project.style}
                  projectTitle={project.title}
                  lowInk={lowInk}
                  customIcons={customIcons}
                  customFontFamily={customFontFamily}
                  fontTick={fontTick}
                  width={leafW}
                  height={leafH}
                  isBackPlate={!spec.isTrifold}
                />
                {creaseShade > 0.02 && (
                  <div
                    className="absolute top-0 bottom-0 right-0 w-1.5 pointer-events-none"
                    style={{ backgroundColor: creaseInnerFillHex }}
                  />
                )}
              </div>
            </div>
          </div>
        </div>
        )}
      </div>

      {/* Bottom Fold Slider & Quick Panel Jump */}
      <div className="bg-white border-t-4 border-black px-3 py-2 flex flex-wrap items-center justify-between gap-2 z-10">
        <div className="flex items-center gap-2 flex-1 min-w-0">
          <label htmlFor="fold-angle-slider" className="text-[10px] font-bold whitespace-nowrap shrink-0">
            FOLD
          </label>
          <span className="text-[10px] font-bold whitespace-nowrap shrink-0 hidden sm:inline">0%</span>
          <input
            id="fold-angle-slider"
            type="range"
            min={0}
            max={100}
            disabled={!canFold}
            value={canFold ? foldPercent : 0}
            onChange={(e) => setFoldPercent(Number(e.target.value))}
            className="brutal-range flex-1 min-w-[80px]"
          />
          <span className="text-[10px] font-bold whitespace-nowrap shrink-0 hidden sm:inline">100%</span>
          <span className="border-2 border-black bg-[#FFE600] px-1.5 py-0.5 text-[10px] font-bold tabular-nums w-11 text-center shrink-0">
            {canFold ? foldPercent : 0}%
          </span>
        </div>

        <div className="flex items-center gap-1 flex-wrap shrink-0">
          <span className="text-[10px] font-bold mr-1 whitespace-nowrap">EDIT PANEL:</span>
          {getActivePanelIds(project.format).map(
            (pid) => {
              const isSelected = selectedPanelId === pid;
              return (
                <button
                  key={pid}
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => onSelectPanel(pid)}
                  className={`brutal-btn px-2 py-0.5 text-[10px] font-bold ${
                    isSelected ? 'bg-[#FFE600] text-black' : 'bg-white hover:bg-[#FFE600]'
                  }`}
                >
                  {pid}
                </button>
              );
            },
          )}
        </div>
      </div>
    </div>
  );
}
