import {
  Box,
  Download,
  Eye,
  FileJson,
  FileText,
  Grid,
  HelpCircle,
  Layers,
  Maximize2,
  Minimize2,
  Printer,
  Redo2,
  Sparkles,
  Undo2,
} from 'lucide-react';
import { APP_VERSION, IS_FULL_EDITION } from '../core/edition';
import { PAPER_FORMATS } from '../core/presets';
import type { PaperFormatId, StageMode } from '../core/types';

interface TopBarProps {
  format: PaperFormatId;
  stageMode: StageMode;
  showFoldLines: boolean;
  showGuides: boolean;
  lowInk: boolean;
  canUndo: boolean;
  canRedo: boolean;
  exportBusy: string | null;
  onChangeFormat: (format: PaperFormatId) => void;
  onChangeStageMode: (mode: StageMode) => void;
  onToggleFoldLines: () => void;
  onToggleGuides: () => void;
  onToggleLowInk: () => void;
  onUndo: () => void;
  onRedo: () => void;
  onExportPng: () => void;
  onExportPdf: () => void;
  onOpenJsonModal: () => void;
  onOpenGuide: () => void;
  isFullscreen: boolean;
  onToggleFullscreen: () => void;
  onOpenRoadmap: () => void;
  onOpenProStudio?: () => void;
}

const FORMAT_LIST: PaperFormatId[] = [
  'trifold-a4',
  'trifold-letter',
  'bifold-a4',
  'bifold-letter',
  'onepage-a4',
  'onepage-letter',
  'onepage-portrait-a4',
  'onepage-portrait-letter',
];

export function TopBar({
  format,
  stageMode,
  showFoldLines,
  showGuides,
  lowInk,
  canUndo,
  canRedo,
  exportBusy,
  onChangeFormat,
  onChangeStageMode,
  onToggleFoldLines,
  onToggleGuides,
  onToggleLowInk,
  onUndo,
  onRedo,
  onExportPng,
  onExportPdf,
  onOpenJsonModal,
  onOpenGuide,
  isFullscreen,
  onToggleFullscreen,
  onOpenRoadmap,
  onOpenProStudio,
}: TopBarProps) {
  return (
    <header className="w-full bg-[#FFE600] border-b-4 border-black px-1.5 xl:px-2 py-1 xl:py-1.5 flex flex-wrap xl:flex-nowrap items-center justify-between gap-x-1.5 gap-y-2 shrink-0 z-20">
      {/* Left: Brand Lockup + Format Selector */}
      <div className="flex items-center gap-1 shrink-0 min-w-0">
        <div className="flex items-center border-[3px] border-black bg-black text-[#FFE600] px-1.5 xl:px-2 py-0.5 xl:py-1 brutal-shadow-sm">
          <span className="font-bold text-[10px] xl:text-[11px] tracking-wider whitespace-nowrap">
            FOLDSLAB v{APP_VERSION}
          </span>
        </div>
        {IS_FULL_EDITION ? (
          <button
            type="button"
            onClick={onOpenRoadmap}
            title="View Pro Zine Studio Modules"
            className="brutal-btn h-7 xl:h-8 bg-[#FF2E93] bg-pink-focus text-black px-1.5 text-[10px] font-bold tracking-tight whitespace-nowrap hover:bg-white"
          >
            PRO EDITION
          </button>
        ) : (
          <span className="border-[3px] border-black bg-white text-black px-1 xl:px-1.5 py-0.5 xl:py-1 text-[10px] font-bold tracking-tight whitespace-nowrap">
            MINI
          </span>
        )}

        <label className="sr-only" htmlFor="paper-format-select">
          Paper Format
        </label>
        <select
          id="paper-format-select"
          aria-label="Paper Format"
          title={PAPER_FORMATS[format].label}
          value={format}
          onChange={(e) => onChangeFormat(e.target.value as PaperFormatId)}
          className="h-7 xl:h-8 border-[3px] border-black bg-white text-black px-1 xl:px-1.5 text-[10px] font-bold brutal-shadow-sm cursor-pointer whitespace-nowrap max-w-[126px] xl:max-w-none"
        >
          {FORMAT_LIST.map((fid) => (
            <option key={fid} value={fid}>
              {PAPER_FORMATS[fid].shortLabel}
            </option>
          ))}
        </select>
      </div>

      {/* Center: Mode Switch + Visual Toggles + Undo/Redo */}
      <div className="flex items-center gap-1 shrink-0">
        <div
          role="group"
          aria-label="Stage Mode"
          className="flex items-center border-[3px] border-black bg-white brutal-shadow-sm"
        >
          <button
            type="button"
            onClick={() => onChangeStageMode('2d')}
            aria-pressed={stageMode === '2d'}
            className={`h-[22px] xl:h-[26px] min-w-[24px] px-1.5 xl:px-2 text-[10px] font-bold flex items-center gap-1 whitespace-nowrap cursor-pointer border-r-2 border-black ${
              stageMode === '2d'
                ? 'bg-[#FF2E93] text-black bg-pink-focus'
                : 'bg-white text-black hover:bg-[#FFF6B3]'
            }`}
          >
            <Layers className="w-3 h-3" aria-hidden="true" />
            2D EDIT
          </button>
          <button
            type="button"
            onClick={() => onChangeStageMode('3d')}
            aria-pressed={stageMode === '3d'}
            className={`h-[22px] xl:h-[26px] min-w-[24px] px-1.5 xl:px-2 text-[10px] font-bold flex items-center gap-1 whitespace-nowrap cursor-pointer ${
              stageMode === '3d'
                ? 'bg-[#FF2E93] text-black bg-pink-focus'
                : 'bg-white text-black hover:bg-[#FFF6B3]'
            }`}
          >
            <Box className="w-3 h-3" aria-hidden="true" />
            3D FOLD
          </button>
        </div>

        {/* Visual Guide Toggles */}
        <div role="group" aria-label="Visual Overlays" className="flex items-center gap-1">
          <button
            type="button"
            disabled={stageMode === '3d'}
            onClick={onToggleFoldLines}
            aria-pressed={showFoldLines}
            title={stageMode === '3d' ? 'Fold lines overlay (2D Edit only)' : 'Toggle Fold Lines'}
            className={`brutal-btn h-7 xl:h-8 min-w-[24px] px-1.5 text-[10px] font-bold flex items-center gap-1 whitespace-nowrap ${
              showFoldLines ? 'bg-black text-[#FFE600]' : 'bg-white text-black'
            }`}
          >
            <Grid className="w-3 h-3" aria-hidden="true" />
            FOLDS
          </button>
          <button
            type="button"
            disabled={stageMode === '3d'}
            onClick={onToggleGuides}
            aria-pressed={showGuides}
            title={stageMode === '3d' ? 'Safe margin & crop guides (2D Edit only)' : 'Toggle Safe Margin & Crop Guides'}
            className={`brutal-btn h-7 xl:h-8 min-w-[24px] px-1.5 text-[10px] font-bold flex items-center gap-1 whitespace-nowrap ${
              showGuides ? 'bg-black text-[#FFE600]' : 'bg-white text-black'
            }`}
          >
            <Eye className="w-3 h-3" aria-hidden="true" />
            GUIDES
          </button>
          <button
            type="button"
            onClick={onToggleLowInk}
            aria-pressed={lowInk}
            title="Toggle Low-Ink B&W Playtest Mode"
            className={`brutal-btn h-7 xl:h-8 min-w-[24px] px-1.5 text-[10px] font-bold flex items-center gap-1 whitespace-nowrap ${
              lowInk ? 'bg-black text-[#FFE600]' : 'bg-white text-black'
            }`}
          >
            <Printer className="w-3 h-3" aria-hidden="true" />
            LOW-INK
          </button>
        </div>

        {/* Undo / Redo */}
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={onUndo}
            disabled={!canUndo}
            aria-label="Undo"
            title="Undo (Ctrl+Z)"
            className="brutal-btn h-7 xl:h-8 px-1.5 bg-white text-black text-[10px] font-bold flex items-center gap-0.5 whitespace-nowrap"
          >
            <Undo2 className="w-3 h-3" aria-hidden="true" />
            <span className="hidden xl:inline">UNDO</span>
          </button>
          <button
            type="button"
            onClick={onRedo}
            disabled={!canRedo}
            aria-label="Redo"
            title="Redo (Ctrl+Y)"
            className="brutal-btn h-7 xl:h-8 px-1.5 bg-white text-black text-[10px] font-bold flex items-center gap-0.5 whitespace-nowrap"
          >
            <Redo2 className="w-3 h-3" aria-hidden="true" />
            <span className="hidden xl:inline">REDO</span>
          </button>
        </div>
      </div>

      {/* Right: Export Actions + Pro Studio / Roadmap */}
      <div className="flex items-center gap-1 shrink-0">
        <button
          type="button"
          onClick={onExportPng}
          disabled={Boolean(exportBusy)}
          title="Export 300 DPI PNG Sheets"
          aria-label="Export PNG 300 DPI"
          className="brutal-btn bg-pink-focus h-7 xl:h-8 px-1.5 xl:px-2 bg-[#FF2E93] text-black text-[10px] font-bold flex items-center gap-1 whitespace-nowrap"
        >
          <Download className="w-3 h-3" aria-hidden="true" />
          {exportBusy === 'png' ? 'RENDERING...' : 'PNG 300'}
        </button>
        <button
          type="button"
          onClick={onExportPdf}
          disabled={Boolean(exportBusy)}
          title="Export Logical-Order Reader PDF"
          aria-label="Export Reader PDF"
          className="brutal-btn h-7 xl:h-8 px-1.5 xl:px-2 bg-white text-black text-[10px] font-bold flex items-center gap-1 whitespace-nowrap"
        >
          <FileText className="w-3 h-3" aria-hidden="true" />
          {exportBusy === 'pdf' ? 'WRITING...' : 'READER PDF'}
        </button>
        <button
          type="button"
          onClick={onOpenJsonModal}
          title="Save / Load .foldslab.json"
          className="brutal-btn h-7 xl:h-8 px-1.5 bg-white text-black text-[10px] font-bold flex items-center gap-1 whitespace-nowrap"
        >
          <FileJson className="w-3 h-3" aria-hidden="true" />
          .JSON
        </button>
        <button
          type="button"
          data-testid="topbar-guide-btn"
          onClick={onOpenGuide}
          aria-label="Quick start guide"
          title="Quick Start & Shortcuts"
          className="brutal-btn h-7 xl:h-8 min-w-[28px] px-1.5 bg-white text-black text-[10px] font-bold flex items-center justify-center whitespace-nowrap"
        >
          <HelpCircle className="w-3.5 h-3.5" aria-hidden="true" />
        </button>
        <button
          type="button"
          data-testid="topbar-fullscreen-btn"
          onClick={onToggleFullscreen}
          aria-pressed={isFullscreen}
          aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
          title={isFullscreen ? 'Exit fullscreen (Esc / F11)' : 'Fullscreen workspace (F11)'}
          className={`brutal-btn h-7 xl:h-8 min-w-[28px] px-1.5 text-[10px] font-bold flex items-center justify-center whitespace-nowrap ${
            isFullscreen ? 'bg-[#FF2E93] bg-pink-focus text-black' : 'bg-white text-black'
          }`}
        >
          {isFullscreen ? (
            <Minimize2 className="w-3.5 h-3.5" aria-hidden="true" />
          ) : (
            <Maximize2 className="w-3.5 h-3.5" aria-hidden="true" />
          )}
        </button>
        <button
          type="button"
          onClick={IS_FULL_EDITION && onOpenProStudio ? onOpenProStudio : onOpenRoadmap}
          title={IS_FULL_EDITION ? 'Open Pro Zine Studio (Ctrl+Shift+D)' : 'View Pro Zine Studio Features'}
          className="brutal-btn h-7 xl:h-8 px-1.5 xl:px-2 bg-black text-[#FFE600] text-[10px] font-bold flex items-center gap-1 whitespace-nowrap"
        >
          <Sparkles className="w-3 h-3" aria-hidden="true" />
          <span className="hidden xl:inline">{IS_FULL_EDITION ? 'PRO STUDIO' : 'PRO FEATURES'}</span>
          <span className="xl:hidden">{IS_FULL_EDITION ? 'PRO' : 'FEATURES'}</span>
        </button>
      </div>
    </header>
  );
}
