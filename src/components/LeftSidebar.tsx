import { useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ChevronDown,
  ChevronRight,
  Copy,
  FolderOpen,
  Plus,
  Save,
  Trash2,
} from 'lucide-react';
import {
  getActivePanelIds,
  getPanelPrintPosition,
  getPanelReadingLabel,
} from '../core/presets';
import { SAMPLE_PAMPHLETS } from '../core/samplePamphlets';
import type {
  BlockType,
  ContentBlock,
  PamphletProject,
  PanelId,
  SavedSlotSummary,
} from '../core/types';

interface LeftSidebarProps {
  project: PamphletProject;
  selectedPanelId: PanelId;
  selectedBlockId: string | null;
  savedSlots: SavedSlotSummary[];
  autosaveStatus: 'ok' | 'idb' | 'error';
  onLoadSample: (sampleId: string) => void;
  onSaveSlot: (slotId: string) => void;
  onLoadSlot: (slotId: string) => void;
  onClearSlot: (slotId: string) => void;
  onSelectPanel: (panelId: PanelId) => void;
  onSelectBlock: (blockId: string) => void;
  onAddBlock: (type: BlockType) => void;
  onMoveBlock: (blockId: string, direction: 'up' | 'down') => void;
  onDuplicateBlock: (blockId: string) => void;
  onDeleteBlock: (blockId: string) => void;
  className?: string;
}

const BLOCK_TYPE_OPTIONS: { type: BlockType; label: string }[] = [
  { type: 'heading', label: 'HEADING' },
  { type: 'body', label: 'BODY TEXT' },
  { type: 'roll-table', label: 'ROLL TABLE' },
  { type: 'statblock', label: 'STATBLOCK' },
  { type: 'tracker', label: 'TRACKER' },
  { type: 'art', label: 'ART / MAP' },
  { type: 'callout', label: 'CALLOUT' },
  { type: 'divider', label: 'DIVIDER' },
];

function getBlockSummary(block: ContentBlock): { tag: string; preview: string } {
  switch (block.type) {
    case 'heading':
      return { tag: 'HDG', preview: block.text || 'Untitled Heading' };
    case 'body':
      return {
        tag: 'TXT',
        preview: block.text.replace(/\*\*/g, '').slice(0, 32) || 'Empty text block',
      };
    case 'roll-table':
      return { tag: block.die.toUpperCase(), preview: block.title || 'Roll Table' };
    case 'statblock':
      return { tag: 'STAT', preview: block.name || 'Statblock' };
    case 'tracker':
      return {
        tag: block.kind === 'clock' ? 'CLK' : block.kind === 'pips' ? 'PIP' : 'CHK',
        preview: block.title || 'Tracker',
      };
    case 'art':
      return {
        tag: 'ART',
        preview: block.caption || block.proceduralPreset.toUpperCase(),
      };
    case 'callout':
      return {
        tag: 'BOX',
        preview: block.title || 'Callout Box',
      };
    case 'divider':
      return {
        tag: 'DIV',
        preview: block.label?.trim() || block.style.toUpperCase(),
      };
  }
}

export function LeftSidebar({
  project,
  selectedPanelId,
  selectedBlockId,
  savedSlots,
  autosaveStatus,
  onLoadSample,
  onSaveSlot,
  onLoadSlot,
  onClearSlot,
  onSelectPanel,
  onSelectBlock,
  onAddBlock,
  onMoveBlock,
  onDuplicateBlock,
  onDeleteBlock,
  className = '',
}: LeftSidebarProps) {
  const [slotsOpen, setSlotsOpen] = useState(false);
  const [confirmClearSlotId, setConfirmClearSlotId] = useState<string | null>(null);
  const clearTimerRef = useRef<number | null>(null);
  useEffect(() => {
    return () => {
      if (clearTimerRef.current !== null) window.clearTimeout(clearTimerRef.current);
    };
  }, []);
  const usedSlotCount = savedSlots.filter((s) => Boolean(s.savedAt)).length;
  const activePanelIds = getActivePanelIds(project.format);
  const currentPanel =
    project.panels.find((p) => p.id === selectedPanelId) ?? project.panels[0];

  return (
    <aside
      aria-label="Project Navigator"
      className={`w-full lg:w-[236px] xl:w-[260px] shrink-0 bg-white border-t-4 lg:border-t-0 lg:border-r-4 border-black flex flex-col overflow-y-auto ${className}`}
    >
      {/* [00] SAMPLES & SESSIONS */}
      <section className="border-b-4 border-black p-2.5">
        <div className="flex items-center justify-between mb-1.5">
          <h2 className="text-[10px] font-bold tracking-wider bg-[#FFE600] border-2 border-black px-1.5 py-0.5">
            [00] SAMPLES &amp; SESSIONS
          </h2>
        </div>

        <div className="space-y-1 mb-2">
          {SAMPLE_PAMPHLETS.map((sample) => {
            const isActive = project.id === sample.id;
            return (
              <button
                key={sample.id}
                type="button"
                aria-pressed={isActive}
                title={sample.name}
                onClick={() => onLoadSample(sample.id)}
                className={`brutal-btn w-full text-left px-2 py-1.5 block ${
                  isActive ? 'bg-[#FFE600] text-black' : 'bg-white text-black hover:bg-[#FFF6B3]'
                }`}
              >
                <div className="flex items-start justify-between gap-1">
                  <span className="text-[10px] font-bold leading-tight line-clamp-2">
                    {sample.name}
                  </span>
                  <span className="text-[10px] font-bold border border-black bg-black text-[#FFE600] px-1 shrink-0">
                    {sample.badge}
                  </span>
                </div>
              </button>
            );
          })}
        </div>

        {/* LocalStorage Session Slots (collapsed by default) */}
        <div className="border-t-2 border-black pt-1.5">
          <div className="text-[10px] font-bold mb-1 flex items-center justify-between gap-1">
            <button
              type="button"
              onClick={() => setSlotsOpen((v) => !v)}
              aria-expanded={slotsOpen}
              data-testid="btn-toggle-save-slots"
              className="flex items-center gap-0.5 cursor-pointer text-left whitespace-nowrap"
            >
              {slotsOpen ? (
                <ChevronDown className="w-3 h-3 shrink-0" aria-hidden="true" />
              ) : (
                <ChevronRight className="w-3 h-3 shrink-0" aria-hidden="true" />
              )}
              <span>SAVE SLOTS ({usedSlotCount}/{savedSlots.length})</span>
            </button>
            <span
              className={`text-[10px] border border-black px-1 shrink-0 ${
                autosaveStatus === 'error'
                  ? 'bg-[#FF2E93] text-black'
                  : autosaveStatus === 'idb'
                    ? 'bg-[#FFE600] text-black'
                    : 'bg-[#FFF6B3] text-black'
              }`}
            >
              {autosaveStatus === 'error'
                ? 'STORAGE FULL'
                : autosaveStatus === 'idb'
                  ? 'IDB BACKUP'
                  : 'AUTOSAVE ON'}
            </span>
          </div>
          {slotsOpen && (
          <div className="space-y-1">
            {savedSlots.map((slot, idx) => {
              const hasData = Boolean(slot.savedAt);
              return (
                <div
                  key={slot.slotId}
                  className="border-2 border-black bg-[#FFF6B3] px-1.5 py-0.5 flex items-center justify-between gap-1"
                >
                  <div className="min-w-0 flex-1">
                    <div title={slot.title} className="text-[10px] font-bold truncate">
                      S{idx + 1}: {slot.title}
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => onSaveSlot(slot.slotId)}
                      aria-label={`Save to Slot ${idx + 1}`}
                      title={`Save current draft to Slot ${idx + 1}`}
                      className="min-w-[24px] min-h-[24px] flex items-center justify-center border-2 border-black bg-white hover:bg-[#FFE600] p-0.5 cursor-pointer"
                    >
                      <Save className="w-3 h-3" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onLoadSlot(slot.slotId)}
                      disabled={!hasData}
                      aria-label={`Load Slot ${idx + 1}`}
                      title={`Load Slot ${idx + 1}`}
                      className="min-w-[24px] min-h-[24px] flex items-center justify-center border-2 border-black bg-white enabled:hover:bg-[#FF2E93] p-0.5 cursor-pointer disabled:bg-[#FFF6B3] disabled:border-dashed disabled:cursor-not-allowed"
                    >
                      <FolderOpen className="w-3 h-3" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (confirmClearSlotId !== slot.slotId) {
                          setConfirmClearSlotId(slot.slotId);
                          if (clearTimerRef.current !== null) window.clearTimeout(clearTimerRef.current);
                          clearTimerRef.current = window.setTimeout(() => {
                            clearTimerRef.current = null;
                            setConfirmClearSlotId(null);
                          }, 3500);
                          return;
                        }
                        if (clearTimerRef.current !== null) {
                          window.clearTimeout(clearTimerRef.current);
                          clearTimerRef.current = null;
                        }
                        setConfirmClearSlotId(null);
                        onClearSlot(slot.slotId);
                      }}
                      disabled={!hasData}
                      aria-label={confirmClearSlotId === slot.slotId ? `Confirm clear Slot ${idx + 1}` : `Clear Slot ${idx + 1}`}
                      title={confirmClearSlotId === slot.slotId ? 'Click again to clear slot' : `Clear Slot ${idx + 1}`}
                      className={`min-w-[24px] min-h-[24px] flex items-center justify-center border-2 border-black p-0.5 cursor-pointer disabled:bg-[#FFF6B3] disabled:border-dashed disabled:cursor-not-allowed ${
                        confirmClearSlotId === slot.slotId
                          ? 'bg-[#FF2E93] text-black px-1 text-[10px] font-bold'
                          : 'bg-white enabled:hover:bg-[#FF2E93]'
                      }`}
                    >
                      {confirmClearSlotId === slot.slotId ? 'SURE?' : <Trash2 className="w-3 h-3" aria-hidden="true" />}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
          )}
        </div>
      </section>

      {/* [01] PANELS (Logical Reading Order) */}
      <section className="border-b-4 border-black p-2.5">
        <div className="flex items-center justify-between mb-1.5">
          <h2 className="text-[10px] font-bold tracking-wider bg-[#FFE600] border-2 border-black px-1.5 py-0.5">
            [01] PANELS
          </h2>
          <span className="text-[10px] font-bold">READING ORDER</span>
        </div>

        <div className="space-y-1">
          {activePanelIds.map((pid) => {
            const panel = project.panels.find((p) => p.id === pid);
            const isSelected = pid === selectedPanelId;
            const readingLabel = getPanelReadingLabel(pid, project.format);
            const printPos = getPanelPrintPosition(pid, project.format);

            return (
              <button
                key={pid}
                type="button"
                onClick={() => onSelectPanel(pid)}
                aria-current={isSelected ? 'page' : undefined}
                className={`brutal-btn w-full text-left px-2 py-1 flex items-center justify-between gap-1.5 ${
                  isSelected
                    ? 'bg-[#FF2E93] text-black bg-pink-focus'
                    : 'bg-white text-black hover:bg-[#FFF6B3]'
                }`}
              >
                <div className="min-w-0">
                  <div className="text-[10px] font-bold leading-tight truncate">
                    {readingLabel}
                  </div>
                  <div className="text-[10px] font-bold truncate">
                    Print: {printPos}
                  </div>
                </div>
                <span className="text-[10px] font-bold border border-black bg-white text-black px-1 shrink-0 tabular-nums">
                  {panel?.blocks.length ?? 0}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* [02] BLOCKS */}
      <section className="p-3 flex-1 flex flex-col">
        <div className="flex items-center justify-between mb-2">
          <h2 className="text-[11px] font-bold tracking-wider bg-[#FFE600] border-2 border-black px-1.5 py-0.5">
            [02] BLOCKS ({currentPanel.id})
          </h2>
          <span className="text-[10px] font-bold tabular-nums">
            {currentPanel.blocks.length} ITEMS
          </span>
        </div>

        {currentPanel.blocks.length === 0 ? (
          <div className="border-2 border-dashed border-black bg-[#FFF6B3] p-3 text-[10px] text-center mb-3">
            No blocks in {currentPanel.id}. Add one below.
          </div>
        ) : (
          <div className="space-y-1.5 mb-3">
            {currentPanel.blocks.map((block, idx) => {
              const { tag, preview } = getBlockSummary(block);
              const isSelected = block.id === selectedBlockId;
              return (
                <div
                  key={block.id}
                  className={`border-2 border-black ${
                    isSelected ? 'bg-[#FFE600] brutal-shadow-sm' : 'bg-white'
                  }`}
                >
                  <button
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => onSelectBlock(block.id)}
                    className="w-full text-left px-2 py-1.5 flex items-center gap-1.5 cursor-pointer"
                  >
                    <span className="text-[10px] font-bold bg-black text-[#FFE600] px-1 py-0.5 shrink-0">
                      {tag}
                    </span>
                    <span title={preview} className="text-[10px] font-bold truncate flex-1">
                      {preview}
                    </span>
                  </button>
                  <div className="border-t border-black px-1.5 py-1 bg-[#FFF6B3] flex items-center justify-end gap-1">
                    <button
                      type="button"
                      onClick={() => onMoveBlock(block.id, 'up')}
                      disabled={idx === 0}
                      aria-label={`Move ${preview} up`}
                      className="min-w-[24px] min-h-[24px] flex items-center justify-center border-2 border-black bg-white enabled:hover:bg-[#FFE600] p-0.5 cursor-pointer disabled:bg-[#FFF6B3] disabled:border-dashed disabled:cursor-not-allowed"
                    >
                      <ArrowUp className="w-3 h-3" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onMoveBlock(block.id, 'down')}
                      disabled={idx === currentPanel.blocks.length - 1}
                      aria-label={`Move ${preview} down`}
                      className="min-w-[24px] min-h-[24px] flex items-center justify-center border-2 border-black bg-white enabled:hover:bg-[#FFE600] p-0.5 cursor-pointer disabled:bg-[#FFF6B3] disabled:border-dashed disabled:cursor-not-allowed"
                    >
                      <ArrowDown className="w-3 h-3" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDuplicateBlock(block.id)}
                      aria-label={`Duplicate ${preview}`}
                      className="min-w-[24px] min-h-[24px] flex items-center justify-center border-2 border-black bg-white hover:bg-[#FFE600] p-0.5 cursor-pointer"
                    >
                      <Copy className="w-3 h-3" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteBlock(block.id)}
                      aria-label={`Delete ${preview}`}
                      className="min-w-[24px] min-h-[24px] flex items-center justify-center border-2 border-black bg-white hover:bg-[#FF2E93] p-0.5 cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* + ADD BLOCK Grid (sticky bottom so it stays reachable) */}
        <div className="mt-auto sticky bottom-0 bg-white border-t-2 border-black pt-2 pb-1">
          <div className="text-[10px] font-bold mb-1.5 flex items-center gap-1">
            <Plus className="w-3 h-3" aria-hidden="true" />
            ADD BLOCK TO {currentPanel.id}
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            {BLOCK_TYPE_OPTIONS.map((opt) => (
              <button
                key={opt.type}
                type="button"
                onClick={() => onAddBlock(opt.type)}
                className="brutal-btn bg-white hover:bg-[#FFE600] text-black px-1.5 py-1 text-[10px] font-bold text-center whitespace-nowrap"
              >
                + {opt.label}
              </button>
            ))}
          </div>
        </div>
      </section>
    </aside>
  );
}
