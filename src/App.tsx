import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { CenterStage } from './components/CenterStage';
import { JsonModal } from './components/JsonModal';
import { LeftSidebar } from './components/LeftSidebar';
import { ProRoadmapModal } from './components/ProRoadmapModal';
import { QuickStartCard } from './components/QuickStartCard';
import { RightInspector } from './components/RightInspector';
import { TopBar } from './components/TopBar';
import { useFullscreen } from './hooks/useFullscreen';
import {
  addCustomFontAsync,
  loadCustomFonts,
  loadCustomFontsAsync,
  registerCustomFontsInDocument,
  removeCustomFontWithResultAsync,
  type CustomFontEntry,
} from './core/customFonts';
import {
  addCustomIconAsync,
  loadCustomIcons,
  loadCustomIconsAsync,
  removeCustomIconWithResultAsync,
  toCustomIconMap,
  type CustomIconEntry,
} from './core/customIcons';
import { APP_VERSION, IS_FULL_EDITION } from './core/edition';
import { createHistoryState, historyReducer } from './core/history';
import { exportSpreadPng300BlobAsync, preloadProjectImages } from './core/panelRenderer';
import { buildReaderPdfBlobAsync } from './core/pdfWriter';
import {
  createBlockId,
  createDefaultBlock,
  getActivePanelIds,
  MAX_BLOCKS_PER_PANEL,
  normalizeSpreadArtForFormat,
  PAPER_FORMATS,
  ZINE_THEMES,
} from './core/presets';
import { cloneProject, SAMPLE_PAMPHLETS } from './core/samplePamphlets';
import {
  clearSlotAsync,
  listSavedSlots,
  listSavedSlotsAsync,
  loadAutosave,
  loadAutosaveWithSourceAsync,
  loadFromSlotAsync,
  loadOnboardingDismissed,
  saveAutosave,
  saveAutosaveAsync,
  saveOnboardingDismissed,
  saveToSlotAsync,
} from './core/storage';
import type {
  BlockType,
  ContentBlock,
  FoldType,
  InspectorTab,
  PamphletProject,
  PanelData,
  PanelId,
  PaperFormatId,
  SavedSlotSummary,
  SpreadArtOverlay,
  StageMode,
  View2DMode,
  ZineStyle,
  ZineThemeId,
} from './core/types';
import {
  PRO_EDITION_MARKER,
  PRO_STUDIO_DB_NAME,
  ProZineStudioModal,
  type ProStudioTabId,
} from './pro/index';

function getInitialBootState(): { project: PamphletProject; hadLocalDraft: boolean } {
  const saved = loadAutosave();
  if (saved) return { project: saved, hadLocalDraft: true };
  return { project: SAMPLE_PAMPHLETS[0].create(), hadLocalDraft: false };
}

function triggerFileDownload(href: string, filename: string): void {
  const a = document.createElement('a');
  a.href = href;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

export default function App() {
  const initialBootRef = useRef<{ project: PamphletProject; hadLocalDraft: boolean } | null>(null);
  if (!initialBootRef.current) {
    initialBootRef.current = getInitialBootState();
  }
  const [history, dispatch] = useReducer(historyReducer, initialBootRef.current.project, (proj) =>
    createHistoryState(proj),
  );
  const historyProject = history.present;
  const projectRef = useRef(historyProject);
  projectRef.current = historyProject;
  const project = historyProject;

  const [stageMode, setStageMode] = useState<StageMode>('2d');
  const [view2DMode, setView2DMode] = useState<View2DMode>('spread');
  const [selectedPanelId, setSelectedPanelId] = useState<PanelId>('P1');
  const [selectedBlockId, setSelectedBlockId] = useState<string | null>(
    () => project.panels[0]?.blocks[0]?.id ?? null,
  );
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>('content');
  const [showFoldLines, setShowFoldLines] = useState<boolean>(true);
  const [showGuides, setShowGuides] = useState<boolean>(false);
  const [savedSlots, setSavedSlots] = useState<SavedSlotSummary[]>(() => listSavedSlots());
  const [autosaveStatus, setAutosaveStatus] = useState<'ok' | 'idb' | 'error'>('ok');
  const [customIcons, setCustomIcons] = useState<CustomIconEntry[]>(() => loadCustomIcons());
  const [customFonts, setCustomFonts] = useState<CustomFontEntry[]>(() => loadCustomFonts());
  const [fontTick, setFontTick] = useState(0);
  const [roadmapOpen, setRoadmapOpen] = useState(false);
  const [jsonModalOpen, setJsonModalOpen] = useState(false);
  const [onboardingDismissed, setOnboardingDismissed] = useState<boolean>(() =>
    loadOnboardingDismissed(),
  );
  const [quickStartForced, setQuickStartForced] = useState<boolean>(false);
  const [mobilePane, setMobilePane] = useState<'canvas' | 'panels' | 'inspector'>('canvas');
  const [proStudioOpen, setProStudioOpen] = useState(false);
  const [proStudioTab, setProStudioTab] = useState<ProStudioTabId>('dual-pdf');
  const [exportBusy, setExportBusy] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const customIconMap = useMemo(() => toCustomIconMap(customIcons), [customIcons]);
  const customFontMap = useMemo(
    () => Object.fromEntries(customFonts.map((f) => [f.id, f.familyName])),
    [customFonts],
  );
  const activeCustomFontFamily = useMemo(() => {
    if (!project.style.customFontId) return undefined;
    return customFontMap[project.style.customFontId];
  }, [customFontMap, project.style.customFontId]);

  useEffect(() => {
    if (customFonts.length === 0) return;
    void registerCustomFontsInDocument(customFonts).then(() => {
      setFontTick((t) => t + 1);
    });
  }, [customFonts]);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
  }, []);
  const { isFullscreen, toggleFullscreen } = useFullscreen(showToast);

  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => setToast(null), 3400);
    return () => window.clearTimeout(id);
  }, [toast]);

  // Hydrate IDB draft fallback + slot list + custom icons/fonts on initial mount (only if user hasn't edited yet)
  const hasCommittedRef = useRef(false);
  const hasSlotMutationRef = useRef(false);
  const hasIconMutationRef = useRef(false);
  const hasFontMutationRef = useRef(false);
  const skipNextAutosaveRef = useRef(false);
  useEffect(() => {
    let active = true;
    void (async () => {
      const [draftRes, asyncSlots, asyncIcons, asyncFonts] = await Promise.all([
        loadAutosaveWithSourceAsync(),
        listSavedSlotsAsync(),
        loadCustomIconsAsync(),
        loadCustomFontsAsync(),
      ]);
      if (!active) return;
      if (!hasSlotMutationRef.current) {
        setSavedSlots(asyncSlots);
      }
      if (!hasIconMutationRef.current) {
        setCustomIcons((prev) => (prev.length === 0 && asyncIcons.length === 0 ? prev : asyncIcons));
      }
      if (!hasFontMutationRef.current) {
        setCustomFonts((prev) => (prev.length === 0 && asyncFonts.length === 0 ? prev : asyncFonts));
      }
      if (draftRes.project && !hasCommittedRef.current && history.past.length === 0) {
        const currentUpdated = Date.parse(project.updatedAt) || 0;
        const idbUpdated = Date.parse(draftRes.project.updatedAt) || 0;
        const hadLocalDraft = initialBootRef.current?.hadLocalDraft ?? false;
        if (draftRes.source === 'idb' && (!hadLocalDraft || idbUpdated > currentUpdated)) {
          skipNextAutosaveRef.current = true;
          dispatch({ type: 'REPLACE', next: draftRes.project });
          setSelectedBlockId(draftRes.project.panels[0]?.blocks[0]?.id ?? null);
          setAutosaveStatus('idb');
        }
      }
    })();
    return () => {
      active = false;
    };
    // Run once on boot only
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Debounced autosave to localStorage + IndexedDB fallback
  const firstAutosaveMountRef = useRef(true);
  const pendingAutosaveRef = useRef(false);
  useEffect(() => {
    if (firstAutosaveMountRef.current) {
      firstAutosaveMountRef.current = false;
      return;
    }
    if (skipNextAutosaveRef.current) {
      skipNextAutosaveRef.current = false;
      return;
    }
    pendingAutosaveRef.current = true;
    const timer = window.setTimeout(() => {
      pendingAutosaveRef.current = false;
      void saveAutosaveAsync(project).then((res) => {
        if (!res.ok) {
          setAutosaveStatus('error');
          if (res.error) showToast(res.error);
        } else if (res.persistedIn === 'idb') {
          setAutosaveStatus('idb');
        } else {
          setAutosaveStatus('ok');
        }
      });
    }, 350);
    return () => window.clearTimeout(timer);
  }, [project, showToast]);

  useEffect(() => {
    const flushAutosave = () => {
      if (!pendingAutosaveRef.current) return;
      pendingAutosaveRef.current = false;
      const syncRes = saveAutosave(projectRef.current);
      if (!syncRes.ok) {
        void saveAutosaveAsync(projectRef.current);
      }
    };
    window.addEventListener('pagehide', flushAutosave);
    return () => window.removeEventListener('pagehide', flushAutosave);
  }, []);

  const activePanelIds = getActivePanelIds(project.format);
  const safePanelId: PanelId = activePanelIds.includes(selectedPanelId)
    ? selectedPanelId
    : 'P1';
  const safePanelIdRef = useRef<PanelId>(safePanelId);
  safePanelIdRef.current = safePanelId;
  const currentPanel: PanelData =
    project.panels.find((p) => p.id === safePanelId) ?? project.panels[0];

  const safeSelectedBlockId: string | null = useMemo(() => {
    if (selectedBlockId && currentPanel.blocks.some((b) => b.id === selectedBlockId)) {
      return selectedBlockId;
    }
    return currentPanel.blocks[0]?.id ?? null;
  }, [currentPanel.blocks, selectedBlockId]);

  // Global keyboard Undo/Redo + Full Pro Studio shortcut
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (IS_FULL_EDITION && (e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'd') {
        e.preventDefault();
        setRoadmapOpen(false);
        setJsonModalOpen(false);
        setProStudioOpen((prev) => !prev);
        return;
      }

      if (roadmapOpen || jsonModalOpen || proStudioOpen) return;

      if (e.key === 'Escape' && !onboardingDismissed) {
        e.preventDefault();
        setOnboardingDismissed(true);
        setQuickStartForced(false);
        saveOnboardingDismissed(true);
        return;
      }

      const target = e.target as HTMLElement | null;
      const textInputTypes = new Set([
        'text',
        'search',
        'url',
        'tel',
        'email',
        'password',
        'number',
        'date',
        'time',
        'datetime-local',
        'month',
        'week',
      ]);
      const isTextInput =
        target?.tagName === 'INPUT' &&
        textInputTypes.has(((target as HTMLInputElement).type || 'text').toLowerCase());
      const inEditable =
        isTextInput ||
        target?.tagName === 'TEXTAREA' ||
        Boolean(target?.isContentEditable);
      if (inEditable) return;

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) dispatch({ type: 'REDO' });
        else dispatch({ type: 'UNDO' });
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        dispatch({ type: 'REDO' });
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [roadmapOpen, jsonModalOpen, proStudioOpen, onboardingDismissed]);

  const commit = useCallback((next: PamphletProject, coalesceKey?: string, timestamp?: number) => {
    hasCommittedRef.current = true;
    dispatch({ type: 'COMMIT', next, coalesceKey, timestamp });
  }, []);

  const handleSelectPanel = useCallback(
    (pid: PanelId) => {
      setSelectedPanelId(pid);
      const target = project.panels.find((p) => p.id === pid);
      setSelectedBlockId(target?.blocks[0]?.id ?? null);
      if (stageMode === '3d') {
        setStageMode('2d');
      }
    },
    [project.panels, stageMode],
  );

  const handleChangeFormat = (format: PaperFormatId) => {
    const latestProject = projectRef.current;
    const nextSpreadArt = normalizeSpreadArtForFormat(latestProject.spreadArt, format);
    commit({
      ...latestProject,
      format,
      ...(nextSpreadArt ? { spreadArt: nextSpreadArt } : {}),
    });
    const nextIds = getActivePanelIds(format);
    if (!nextIds.includes(selectedPanelId)) {
      setSelectedPanelId('P1');
      setSelectedBlockId(latestProject.panels[0]?.blocks[0]?.id ?? null);
    }
    showToast(`Format switched to ${PAPER_FORMATS[format].label}`);
  };

  const handleChangeFoldType = (foldType: FoldType) => {
    const latestProject = projectRef.current;
    commit({ ...latestProject, foldType });
  };

  const handleLoadSample = (sampleId: string) => {
    const entry = SAMPLE_PAMPHLETS.find((s) => s.id === sampleId);
    if (!entry) return;
    const fresh = entry.create();
    commit(fresh);
    setSelectedPanelId('P1');
    setSelectedBlockId(fresh.panels[0]?.blocks[0]?.id ?? null);
    showToast(`Loaded sample: ${fresh.title} (Ctrl+Z to undo)`);
  };

  const handleSaveSlot = async (slotId: string) => {
    hasSlotMutationRef.current = true;
    const res = await saveToSlotAsync(slotId, project);
    setSavedSlots(await listSavedSlotsAsync());
    if (res.ok) {
      const via = res.persistedIn === 'idb' ? ' (IDB)' : '';
      showToast(`Saved "${project.title}" to ${slotId.toUpperCase()}${via}`);
    } else {
      showToast(res.error ?? 'Save failed (storage full).');
    }
  };

  const handleLoadSlot = async (slotId: string) => {
    const loaded = await loadFromSlotAsync(slotId);
    if (!loaded) {
      showToast(`Could not load ${slotId.toUpperCase()} (empty or corrupted).`);
      return;
    }
    commit(loaded);
    setSelectedPanelId('P1');
    setSelectedBlockId(loaded.panels[0]?.blocks[0]?.id ?? null);
    showToast(`Loaded "${loaded.title}" from ${slotId.toUpperCase()}`);
  };

  const handleClearSlot = async (slotId: string) => {
    hasSlotMutationRef.current = true;
    await clearSlotAsync(slotId);
    setSavedSlots(await listSavedSlotsAsync());
    showToast(`Cleared ${slotId.toUpperCase()}`);
  };

  const handleUpdatePanel = (
    patch: Partial<PanelData>,
    coalesceKey?: string,
    panelIdOverride?: PanelId,
  ) => {
    const latestProject = projectRef.current;
    const targetPanelId = panelIdOverride ?? safePanelIdRef.current;
    const nextPanels = latestProject.panels.map((p) =>
      p.id === targetPanelId ? { ...p, ...patch } : p,
    );
    commit({ ...latestProject, panels: nextPanels }, coalesceKey);
  };

  const handleUpdateBlock = (
    blockId: string,
    updater: (block: ContentBlock) => ContentBlock,
    coalesceKey?: string,
    panelIdOverride?: PanelId,
  ) => {
    const latestProject = projectRef.current;
    const targetPanelId = panelIdOverride ?? safePanelIdRef.current;
    const nextPanels = latestProject.panels.map((p) => {
      if (p.id !== targetPanelId) return p;
      return {
        ...p,
        blocks: p.blocks.map((b) => (b.id === blockId ? updater(b) : b)),
      };
    });
    commit({ ...latestProject, panels: nextPanels }, coalesceKey);
  };

  const handleAddBlock = (type: BlockType) => {
    const latestProject = projectRef.current;
    const targetPanelId = safePanelIdRef.current;
    const targetPanel =
      latestProject.panels.find((p) => p.id === targetPanelId) ?? latestProject.panels[0];
    if (targetPanel.blocks.length >= MAX_BLOCKS_PER_PANEL) {
      showToast(`Panel ${targetPanelId} reached the maximum of ${MAX_BLOCKS_PER_PANEL} blocks.`);
      return;
    }
    const newId = createBlockId(`${targetPanelId.toLowerCase()}-${type}`);
    const newBlock = createDefaultBlock(type, newId);
    const nextPanels = latestProject.panels.map((p) =>
      p.id === targetPanelId ? { ...p, blocks: [...p.blocks, newBlock] } : p,
    );
    commit({ ...latestProject, panels: nextPanels });
    setSelectedBlockId(newId);
    setInspectorTab(type === 'art' ? 'art' : 'content');
  };

  const handleMoveBlock = (blockId: string, direction: 'up' | 'down') => {
    const latestProject = projectRef.current;
    const targetPanelId = safePanelIdRef.current;
    const targetPanel =
      latestProject.panels.find((p) => p.id === targetPanelId) ?? latestProject.panels[0];
    const idx = targetPanel.blocks.findIndex((b) => b.id === blockId);
    if (idx < 0) return;
    const swapIdx = direction === 'up' ? idx - 1 : idx + 1;
    if (swapIdx < 0 || swapIdx >= targetPanel.blocks.length) return;
    const copy = [...targetPanel.blocks];
    [copy[idx], copy[swapIdx]] = [copy[swapIdx], copy[idx]];
    handleUpdatePanel({ blocks: copy }, undefined, targetPanelId);
  };

  const handleDuplicateBlock = (blockId: string) => {
    const latestProject = projectRef.current;
    const targetPanelId = safePanelIdRef.current;
    const targetPanel =
      latestProject.panels.find((p) => p.id === targetPanelId) ?? latestProject.panels[0];
    if (targetPanel.blocks.length >= MAX_BLOCKS_PER_PANEL) {
      showToast(`Panel ${targetPanelId} reached the maximum of ${MAX_BLOCKS_PER_PANEL} blocks.`);
      return;
    }
    const idx = targetPanel.blocks.findIndex((b) => b.id === blockId);
    if (idx < 0) return;
    const cloned = JSON.parse(JSON.stringify(targetPanel.blocks[idx])) as ContentBlock;
    cloned.id = createBlockId(`${targetPanelId.toLowerCase()}-dup`);
    const copy = [...targetPanel.blocks];
    copy.splice(idx + 1, 0, cloned);
    handleUpdatePanel({ blocks: copy }, undefined, targetPanelId);
    setSelectedBlockId(cloned.id);
  };

  const handleDeleteBlock = (blockId: string) => {
    const latestProject = projectRef.current;
    const targetPanelId = safePanelIdRef.current;
    const targetPanel =
      latestProject.panels.find((p) => p.id === targetPanelId) ?? latestProject.panels[0];
    const nextBlocks = targetPanel.blocks.filter((b) => b.id !== blockId);
    handleUpdatePanel({ blocks: nextBlocks }, undefined, targetPanelId);
    if (safeSelectedBlockId === blockId) {
      setSelectedBlockId(nextBlocks[0]?.id ?? null);
    }
    showToast('Deleted block (Ctrl+Z to undo)');
  };

  const handleUpdateStyle = (patch: Partial<ZineStyle>, coalesceKey?: string) => {
    const latestProject = projectRef.current;
    commit(
      {
        ...latestProject,
        style: { ...latestProject.style, ...patch },
      },
      coalesceKey,
    );
  };

  const handleApplyTheme = (themeId: ZineThemeId) => {
    const latestProject = projectRef.current;
    const th = ZINE_THEMES[themeId];
    commit({
      ...latestProject,
      style: {
        ...latestProject.style,
        themeId: th.id,
        paperColor: th.paperColor,
        inkColor: th.inkColor,
        accentColor: th.accentColor,
        surfaceColor: th.surfaceColor,
        fontFamily: th.defaultFont,
        customFontId: undefined,
      },
    });
    showToast(`Applied theme: ${th.name}`);
  };

  const handleUpdateProjectMeta = (
    patch: Partial<Pick<PamphletProject, 'title' | 'subtitle' | 'author'>>,
    coalesceKey?: string,
  ) => {
    const latestProject = projectRef.current;
    commit({ ...latestProject, ...patch }, coalesceKey);
  };

  const handleUpdateSpreadArt = (
    spreadArtOrUpdater:
      | SpreadArtOverlay
      | undefined
      | ((prev: SpreadArtOverlay | undefined) => SpreadArtOverlay | undefined),
    coalesceKey?: string,
  ) => {
    const latestProject = projectRef.current;
    const nextSpreadArt =
      typeof spreadArtOrUpdater === 'function'
        ? spreadArtOrUpdater(latestProject.spreadArt)
        : spreadArtOrUpdater;
    commit({ ...latestProject, spreadArt: nextSpreadArt }, coalesceKey);
  };

  const handleAddCustomFont = (filename: string, dataUrl: string) => {
    hasFontMutationRef.current = true;
    void addCustomFontAsync(filename, dataUrl).then((res) => {
      if (!res.ok) {
        showToast(res.error);
        return;
      }
      setCustomFonts(res.fonts);
      handleUpdateStyle({ customFontId: res.entry.id });
      showToast(`Loaded & applied custom font: ${res.entry.name}`);
    });
  };

  const handleRemoveCustomFont = (fontId: string) => {
    hasFontMutationRef.current = true;
    void removeCustomFontWithResultAsync(fontId).then((res) => {
      setCustomFonts(res.fonts);
      if (!res.ok) {
        showToast(res.error ?? 'Could not remove custom font.');
        return;
      }
      if (projectRef.current.style.customFontId === fontId) {
        handleUpdateStyle({ customFontId: undefined });
      }
      showToast('Removed custom font.');
    });
  };

  const handleAddCustomIcon = (key: string, dataUrl: string) => {
    hasIconMutationRef.current = true;
    void addCustomIconAsync(key, dataUrl).then((res) => {
      if (!res.ok) {
        showToast(res.error);
        return;
      }
      setCustomIcons(res.icons);
      showToast(`Saved custom icon {${res.key}}`);
    });
  };

  const handleRemoveCustomIcon = (key: string) => {
    hasIconMutationRef.current = true;
    void removeCustomIconWithResultAsync(key).then((res) => {
      setCustomIcons(res.icons);
      if (!res.ok) {
        showToast(res.error ?? 'Could not remove custom icon.');
        return;
      }
      showToast(`Removed custom icon {${key}}`);
    });
  };

  const handleExportPng = async () => {
    if (exportBusy) return;
    setExportBusy('png');
    try {
      await preloadProjectImages(project, customIconMap);
      const slug =
        project.title
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-|-$/g, '') || 'foldslab';
      const spec = PAPER_FORMATS[project.format];
      const guides = {
        showFoldLines,
        showGuides: false,
        lowInkOverride: project.style.lowInk,
      };
      if (spec.isDuplex) {
        const outBlob = await exportSpreadPng300BlobAsync(
          project,
          'outside',
          guides,
          customIconMap,
          activeCustomFontFamily,
        );
        const outUrl = URL.createObjectURL(outBlob);
        triggerFileDownload(outUrl, `${slug}-outside-300dpi.png`);
        window.setTimeout(() => URL.revokeObjectURL(outUrl), 15000);
        await new Promise((resolve) => window.setTimeout(resolve, 220));
        const inBlob = await exportSpreadPng300BlobAsync(
          project,
          'inside',
          guides,
          customIconMap,
          activeCustomFontFamily,
        );
        const inUrl = URL.createObjectURL(inBlob);
        triggerFileDownload(inUrl, `${slug}-inside-300dpi.png`);
        window.setTimeout(() => URL.revokeObjectURL(inUrl), 15000);
        showToast('Exported Outside + Inside 300 DPI PNG sheets!');
      } else {
        const oneBlob = await exportSpreadPng300BlobAsync(
          project,
          'onepage',
          guides,
          customIconMap,
          activeCustomFontFamily,
        );
        const oneUrl = URL.createObjectURL(oneBlob);
        triggerFileDownload(oneUrl, `${slug}-onepage-300dpi.png`);
        window.setTimeout(() => URL.revokeObjectURL(oneUrl), 15000);
        showToast('Exported One-Page 300 DPI PNG sheet!');
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not render 300 DPI PNG.';
      showToast(`PNG export failed: ${msg}`);
    } finally {
      setExportBusy(null);
    }
  };

  const handleExportPdf = async () => {
    if (exportBusy) return;
    setExportBusy('pdf');
    try {
      const slug =
        project.title
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-|-$/g, '') || 'foldslab';
      const blob = await buildReaderPdfBlobAsync(project, customIconMap, activeCustomFontFamily);
      const url = URL.createObjectURL(blob);
      triggerFileDownload(url, `${slug}-reader.pdf`);
      window.setTimeout(() => URL.revokeObjectURL(url), 15000);
      showToast('Exported Logical-Order Reader PDF!');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not build Reader PDF.';
      showToast(`PDF export failed: ${msg}`);
    } finally {
      setExportBusy(null);
    }
  };

  const handleImportJson = (imported: PamphletProject) => {
    const clean = cloneProject(imported);
    commit(clean);
    setSelectedPanelId('P1');
    setSelectedBlockId(clean.panels[0]?.blocks[0]?.id ?? null);
    showToast(`Imported "${clean.title}"`);
  };

  const handleOpenProStudioTab = useCallback((tab: ProStudioTabId) => {
    if (!IS_FULL_EDITION) return;
    setProStudioTab(tab);
    setProStudioOpen(true);
  }, []);

  const anyModalOpen = roadmapOpen || jsonModalOpen || proStudioOpen;

  return (
    <div
      data-testid="foldslab-app"
      data-edition={IS_FULL_EDITION ? 'pro' : 'mini'}
      data-version={APP_VERSION}
      data-pro-marker={IS_FULL_EDITION ? PRO_EDITION_MARKER : undefined}
      data-pro-db={IS_FULL_EDITION ? PRO_STUDIO_DB_NAME : undefined}
      data-stage-mode={stageMode}
      data-format={project.format}
      data-panel={safePanelId}
      className="h-screen w-screen overflow-hidden flex flex-col bg-[#FFF6B3] text-black"
    >
      <div inert={anyModalOpen ? true : undefined} className="flex-1 min-h-0 flex flex-col overflow-hidden">
      <TopBar
        format={project.format}
        stageMode={stageMode}
        showFoldLines={showFoldLines}
        showGuides={showGuides}
        lowInk={project.style.lowInk}
        canUndo={history.past.length > 0}
        canRedo={history.future.length > 0}
        exportBusy={exportBusy}
        onChangeFormat={handleChangeFormat}
        onChangeStageMode={setStageMode}
        onToggleFoldLines={() => setShowFoldLines((v) => !v)}
        onToggleGuides={() => setShowGuides((v) => !v)}
        onToggleLowInk={() => handleUpdateStyle({ lowInk: !projectRef.current.style.lowInk })}
        onUndo={() => dispatch({ type: 'UNDO' })}
        onRedo={() => dispatch({ type: 'REDO' })}
        onExportPng={() => void handleExportPng()}
        onExportPdf={() => void handleExportPdf()}
        onOpenJsonModal={() => setJsonModalOpen(true)}
        onOpenGuide={() =>
          setOnboardingDismissed((v) => {
            const next = !v;
            setQuickStartForced(!next);
            saveOnboardingDismissed(next);
            return next;
          })
        }
        isFullscreen={isFullscreen}
        onToggleFullscreen={toggleFullscreen}
        onOpenRoadmap={() => setRoadmapOpen(true)}
        onOpenProStudio={IS_FULL_EDITION ? () => handleOpenProStudioTab('dual-pdf') : undefined}
      />

      {!onboardingDismissed && (
        <QuickStartCard
          forceVisible={quickStartForced}
          onDismiss={() => {
            setOnboardingDismissed(true);
            setQuickStartForced(false);
            saveOnboardingDismissed(true);
          }}
        />
      )}

      {/* Narrow Embed Pane Switcher (< 1024px) */}
      <div
        role="tablist"
        aria-label="Workspace Panes"
        className="lg:hidden grid grid-cols-3 border-b-4 border-black bg-white shrink-0"
      >
        {(
          [
            { id: 'canvas', label: 'CANVAS' },
            { id: 'panels', label: 'PANELS' },
            { id: 'inspector', label: 'INSPECTOR' },
          ] as const
        ).map((p, idx) => (
          <button
            key={p.id}
            type="button"
            role="tab"
            aria-selected={mobilePane === p.id}
            onClick={() => setMobilePane(p.id)}
            className={`py-1.5 text-[10px] font-bold uppercase cursor-pointer ${
              idx < 2 ? 'border-r-2 border-black' : ''
            } ${
              mobilePane === p.id
                ? 'bg-[#FFE600] text-black'
                : 'bg-white text-black hover:bg-[#FFF6B3]'
            }`}
          >
            {p.label}
          </button>
        ))}
      </div>

      {/* 3-Column Workbench Body */}
      <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden">
        <LeftSidebar
          project={project}
          selectedPanelId={safePanelId}
          selectedBlockId={safeSelectedBlockId}
          savedSlots={savedSlots}
          autosaveStatus={autosaveStatus}
          onLoadSample={handleLoadSample}
          onSaveSlot={(id) => void handleSaveSlot(id)}
          onLoadSlot={(id) => void handleLoadSlot(id)}
          onClearSlot={(id) => void handleClearSlot(id)}
          onSelectPanel={handleSelectPanel}
          onSelectBlock={(id) => {
            setSelectedBlockId(id);
            const blk = currentPanel.blocks.find((b) => b.id === id);
            if (blk) {
              setInspectorTab(blk.type === 'art' ? 'art' : 'content');
            }
          }}
          onAddBlock={handleAddBlock}
          onMoveBlock={handleMoveBlock}
          onDuplicateBlock={handleDuplicateBlock}
          onDeleteBlock={handleDeleteBlock}
          className={mobilePane === 'panels' ? 'flex flex-1 lg:flex-none border-t-0' : 'hidden lg:flex'}
        />

        <CenterStage
          project={project}
          stageMode={stageMode}
          view2DMode={view2DMode}
          selectedPanelId={safePanelId}
          guides={{
            showFoldLines,
            showGuides,
            lowInkOverride: project.style.lowInk,
          }}
          customIcons={customIconMap}
          customFontFamily={activeCustomFontFamily}
          fontTick={fontTick}
          onChangeView2DMode={setView2DMode}
          onSelectPanel={handleSelectPanel}
          onChangeFoldType={handleChangeFoldType}
          onNotify={showToast}
          className={mobilePane === 'canvas' ? 'flex' : 'hidden lg:flex'}
        />

        <RightInspector
          project={project}
          panel={currentPanel}
          selectedBlockId={safeSelectedBlockId}
          activeTab={inspectorTab}
          customIcons={customIcons}
          customFonts={customFonts}
          onChangeTab={setInspectorTab}
          onSelectBlock={setSelectedBlockId}
          onUpdatePanel={handleUpdatePanel}
          onUpdateBlock={handleUpdateBlock}
          onUpdateSpreadArt={handleUpdateSpreadArt}
          onAddArtBlock={() => handleAddBlock('art')}
          onAddCustomIcon={handleAddCustomIcon}
          onRemoveCustomIcon={handleRemoveCustomIcon}
          onAddCustomFont={handleAddCustomFont}
          onRemoveCustomFont={handleRemoveCustomFont}
          onUpdateStyle={handleUpdateStyle}
          onApplyTheme={handleApplyTheme}
          onUpdateProjectMeta={handleUpdateProjectMeta}
          onNotify={showToast}
          className={mobilePane === 'inspector' ? 'flex flex-1 lg:flex-none border-t-0' : 'hidden lg:flex'}
        />
      </div>
      </div>

      <ProRoadmapModal
        open={roadmapOpen}
        onClose={() => setRoadmapOpen(false)}
        onOpenProStudioTab={IS_FULL_EDITION ? handleOpenProStudioTab : undefined}
      />
      <JsonModal
        open={jsonModalOpen}
        project={project}
        onClose={() => setJsonModalOpen(false)}
        onImportProject={handleImportJson}
      />

      {IS_FULL_EDITION && (
        <ProZineStudioModal
          open={proStudioOpen}
          initialTab={proStudioTab}
          currentProject={project}
          customIcons={customIconMap}
          customFontFamily={activeCustomFontFamily}
          customFontMap={customFontMap}
          fontTick={fontTick}
          onClose={() => setProStudioOpen(false)}
          onApplyProjectToEditor={(nextProj, opts) => {
            const clean = cloneProject(nextProj);
            commit(clean, undefined, opts?.timestamp);
            const validIds = getActivePanelIds(clean.format);
            const targetPanelId: PanelId =
              opts?.focusPanelId && validIds.includes(opts.focusPanelId)
                ? opts.focusPanelId
                : 'P1';
            setSelectedPanelId(targetPanelId);
            const targetPanel = clean.panels.find((p) => p.id === targetPanelId);
            const nextBlock = opts?.focusPanelId
              ? targetPanel?.blocks[targetPanel.blocks.length - 1]
              : targetPanel?.blocks[0];
            setSelectedBlockId(nextBlock?.id ?? null);
            if (!opts?.silent) {
              showToast(`Loaded "${clean.title}" into 2D/3D workbench!`);
            }
          }}
          onNotify={showToast}
        />
      )}

      {/* Transient Notification Banner (rendered after modals so it stays visible above backdrops) */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed left-1/2 -translate-x-1/2 z-[60] border-4 border-black bg-[#FFE600] text-black px-4 py-2 text-xs font-bold brutal-shadow ${
            anyModalOpen ? 'top-14' : 'bottom-4'
          }`}
        >
          {toast}
        </div>
      )}
    </div>
  );
}
