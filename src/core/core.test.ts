import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addCustomFontAsync,
  loadCustomFonts,
  validateCustomFontDataUrl,
  validateCustomFontFile,
} from './customFonts.ts';
import { parseRollRange, rollOnTable } from './diceRoller.ts';
import { APP_VERSION } from './edition.ts';
import { computeFold3DLeaves } from './mockup3dExporter.ts';
import {
  BIFOLD_INSIDE_ORDER,
  BIFOLD_OUTSIDE_ORDER,
  createBlockId,
  getActivePanelIds,
  getPanelPrintPosition,
  getPanelReadingLabel,
  MAX_BLOCKS_PER_PANEL,
  MAX_MAP_PINS,
  mmToPdfPt,
  mmToPx300,
  normalizeSpreadArtForFormat,
  PAPER_FORMATS,
  PORTRAIT_SHEET_ORDER,
  TRIFOLD_INSIDE_ORDER,
  TRIFOLD_OUTSIDE_ORDER,
  validateAndSanitizeProject,
} from './presets.ts';
import {
  formatClockLegendLines,
  getCornerCropMarkColors,
  getEffectivePalette,
  getSheetPanelOrder,
  getSpreadOverlayColors,
  getTrifoldFoldDirection,
  renderPanelToContext,
  renderSpreadToCanvas,
  tokenizeInlineRichText,
} from './panelRenderer.ts';
import { drawProceduralArt, drawRpgToken } from './proceduralArt.ts';
import { SAMPLE_PAMPHLETS } from './samplePamphlets.ts';
import { isSafeImageDataUrl } from './svgUtils.ts';
import { encodePdfTextString, writePdfFromJpegs } from './pdfWriter.ts';
import {
  createHistoryState,
  historyReducer,
  MAX_HISTORY_STEPS,
} from './history.ts';

test('paper formats compute exact 300 DPI dimensions and panel counts', () => {
  assert.equal(PAPER_FORMATS['trifold-a4'].sheetWidthPx300, 3508);
  assert.equal(PAPER_FORMATS['trifold-a4'].sheetHeightPx300, 2480);
  assert.equal(PAPER_FORMATS['trifold-a4'].panelCount, 6);

  assert.equal(PAPER_FORMATS['trifold-letter'].sheetWidthPx300, 3300);
  assert.equal(PAPER_FORMATS['trifold-letter'].sheetHeightPx300, 2550);
  assert.equal(PAPER_FORMATS['onepage-a4'].panelCount, 3);
  assert.equal(mmToPx300(25.4), 300);
  assert.equal(Math.round(mmToPdfPt(25.4)), 72);
});

test('print imposition orders match physical trifold and one-page layouts', () => {
  assert.deepEqual(TRIFOLD_OUTSIDE_ORDER, ['P2', 'P6', 'P1']);
  assert.deepEqual(TRIFOLD_INSIDE_ORDER, ['P3', 'P4', 'P5']);
  assert.deepEqual(getSheetPanelOrder('outside'), ['P2', 'P6', 'P1']);
  assert.deepEqual(getSheetPanelOrder('inside'), ['P3', 'P4', 'P5']);
  assert.deepEqual(getSheetPanelOrder('onepage'), ['P1', 'P2', 'P3']);
  assert.deepEqual(getActivePanelIds('trifold-a4'), ['P1', 'P2', 'P3', 'P4', 'P5', 'P6']);
  assert.deepEqual(getActivePanelIds('onepage-letter'), ['P1', 'P2', 'P3']);
});

test('inline rich text tokenizer parses bold, italic, built-in {D8}, and custom RPG tokens', () => {
  const tokens = tokenizeInlineRichText(
    'Roll **2 {D6}** + {D8} for *damage* {SKULL} or {TORCH} or {UNKNOWN}!',
    { TORCH: 'data:image/png;base64,AAAA' },
  );
  assert.deepEqual(tokens, [
    { kind: 'text', text: 'Roll ' },
    { kind: 'text', text: '2 ', bold: true, italic: undefined },
    { kind: 'icon', icon: 'D6' },
    { kind: 'text', text: ' + ' },
    { kind: 'icon', icon: 'D8' },
    { kind: 'text', text: ' for ' },
    { kind: 'text', text: 'damage', bold: undefined, italic: true },
    { kind: 'text', text: ' ' },
    { kind: 'icon', icon: 'SKULL' },
    { kind: 'text', text: ' or ' },
    { kind: 'custom-icon', customKey: 'TORCH', customUrl: 'data:image/png;base64,AAAA' },
    { kind: 'text', text: ' or ' },
    { kind: 'text', text: '{UNKNOWN}' },
    { kind: 'text', text: '!' },
  ]);

  const iconOnly = tokenizeInlineRichText('{D6}{D8}{D20}{HP}{AC}{ATK}{GOLD}{SKULL}{STAR}');
  assert.equal(iconOnly.length, 9);
  assert.ok(iconOnly.every((t) => t.kind === 'icon'));
});

test('all 3 built-in sample pamphlets pass strict schema validation', () => {
  assert.equal(SAMPLE_PAMPHLETS.length, 3);
  for (const sample of SAMPLE_PAMPHLETS) {
    const proj = sample.create();
    const res = validateAndSanitizeProject(proj);
    assert.equal(res.ok, true, `Sample ${sample.id} failed validation`);
    if (res.ok) {
      assert.equal(res.project.panels.length, 6);
      assert.ok(res.project.panels[0].blocks.length >= 2);
    }
  }
});

test('JSON validator rejects invalid input and sanitizes malicious or malformed fields', () => {
  assert.equal(validateAndSanitizeProject(null).ok, false);
  assert.equal(validateAndSanitizeProject({ title: '' }).ok, false);
  assert.equal(validateAndSanitizeProject({ title: 'Test', panels: [] }).ok, false);
  assert.equal(validateAndSanitizeProject({ title: 'Garbage', panels: [1, 2, 3] }).ok, false);

  const sample = SAMPLE_PAMPHLETS[0].create();
  const mutated = {
    ...sample,
    style: {
      ...sample.style,
      paperColor: 'javascript:alert(1)',
      panelPadding: 999,
      borderWeight: -5,
    },
    panels: sample.panels.map((p) =>
      p.id === 'P1'
        ? {
            ...p,
            blocks: [
              {
                id: 'a1',
                type: 'art',
                caption: 'Test',
                proceduralPreset: 'dungeon-map',
                imageDataUrl: 'https://evil.example/img.png',
                fit: 'cover',
                zoom: 50,
                panX: -500,
                panY: 500,
                height: 10,
                filter: 'dither-1bit',
              },
            ],
          }
        : p,
    ),
  };

  const res = validateAndSanitizeProject(mutated);
  assert.equal(res.ok, true);
  if (res.ok) {
    assert.equal(res.project.style.paperColor, '#F7F4EA');
    assert.equal(res.project.style.panelPadding, 34);
    assert.equal(res.project.style.borderWeight, 1);
    const artBlk = res.project.panels[0].blocks[0];
    assert.equal(artBlk.type, 'art');
    if (artBlk.type === 'art') {
      // External URL stripped for offline safety
      assert.equal(artBlk.imageDataUrl, null);
      assert.equal(artBlk.zoom, 3);
      assert.equal(artBlk.panX, -100);
      assert.equal(artBlk.panY, 100);
      assert.equal(artBlk.height, 80);
    }
  }
});

test('zero-dependency PDF 1.4 writer outputs valid headers, objects, and exact xref byte offsets', () => {
  // Minimal synthetic JPEG-like bytes for deterministic offline binary structure check
  const fakeJpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0xff, 0xd9]);
  const pdf = writePdfFromJpegs(
    [
      {
        jpegBytes: fakeJpeg,
        pixelWidth: 400,
        pixelHeight: 800,
        pageWidthPt: 280.63,
        pageHeightPt: 595.28,
      },
      {
        jpegBytes: fakeJpeg,
        pixelWidth: 400,
        pixelHeight: 800,
        pageWidthPt: 280.63,
        pageHeightPt: 595.28,
      },
    ],
    'Crypt of the Iron Abbot',
  );

  const text = new TextDecoder('latin1').decode(pdf);
  assert.ok(text.startsWith('%PDF-1.4\n'), 'Must start with %PDF-1.4');
  assert.ok(text.includes('/Type /Catalog /Pages 2 0 R'));
  assert.ok(text.includes('/Count 2'));
  assert.ok(text.includes('/Filter /DCTDecode'));
  assert.ok(text.endsWith('%%EOF\n'));

  // Verify startxref points to literal 'xref'
  const match = text.match(/startxref\n(\d+)\n%%EOF\n$/);
  assert.ok(match, 'Must contain startxref');
  const xrefPos = Number(match![1]);
  assert.equal(text.slice(xrefPos, xrefPos + 4), 'xref');

  // Verify object 1 offset from xref actually points to '1 0 obj'
  const xrefLines = text.slice(xrefPos).split('\n');
  const obj1Offset = Number(xrefLines[3].slice(0, 10));
  assert.equal(text.slice(obj1Offset, obj1Offset + 7), '1 0 obj');
});

test('undo/redo history reducer caps at 30 steps and truncates redo branch on new commit', () => {
  const base = SAMPLE_PAMPHLETS[0].create();
  let state = createHistoryState(base);

  for (let i = 1; i <= 35; i++) {
    state = historyReducer(state, {
      type: 'COMMIT',
      next: { ...state.present, title: `Edit ${i}` },
    });
  }

  assert.equal(state.present.title, 'Edit 35');
  assert.equal(state.past.length, MAX_HISTORY_STEPS);

  state = historyReducer(state, { type: 'UNDO' });
  assert.equal(state.present.title, 'Edit 34');
  assert.equal(state.future.length, 1);

  state = historyReducer(state, { type: 'REDO' });
  assert.equal(state.present.title, 'Edit 35');
  assert.equal(state.future.length, 0);

  state = historyReducer(state, { type: 'UNDO' });
  state = historyReducer(state, {
    type: 'COMMIT',
    next: { ...state.present, title: 'Branch Edit' },
  });
  assert.equal(state.present.title, 'Branch Edit');
  assert.equal(state.future.length, 0);
});

test('history reducer coalesces rapid same-key edits within window and createBlockId stays unique', () => {
  const base = SAMPLE_PAMPHLETS[0].create();
  let state = createHistoryState(base);
  state = historyReducer(state, {
    type: 'COMMIT',
    next: { ...state.present, title: 'A' },
    coalesceKey: 'proj:title',
    timestamp: 1000,
  });
  state = historyReducer(state, {
    type: 'COMMIT',
    next: { ...state.present, title: 'AB' },
    coalesceKey: 'proj:title',
    timestamp: 1200,
  });
  assert.equal(state.present.title, 'AB');
  assert.equal(state.past.length, 1);

  const id1 = createBlockId('p1');
  const id2 = createBlockId('p1');
  assert.notEqual(id1, id2);
});

test('pdfWriter encodes non-ASCII titles as UTF-16BE and syncs APP_VERSION', () => {
  assert.equal(encodePdfTextString('Plain Title'), '(Plain Title)');
  const unicodeEncoded = encodePdfTextString('Crypt \u2014 Level 1\u20133');
  assert.ok(unicodeEncoded.startsWith('<FEFF'));
  assert.ok(unicodeEncoded.endsWith('>'));

  const fakeJpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xd9]);
  const pdf = writePdfFromJpegs(
    [{ jpegBytes: fakeJpeg, pixelWidth: 100, pixelHeight: 200, pageWidthPt: 100, pageHeightPt: 200 }],
    'Crypt \u2014 Level 1\u20133',
  );
  const text = new TextDecoder('latin1').decode(pdf);
  assert.ok(text.includes(`FoldSlab v${APP_VERSION} Offline Workbench`));
  assert.ok(text.includes('/Title <FEFF'));
});

test('official Mini samples in samples/ pass strict JSON and SVG validation', () => {
  const rootDir = path.resolve(import.meta.dirname, '..', '..');
  const jsonDir = path.join(rootDir, 'samples', '01-pamphlet-json');
  for (const file of fs.readdirSync(jsonDir)) {
    if (!file.endsWith('.json')) continue;
    const raw = JSON.parse(fs.readFileSync(path.join(jsonDir, file), 'utf8'));
    const res = validateAndSanitizeProject(raw);
    assert.equal(res.ok, true, `Sample JSON ${file} failed validation`);
  }

  const svgDir = path.join(rootDir, 'samples', '02-artwork-svg');
  for (const file of fs.readdirSync(svgDir)) {
    if (!file.endsWith('.svg')) continue;
    const svgText = fs.readFileSync(path.join(svgDir, file), 'utf8');
    const dataUrl = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgText)}`;
    assert.equal(isSafeImageDataUrl(dataUrl), true, `Sample SVG ${file} failed safety check`);
  }
});

test('getTrifoldFoldDirection maintains physical duplex crease duality for C-fold and Z-fold', () => {
  assert.equal(getTrifoldFoldDirection('c-fold', 'inside', 1), 'valley');
  assert.equal(getTrifoldFoldDirection('c-fold', 'inside', 2), 'valley');
  assert.equal(getTrifoldFoldDirection('c-fold', 'outside', 1), 'mountain');
  assert.equal(getTrifoldFoldDirection('c-fold', 'outside', 2), 'mountain');

  // Z-fold creases match between Outside [P2|P6|P1] and Inside [P3|P4|P5]:
  // P2|P6 is the back of P5|P4 (col 2 inside), and P6|P1 is the back of P4|P3 (col 1 inside).
  assert.equal(getTrifoldFoldDirection('z-fold', 'inside', 1), 'valley');
  assert.equal(getTrifoldFoldDirection('z-fold', 'inside', 2), 'mountain');
  assert.equal(getTrifoldFoldDirection('z-fold', 'outside', 1), 'valley');
  assert.equal(getTrifoldFoldDirection('z-fold', 'outside', 2), 'mountain');
});

test('validateAndSanitizeProject snaps clock tracker total to 4/6/8 and clamps filled', () => {
  const sample = SAMPLE_PAMPHLETS[0].create();
  const mutated = {
    ...sample,
    panels: sample.panels.map((p) =>
      p.id === 'P1'
        ? {
            ...p,
            blocks: [
              {
                id: 'clk-1',
                type: 'tracker',
                title: 'DOOM CLOCK',
                kind: 'clock',
                total: 12,
                filled: 11,
              },
            ],
          }
        : p,
    ),
  };
  const res = validateAndSanitizeProject(mutated);
  assert.equal(res.ok, true);
  if (res.ok) {
    const blk = res.project.panels[0].blocks[0];
    assert.equal(blk.type, 'tracker');
    if (blk.type === 'tracker') {
      assert.equal(blk.total, 8);
      assert.equal(blk.filled, 8);
    }
  }
});

test('validateAndSanitizeProject caps blocks at MAX_BLOCKS_PER_PANEL, deduplicates block IDs, and clamps art height to 320', () => {
  const sample = SAMPLE_PAMPHLETS[0].create();
  const manyBlocks = Array.from({ length: MAX_BLOCKS_PER_PANEL + 5 }, (_, i) => ({
    id: i < 3 ? 'dup-id' : `blk-${i}`,
    type: 'body' as const,
    text: `Item ${i}`,
  }));
  manyBlocks[3] = {
    id: 'tall-art',
    type: 'art',
    caption: 'Tall',
    proceduralPreset: 'dungeon-map',
    imageDataUrl: null,
    fit: 'cover',
    zoom: 1,
    panX: 0,
    panY: 0,
    height: 999,
    filter: 'original',
  } as unknown as (typeof manyBlocks)[number];

  const mutated = {
    ...sample,
    panels: sample.panels.map((p) => (p.id === 'P1' ? { ...p, blocks: manyBlocks } : p)),
  };

  const res = validateAndSanitizeProject(mutated);
  assert.equal(res.ok, true);
  if (res.ok) {
    const p1Blocks = res.project.panels[0].blocks;
    assert.equal(p1Blocks.length, MAX_BLOCKS_PER_PANEL);
    const ids = p1Blocks.map((b) => b.id);
    assert.equal(new Set(ids).size, p1Blocks.length);
    const artBlk = p1Blocks[3];
    assert.equal(artBlk.type, 'art');
    if (artBlk.type === 'art') {
      assert.equal(artBlk.height, 320);
    }
  }
});

test('formatClockLegendLines preserves all 6 and 8 clock labels across 2 balanced lines', () => {
  assert.deepEqual(formatClockLegendLines(['A', 'B', 'C', 'D'], 4), ['A · B · C · D']);
  assert.deepEqual(
    formatClockLegendLines(['Alert', 'Lockdown', 'Breach', 'Purge', 'Collapse', 'Doom'], 6),
    ['Alert · Lockdown · Breach', 'Purge · Collapse · Doom'],
  );
  assert.deepEqual(
    formatClockLegendLines(['1', '2', '3', '4', '5', '6', '7', '8', '9'], 8),
    ['1 · 2 · 3 · 4', '5 · 6 · 7 · 8'],
  );
});

test('drawProceduralArt scifi-blueprint uses paper background in lowInk mode instead of solid black fill', () => {
  const fills: string[] = [];
  let currentFill = '';
  const noop = () => {};
  const fakeCtx = {
    save: noop,
    restore: noop,
    beginPath: noop,
    moveTo: noop,
    lineTo: noop,
    closePath: noop,
    arc: noop,
    stroke: noop,
    strokeRect: noop,
    fillText: noop,
    fill: noop,
    fillRect: () => {
      fills.push(currentFill);
    },
    set fillStyle(v: string) {
      currentFill = v;
    },
    get fillStyle() {
      return currentFill;
    },
    strokeStyle: '#000000',
    lineWidth: 1,
    globalAlpha: 1,
    font: '',
    textAlign: 'left',
    textBaseline: 'top',
  } as unknown as CanvasRenderingContext2D;

  drawProceduralArt(fakeCtx, 'scifi-blueprint', 400, 240, {
    paper: '#FFFFFF',
    ink: '#000000',
    accent: '#D9D9D9',
    surface: '#F4F4F4',
    lowInk: true,
  });
  // Background fillRect (after outer surface fill) must be paper white, not ink black
  assert.equal(fills[1], '#FFFFFF');
});

test('official Mini samples in samples/01-pamphlet-json do not collide with built-in sample IDs', () => {
  const builtInIds = new Set(SAMPLE_PAMPHLETS.map((s) => s.id));
  const rootDir = path.resolve(import.meta.dirname, '..', '..');
  const jsonDir = path.join(rootDir, 'samples', '01-pamphlet-json');
  for (const file of fs.readdirSync(jsonDir)) {
    if (!file.endsWith('.json')) continue;
    const raw = JSON.parse(fs.readFileSync(path.join(jsonDir, file), 'utf8')) as { id?: string };
    assert.ok(raw.id && !builtInIds.has(raw.id), `Sample ${file} collides with built-in ID ${raw.id}`);
  }
});

test('getSpreadOverlayColors switches fold overlays to B&W in lowInk and adapts crop marks to dark paper', () => {
  const lightProj = SAMPLE_PAMPHLETS[0].create();
  const darkProj = SAMPLE_PAMPHLETS[1].create();

  const lightColor = getSpreadOverlayColors(lightProj.style, false);
  assert.equal(lightColor.foldStroke, '#FF2E93');
  assert.equal(lightColor.foldBadgeBg, '#FFE600');
  assert.equal(lightColor.cropMarkStroke, '#000000');

  const darkColor = getSpreadOverlayColors(darkProj.style, false);
  assert.equal(darkColor.cropMarkStroke, '#FFFFFF');

  const darkLowInk = getSpreadOverlayColors(darkProj.style, true);
  assert.equal(darkLowInk.foldStroke, '#000000');
  assert.equal(darkLowInk.foldBadgeBg, '#FFFFFF');
  assert.equal(darkLowInk.foldBadgeBorder, '#000000');
  assert.equal(darkLowInk.foldBadgeInk, '#000000');
  assert.equal(darkLowInk.cropMarkStroke, '#000000');
});

test('renderPanelToContext clamps Roll Table roll cell and clock segments text with maxWidth', () => {
  const fillCalls: { text: string; maxWidth: number | undefined }[] = [];
  const noop = () => {};
  const fakeCtx = {
    save: noop,
    restore: noop,
    translate: noop,
    scale: noop,
    beginPath: noop,
    rect: noop,
    clip: noop,
    fillRect: noop,
    strokeRect: noop,
    moveTo: noop,
    lineTo: noop,
    arc: noop,
    closePath: noop,
    fill: noop,
    stroke: noop,
    measureText: (t: string) => ({ width: t.length * 6 }),
    fillText: (text: string, _x: number, _y: number, maxWidth?: number) => {
      fillCalls.push({ text, maxWidth });
    },
    fillStyle: '#000000',
    strokeStyle: '#000000',
    lineWidth: 1,
    font: '',
    textAlign: 'left',
    textBaseline: 'top',
  } as unknown as CanvasRenderingContext2D;

  const proj = SAMPLE_PAMPHLETS[0].create();
  const panel = {
    id: 'P2' as const,
    label: 'P2',
    title: 'TEST',
    showHeaderBanner: false,
    blocks: [
      {
        id: 'rt-clamp',
        type: 'roll-table' as const,
        title: 'CLAMP TABLE',
        die: 'd6' as const,
        rows: [{ roll: '11-12 (CRIT!)', result: 'Test' }],
      },
      {
        id: 'clk-clamp',
        type: 'tracker' as const,
        title: 'CLOCK',
        kind: 'clock' as const,
        total: 6,
        filled: 2,
      },
    ],
  };

  renderPanelToContext(fakeCtx, 0, 0, {
    panel,
    style: proj.style,
    width: 420,
    height: 890,
  });

  const rollCall = fillCalls.find((c) => c.text === '11-12 (CRIT!)');
  assert.ok(rollCall && typeof rollCall.maxWidth === 'number' && rollCall.maxWidth <= 50);

  const segCall = fillCalls.find((c) => c.text === '2 / 6 SEGMENTS');
  assert.ok(segCall && typeof segCall.maxWidth === 'number' && segCall.maxWidth > 0);
});

test('renderPanelToContext excludes trailing block gap from safe-area overflow warning', () => {
  const mkFakeCtx = (fillCalls: string[]) => {
    const noop = () => {};
    return {
      save: noop,
      restore: noop,
      translate: noop,
      scale: noop,
      beginPath: noop,
      rect: noop,
      clip: noop,
      fillRect: noop,
      strokeRect: noop,
      moveTo: noop,
      lineTo: noop,
      arc: noop,
      closePath: noop,
      fill: noop,
      stroke: noop,
      setLineDash: noop,
      measureText: (t: string) => ({ width: t.length * 6 }),
      fillText: (text: string) => {
        fillCalls.push(text);
      },
      fillStyle: '#000000',
      strokeStyle: '#000000',
      lineWidth: 1,
      font: '',
      textAlign: 'left',
      textBaseline: 'top',
    } as unknown as CanvasRenderingContext2D;
  };

  const proj = SAMPLE_PAMPHLETS[0].create();
  const style = { ...proj.style, panelPadding: 20 };
  const panel = {
    id: 'P2' as const,
    label: 'P2',
    title: 'TEST',
    showHeaderBanner: false,
    blocks: [
      ...Array.from({ length: 8 }, (_, idx) => ({
        id: `clk-${idx}`,
        type: 'tracker' as const,
        title: 'CLOCK',
        kind: 'clock' as const,
        total: 4,
        filled: 1,
      })),
      {
        id: 'hdg-end',
        type: 'heading' as const,
        text: 'END',
        subtitle: '',
        variant: 'underline' as const,
      },
    ],
  };

  // contentEndY = 20 + 8*(86+14) + 27 = 847. At height=872, safe limit is 872-20+4=856 (fits; cursorY=861 would false-trigger).
  const fitTexts: string[] = [];
  renderPanelToContext(mkFakeCtx(fitTexts), 0, 0, {
    panel,
    style,
    width: 420,
    height: 872,
    showGuides: true,
  });
  assert.equal(fitTexts.includes('▼ CONTENT OVERFLOWS SAFE AREA'), false);

  // At height=855, safe limit is 855-20+4=839 < 847 -> genuine overflow must warn.
  const overflowTexts: string[] = [];
  renderPanelToContext(mkFakeCtx(overflowTexts), 0, 0, {
    panel,
    style,
    width: 420,
    height: 855,
    showGuides: true,
  });
  assert.equal(overflowTexts.includes('▼ CONTENT OVERFLOWS SAFE AREA'), true);
});

test('encodePdfTextString truncates by codepoints without splitting UTF-16 surrogate pairs', () => {
  const titleWithEmoji = `${'A'.repeat(119)}🎲✨`;
  const encoded = encodePdfTextString(titleWithEmoji);
  assert.ok(encoded.startsWith('<FEFF') && encoded.endsWith('>'));
  const hexBody = encoded.slice(5, -1);
  assert.equal(hexBody.length % 4, 0);
  // Last two 16-bit code units must be the full surrogate pair for U+1F3B2 (D83C DFB2), never an unpaired D83C
  assert.equal(hexBody.slice(-8), 'D83CDFB2');
});

test('samples JSON fixtures match current APP_VERSION and contain no stale v0.2.2 strings', () => {
  const rootDir = path.resolve(import.meta.dirname, '..', '..');
  const jsonPaths = [
    path.join(rootDir, 'samples', '01-pamphlet-json', 'sunken-bell-crypt.foldslab.json'),
    path.join(rootDir, 'samples', '01-pamphlet-json', 'midnight-heist-onepage.foldslab.json'),
  ];
  for (const filePath of jsonPaths) {
    const raw = fs.readFileSync(filePath, 'utf8');
    assert.equal(raw.includes('FoldSlab v0.2.2'), false, `Stale v0.2.2 found in ${filePath}`);
    assert.ok(raw.includes(`FoldSlab v${APP_VERSION}`), `Missing FoldSlab v${APP_VERSION} in ${filePath}`);
  }
});

test('renderPanelToContext shows safe-area overflow warning when selected or showOverflowWarning without guides, and formats statblock markdown', () => {
  const mkCtx = (fillCalls: { text: string; font: string }[]) => {
    const noop = () => {};
    let currentFont = '';
    return {
      save: noop,
      restore: noop,
      translate: noop,
      scale: noop,
      beginPath: noop,
      rect: noop,
      clip: noop,
      fillRect: noop,
      strokeRect: noop,
      moveTo: noop,
      lineTo: noop,
      arc: noop,
      closePath: noop,
      fill: noop,
      stroke: noop,
      setLineDash: noop,
      measureText: (t: string) => ({ width: t.length * 6 }),
      fillText: (text: string) => {
        fillCalls.push({ text, font: currentFont });
      },
      set font(v: string) {
        currentFont = v;
      },
      get font() {
        return currentFont;
      },
      fillStyle: '#000000',
      strokeStyle: '#000000',
      lineWidth: 1,
      textAlign: 'left',
      textBaseline: 'top',
    } as unknown as CanvasRenderingContext2D;
  };

  const proj = SAMPLE_PAMPHLETS[0].create();
  const overflowPanel = {
    id: 'P2' as const,
    label: 'P2',
    title: 'TEST',
    showHeaderBanner: false,
    blocks: Array.from({ length: 10 }, (_, idx) => ({
      id: `clk-${idx}`,
      type: 'tracker' as const,
      title: 'CLOCK',
      kind: 'clock' as const,
      total: 4,
      filled: 1,
    })),
  };

  const selectedCalls: { text: string; font: string }[] = [];
  renderPanelToContext(mkCtx(selectedCalls), 0, 0, {
    panel: overflowPanel,
    style: proj.style,
    width: 420,
    height: 855,
    selected: true,
    showGuides: false,
  });
  assert.equal(selectedCalls.some((c) => c.text === '▼ CONTENT OVERFLOWS SAFE AREA'), true);

  const singleCalls: { text: string; font: string }[] = [];
  renderPanelToContext(mkCtx(singleCalls), 0, 0, {
    panel: overflowPanel,
    style: proj.style,
    width: 420,
    height: 855,
    selected: false,
    showGuides: false,
    showOverflowWarning: true,
  });
  assert.equal(singleCalls.some((c) => c.text === '▼ CONTENT OVERFLOWS SAFE AREA'), true);

  const exportCalls: { text: string; font: string }[] = [];
  renderPanelToContext(mkCtx(exportCalls), 0, 0, {
    panel: overflowPanel,
    style: proj.style,
    width: 420,
    height: 855,
    selected: false,
    showGuides: false,
  });
  assert.equal(exportCalls.some((c) => c.text === '▼ CONTENT OVERFLOWS SAFE AREA'), false);

  const statCalls: { text: string; font: string }[] = [];
  renderPanelToContext(mkCtx(statCalls), 0, 0, {
    panel: {
      id: 'P5',
      label: 'P5',
      title: 'STATS',
      showHeaderBanner: false,
      blocks: [
        {
          id: 'sb-md',
          type: 'statblock',
          name: 'LICH',
          role: 'UNDEAD',
          hp: '**22**',
          ac: '*15*',
          attack: 'Touch **1d8**',
          morale: '12',
          abilities: '',
        },
      ],
    },
    style: proj.style,
    width: 420,
    height: 890,
  });
  assert.equal(statCalls.some((c) => c.text.includes('*')), false);
  assert.ok(statCalls.some((c) => c.text === '22'));
  assert.ok(statCalls.some((c) => c.text === '15' && c.font.startsWith('italic ')));
});

test('drawRpgToken uses contrast ink on dark accents, drawDungeonMap avoids top compass clipping, and drawHexWilderness pads columns', () => {
  const makeDrawCtx = () => {
    const fills: string[] = [];
    const texts: { text: string; y: number }[] = [];
    let currentFill = '';
    const noop = () => {};
    return {
      fills,
      texts,
      ctx: {
        save: noop,
        restore: noop,
        beginPath: noop,
        moveTo: noop,
        lineTo: noop,
        closePath: noop,
        arc: noop,
        rect: noop,
        clip: noop,
        stroke: noop,
        strokeRect: noop,
        fillRect: () => fills.push(currentFill),
        fill: () => fills.push(currentFill),
        fillText: (text: string, _x: number, y: number) => texts.push({ text, y }),
        set fillStyle(v: string) {
          currentFill = v;
        },
        get fillStyle() {
          return currentFill;
        },
        strokeStyle: '#000000',
        lineWidth: 1,
        globalAlpha: 1,
        font: '',
        textAlign: 'left',
        textBaseline: 'top',
      } as unknown as CanvasRenderingContext2D,
    };
  };

  const darkTok = makeDrawCtx();
  drawRpgToken(darkTok.ctx, 'D6', 0, 0, 20, '#000000', '#A63A24', '#FFFFFF');
  assert.equal(darkTok.fills[0], '#A63A24');
  assert.equal(darkTok.fills[1], '#FFFFFF');

  const brightTok = makeDrawCtx();
  drawRpgToken(brightTok.ctx, 'D6', 0, 0, 20, '#111111', '#FFE600', '#FFFFFF');
  assert.equal(brightTok.fills[0], '#FFE600');
  assert.equal(brightTok.fills[1], '#000000');

  for (const [w, h] of [
    [380, 80],
    [1140, 510],
  ]) {
    const mapDraw = makeDrawCtx();
    drawProceduralArt(mapDraw.ctx, 'dungeon-map', w, h, {
      paper: '#FFFFFF',
      ink: '#000000',
      accent: '#FF2E93',
      surface: '#FFE600',
    });
    const northCall = mapDraw.texts.find((t) => t.text === 'N');
    assert.ok(northCall && northCall.y >= 8, `Expected N label y >= 8 at ${w}x${h}, got ${northCall?.y}`);
  }

  const hexDraw = makeDrawCtx();
  drawProceduralArt(hexDraw.ctx, 'hex-grid', 1200, 160, {
    paper: '#FFFFFF',
    ink: '#000000',
    accent: '#FF2E93',
    surface: '#FFE600',
  });
  assert.equal(hexDraw.texts.some((t) => t.text.startsWith('010.')), false);
  assert.ok(hexDraw.texts.some((t) => t.text.startsWith('10.')));
});

test('historyReducer stamps fresh updatedAt on UNDO and REDO', () => {
  const base = { ...SAMPLE_PAMPHLETS[0].create(), updatedAt: '2026-01-01T00:00:00.000Z' };
  let state = createHistoryState(base);
  state = historyReducer(state, {
    type: 'COMMIT',
    next: { ...state.present, title: 'STEP 2' },
    timestamp: 2000,
  });
  state = historyReducer(state, {
    type: 'COMMIT',
    next: { ...state.present, title: 'STEP 3' },
    timestamp: 3000,
  });

  state = historyReducer(state, { type: 'UNDO', timestamp: 4000 });
  assert.equal(state.present.title, 'STEP 2');
  assert.equal(Date.parse(state.present.updatedAt), 4000);

  state = historyReducer(state, { type: 'REDO', timestamp: 5000 });
  assert.equal(state.present.title, 'STEP 3');
  assert.equal(Date.parse(state.present.updatedAt), 5000);
});

test('writePdfFromJpegs rejects empty/non-JPEG bytes and invalid dimensions', () => {
  const validJpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xd9]);
  assert.throws(
    () =>
      writePdfFromJpegs([
        { jpegBytes: new Uint8Array(0), pixelWidth: 100, pixelHeight: 100, pageWidthPt: 100, pageHeightPt: 100 },
      ]),
    /Invalid JPEG stream/i,
  );
  assert.throws(
    () =>
      writePdfFromJpegs([
        { jpegBytes: new Uint8Array([0x89, 0x50, 0x4e, 0x47]), pixelWidth: 100, pixelHeight: 100, pageWidthPt: 100, pageHeightPt: 100 },
      ]),
    /Invalid JPEG stream/i,
  );
  assert.throws(
    () =>
      writePdfFromJpegs([
        { jpegBytes: validJpeg, pixelWidth: 0, pixelHeight: 100, pageWidthPt: 100, pageHeightPt: 100 },
      ]),
    /Invalid pixel dimensions/i,
  );
  assert.throws(
    () =>
      writePdfFromJpegs([
        { jpegBytes: validJpeg, pixelWidth: 100, pixelHeight: 100, pageWidthPt: Number.NaN, pageHeightPt: 100 },
      ]),
    /Invalid PDF point dimensions/i,
  );
});

test('validateAndSanitizeProject rejects invalid or oversized updatedAt strings', () => {
  const base = SAMPLE_PAMPHLETS[0].create();
  const badDate = validateAndSanitizeProject({ ...base, updatedAt: 'not-a-valid-date' });
  assert.equal(badDate.ok, true);
  if (badDate.ok) {
    assert.ok(Number.isFinite(Date.parse(badDate.project.updatedAt)));
    assert.notEqual(badDate.project.updatedAt, 'not-a-valid-date');
  }

  const hugeDate = validateAndSanitizeProject({ ...base, updatedAt: `2026-01-01T00:00:00.000Z${' '.repeat(80)}` });
  assert.equal(hugeDate.ok, true);
  if (hugeDate.ok) {
    assert.ok(hugeDate.project.updatedAt.length <= 64);
  }
});

test('checked tracker checkboxes use onAccent contrast and hex keep doorway uses accent fill', () => {
  const strokes: string[] = [];
  let currentStroke = '#000000';
  let currentFill = '#FFFFFF';
  const noop = () => {};
  const ctx = {
    save: noop,
    restore: noop,
    translate: noop,
    scale: noop,
    beginPath: noop,
    rect: noop,
    clip: noop,
    fillRect: noop,
    strokeRect: noop,
    moveTo: noop,
    lineTo: noop,
    arc: noop,
    closePath: noop,
    fill: noop,
    stroke: () => strokes.push(currentStroke),
    setLineDash: noop,
    measureText: (t: string) => ({ width: t.length * 6 }),
    fillText: noop,
    set fillStyle(v: string) {
      currentFill = v;
    },
    get fillStyle() {
      return currentFill;
    },
    set strokeStyle(v: string) {
      currentStroke = v;
    },
    get strokeStyle() {
      return currentStroke;
    },
    lineWidth: 1,
    globalAlpha: 1,
    font: '',
    textAlign: 'left',
    textBaseline: 'top',
  } as unknown as CanvasRenderingContext2D;

  const sciFi = SAMPLE_PAMPHLETS[2].create();
  renderPanelToContext(ctx, 0, 0, {
    panel: {
      id: 'P1',
      label: 'P1',
      title: 'TRACKER',
      showHeaderBanner: false,
      blocks: [
        {
          id: 'tr-chk',
          type: 'tracker',
          title: 'CHECK',
          kind: 'checkboxes',
          total: 2,
          filled: 1,
        },
      ],
    },
    style: { ...sciFi.style, themeId: 'orbital-terminal', accentColor: '#39FF14', inkColor: '#F2F2F2' },
    width: 420,
    height: 890,
  });
  assert.ok(strokes.includes('#000000'), 'Expected dark onAccent X stroke on bright #39FF14 checkbox');

  const rectFills: string[] = [];
  let hexFill = '';
  const hexCtx = {
    ...ctx,
    fillRect: () => rectFills.push(hexFill),
    fill: noop,
    set fillStyle(v: string) {
      hexFill = v;
    },
    get fillStyle() {
      return hexFill;
    },
  } as unknown as CanvasRenderingContext2D;

  drawProceduralArt(hexCtx, 'hex-grid', 420, 220, {
    paper: '#FFFFFF',
    ink: '#000000',
    accent: '#FF2E93',
    surface: '#FFE600',
  });
  // rectFills[0] is background; POI keep pairs should be [accentInk (#FFFFFF), accent (#FF2E93)]
  assert.ok(rectFills.length >= 3);
  assert.equal(rectFills.slice(1).filter((c) => c === '#FF2E93').length, Math.floor((rectFills.length - 1) / 2));
});

test('bifold and onepage-portrait formats compute exact dimensions, active panels, and sheet orders', () => {
  assert.equal(PAPER_FORMATS['bifold-a4'].layoutKind, 'bifold');
  assert.equal(PAPER_FORMATS['bifold-a4'].sheetCols, 2);
  assert.equal(PAPER_FORMATS['bifold-a4'].isDuplex, true);
  assert.equal(PAPER_FORMATS['bifold-a4'].panelCount, 4);
  assert.deepEqual(getActivePanelIds('bifold-a4'), ['P1', 'P2', 'P3', 'P4']);
  assert.deepEqual(getSheetPanelOrder('outside', 'bifold-a4'), BIFOLD_OUTSIDE_ORDER);
  assert.deepEqual(getSheetPanelOrder('inside', 'bifold-a4'), BIFOLD_INSIDE_ORDER);
  assert.equal(getPanelPrintPosition('P4', 'bifold-a4'), 'Outside Left (Back)');

  assert.equal(PAPER_FORMATS['onepage-portrait-a4'].layoutKind, 'onepage-portrait');
  assert.equal(PAPER_FORMATS['onepage-portrait-a4'].sheetWidthPx300, 2480);
  assert.equal(PAPER_FORMATS['onepage-portrait-a4'].sheetHeightPx300, 3508);
  assert.equal(PAPER_FORMATS['onepage-portrait-a4'].isDuplex, false);
  assert.deepEqual(getActivePanelIds('onepage-portrait-a4'), ['P1', 'P2']);
  assert.deepEqual(getSheetPanelOrder('onepage', 'onepage-portrait-a4'), PORTRAIT_SHEET_ORDER);
  assert.equal(getPanelReadingLabel('P2', 'onepage-portrait-a4'), 'P2 Col 2 - Right');
});

test('validateAndSanitizeProject handles callout, divider, customStats, fontScale, panel overrides, map pins, and spreadArt', () => {
  const base = SAMPLE_PAMPHLETS[0].create();
  const dirty = {
    ...base,
    format: 'bifold-a4',
    style: {
      ...base.style,
      fontScale: 2.5,
      customFontId: '  uf-test-font  ',
    },
    spreadArt: {
      enabled: true,
      side: 'inside',
      startCol: 0,
      colSpan: 2,
      yPercent: 99,
      heightPercent: 10,
      imageDataUrl: 'javascript:alert(1)',
      proceduralPreset: 'hex-grid',
      fit: 'contain',
      filter: 'risograph',
      opacity: 0.02,
      caption: 'PANORAMIC MAP',
      pins: Array.from({ length: 30 }, (_, idx) => ({
        id: `sp-${idx}`,
        label: `R${idx + 1}`,
        x: idx * 5,
        y: 50,
      })),
    },
    panels: base.panels.map((p, idx) =>
      idx === 0
        ? {
            ...p,
            bgColor: '#121417',
            inkColor: 'invalid-color',
            bgImageOpacity: 2,
            blocks: [
              ...p.blocks,
              { id: 'co-1', type: 'callout', title: 'WARNING', text: 'Trap!', variant: 'warning' },
              { id: 'dv-1', type: 'divider', label: 'ACT II', style: 'double', height: 99 },
              {
                id: 'sb-custom',
                type: 'statblock',
                name: 'VOID STALKER',
                role: 'HORROR',
                hp: '10',
                ac: '10',
                attack: 'Claw',
                morale: '8',
                abilities: '',
                customStats: [
                  { label: 'COMBAT', value: '55' },
                  { label: 'INSTINCT', value: '40' },
                ],
              },
              {
                id: 'art-pins',
                type: 'art',
                caption: 'CRYPT',
                proceduralPreset: 'dungeon-map',
                imageDataUrl: null,
                fit: 'cover',
                zoom: 1,
                panX: 0,
                panY: 0,
                height: 170,
                filter: 'original',
                pins: [{ id: 'p1', label: '01', x: -10, y: 120 }],
              },
            ],
          }
        : p,
    ),
  };

  const res = validateAndSanitizeProject(dirty);
  assert.equal(res.ok, true);
  if (res.ok) {
    assert.equal(res.project.format, 'bifold-a4');
    assert.equal(res.project.style.fontScale, 1.25);
    assert.equal(res.project.style.customFontId, 'uf-test-font');
    assert.equal(res.project.panels[0].bgColor, '#121417');
    assert.equal(res.project.panels[0].inkColor, undefined);
    assert.equal(res.project.panels[0].bgImageOpacity, 1);
    const co = res.project.panels[0].blocks.find((b) => b.id === 'co-1');
    const dv = res.project.panels[0].blocks.find((b) => b.id === 'dv-1');
    const sb = res.project.panels[0].blocks.find((b) => b.id === 'sb-custom');
    const ap = res.project.panels[0].blocks.find((b) => b.id === 'art-pins');
    assert.equal(co?.type, 'callout');
    assert.equal(dv?.type === 'divider' ? dv.height : 0, 48);
    assert.equal(sb?.type === 'statblock' ? sb.customStats?.length : 0, 2);
    assert.deepEqual(ap?.type === 'art' ? ap.pins?.[0] : null, { id: 'p1', label: '01', x: 0, y: 100 });
    assert.equal(res.project.spreadArt?.yPercent, 75);
    assert.equal(res.project.spreadArt?.heightPercent, 20);
    assert.equal(res.project.spreadArt?.opacity, 0.15);
    assert.equal(res.project.spreadArt?.imageDataUrl, null);
    assert.equal(res.project.spreadArt?.pins?.length, MAX_MAP_PINS);
  }
});

test('diceRoller parses roll ranges and resolves rollOnTable deterministically', () => {
  assert.deepEqual(parseRollRange('1-2'), [1, 2]);
  assert.deepEqual(parseRollRange('3–4'), [3, 4]);
  assert.deepEqual(parseRollRange('6+'), [6, 999]);
  assert.deepEqual(parseRollRange('5'), [5, 5]);
  assert.equal(parseRollRange('abc'), null);

  const table = {
    die: 'd6' as const,
    rows: [
      { roll: '1-2', result: 'Low' },
      { roll: '3-5', result: 'Mid' },
      { roll: '6', result: 'High' },
    ],
  };
  const low = rollOnTable(table, () => 0.05);
  assert.equal(low.dieValue, 1);
  assert.equal(low.result, 'Low');

  const high = rollOnTable(table, () => 0.99);
  assert.equal(high.dieValue, 6);
  assert.equal(high.result, 'High');
});

test('customFonts validates woff2/ttf/otf files, rejects legacy formats, and persists round-trip', async () => {
  assert.equal(validateCustomFontFile({ name: 'zine.woff2', size: 1024 }).ok, true);
  assert.equal(validateCustomFontFile({ name: 'zine.ttf', size: 1024 }).ok, true);
  assert.equal(validateCustomFontFile({ name: 'zine.otf', size: 1024 }).ok, true);
  assert.equal(validateCustomFontFile({ name: 'legacy.woff', size: 1024 }).ok, false);
  assert.equal(validateCustomFontFile({ name: 'huge.ttf', size: 2 * 1024 * 1024 }).ok, false);
  assert.equal(validateCustomFontDataUrl('data:application/octet-stream;base64,QUJDREVGR0hJSktMTU5PUA==', 'zine.ttf').ok, true);

  const prevStorage = (globalThis as { localStorage?: Storage }).localStorage;
  const store = new Map<string, string>();
  (globalThis as { localStorage?: Storage }).localStorage = {
    get length() { return store.size; },
    clear: () => store.clear(),
    getItem: (k: string) => store.get(k) ?? null,
    key: (i: number) => Array.from(store.keys())[i] ?? null,
    removeItem: (k: string) => { store.delete(k); },
    setItem: (k: string, v: string) => { store.set(k, v); },
  } as unknown as Storage;

  try {
    const added = await addCustomFontAsync('osr-title.woff2', 'data:font/woff2;base64,QUJDREVGR0hJSktMTU5PUA==');
    assert.equal(added.ok, true);
    const loaded = loadCustomFonts();
    assert.equal(loaded.length, 1);
    assert.equal(loaded[0].name, 'osr title');
    assert.equal(loaded[0].format, 'woff2');
  } finally {
    (globalThis as { localStorage?: Storage }).localStorage = prevStorage;
  }
});

test('computeFold3DLeaves produces valid visible faces for trifold, bifold, and portrait layouts', () => {
  const triFaces = computeFold3DLeaves({
    format: 'trifold-a4',
    foldType: 'c-fold',
    foldPercent: 46,
    rotX: -14,
    rotY: -24,
    leafW: 180,
    leafH: 380,
  });
  assert.ok(triFaces.length >= 2 && triFaces.length <= 3);
  for (let i = 1; i < triFaces.length; i++) {
    assert.ok(triFaces[i - 1].avgZ <= triFaces[i].avgZ);
  }

  const biFaces = computeFold3DLeaves({
    format: 'bifold-a4',
    foldType: 'c-fold',
    foldPercent: 46,
    rotX: -14,
    rotY: -24,
    leafW: 220,
    leafH: 310,
  });
  assert.equal(biFaces.length, 2);
  assert.deepEqual(biFaces.map((f) => f.panelId).sort(), ['P2', 'P3']);

  const portraitFaces = computeFold3DLeaves({
    format: 'onepage-portrait-a4',
    foldType: 'c-fold',
    foldPercent: 0,
    rotX: -14,
    rotY: 180,
    leafW: 200,
    leafH: 560,
  });
  assert.equal(portraitFaces.length, 2);
  assert.equal(portraitFaces.every((f) => f.isBackPlate), true);
});

test('computeFold3DLeaves keeps hinged back-faces in correct X slots and orders C-fold P1 in front when closed', () => {
  const avgX = (face: ReturnType<typeof computeFold3DLeaves>[number]) =>
    face.corners.reduce((sum, c) => sum + c.x, 0) / 4;

  const triBack = computeFold3DLeaves({
    format: 'trifold-a4',
    foldType: 'c-fold',
    foldPercent: 0,
    rotX: 0,
    rotY: 180,
    leafW: 180,
    leafH: 380,
    centerX: 800,
    centerY: 600,
  });
  const p2Face = triBack.find((f) => f.panelId === 'P2');
  const p6Face = triBack.find((f) => f.panelId === 'P6');
  const p1Face = triBack.find((f) => f.panelId === 'P1');
  assert.ok(p2Face && p6Face && p1Face);
  assert.ok(avgX(p2Face) < 700, `Expected P2 on left when viewing back, got ${avgX(p2Face)}`);
  assert.ok(Math.abs(avgX(p6Face) - 800) < 5, `Expected P6 centered, got ${avgX(p6Face)}`);
  assert.ok(avgX(p1Face) > 900, `Expected P1 on right when viewing back, got ${avgX(p1Face)}`);

  const biBack = computeFold3DLeaves({
    format: 'bifold-a4',
    foldType: 'c-fold',
    foldPercent: 0,
    rotX: 0,
    rotY: 180,
    leafW: 200,
    leafH: 300,
    centerX: 800,
    centerY: 600,
  });
  const biP4 = biBack.find((f) => f.panelId === 'P4');
  const biP1 = biBack.find((f) => f.panelId === 'P1');
  assert.ok(biP4 && biP1);
  assert.ok(avgX(biP4) < 800);
  assert.ok(avgX(biP1) > 800);

  const cClosed = computeFold3DLeaves({
    format: 'trifold-a4',
    foldType: 'c-fold',
    foldPercent: 100,
    rotX: 0,
    rotY: 0,
    leafW: 180,
    leafH: 380,
  });
  const frontP1 = cClosed.find((f) => f.panelId === 'P1');
  const backP4 = cClosed.find((f) => f.panelId === 'P4');
  assert.ok(frontP1);
  if (backP4) {
    assert.ok(frontP1.avgZ > backP4.avgZ);
  }
});

test('normalizeSpreadArtForFormat reconciles side, startCol, and colSpan across duplex and one-page formats', () => {
  const trifoldSpread = {
    enabled: true,
    side: 'inside' as const,
    startCol: 1 as const,
    colSpan: 2 as const,
    yPercent: 45,
    heightPercent: 48,
    imageDataUrl: null,
    proceduralPreset: 'dungeon-map' as const,
    fit: 'cover' as const,
    filter: 'original' as const,
    opacity: 0.9,
    caption: 'MAP',
  };

  const onepage = normalizeSpreadArtForFormat(trifoldSpread, 'onepage-a4');
  assert.equal(onepage?.side, 'onepage');
  assert.equal(onepage?.startCol, 1);
  assert.equal(onepage?.colSpan, 2);

  const portrait = normalizeSpreadArtForFormat(trifoldSpread, 'onepage-portrait-a4');
  assert.equal(portrait?.side, 'onepage');
  assert.equal(portrait?.startCol, 0);
  assert.equal(portrait?.colSpan, 2);

  const restored = normalizeSpreadArtForFormat(onepage, 'trifold-a4');
  assert.equal(restored?.side, 'inside');
});

test('getEffectivePalette derives readable surface on panel bgColor overrides, and divider labels expand compact height', () => {
  const base = SAMPLE_PAMPHLETS[2].create();
  const darkOverridePal = getEffectivePalette(base.style, false, { bgColor: '#111111' });
  assert.equal(darkOverridePal.ink, '#FFFFFF');
  assert.notEqual(darkOverridePal.surface.toUpperCase(), '#FFE600');

  const fillRects: { y: number; h: number }[] = [];
  const noop = () => {};
  const ctx = {
    save: noop,
    restore: noop,
    translate: noop,
    scale: noop,
    beginPath: noop,
    rect: noop,
    clip: noop,
    fillRect: (_x: number, y: number, _w: number, h: number) => fillRects.push({ y, h }),
    strokeRect: noop,
    moveTo: noop,
    lineTo: noop,
    arc: noop,
    closePath: noop,
    fill: noop,
    stroke: noop,
    setLineDash: noop,
    measureText: (t: string) => ({ width: t.length * 6 }),
    fillText: noop,
    fillStyle: '#000000',
    strokeStyle: '#000000',
    lineWidth: 1,
    globalAlpha: 1,
    font: '',
    textAlign: 'left',
    textBaseline: 'top',
  } as unknown as CanvasRenderingContext2D;

  renderPanelToContext(ctx, 0, 0, {
    panel: {
      id: 'P1',
      label: 'P1',
      title: 'DIV',
      showHeaderBanner: false,
      blocks: [
        { id: 'div-compact', type: 'divider', label: 'ACT II', style: 'solid', height: 8 },
        { id: 'after-div', type: 'divider', label: '', style: 'spacer', height: 10 },
      ],
    },
    style: { ...base.style, panelPadding: 20 },
    width: 420,
    height: 890,
  });
  // Label box height is 16 at y=20..36; verify top never goes above pad=20
  const labelBox = fillRects.find((r) => r.h === 16);
  assert.ok(labelBox && labelBox.y >= 20, `Expected divider label box y >= 20, got ${labelBox?.y}`);
});

test('addCustomFontAsync rejects corrupted FontFace data before persisting or consuming a slot', async () => {
  const prevStorage = (globalThis as { localStorage?: Storage }).localStorage;
  const prevDocument = (globalThis as { document?: Document }).document;
  const prevFontFace = (globalThis as { FontFace?: typeof FontFace }).FontFace;
  const store = new Map<string, string>();
  (globalThis as { localStorage?: Storage }).localStorage = {
    get length() { return store.size; },
    clear: () => store.clear(),
    getItem: (k: string) => store.get(k) ?? null,
    key: (i: number) => Array.from(store.keys())[i] ?? null,
    removeItem: (k: string) => { store.delete(k); },
    setItem: (k: string, v: string) => { store.set(k, v); },
  } as unknown as Storage;
  (globalThis as { document?: unknown }).document = {
    fonts: { add: () => {} },
  };
  (globalThis as { FontFace?: unknown }).FontFace = class {
    load() {
      return Promise.reject(new Error('Invalid font binary'));
    }
  };

  try {
    const res = await addCustomFontAsync('broken.woff2', 'data:font/woff2;base64,QUJDREVGR0hJSktMTU5PUA==');
    assert.equal(res.ok, false);
    assert.equal(loadCustomFonts().length, 0);
  } finally {
    (globalThis as { localStorage?: Storage }).localStorage = prevStorage;
    (globalThis as { document?: Document }).document = prevDocument;
    (globalThis as { FontFace?: typeof FontFace }).FontFace = prevFontFace;
  }
});

test('renderSpreadToCanvas draws overflow warnings and selection frame above panoramic spreadArt', () => {
  const events: string[] = [];
  const noop = () => {};
  let strokeColor = '#000000';
  let lineWidthVal = 1;
  const ctx = {
    save: noop,
    restore: noop,
    translate: noop,
    scale: noop,
    clearRect: noop,
    beginPath: noop,
    rect: noop,
    clip: noop,
    fillRect: noop,
    strokeRect: () => {
      if (strokeColor === '#FF2E93' && lineWidthVal === 5) {
        events.push('SELECT_FRAME');
      }
    },
    moveTo: noop,
    lineTo: noop,
    arc: noop,
    closePath: noop,
    fill: noop,
    stroke: noop,
    setLineDash: noop,
    measureText: (t: string) => ({ width: t.length * 6 }),
    fillText: (text: string) => {
      if (text === 'SPREAD MAP CAPTION' || text === '▼ CONTENT OVERFLOWS SAFE AREA') {
        events.push(text);
      }
    },
    fillStyle: '#000000',
    set strokeStyle(v: string) {
      strokeColor = v;
    },
    get strokeStyle() {
      return strokeColor;
    },
    set lineWidth(v: number) {
      lineWidthVal = v;
    },
    get lineWidth() {
      return lineWidthVal;
    },
    globalAlpha: 1,
    font: '',
    textAlign: 'left',
    textBaseline: 'top',
  } as unknown as CanvasRenderingContext2D;

  const proj = SAMPLE_PAMPHLETS[2].create();
  proj.panels[0].blocks = Array.from({ length: 10 }, (_, idx) => ({
    id: `clk-${idx}`,
    type: 'tracker' as const,
    title: 'CLOCK',
    kind: 'clock' as const,
    total: 4,
    filled: 1,
  }));
  proj.spreadArt = {
    enabled: true,
    side: 'onepage',
    startCol: 0,
    colSpan: 3,
    yPercent: 20,
    heightPercent: 60,
    imageDataUrl: null,
    proceduralPreset: 'dungeon-map',
    fit: 'cover',
    filter: 'original',
    opacity: 1,
    caption: 'SPREAD MAP CAPTION',
  };

  const fakeCanvas = {
    width: 1260,
    height: 891,
    getContext: () => ctx,
  } as unknown as HTMLCanvasElement;

  renderSpreadToCanvas({
    project: proj,
    side: 'onepage',
    canvas: fakeCanvas,
    selectedPanelId: 'P1',
    guides: { showFoldLines: false, showGuides: true },
  });

  const capIdx = events.indexOf('SPREAD MAP CAPTION');
  const overflowIdx = events.indexOf('▼ CONTENT OVERFLOWS SAFE AREA');
  const selectIdx = events.indexOf('SELECT_FRAME');
  assert.ok(capIdx >= 0, 'Expected spreadArt caption draw');
  assert.ok(overflowIdx > capIdx, 'Expected overflow warning after spreadArt');
  assert.ok(selectIdx > capIdx, 'Expected selection frame after spreadArt');
});

test('renderPanelToContext scales tracker and statblock fonts with style.fontScale', () => {
  const captureFonts = (fontScale: number) => {
    const calls: { text: string; font: string }[] = [];
    let currentFont = '';
    const noop = () => {};
    const ctx = {
      save: noop,
      restore: noop,
      translate: noop,
      scale: noop,
      beginPath: noop,
      rect: noop,
      clip: noop,
      fillRect: noop,
      strokeRect: noop,
      moveTo: noop,
      lineTo: noop,
      arc: noop,
      closePath: noop,
      fill: noop,
      stroke: noop,
      setLineDash: noop,
      measureText: (t: string) => ({ width: t.length * 6 }),
      fillText: (text: string) => calls.push({ text, font: currentFont }),
      set font(v: string) {
        currentFont = v;
      },
      get font() {
        return currentFont;
      },
      fillStyle: '#000000',
      strokeStyle: '#000000',
      lineWidth: 1,
      globalAlpha: 1,
      textAlign: 'left',
      textBaseline: 'top',
    } as unknown as CanvasRenderingContext2D;

    const base = SAMPLE_PAMPHLETS[0].create();
    renderPanelToContext(ctx, 0, 0, {
      panel: {
        id: 'P1',
        label: 'P1',
        title: 'SCALE',
        showHeaderBanner: false,
        blocks: [
          {
            id: 'sb-scale',
            type: 'statblock',
            name: 'IRON GOLEM',
            role: 'CONSTRUCT',
            hp: '30',
            ac: '16',
            attack: 'Fist 2d8',
            morale: '12',
            abilities: '',
          },
          {
            id: 'tr-scale',
            type: 'tracker',
            title: 'HEAT CLOCK',
            kind: 'clock',
            total: 4,
            filled: 1,
          },
        ],
      },
      style: { ...base.style, fontScale },
      width: 420,
      height: 890,
    });
    return calls;
  };

  const normal = captureFonts(1);
  const scaled = captureFonts(1.2);
  assert.ok(normal.some((c) => c.text === 'IRON GOLEM' && c.font.includes('13.5px')));
  assert.ok(scaled.some((c) => c.text === 'IRON GOLEM' && c.font.includes('16.2px')));
  assert.ok(normal.some((c) => c.text === 'HEAT CLOCK' && c.font.includes('12px')));
  assert.ok(scaled.some((c) => c.text === 'HEAT CLOCK' && c.font.includes('14.4px')));
});

test('getCornerCropMarkColors adapts per-corner crop marks for dark panel bgColor, rotate180, and lowInk', () => {
  const proj = SAMPLE_PAMPHLETS[0].create();
  proj.style.paperColor = '#FFFFFF';
  proj.panels[1].bgColor = '#111111'; // P2 outside left
  proj.panels[0].bgColor = undefined; // P1 outside right

  assert.deepEqual(
    getCornerCropMarkColors(proj, 'outside', false, false),
    ['#FFFFFF', '#000000', '#FFFFFF', '#000000'],
  );
  assert.deepEqual(
    getCornerCropMarkColors(proj, 'outside', false, true),
    ['#000000', '#FFFFFF', '#000000', '#FFFFFF'],
  );
  assert.deepEqual(
    getCornerCropMarkColors(proj, 'outside', true, false),
    ['#000000', '#000000', '#000000', '#000000'],
  );
});

test('underline heading wraps long titles and clock/roll-table layout scales without overlap at fontScale 1.25', () => {
  const calls: { text: string; y: number; font: string }[] = [];
  let currentFont = '';
  const noop = () => {};
  const ctx = {
    save: noop,
    restore: noop,
    translate: noop,
    scale: noop,
    beginPath: noop,
    rect: noop,
    clip: noop,
    fillRect: noop,
    strokeRect: noop,
    moveTo: noop,
    lineTo: noop,
    arc: noop,
    closePath: noop,
    fill: noop,
    stroke: noop,
    setLineDash: noop,
    measureText: (t: string) => ({ width: t.length * 10 }),
    fillText: (text: string, _x: number, y: number) => calls.push({ text, y, font: currentFont }),
    set font(v: string) {
      currentFont = v;
    },
    get font() {
      return currentFont;
    },
    fillStyle: '#000000',
    strokeStyle: '#000000',
    lineWidth: 1,
    globalAlpha: 1,
    textAlign: 'left',
    textBaseline: 'top',
  } as unknown as CanvasRenderingContext2D;

  const base = SAMPLE_PAMPHLETS[0].create();
  renderPanelToContext(ctx, 0, 0, {
    panel: {
      id: 'P1',
      label: 'P1',
      title: 'WRAP',
      showHeaderBanner: false,
      blocks: [
        {
          id: 'hdg-wrap',
          type: 'heading',
          text: 'ANCIENT CATACOMBS OF THE DROWNED IRON MONARCHY',
          subtitle: '',
          variant: 'underline',
        },
        {
          id: 'rt-scale',
          type: 'roll-table',
          title: 'ENCOUNTERS',
          die: 'd6',
          rows: [{ roll: '1', result: 'Goblin' }],
        },
        {
          id: 'clk-scale',
          type: 'tracker',
          title: 'DOOM CLOCK',
          kind: 'clock',
          total: 6,
          filled: 2,
          labels: ['One', 'Two', 'Three', 'Four', 'Five', 'Six'],
        },
      ],
    },
    style: { ...base.style, fontScale: 1.25 },
    width: 420,
    height: 890,
  });

  const wrappedHeadingCalls = calls.filter(
    (c) =>
      c.text.includes('ANCIENT') ||
      c.text.includes('CATACOMBS') ||
      c.text.includes('DROWNED') ||
      c.text.includes('MONARCHY'),
  );
  assert.ok(wrappedHeadingCalls.length >= 2, 'Expected underline heading to wrap onto multiple lines');
  assert.ok(calls.some((c) => c.text === 'ENCOUNTERS' && c.font.includes('14.4px')));
  const clkTitle = calls.find((c) => c.text === 'DOOM CLOCK');
  const clkSeg = calls.find((c) => c.text === '2 / 6 SEGMENTS');
  assert.ok(clkTitle && clkSeg && clkSeg.y - clkTitle.y >= 18);
});
